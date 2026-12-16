import type { TableName } from './db'
import { clearLocalFor, readLocal, writeLocal } from './offlineStore'
import { supabase } from './supabase'
import { sumAmounts } from '../utils/money'

/*
 * Cola de cambios hechos sin internet. Cada cambio se guarda en el
 * dispositivo y se sube en el mismo orden en que se hizo cuando vuelve la
 * conexión. Las filas nuevas llevan su id desde el principio, así que subir
 * dos veces el mismo cambio no crea duplicados.
 */

export type LocalRow = Record<string, unknown> & { id: string }

export type PendingOp =
  | { kind: 'insert'; table: TableName; rows: LocalRow[] }
  | { kind: 'update'; table: TableName; id: string; patch: Record<string, unknown> }
  | { kind: 'delete'; table: TableName; id: string }
  /** Aporte a una meta: se suma al monto que tenga la meta en ese momento. */
  | { kind: 'goal-add'; table: 'goals'; id: string; amount: number }

export type DbError = { message: string; code?: string } | null

export type FlushResult = { synced: number; failed: string[]; pending: number }

const NETWORK_ERROR = /failed to fetch|load failed|networkerror|network request failed|fetch failed|aborterror|timeout/i

/** El cambio no llegó al servidor por falta de conexión (se puede reintentar). */
export const isNetworkError = (error: DbError) =>
  !!error && (!navigator.onLine || NETWORK_ERROR.test(error.message))

/**
 * El servidor rechazó el cambio por sus datos (un duplicado, un valor fuera de
 * rango): reintentarlo no sirve. Cualquier otro error (conexión, sesión
 * vencida, servidor caído, un permiso mal configurado) se reintenta más tarde:
 * ante la duda se conserva el cambio, nunca se descarta.
 */
const isPermanentError = (error: NonNullable<DbError>) =>
  !isNetworkError(error) && /^(22|23|P0001)/.test(error.code ?? '')

/** Id para una fila nueva, creada en el dispositivo. */
export const newId = (): string => {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // crypto.randomUUID solo existe en conexiones seguras (https).
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map(b => b.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

/**
 * Lo que se envía al crear una fila. created_at solo sirve para ordenar en el
 * dispositivo: en el servidor lo pone la base de datos (la app no tiene
 * permiso para escribirlo).
 */
export const toServerRow = (row: LocalRow, userId: string) => {
  const { created_at: _createdAt, ...rest } = row
  return { ...rest, user_id: userId }
}

async function replay(op: PendingOp, userId: string): Promise<DbError> {
  switch (op.kind) {
    case 'insert': {
      const { error } = await supabase
        .from(op.table)
        .upsert(
          op.rows.map(row => toServerRow(row, userId)),
          { onConflict: 'id', ignoreDuplicates: true }
        )
      return error
    }
    case 'update': {
      // Si la fila ya no existe (se borró desde otro dispositivo), no hay nada que hacer.
      const { error } = await supabase.from(op.table).update(op.patch).eq('id', op.id).eq('user_id', userId)
      return error
    }
    case 'delete': {
      const { error } = await supabase.from(op.table).delete().eq('id', op.id).eq('user_id', userId)
      return error
    }
    case 'goal-add': {
      // Suma sobre el monto actual del servidor, por si la meta cambió en otro dispositivo.
      for (let attempt = 0; attempt < 3; attempt++) {
        const { data, error } = await supabase
          .from('goals')
          .select('current_amount')
          .eq('id', op.id)
          .eq('user_id', userId)
          .maybeSingle()
        if (error) return error
        if (!data) return null
        const current = Number(data.current_amount)
        const { data: updated, error: updateError } = await supabase
          .from('goals')
          .update({ current_amount: sumAmounts([current, op.amount]) })
          .eq('id', op.id)
          .eq('user_id', userId)
          .eq('current_amount', data.current_amount)
          .select('id')
        if (updateError) return updateError
        if (updated && updated.length > 0) return null
      }
      return { message: 'La meta cambió mientras se subía el aporte.' }
    }
  }
}

/** Aplica sobre los datos del servidor los cambios que todavía no se han subido. */
export function applyPending<T extends { id: string }>(
  table: TableName,
  items: T[],
  ops: PendingOp[],
  normalize: (row: T) => T
): T[] {
  let result = items
  for (const op of ops) {
    if (op.table !== table) continue
    if (op.kind === 'insert') {
      const known = new Set(result.map(item => item.id))
      result = [...op.rows.filter(row => !known.has(row.id)).map(row => normalize(row as unknown as T)), ...result]
    } else if (op.kind === 'update') {
      result = result.map(item => (item.id === op.id ? normalize({ ...item, ...op.patch }) : item))
    } else if (op.kind === 'delete') {
      result = result.filter(item => item.id !== op.id)
    } else {
      result = result.map(item =>
        item.id === op.id
          ? normalize({
              ...item,
              current_amount: sumAmounts([Number((item as unknown as { current_amount: number }).current_amount), op.amount])
            })
          : item
      )
    }
  }
  return result
}

class Outbox {
  private ops: PendingOp[] = []
  private readonly key: string
  private readonly ready: Promise<void>
  private flushing: Promise<FlushResult> | null = null
  private readonly listeners = new Set<() => void>()
  private readonly userId: string

  constructor(userId: string) {
    this.userId = userId
    this.key = `outbox:${userId}`
    this.ready = readLocal<PendingOp[]>(this.key).then(saved => {
      this.ops = [...(saved ?? []), ...this.ops]
      this.notify()
    })
  }

  get pending() {
    return this.ops.length
  }

  async list() {
    await this.ready
    return [...this.ops]
  }

  subscribe(listener: () => void) {
    this.listeners.add(listener)
    return () => {
      this.listeners.delete(listener)
    }
  }

  private notify() {
    this.listeners.forEach(listener => listener())
  }

  private save() {
    return writeLocal(this.key, this.ops)
  }

  async enqueue(op: PendingOp) {
    await this.ready
    this.ops.push(op)
    await this.save()
    this.notify()
  }

  /** Sube los cambios pendientes en orden. Si se corta la conexión, para y espera. */
  flush(): Promise<FlushResult> {
    if (this.flushing) return this.flushing
    this.flushing = (async () => {
      await this.ready
      let synced = 0
      const failed: string[] = []
      while (this.ops.length > 0 && navigator.onLine) {
        const error = await replay(this.ops[0], this.userId)
        if (error && !isPermanentError(error)) break
        if (error) failed.push(error.message)
        else synced++
        this.ops.shift()
        await this.save()
        this.notify()
      }
      return { synced, failed, pending: this.ops.length }
    })().finally(() => {
      this.flushing = null
    })
    return this.flushing
  }
}

const outboxes = new Map<string, Outbox>()

/**
 * Al cerrar sesión se borra del dispositivo todo lo de ese usuario (datos,
 * cambios pendientes, nombre y tipo de cuenta), por si el equipo es compartido.
 */
export async function forgetUser(userId: string) {
  outboxes.delete(userId)
  await clearLocalFor(userId)
  try {
    Object.keys(localStorage)
      .filter(key => key.startsWith('fc-') && key.includes(userId))
      .forEach(key => localStorage.removeItem(key))
  } catch {
    // Sin almacenamiento no hay nada que borrar.
  }
}

export const getOutbox = (userId: string) => {
  let outbox = outboxes.get(userId)
  if (!outbox) {
    outbox = new Outbox(userId)
    outboxes.set(userId, outbox)
  }
  return outbox
}
