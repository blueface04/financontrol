import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Dial } from './Dial'
import { SupportCenter } from './SupportCenter'
import { BrandLink, Field, PasswordInput } from './ui'

const CURRENT_YEAR = new Date().getFullYear()

const translateAuthError = (message: string) => {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return 'Correo o contraseña incorrectos.'
  if (m.includes('email not confirmed')) return 'Confirma tu correo antes de iniciar sesión.'
  if (m.includes('already registered')) return 'Ya existe una cuenta con ese correo.'
  if (m.includes('password should be')) return 'La contraseña debe tener al menos 8 caracteres.'
  if (m.includes('rate limit')) return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.'
  return message
}

export function AuthPage() {
  const [isRegister, setIsRegister] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [showSupport, setShowSupport] = useState(false)
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  // Solo avisa cuando ya se escribió algo en la confirmación.
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword

  const clearFeedback = () => {
    setError('')
    setMessage('')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    clearFeedback()

    if (isRegister) {
      if (password !== confirmPassword) {
        setError('Las contraseñas no coinciden.')
        setLoading(false)
        return
      }
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: { data: { full_name: fullName.trim() } }
      })
      if (error) setError(translateAuthError(error.message))
      else if (data.session) setMessage('¡Cuenta creada correctamente!')
      else setMessage('Cuenta creada. Revisa tu correo para confirmar el registro.')
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
      if (error) setError(translateAuthError(error.message))
    }

    setLoading(false)
  }

  const recoverPassword = async () => {
    clearFeedback()
    if (!email.trim()) {
      setError('Escribe tu correo electrónico primero.')
      return
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
      redirectTo: `${window.location.origin}/`
    })
    if (error) setError(translateAuthError(error.message))
    else setMessage('Revisa tu correo para recuperar tu contraseña.')
  }

  return (
    <main className="auth-page">
      <section className="auth-left">
        <BrandLink
          onHome={() => {
            setShowSupport(false)
            setIsRegister(false)
            setConfirmPassword('')
            clearFeedback()
          }}
        />

        <div className="hero-content">
          <h1>Tu dinero, medido con precisión.</h1>
          <p>
            Registra ingresos y gastos en pesos, dólares o euros, fija presupuestos por categoría y
            sigue tus metas de ahorro mes a mes.
          </p>
          <ul className="feature-list">
            <li>Ingresos y gastos en DOP, USD y EUR</li>
            <li>Presupuestos que avisan antes de que te pases</li>
            <li>Metas de ahorro y reportes en Excel o PDF</li>
          </ul>
        </div>

        <Dial ratio={0.62} label="Esfera decorativa de FinanControl" className="auth-dial">
          <strong className="dial-brand">FC</strong>
        </Dial>

      </section>

      <section className="auth-right">
        {showSupport ? (
          <div className="auth-card auth-support-card">
            <button type="button" className="auth-back-button" onClick={() => setShowSupport(false)}>
              ← Volver a iniciar sesión
            </button>
            <div className="form-heading">
              <h2>Soporte</h2>
              <p>Respuestas rápidas, o escríbenos y te contestamos por correo.</p>
            </div>
            <SupportCenter />
          </div>
        ) : (
          <div className="auth-card">
            <div className="form-heading">
              <h2>{isRegister ? 'Crear una cuenta' : 'Iniciar sesión'}</h2>
              <p>
                {isRegister
                  ? 'Regístrate para comenzar a organizar tu dinero.'
                  : 'Entra con tu correo y contraseña.'}
              </p>
            </div>

            <form onSubmit={handleSubmit}>
              {isRegister && (
                <Field label="Nombre completo">
                  <input
                    value={fullName}
                    onChange={e => setFullName(e.target.value)}
                    placeholder="Tu nombre"
                    autoComplete="name"
                    required
                  />
                </Field>
              )}

              <Field label="Correo electrónico">
                <input
                  type="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="ejemplo@correo.com"
                  autoComplete="email"
                  required
                />
              </Field>

              <Field label="Contraseña">
                <PasswordInput
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  minLength={isRegister ? 8 : undefined}
                  autoComplete={isRegister ? 'new-password' : 'current-password'}
                  required
                />
              </Field>

              {isRegister && (
                <Field label="Confirmar contraseña">
                  <PasswordInput
                    value={confirmPassword}
                    onChange={e => setConfirmPassword(e.target.value)}
                    autoComplete="new-password"
                    aria-invalid={passwordsMismatch || undefined}
                    aria-describedby={passwordsMismatch ? 'password-mismatch' : undefined}
                    required
                  />
                </Field>
              )}
              {isRegister && passwordsMismatch && (
                <p id="password-mismatch" className="field-hint field-hint-error">
                  Las contraseñas no coinciden.
                </p>
              )}

              {!isRegister && (
                <button type="button" className="forgot-button" onClick={recoverPassword}>
                  ¿Olvidaste tu contraseña?
                </button>
              )}

              {error && (
                <div className="error-message" role="alert">
                  {error}
                </div>
              )}
              {message && (
                <div className="success-message" role="status">
                  {message}
                </div>
              )}

              <button className="primary-button" disabled={loading}>
                {loading ? 'Procesando...' : isRegister ? 'Crear mi cuenta' : 'Iniciar sesión'}
              </button>
            </form>

            <div className="switch-form">
              {isRegister ? '¿Ya tienes una cuenta?' : '¿Todavía no tienes una cuenta?'}
              <button
                type="button"
                onClick={() => {
                  setIsRegister(!isRegister)
                  setConfirmPassword('')
                  clearFeedback()
                }}
              >
                {isRegister ? 'Inicia sesión' : 'Regístrate'}
              </button>
            </div>

            <p className="security-note">Solo tú puedes ver tus movimientos, presupuestos y metas.</p>

            <button
              type="button"
              className="auth-support-link"
              onClick={() => {
                clearFeedback()
                setShowSupport(true)
              }}
            >
              ¿Necesitas ayuda? Ir a soporte
            </button>
          </div>
        )}
      </section>

      {/* Último en el documento: en móvil queda al final de la página; en
          escritorio el CSS lo coloca al pie de la columna izquierda. */}
      <footer className="left-footer">FinanControl © {CURRENT_YEAR}</footer>
    </main>
  )
}
