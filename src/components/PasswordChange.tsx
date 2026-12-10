import { useState, type FormEvent } from 'react'
import type { User } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { formatPhone, usesSms } from '../utils/phone'
import { Field } from './ui'

type Props = {
  user: User
  onSuccess: (message: string) => void
  onError: (message: string) => void
}

const translate = (message: string) => {
  const m = message.toLowerCase()
  if (m.includes('token has expired or is invalid') || m.includes('nonce'))
    return 'El código no es válido o ya caducó. Pide uno nuevo.'
  if (m.includes('password should be')) return 'La contraseña debe tener al menos 8 caracteres.'
  if (m.includes('different from the old')) return 'La contraseña nueva debe ser distinta de la actual.'
  if (m.includes('rate limit') || m.includes('only request this after'))
    return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.'
  return message
}

/**
 * Cambio de contraseña con la sesión iniciada. Las cuentas con teléfono lo
 * confirman con un código por SMS (reautenticación de Supabase); las cuentas
 * antiguas con correo siguen recibiendo un enlace.
 */
export function PasswordChange({ user, onSuccess, onError }: Props) {
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [codeSent, setCodeSent] = useState(false)
  const [loading, setLoading] = useState(false)

  if (!usesSms(user)) {
    const sendLink = async () => {
      if (!user.email) return
      const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
        redirectTo: `${window.location.origin}/`
      })
      if (error) onError(translate(error.message))
      else onSuccess('Te enviamos un enlace para restablecer tu contraseña.')
    }
    return (
      <button type="button" className="secondary-button" onClick={sendLink}>
        Enviar enlace de cambio de contraseña
      </button>
    )
  }

  const sendCode = async () => {
    const { error } = await supabase.auth.reauthenticate()
    if (error) return onError(translate(error.message))
    setCodeSent(true)
    onSuccess(`Te enviamos un código por SMS al ${formatPhone(user.phone ?? '')}.`)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    if (!codeSent) {
      await sendCode()
    } else {
      const { error } = await supabase.auth.updateUser({ password, nonce: code.trim() })
      if (error) {
        onError(translate(error.message))
      } else {
        onSuccess('Contraseña actualizada correctamente.')
        setPassword('')
        setCode('')
        setCodeSent(false)
      }
    }
    setLoading(false)
  }

  return (
    <form onSubmit={handleSubmit} className="transaction-form">
      <Field label="Nueva contraseña">
        <input
          type="password"
          value={password}
          onChange={e => setPassword(e.target.value)}
          minLength={8}
          autoComplete="new-password"
          disabled={codeSent || loading}
          required
        />
      </Field>

      {codeSent && (
        <Field label="Código recibido por SMS">
          <input
            value={code}
            onChange={e => setCode(e.target.value.replace(/\D/g, '').slice(0, 6))}
            placeholder="123456"
            inputMode="numeric"
            autoComplete="one-time-code"
            pattern="\d{6}"
            maxLength={6}
            required
          />
        </Field>
      )}

      <button className="primary-button" disabled={loading}>
        {loading ? 'Procesando...' : codeSent ? 'Cambiar contraseña' : 'Enviar código por SMS'}
      </button>
      {codeSent && (
        <button
          type="button"
          className="secondary-button"
          disabled={loading}
          onClick={() => {
            setCode('')
            setCodeSent(false)
          }}
        >
          Cancelar
        </button>
      )}
    </form>
  )
}
