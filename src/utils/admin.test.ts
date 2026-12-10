import { describe, expect, it } from 'vitest'
import type { AdminUser } from '../lib/admin'
import { filterAdminUsers, formatRelative } from './admin'

const NOW = new Date('2026-12-10T12:00:00Z').getTime()

const user = (partial: Partial<AdminUser>): AdminUser => ({
  id: crypto.randomUUID(),
  email: 'ana@ejemplo.com',
  full_name: 'Ana Pérez',
  created_at: '2026-01-01T00:00:00Z',
  last_sign_in_at: '2026-12-09T00:00:00Z',
  email_confirmed: true,
  is_banned: false,
  is_admin: false,
  transactions_count: 0,
  budgets_count: 0,
  goals_count: 0,
  last_activity_at: null,
  ...partial
})

describe('filterAdminUsers', () => {
  const users = [
    user({ email: 'ana@ejemplo.com', full_name: 'Ana' }),
    user({ email: 'luis@ejemplo.com', full_name: 'Luis', last_sign_in_at: '2026-01-01T00:00:00Z' }),
    user({ email: 'malo@ejemplo.com', full_name: 'Malo', is_banned: true }),
    user({ email: 'jefe@ejemplo.com', full_name: 'Jefe', is_admin: true }),
    user({ email: 'nuevo@ejemplo.com', full_name: null, email_confirmed: false, last_sign_in_at: null })
  ]
  const emails = (list: AdminUser[]) => list.map(u => u.email.split('@')[0])

  it('busca por correo o nombre sin distinguir mayúsculas', () => {
    expect(emails(filterAdminUsers(users, 'LUIS', 'all', NOW))).toEqual(['luis'])
    expect(emails(filterAdminUsers(users, 'jef', 'all', NOW))).toEqual(['jefe'])
  })

  it('filtra por estado', () => {
    expect(emails(filterAdminUsers(users, '', 'active', NOW))).toEqual(['ana', 'jefe'])
    expect(emails(filterAdminUsers(users, '', 'inactive', NOW))).toEqual(['luis', 'nuevo'])
    expect(emails(filterAdminUsers(users, '', 'banned', NOW))).toEqual(['malo'])
    expect(emails(filterAdminUsers(users, '', 'admins', NOW))).toEqual(['jefe'])
    expect(emails(filterAdminUsers(users, '', 'unconfirmed', NOW))).toEqual(['nuevo'])
  })
})

describe('formatRelative', () => {
  it('describe el tiempo transcurrido', () => {
    expect(formatRelative(null, NOW)).toBe('Nunca')
    expect(formatRelative('2026-12-10T08:00:00Z', NOW)).toBe('Hoy')
    expect(formatRelative('2026-12-09T08:00:00Z', NOW)).toBe('Ayer')
    expect(formatRelative('2026-12-01T12:00:00Z', NOW)).toBe('Hace 9 días')
    expect(formatRelative('2026-09-01T12:00:00Z', NOW)).toBe('Hace 3 meses')
    expect(formatRelative('2024-12-01T12:00:00Z', NOW)).toBe('Hace 2 años')
  })
})
