import { useState, type FormEvent } from 'react'
import { MIN_PASSWORD_LENGTH, translateAuthError } from '../lib/authErrors'
import { supabase } from '../lib/supabase'
import { Field, PasswordInput } from './ui'

/** Nueva contraseña + confirmación, con aviso si no coinciden. */
function NewPasswordFields({
  password,
  confirm,
  onPassword,
  onConfirm,
  disabled
}: {
  password: string
  confirm: string
  onPassword: (v: string) => void
  onConfirm: (v: string) => void
  disabled?: boolean
}) {
  const mismatch = confirm.length > 0 && password !== confirm
  return (
    <>
      <Field label="Nueva contraseña">
        <PasswordInput
          value={password}
          onChange={e => onPassword(e.target.value)}
          minLength={MIN_PASSWORD_LENGTH}
          autoComplete="new-password"
          aria-describedby="new-password-hint"
          disabled={disabled}
          required
        />
      </Field>
      <p id="new-password-hint" className="field-hint">
        Al menos {MIN_PASSWORD_LENGTH} caracteres.
      </p>
      <Field label="Confirmar nueva contraseña">
        <PasswordInput
          value={confirm}
          onChange={e => onConfirm(e.target.value)}
          autoComplete="new-password"
          aria-invalid={mismatch || undefined}
          aria-describedby={mismatch ? 'new-password-mismatch' : undefined}
          disabled={disabled}
          required
        />
      </Field>
      {mismatch && (
        <p id="new-password-mismatch" className="field-hint field-hint-error">
          Las contraseñas no coinciden.
        </p>
      )}
    </>
  )
}

const validateNew = (password: string, confirm: string) => {
  if (password.length < MIN_PASSWORD_LENGTH)
    return `La contraseña debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres.`
  if (password !== confirm) return 'Las contraseñas no coinciden.'
  return ''
}

/**
 * Pantalla que aparece al abrir el enlace de "¿Olvidaste tu contraseña?".
 * Supabase ya inició la sesión con el enlace; aquí se elige la contraseña
 * nueva antes de entrar a la app.
 */
export function PasswordRecoveryScreen({
  email,
  onDone
}: {
  email: string
  onDone: () => void
}) {
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [saved, setSaved] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    const invalid = validateNew(password, confirm)
    if (invalid) return setError(invalid)

    setSaving(true)
    setError('')
    const { error } = await supabase.auth.updateUser({ password })
    setSaving(false)
    if (error) return setError(translateAuthError(error.message))
    setSaved(true)
  }

  const cancel = async () => {
    // Sin contraseña nueva no se queda dentro con la sesión del enlace.
    await supabase.auth.signOut()
    onDone()
  }

  return (
    <main className="recovery-page">
      <div className="auth-card recovery-card">
        <div className="brand recovery-brand" aria-hidden="true">
          <div className="brand-icon">FC</div>
          <span>FinanControl</span>
        </div>

        {saved ? (
          <>
            <div className="form-heading">
              <h2>Contraseña actualizada</h2>
              <p>Desde ahora entra con tu contraseña nueva.</p>
            </div>
            <div className="success-message" role="status">
              Tu contraseña se cambió correctamente.
            </div>
            <button type="button" className="primary-button" onClick={onDone}>
              Ir a mi cuenta
            </button>
          </>
        ) : (
          <>
            <div className="form-heading">
              <h2>Crea una contraseña nueva</h2>
              <p>
                Para la cuenta <strong>{email}</strong>.
              </p>
            </div>

            <form onSubmit={handleSubmit}>
              <NewPasswordFields
                password={password}
                confirm={confirm}
                onPassword={setPassword}
                onConfirm={setConfirm}
                disabled={saving}
              />

              {error && (
                <div className="error-message" role="alert">
                  {error}
                </div>
              )}

              <button className="primary-button" disabled={saving}>
                {saving ? 'Guardando...' : 'Guardar contraseña'}
              </button>
            </form>

            <button type="button" className="auth-support-link" onClick={cancel}>
              Cancelar y volver a iniciar sesión
            </button>
          </>
        )}
      </div>
    </main>
  )
}

/** Cambio de contraseña desde Configuración → Seguridad. Pide la actual. */
export function ChangePasswordForm({
  email,
  onChanged
}: {
  email: string
  onChanged: () => void
}) {
  const [current, setCurrent] = useState('')
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!current) return setError('Escribe tu contraseña actual.')
    const invalid = validateNew(password, confirm)
    if (invalid) return setError(invalid)

    setSaving(true)
    setError('')

    // Comprueba la contraseña actual: quien encuentre la sesión abierta en
    // otro equipo no puede cambiarla sin saberla.
    const check = await supabase.auth.signInWithPassword({ email, password: current })
    if (check.error) {
      setSaving(false)
      const m = check.error.message.toLowerCase()
      return setError(
        m.includes('invalid login credentials')
          ? 'La contraseña actual no es correcta.'
          : translateAuthError(check.error.message)
      )
    }

    const { error } = await supabase.auth.updateUser({ password })
    setSaving(false)
    if (error) return setError(translateAuthError(error.message))

    setCurrent('')
    setPassword('')
    setConfirm('')
    onChanged()
  }

  return (
    <form onSubmit={handleSubmit} className="password-change-form">
      <Field label="Contraseña actual">
        <PasswordInput
          value={current}
          onChange={e => setCurrent(e.target.value)}
          autoComplete="current-password"
          disabled={saving}
          required
        />
      </Field>

      <NewPasswordFields
        password={password}
        confirm={confirm}
        onPassword={setPassword}
        onConfirm={setConfirm}
        disabled={saving}
      />

      {error && (
        <div className="error-message" role="alert">
          {error}
        </div>
      )}

      <button className="primary-button" disabled={saving}>
        {saving ? 'Guardando...' : 'Cambiar contraseña'}
      </button>
    </form>
  )
}
