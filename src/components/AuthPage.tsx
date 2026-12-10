import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { formatPhone, isEmailIdentifier, normalizePhone } from '../utils/phone'
import { Dial } from './Dial'
import { Field } from './ui'

const CURRENT_YEAR = new Date().getFullYear()

const translateAuthError = (message: string) => {
  const m = message.toLowerCase()
  if (m.includes('invalid login credentials')) return 'Teléfono, correo o contraseña incorrectos.'
  if (m.includes('email not confirmed')) return 'Confirma tu correo antes de iniciar sesión.'
  if (m.includes('phone not confirmed')) return 'Confirma tu teléfono antes de iniciar sesión.'
  if (m.includes('already registered') || m.includes('already exists'))
    return 'Ya existe una cuenta con ese teléfono.'
  if (m.includes('password should be')) return 'La contraseña debe tener al menos 8 caracteres.'
  if (m.includes('token has expired or is invalid') || m.includes('otp_expired'))
    return 'El código no es válido o ya caducó. Pide uno nuevo.'
  if (m.includes('signups not allowed for otp') || m.includes('user not found'))
    return 'No hay ninguna cuenta con ese teléfono.'
  if (m.includes('phone provider') || m.includes('sending sms') || m.includes('sms send'))
    return 'No se pudo enviar el SMS. Inténtalo de nuevo más tarde.'
  if (m.includes('rate limit') || m.includes('only request this after'))
    return 'Demasiados intentos. Espera unos minutos e inténtalo de nuevo.'
  return message
}

const INVALID_PHONE = 'Escribe un teléfono válido, por ejemplo 809-555-1234 o +34 612 345 678.'

/*
 * login     → teléfono (o correo, para las cuentas antiguas) y contraseña
 * register  → nombre, teléfono y contraseña; Supabase envía un código por SMS
 * verify    → código del SMS que confirma el registro
 * recover   → teléfono y nueva contraseña; se envía un código por SMS
 * recoverCode → código del SMS; al validarlo se guarda la nueva contraseña
 */
type Mode = 'login' | 'register' | 'verify' | 'recover' | 'recoverCode'

const HEADINGS: Record<Mode, { title: string; detail: string }> = {
  login: { title: 'Iniciar sesión', detail: 'Entra con tu teléfono y contraseña.' },
  register: { title: 'Crear una cuenta', detail: 'Regístrate para comenzar a organizar tu dinero.' },
  verify: { title: 'Confirma tu teléfono', detail: '' },
  recover: {
    title: 'Recuperar contraseña',
    detail: 'Te enviaremos un código por SMS para confirmar que el teléfono es tuyo.'
  },
  recoverCode: { title: 'Escribe el código', detail: '' }
}

