import type { AdminUser } from '../lib/admin'

export type UserStatusFilter = 'all' | 'active' | 'inactive' | 'banned' | 'admins' | 'unconfirmed'

export const USER_STATUS_FILTERS: { value: UserStatusFilter; label: string }[] = [
  { value: 'all', label: 'Todos' },
  { value: 'active', label: 'Activos (30 días)' },
  { value: 'inactive', label: 'Inactivos (+30 días)' },
  { value: 'banned', label: 'Suspendidos' },
  { value: 'admins', label: 'Administradores' },
  { value: 'unconfirmed', label: 'Sin confirmar correo' }
]

export const ACTION_LABELS: Record<string, string> = {
  suspend_user: 'Suspendió la cuenta de',
  reactivate_user: 'Reactivó la cuenta de',
  grant_admin: 'Dio rol de administrador a',
  revoke_admin: 'Quitó el rol de administrador a',
  delete_user: 'Eliminó la cuenta y todos los datos de',
  reply_ticket:'Respondió la solicitud de soporte de',
  update_ticket: 'Cambió el estado de la solicitud de soporte de'
}

const DAY_MS = 24 * 60 * 60 * 1000

export const isRecentlyActive = (user: AdminUser, now: number, days = 30) =>
  !!user.last_sign_in_at && now - new Date(user.last_sign_in_at).getTime() <= days * DAY_MS

export const filterAdminUsers = (
  users: AdminUser[],
  search: string,
  status: UserStatusFilter,
  now: number
) => {
  const term = search.trim().toLowerCase()
  return users.filter(u => {
    const matchesSearch =
      !term || u.email.toLowerCase().includes(term) || (u.full_name ?? '').toLowerCase().includes(term)
    if (!matchesSearch) return false

    switch (status) {
      case 'active':
        return !u.is_banned && isRecentlyActive(u, now)
      case 'inactive':
        return !u.is_banned && !isRecentlyActive(u, now)
      case 'banned':
        return u.is_banned
      case 'admins':
        return u.is_admin
      case 'unconfirmed':
        return !u.email_confirmed
      default:
        return true
    }
  })
}

export const formatDateTime = (iso: string | null) =>
  iso
    ? new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso))
    : '—'

export const formatDate = (iso: string | null) =>
  iso ? new Intl.DateTimeFormat('es-DO', { dateStyle: 'medium' }).format(new Date(iso)) : '—'

/** "hoy", "ayer", "hace 5 días", "hace 3 meses"… */
export const formatRelative = (iso: string | null, now: number) => {
  if (!iso) return 'Nunca'
  const days = Math.floor((now - new Date(iso).getTime()) / DAY_MS)
  if (days <= 0) return 'Hoy'
  if (days === 1) return 'Ayer'
  if (days < 30) return `Hace ${days} días`
  const months = Math.floor(days / 30)
  if (months < 12) return months === 1 ? 'Hace 1 mes' : `Hace ${months} meses`
  const years = Math.floor(months / 12)
  return years === 1 ? 'Hace 1 año' : `Hace ${years} años`
}

/** "2026-12" → "dic 2026" */
export const formatMonthKey = (key: string) => {
  const [year, month] = key.split('-').map(Number)
  return new Date(year, month - 1, 1, 12).toLocaleDateString('es-DO', {
    month: 'short',
    year: 'numeric'
  })
}
