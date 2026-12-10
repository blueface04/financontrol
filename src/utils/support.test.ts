import { describe, expect, it, vi } from 'vitest'

vi.mock('../lib/supabase', () => ({ supabase: {} }))

const { validateTicket, categoryLabel } = await import('../lib/support')

const valid = {
  name: 'Ana',
  email: 'ana@correo.com',
  category: 'account' as const,
  subject: 'No puedo entrar',
  message: 'No me llega el correo de recuperación.'
}

describe('validateTicket', () => {
  it('acepta una solicitud completa', () => {
    expect(validateTicket(valid)).toBeNull()
  })

  it('pide nombre, correo válido, asunto y mensaje suficientes', () => {
    expect(validateTicket({ ...valid, name: '  ' })).toMatch(/nombre/)
    expect(validateTicket({ ...valid, email: 'ana@correo' })).toMatch(/correo/)
    expect(validateTicket({ ...valid, subject: 'ok' })).toMatch(/asunto/)
    expect(validateTicket({ ...valid, message: 'corto' })).toMatch(/mínimo/)
  })
})

describe('categoryLabel', () => {
  it('traduce las categorías y deja pasar las desconocidas', () => {
    expect(categoryLabel('bug')).toBe('Algo no funciona')
    expect(categoryLabel('xyz')).toBe('xyz')
  })
})
