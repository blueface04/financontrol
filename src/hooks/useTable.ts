import { useCallback, useEffect, useRef, useState } from 'react'
import { fetchAllRows, type TableName } from '../lib/db'
import { readLocal, writeLocal } from '../lib/offlineStore'
import { supabase } from '../lib/supabase'
import { applyPending, getOutbox, isNetworkError, newId, toServerRow, type LocalRow } from '../lib/sync'

type Row = { id: string; user_id: string }

type Options<T> = {
  table: TableName
  userId: string
  orderBy: { column: string; ascending: boolean }[]
  normalize: (row: T) => T
  /** Orden local tras insertar/editar, para que la lista quede como al cargarla. */
  sort: (a: T, b: T) => number
  /**
   * Clave que el servidor exige única (p. ej. un presupuesto por categoría y
   * mes). Sin conexión se comprueba en el dispositivo, para avisar en el momento.
   */
  uniqueKey?: (row: T) => string
}

export type MutationResult<T> = { data: T | null; error: { message: string; code?: string } | null }

const DUPLICATE = { message: 'Ya existe un registro igual.', code: '23505' }

/**
 * Estado y operaciones CRUD de una tabla de Supabase limitada al usuario actual.
 * Todas las consultas filtran por user_id además de depender de RLS.
 *
 * Funciona sin internet: muestra la última copia guardada en el dispositivo y
 * los cambios se guardan en una cola que se sube al volver la conexión.
 */
export function useTable<T extends Row>({ table, userId, orderBy, normalize, sort, uniqueKey }: Options<T>) {
  const [items, setItems] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  const cacheKey = `data:${userId}:${table}`
  const outbox = getOutbox(userId)
  // Qué copia del dispositivo ya se leyó: hasta entonces no se escribe encima.
  const hydratedKey = useRef<string | null>(null)
  const itemsRef = useRef<T[]>(items)

  // orderBy es una constante del llamador; la serializamos para la dependencia.
  const orderKey = JSON.stringify(orderBy)

  useEffect(() => {
    let active = true
    ;(async () => {
      let hasLocalCopy = hydratedKey.current === cacheKey
      if (!hasLocalCopy) {
        const saved = await readLocal<T[]>(cacheKey)
        if (!active) return
        hydratedKey.current = cacheKey
        if (saved) {
          hasLocalCopy = true
          setItems(saved.map(normalize))
          setLoading(false)
        }
      }

      // Primero se suben los cambios pendientes, para que el servidor ya los tenga.
      if (navigator.onLine) await outbox.flush()
      const { data, error } = await fetchAllRows<T>(table, userId, JSON.parse(orderKey))
      if (!active) return

      if (error) {
        const offline = isNetworkError({ message: error })
        // Sin internet se sigue con la copia del dispositivo, sin mostrar error.
        if (!offline) setLoadError(error)
        else if (!hasLocalCopy) setLoadError('sin conexión y sin datos guardados en este dispositivo')
        setLoading(false)
        return
      }

      const pending = await outbox.list()
      if (!active) return
      setItems(applyPending(table, data.map(normalize), pending, normalize).sort(sort))
      setLoadError(null)
      setLoading(false)
    })()
    return () => {
      active = false
    }
  }, [table, userId, orderKey, normalize, sort, cacheKey, outbox, reloadToken])

  // Cada cambio de la lista se guarda en el dispositivo.
  useEffect(() => {
    itemsRef.current = items
    if (hydratedKey.current === cacheKey) void writeLocal(cacheKey, items)
  }, [items, cacheKey])

  const reload = useCallback(() => {
    setLoading(true)
    setReloadToken(n => n + 1)
  }, [])

  // Directo al servidor solo si hay conexión y nada esperando en la cola:
  // así los cambios siempre llegan en el orden en que se hicieron.
  const canWriteDirectly = useCallback(() => navigator.onLine && outbox.pending === 0, [outbox])

  const conflicts = useCallback(
    (candidate: T, others: T[]) =>
      !!uniqueKey && others.some(item => item.id !== candidate.id && uniqueKey(item) === uniqueKey(candidate)),
    [uniqueKey]
  )

  const insertMany = useCallback(
    async (payloads: Omit<T, 'id' | 'user_id' | 'created_at'>[]) => {
      const createdAt = new Date().toISOString()
      const rows = payloads.map(p => ({ ...p, id: newId(), created_at: createdAt })) as unknown as LocalRow[]

      if (canWriteDirectly()) {
        const { data, error } = await supabase
          .from(table)
          .insert(rows.map(row => toServerRow(row, userId)))
          .select()
        if (!error) {
          const saved = ((data ?? []) as T[]).map(normalize)
          setItems(prev => [...saved, ...prev].sort(sort))
          return { data: saved, error: null }
        }
        if (!isNetworkError(error)) return { data: [] as T[], error }
      }

      const local = rows.map(row => normalize({ ...row, user_id: userId } as unknown as T))
      if (local.some((row, i) => conflicts(row, [...itemsRef.current, ...local.slice(0, i)]))) {
        return { data: [] as T[], error: DUPLICATE }
      }
      await outbox.enqueue({ kind: 'insert', table, rows })
      setItems(prev => [...local, ...prev].sort(sort))
      return { data: local, error: null }
    },
    [table, userId, normalize, sort, outbox, canWriteDirectly, conflicts]
  )

  const insert = useCallback(
    async (payload: Omit<T, 'id' | 'user_id' | 'created_at'>): Promise<MutationResult<T>> => {
      const { data, error } = await insertMany([payload])
      return { data: data[0] ?? null, error }
    },
    [insertMany]
  )

  const update = useCallback(
    async (id: string, payload: Partial<T>): Promise<MutationResult<T>> => {
      if (canWriteDirectly()) {
        const { data, error } = await supabase
          .from(table)
          .update(payload as Record<string, unknown>)
          .eq('id', id)
          .eq('user_id', userId)
          .select()
          .maybeSingle()
        if (!error) {
          if (!data) return { data: null, error: { message: 'El registro ya no existe.' } }
          const row = normalize(data as T)
          setItems(prev => prev.map(item => (item.id === id ? row : item)).sort(sort))
          return { data: row, error: null }
        }
        if (!isNetworkError(error)) return { data: null, error }
      }

      const current = itemsRef.current.find(item => item.id === id)
      if (!current) return { data: null, error: { message: 'El registro ya no existe.' } }
      const row = normalize({ ...current, ...payload })
      if (conflicts(row, itemsRef.current)) return { data: null, error: DUPLICATE }
      await outbox.enqueue({ kind: 'update', table, id, patch: payload as Record<string, unknown> })
      setItems(prev => prev.map(item => (item.id === id ? row : item)).sort(sort))
      return { data: row, error: null }
    },
    [table, userId, normalize, sort, outbox, canWriteDirectly, conflicts]
  )

  const remove = useCallback(
    async (id: string) => {
      if (canWriteDirectly()) {
        const { error } = await supabase.from(table).delete().eq('id', id).eq('user_id', userId)
        if (!error || !isNetworkError(error)) {
          if (!error) setItems(prev => prev.filter(item => item.id !== id))
          return { error }
        }
      }
      await outbox.enqueue({ kind: 'delete', table, id })
      setItems(prev => prev.filter(item => item.id !== id))
      return { error: null }
    },
    [table, userId, outbox, canWriteDirectly]
  )

  return { items, setItems, loading, loadError, reload, insert, insertMany, update, remove }
}