export function AuthPage() {
  const [mode, setMode] = useState<Mode>('login')
  const [identifier, setIdentifier] = useState('')
  const [phone, setPhone] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [code, setCode] = useState('')
  const [loading, setLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')

  const clearFeedback = () => {
    setError('')
    setMessage('')
  }

  const goTo = (next: Mode) => {
    clearFeedback()
    setCode('')
    if (next === 'login' || next === 'register' || next === 'recover') setPassword('')
    setMode(next)
  }

  /** El número validado del formulario actual, o null tras mostrar el error. */
  const requirePhone = (value: string) => {
    const normalized = normalizePhone(value)
    if (!normalized) setError(INVALID_PHONE)
    return normalized
  }

  const sentTo = (target: string) => `Te enviamos un código por SMS al ${formatPhone(target)}.`

  const register = async () => {
    const target = requirePhone(phone)
    if (!target) return
    const { data, error } = await supabase.auth.signUp({
      phone: target,
      password,
      options: { data: { full_name: fullName.trim() } }
    })
    if (error) return setError(translateAuthError(error.message))
    // Con la confirmación desactivada en Supabase la sesión llega directamente.
    if (data.session) return
    setPhone(target)
    setMode('verify')
    setMessage(sentTo(target))
  }

  const login = async () => {
    const value = identifier.trim()
    if (isEmailIdentifier(value)) {
      const { error } = await supabase.auth.signInWithPassword({ email: value, password })
      if (error) setError(translateAuthError(error.message))
      return
    }

    const target = requirePhone(value)
    if (!target) return
    const { error } = await supabase.auth.signInWithPassword({ phone: target, password })
    if (!error) return
    // Registro sin terminar: se reenvía el código y se pide confirmarlo.
    if (error.message.toLowerCase().includes('phone not confirmed')) {
      setPhone(target)
      setMode('verify')
      const { error: resendError } = await supabase.auth.resend({ type: 'sms', phone: target })
      if (resendError) setError(translateAuthError(resendError.message))
      else setMessage('Tu teléfono aún no está confirmado. ' + sentTo(target))
      return
    }
    setError(translateAuthError(error.message))
  }

  const verifySignup = async () => {
    const { error } = await supabase.auth.verifyOtp({ phone, token: code.trim(), type: 'sms' })
    // Si todo va bien, la sesión nueva lleva al panel.
    if (error) setError(translateAuthError(error.message))
  }

  const sendRecoveryCode = async () => {
    const target = requirePhone(phone)
    if (!target) return
    const { error } = await supabase.auth.signInWithOtp({
      phone: target,
      options: { shouldCreateUser: false }
    })
    if (error) return setError(translateAuthError(error.message))
    setPhone(target)
    setMode('recoverCode')
    setMessage(sentTo(target))
  }

  const verifyRecovery = async () => {
    const { error } = await supabase.auth.verifyOtp({ phone, token: code.trim(), type: 'sms' })
    if (error) return setError(translateAuthError(error.message))
    // El código abre una sesión: se guarda la contraseña nueva antes de entrar.
    const { error: updateError } = await supabase.auth.updateUser({ password })
    if (updateError) setError(translateAuthError(updateError.message))
  }

  const resendCode = async () => {
    clearFeedback()
    setLoading(true)
    const { error } =
      mode === 'verify'
        ? await supabase.auth.resend({ type: 'sms', phone })
        : await supabase.auth.signInWithOtp({ phone, options: { shouldCreateUser: false } })
    setLoading(false)
    if (error) setError(translateAuthError(error.message))
    else setMessage('Código reenviado. ' + sentTo(phone))
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setLoading(true)
    clearFeedback()
    const actions: Record<Mode, () => Promise<void>> = {
      login,
      register,
      verify: verifySignup,
      recover: sendRecoveryCode,
      recoverCode: verifyRecovery
    }
    await actions[mode]()
    setLoading(false)
  }

  const isCodeStep = mode === 'verify' || mode === 'recoverCode'
  const heading = HEADINGS[mode]
  const submitLabel: Record<Mode, string> = {
    login: 'Iniciar sesión',
    register: 'Crear mi cuenta',
    verify: 'Confirmar teléfono',
    recover: 'Enviar código por SMS',
    recoverCode: 'Cambiar contraseña'
  }

  return (
    <main className="auth-page">
      <section className="auth-left">
        <div className="brand">
          <div className="brand-icon">FC</div>
          <span>FinanControl</span>
        </div>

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
        <div className="auth-card">
          <div className="form-heading">
            <h2>{heading.title}</h2>
            <p>{isCodeStep ? `Escribe el código de 6 dígitos que enviamos al ${formatPhone(phone)}.` : heading.detail}</p>
          </div>

          <form onSubmit={handleSubmit}>
            {mode === 'register' && (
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

            {mode === 'login' && (
              <Field label="Teléfono o correo">
                <input
                  value={identifier}
                  onChange={e => setIdentifier(e.target.value)}
                  placeholder="809-555-1234"
                  autoComplete="username"
                  required
                />
              </Field>
            )}

            {(mode === 'register' || mode === 'recover') && (
              <Field label="Teléfono móvil">
                <input
                  type="tel"
                  value={phone}
                  onChange={e => setPhone(e.target.value)}
                  placeholder="809-555-1234"
                  autoComplete="tel"
                  required
                />
              </Field>
            )}

            {(mode === 'login' || mode === 'register' || mode === 'recover') && (
              <Field label={mode === 'recover' ? 'Nueva contraseña' : 'Contraseña'}>
                <input
                  type="password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  minLength={mode === 'login' ? undefined : 8}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  required
                />
              </Field>
            )}

            {isCodeStep && (
              <Field label="Código de verificación">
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

            {mode === 'login' && (
              <button
                type="button"
                className="forgot-button"
                onClick={() => {
                  const typed = identifier.trim()
                  if (typed && !isEmailIdentifier(typed)) setPhone(typed)
                  goTo('recover')
                }}
              >
                ¿Olvidaste tu contraseña?
              </button>
            )}

            {isCodeStep && (
              <button type="button" className="forgot-button" onClick={resendCode} disabled={loading}>
                Reenviar código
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
              {loading ? 'Procesando...' : submitLabel[mode]}
            </button>
          </form>

          <div className="switch-form">
            {mode === 'login' ? (
              <>
                ¿Todavía no tienes una cuenta?
                <button type="button" onClick={() => goTo('register')}>
                  Regístrate
                </button>
              </>
            ) : mode === 'register' ? (
              <>
                ¿Ya tienes una cuenta?
                <button type="button" onClick={() => goTo('login')}>
                  Inicia sesión
                </button>
              </>
            ) : (
              <button type="button" onClick={() => goTo('login')}>
                Volver a iniciar sesión
              </button>
            )}
          </div>

          <p className="security-note">Solo tú puedes ver tus movimientos, presupuestos y metas.</p>
        </div>
      </section>

      {/* Último en el documento: en móvil queda al final de la página; en
          escritorio el CSS lo coloca al pie de la columna izquierda. */}
      <footer className="left-footer">FinanControl © {CURRENT_YEAR}</footer>
    </main>
  )
}
