import type { User } from '@supabase/supabase-js'

/*
 * Números de teléfono en formato E.164 (+18095551234), que es el que exige
 * Supabase Auth para enviar SMS. La app está pensada para República
 * Dominicana: un número local de 10 dígitos (809/829/849…) se completa con +1.
 */

/** Convierte lo que escribe el usuario a E.164, o null si no es un número válido. */
export const normalizePhone = (input: string): string | null => {
  const raw = input.trim()
  if (!raw || /[^\d\s()+.-]/.test(raw)) return null

  let digits = raw.replace(/\D/g, '')
  const international = raw.startsWith('+') || raw.startsWith('00')
  if (raw.startsWith('00')) digits = digits.slice(2)

  if (!international) {
    if (digits.length === 10) digits = '1' + digits
    else if (!(digits.length === 11 && digits.startsWith('1'))) return null
  }

  // E.164: hasta 15 dígitos y el código de país nunca empieza por 0.
  if (digits.length < 8 || digits.length > 15 || digits.startsWith('0')) return null
  return '+' + digits
}

/** +18095551234 → +1 (809) 555-1234. Otros países se muestran tal cual. */
export const formatPhone = (phone: string): string => {
  const e164 = phone.startsWith('+') ? phone : '+' + phone
  const nanp = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164)
  return nanp ? `+1 (${nanp[1]}) ${nanp[2]}-${nanp[3]}` : e164
}

/** Si lo escrito para iniciar sesión es un correo (las cuentas antiguas usan correo). */
export const isEmailIdentifier = (input: string) => input.includes('@')

/** Dato de contacto visible de la cuenta: el correo o, si no tiene, el teléfono. */
export const contactOf = (user: Pick<User, 'email' | 'phone'>): string =>
  user.email || (user.phone ? formatPhone(user.phone) : '')

/** Las cuentas sin correo se gestionan por SMS (confirmación y contraseña). */
export const usesSms = (user: Pick<User, 'email' | 'phone'>) => !user.email && !!user.phone
