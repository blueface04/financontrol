/** Mensajes de Supabase Auth en español y en palabras de quien usa la app. */
export const translateAuthError = (message: string) => {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return 'Correo o contraseña incorrectos.'
  if (m.includes('email not confirmed')) return 'Confirma tu correo antes de iniciar sesión.'
  if (m.includes('already registered')) return 'Ya existe una cuenta con ese correo.'
  if (m.includes('should be different')) return 'La nueva contraseña debe ser distinta de la actual.'
  if (m.includes('pwned') || m.includes('weak') || m.includes('leaked'))
    return 'Esa contraseña es muy común o apareció en filtraciones. Elige otra.'
  if (m.includes('password should be')) return 'La contraseña debe tener al menos 8 caracteres.'
  if (m.includes('reauthentication') || m.includes('session') || m.includes('jwt'))
    return 'Tu sesión expiró. Vuelve a pedir el enlace para cambiar la contraseña.'
  if (m.includes('rate limit')) return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.'
  return message
}

export const MIN_PASSWORD_LENGTH = 8
