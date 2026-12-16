import { supabase } from './supabase'

/*
 * Acceso a las funciones de administración de la base de datos.
 * La seguridad real está en el servidor: cada función comprueba que quien
 * llama es administrador (ver supabase/migrations/*_admin_panel.sql).
 */

export type AdminStats = {
  total_users: number
  new_users_30d: number
  active_users_30d: number
  unconfirmed_users: number
  banned_users: number
  admins: number
  total_transactions: number
  transactions_30d: number
  total_budgets: number
  total_goals: number
  completed_goals: number
  transactions_by_currency: Record<string, number>
  by_month: { month: string; signups: number; transactions: number }[]
}

export type AdminUser = {
  id: string
  email: string
  full_name: string | null
  created_at: string
  last_sign_in_at: string | null
  email_confirmed: boolean
  is_banned: boolean
  is_admin: boolean
  transactions_count: number
  budgets_count: number
  goals_count: number
  last_activity_at: string | null
}

export type AuditEntry = {
  id: number
  created_at: string
  admin_email: string | null
  action: 'suspend_user' | 'reactivate_user' | 'grant_admin' | 'revoke_admin' | string
  target_email: string | null
  details: Record<string, unknown>
}

type Result<T> = { data: T | null; error: string | null }

async function call<T>(fn: string, args?: Record<string, unknown>): Promise<Result<T>> {
  const { data, error } = await supabase.rpc(fn, args)
  return { data: (data as T) ?? null, error: error?.message ?? null }
}

/** true/false según el servidor; null si no se pudo preguntar (p. ej. sin internet). */
export const fetchIsAdmin = async (): Promise<boolean | null> => {
  const { data, error } = await call<boolean>('is_admin')
  return error ? null : data === true
}

export const fetchAdminStats = () => call<AdminStats>('admin_get_stats')

export const fetchAdminUsers = async (): Promise<Result<AdminUser[]>> => {
  const result = await call<AdminUser[]>('admin_list_users')
  return {
    ...result,
    data: result.data?.map(u => ({
      ...u,
      transactions_count: Number(u.transactions_count),
      budgets_count: Number(u.budgets_count),
      goals_count: Number(u.goals_count)
    })) ?? null
  }
}

export const fetchAuditLog = (maxRows = 100) =>
  call<AuditEntry[]>('admin_list_audit', { max_rows: maxRows })

export const setUserBanned = (target: string, banned: boolean) =>
  call<null>('admin_set_user_banned', { target, banned })

/** Borra la cuenta y, en cascada, todos sus datos. Irreversible. */
export const deleteUser = (target: string, confirmEmail: string) =>
  call<null>('admin_delete_user', { target, confirm_email: confirmEmail })

export const setUserAdmin =(target: string, makeAdmin: boolean) =>
  call<null>('admin_set_admin', { target, make_admin: makeAdmin })
