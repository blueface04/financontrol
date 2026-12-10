import { FETCH_PAGE_SIZE } from '../constants'
import type { Budget, SavingsGoal, Transaction } from '../types'
import { supabase } from './supabase'

export type TableName = 'transactions' | 'budgets' | 'goals'

type OrderBy = { column: string; ascending: boolean }[]

/**
 * Lee todas las filas del usuario en bloques. Supabase devuelve como máximo
 * 1000 filas por consulta, así que sin esto los datos quedarían truncados.
 */
export async function fetchAllRows<T>(
  table: TableName,
  userId: string,
  orderBy: OrderBy
): Promise<{ data: T[]; error: string | null }> {
  const rows: T[] = []

  for (let from = 0; ; from += FETCH_PAGE_SIZE) {
    let query = supabase.from(table).select('*').eq('user_id', userId)
    for (const o of orderBy) query = query.order(o.column, { ascending: o.ascending })
    // El id como desempate mantiene el orden estable entre páginas.
    const { data, error } = await query
      .order('id', { ascending: true })
      .range(from, from + FETCH_PAGE_SIZE - 1)

    if (error) return { data: rows, error: error.message }
    rows.push(...((data ?? []) as T[]))
    if (!data || data.length < FETCH_PAGE_SIZE) break
  }

  return { data: rows, error: null }
}

// Postgres devuelve `numeric` a veces como texto: lo normalizamos a número.
export const normalizeTransaction = (t: Transaction): Transaction => ({
  ...t,
  amount: Number(t.amount),
  category: t.category || 'Otros',
  created_at: t.created_at ?? ''
})
export const normalizeBudget = (b: Budget): Budget => ({
  ...b,
  monthly_limit: Number(b.monthly_limit),
  month: Number(b.month),
  year: Number(b.year)
})
export const normalizeGoal = (g: SavingsGoal): SavingsGoal => ({
  ...g,
  target_amount: Number(g.target_amount),
  current_amount: Number(g.current_amount)
})
