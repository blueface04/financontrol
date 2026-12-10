import { describe, expect, it } from 'vitest'
import { contactOf, formatPhone, isEmailIdentifier, normalizePhone, usesSms } from './phone'

describe('normalizePhone', () => {
  it('completa los números locales de 10 dígitos con +1', () => {
    expect(normalizePhone('809-555-1234')).toBe('+18095551234')
    expect(normalizePhone('(829) 555 1234')).toBe('+18295551234')
    expect(normalizePhone('849.555.1234')).toBe('+18495551234')
  })

  it('acepta el 1 inicial sin +', () => {
    expect(normalizePhone('1 809 555 1234')).toBe('+18095551234')
  })

  it('respeta los números internacionales con + o 00', () => {
    expect(normalizePhone('+34 612 34 56 78')).toBe('+34612345678')
    expect(normalizePhone('0034612345678')).toBe('+34612345678')
  })

  it('rechaza lo que no es un número', () => {
    expect(normalizePhone('')).toBeNull()
    expect(normalizePhone('555-1234')).toBeNull()
    expect(normalizePhone('ana@correo.com')).toBeNull()
    expect(normalizePhone('+0123456789')).toBeNull()
    expect(normalizePhone('+1234567890123456')).toBeNull()
  })
})

describe('formatPhone', () => {
  it('da formato a los números de +1, con o sin +', () => {
    expect(formatPhone('+18095551234')).toBe('+1 (809) 555-1234')
    expect(formatPhone('18095551234')).toBe('+1 (809) 555-1234')
  })

  it('deja los demás países como están', () => {
    expect(formatPhone('34612345678')).toBe('+34612345678')
  })
})

describe('cuenta', () => {
  it('distingue correo de teléfono al iniciar sesión', () => {
    expect(isEmailIdentifier('ana@correo.com')).toBe(true)
    expect(isEmailIdentifier('8095551234')).toBe(false)
  })

  it('usa el correo como contacto y, si no hay, el teléfono', () => {
    expect(contactOf({ email: 'ana@correo.com', phone: '18095551234' })).toBe('ana@correo.com')
    expect(contactOf({ email: '', phone: '18095551234' })).toBe('+1 (809) 555-1234')
    expect(contactOf({ email: undefined, phone: undefined })).toBe('')
  })

  it('gestiona por SMS solo las cuentas sin correo', () => {
    expect(usesSms({ email: '', phone: '18095551234' })).toBe(true)
    expect(usesSms({ email: 'ana@correo.com', phone: '18095551234' })).toBe(false)
  })
})
