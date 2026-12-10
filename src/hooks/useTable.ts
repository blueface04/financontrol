import { useCallback, useEffect, useState } from 'react'
import { fetchAllRows, type TableName } from '../lib/db'
import { supabase } from '../lib/supabase'

type Row = { id: string; user_id: string }

type Options<T> = {
  table: TableName
  userId: string
  orderBy: { column: string; ascending: boolean }[]
  normalize: (row: T) => T
  /** Orden local tras insertar/editar, para que la lista quede como al cargarla. */
  sort: (a: T, b: T) => number
}

export type MutationResult<T> = { data: T | null; error: { message: string; code?: string } | null }

/**
 * Estado y operaciones CRUD de una tabla de Supabase limitada al usuario actual.
 * Todas las consultas filtran por user_id además de depender de RLS.
 */
export function useTable<T extends Row>({ table, userId, orderBy, normalize, sort }: Options<T>) {
  const [items, setItems] = useState<T[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  // orderBy es una constante del llamador; la serializamos para la dependencia.
  const orderKey = JSON.stringify(orderBy)

  useEffect(() => {
    let active = true
    fetchAllRows<T>(table, userId, JSON.parse(orderKey)).then(({ data, error }) => {
      if (!active) return
      setItems(data.map(normalize))
      setLoadError(error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [table, userId, orderKey, normalize, reloadToken])

  const reload = useCallback(() => {
    setLoading(true)
    setReloadToken(n => n + 1)
  }, [])

  const insertMany = useCallback(
    async (payloads: Omit<T, 'id' | 'user_id' | 'created_at'>[]) => {
      const { data, error } = await supabase
        .from(table)
        .insert(payloads.map(p => ({ ...p, user_id: userId })))
        .select()
      const rows = ((data ?? []) as T[]).map(normalize)
      if (!error) setItems(prev => [...rows, ...prev].sort(sort))
      return { data: rows, error }
    },
    [table, userId, normalize, sort]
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
      const { data, error } = await supabase
        .from(table)
        .update(payload as Record<string, unknown>)
        .eq('id', id)
        .eq('user_id', userId)
        .select()
        .maybeSingle()
      if (error) return { data: null, error }
      if (!data) return { data: null, error: { message: 'El registro ya no existe.' } }
      const row = normalize(data as T)
      setItems(prev => prev.map(item => (item.id === id ? row : item)).sort(sort))
      return { data: row, error: null }
    },
    [table, userId, normalize, sort]
  )

  const remove = useCallback(
    async (id: string) => {
      const { error } = await supabase.from(table).delete().eq('id', id).eq('user_id', userId)
      if (!error) setItems(prev => prev.filter(item => item.id !== id))
      return { error }
    },
    [table, userId]
  )

  return { items, setItems, loading, loadError, reload, insert, insertMany, update, remove }
}
