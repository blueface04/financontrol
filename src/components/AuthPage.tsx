import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { Field } from './ui'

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
  const [fullName, setFullName] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const clearFeedback = () => {
    setError('')
    setMessage('')
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    clearFeedback()

    if (isRegister) {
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
      redirectTo: window.location.origin
    })
    if (error) setError(translateAuthError(error.message))
    else setMessage('Revisa tu correo para recuperar tu contraseña.')
  }

  return (
    <main className="auth-page">
      <section className="auth-left">
        <div className="brand">
          <div className="brand-icon">FC</div>
          <span>FinanControl</span>
        </div>

        <div className="hero-content">
          <span className="eyebrow">TU DINERO, BAJO CONTROL</span>
          <h1>
            Toma el control de tus finanzas.
            <span> Construye tu futuro.</span>
          </h1>
          <p>
            Organiza tus ingresos, controla tus gastos y conoce el estado de tus finanzas desde un
            solo lugar.
          </p>
          <div className="feature-list">
            <div>✓ Control de ingresos y gastos</div>
            <div>✓ Gestión de múltiples monedas</div>
            <div>✓ Información financiera organizada</div>
          </div>
        </div>

        <div className="left-footer">
          FINANCONTROL © {CURRENT_YEAR} · GESTIÓN FINANCIERA INTELIGENTE
        </div>
      </section>

      <section className="auth-right">
        <div className="auth-card">
          <div className="form-heading">
            <span className="eyebrow">BIENVENIDO</span>
            <h2>{isRegister ? 'Crear una cuenta' : 'Iniciar sesión'}</h2>
            <p>
              {isRegister
                ? 'Regístrate para comenzar a organizar tu dinero.'
                : 'Ingresa tus datos para acceder a tu cuenta.'}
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
              <input
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                minLength={isRegister ? 8 : undefined}
                autoComplete={isRegister ? 'new-password' : 'current-password'}
                required
              />
            </Field>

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
                clearFeedback()
              }}
            >
              {isRegister ? 'Inicia sesión' : 'Regístrate'}
            </button>
          </div>

          <p className="security-note">🔒 Tus datos financieros están protegidos.</p>
        </div>
      </section>
    </main>
  )
}
