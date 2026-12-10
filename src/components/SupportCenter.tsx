import { useCallback, useEffect, useState, type FormEvent } from 'react'
import {
  SUPPORT_CATEGORIES,
  SUPPORT_LIMITS,
  SUPPORT_STATUS_LABELS,
  categoryLabel,
  fetchMyTickets,
  submitTicket,
  validateTicket,
  type SupportCategory,
  type SupportTicket
} from '../lib/support'
import { formatDateTime } from '../utils/admin'
import { Field } from './ui'

const FAQ: { q: string; a: string }[] = [
  {
    q: '¿Cómo recupero mi contraseña?',
    a: 'En la pantalla de inicio de sesión escribe tu correo y pulsa "¿Olvidaste tu contraseña?". Te llegará un enlace para crear una nueva. Si no lo ves, revisa la carpeta de spam.'
  },
  {
    q: '¿Quién puede ver mis movimientos?',
    a: 'Solo tú. El equipo de FinanControl ve cifras generales de uso (cuántas cuentas hay, por ejemplo), nunca tus movimientos, importes, presupuestos ni metas.'
  },
  {
    q: '¿Cómo descargo mis datos en Excel o PDF?',
    a: 'En la sección Reportes elige un período y pulsa Excel o PDF. Para descargar todo tu historial ve a Configuración → Datos.'
  },
  {
    q: '¿Puedo importar movimientos desde una hoja de cálculo?',
    a: 'Sí, en Configuración → Datos. El archivo debe tener las columnas Descripción, Tipo, Categoría, Monto, Moneda y Fecha.'
  },
  {
    q: '¿Qué monedas puedo usar?',
    a: 'Pesos dominicanos (DOP), dólares (USD) y euros (EUR). Cambia la moneda que ves con el selector de la parte superior del panel.'
  },
  {
    q: '¿Cómo elimino mi cuenta?',
    a: 'Envíanos una solicitud con el tema "Mi cuenta o acceso" desde la cuenta que quieres eliminar. Te confirmaremos por esa misma vía cuando la cuenta y sus datos se hayan borrado.'
  }
]

type Account = { name: string; email: string }

function FaqBlock() {
  return (
    <section className="support-block" aria-labelledby="support-faq-title">
      <h3 id="support-faq-title">Preguntas frecuentes</h3>
      <div className="support-faq">
        {FAQ.map(item => (
          <details key={item.q}>
            <summary>{item.q}</summary>
            <p>{item.a}</p>
          </details>
        ))}
      </div>
    </section>
  )
}

/** Versión sin sesión (pantalla de inicio): preguntas y formulario. */
export function SupportCenter() {
  return (
    <div className="support-center">
      <FaqBlock />
      <SupportForm />
    </div>
  )
}

function SupportForm({
  account,
  onSent
}: {
  account?: Account
  onSent?: () => void
}) {
  const [name, setName] = useState(account?.name ?? '')
  const [email, setEmail] = useState(account?.email ?? '')
  const [category, setCategory] = useState<SupportCategory>('account')
  const [subject, setSubject] = useState('')
  const [message, setMessage] = useState('')
  // Campo trampa: invisible para personas, los robots suelen rellenarlo.
  const [website, setWebsite] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [sent, setSent] = useState(false)

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setError('')
    if (website) {
      setSent(true)
      return
    }
    const input = { name, email: account?.email ?? email, category, subject, message }
    const problem = validateTicket(input)
    if (problem) {
      setError(problem)
      return
    }
    setSending(true)
    const failure = await submitTicket(input)
    setSending(false)
    if (failure) {
      setError(failure)
      return
    }
    setSent(true)
    setSubject('')
    setMessage('')
    onSent?.()
  }

  if (sent) {
    return (
      <section className="support-block support-sent" role="status">
        <h3>Solicitud enviada</h3>
        <p>
          {account
            ? 'La respuesta aparecerá en "Mis solicitudes", aquí mismo.'
            : `Te responderemos a ${email.trim()}.`}
        </p>
        <button type="button" className="secondary-button" onClick={() => setSent(false)}>
          Enviar otra solicitud
        </button>
      </section>
    )
  }

  return (
    <section className="support-block" aria-labelledby="support-form-title">
      <h3 id="support-form-title">Escríbenos</h3>
      <p className="support-lead">¿No encuentras tu respuesta? Cuéntanos qué pasa.</p>

      <form className="support-form" onSubmit={handleSubmit} noValidate>
        {!account && (
          <div className="support-two">
            <Field label="Nombre">
              <input
                value={name}
                onChange={e => setName(e.target.value)}
                maxLength={SUPPORT_LIMITS.name}
                autoComplete="name"
                required
              />
            </Field>
            <Field label="Correo para responderte">
              <input
                type="email"
                value={email}
                onChange={e => setEmail(e.target.value)}
                autoComplete="email"
                placeholder="ejemplo@correo.com"
                required
              />
            </Field>
          </div>
        )}

        <Field label="Tema">
          <select value={category} onChange={e => setCategory(e.target.value as SupportCategory)}>
            {SUPPORT_CATEGORIES.map(c => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Asunto">
          <input
            value={subject}
            onChange={e => setSubject(e.target.value)}
            maxLength={SUPPORT_LIMITS.subject}
            placeholder="Resume el problema en una línea"
            required
          />
        </Field>

        <Field
          label={
            <span className="support-label-row">
              Mensaje
              <small aria-hidden="true">
                {message.length}/{SUPPORT_LIMITS.message}
              </small>
            </span>
          }
        >
          <textarea
            value={message}
            onChange={e => setMessage(e.target.value)}
            maxLength={SUPPORT_LIMITS.message}
            rows={5}
            placeholder="Qué intentabas hacer y qué ocurrió"
            required
          />
        </Field>

        <div className="support-trap" aria-hidden="true">
          <label>
            Sitio web
            <input
              tabIndex={-1}
              autoComplete="off"
              value={website}
              onChange={e => setWebsite(e.target.value)}
            />
          </label>
        </div>

        {error && (
          <div className="error-message" role="alert">
            {error}
          </div>
        )}

        <button className="primary-button" disabled={sending}>
          {sending ? 'Enviando...' : 'Enviar solicitud'}
        </button>
      </form>
    </section>
  )
}

/** Versión con sesión: preguntas, formulario y las solicitudes del usuario. */
export function SupportSection({ account }: { account: Account }) {
  const [tickets, setTickets] = useState<SupportTicket[]>([])
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let active = true
    fetchMyTickets().then(result => {
      if (!active) return
      setTickets(result.data)
      setLoadError(result.error)
      setLoading(false)
    })
    return () => {
      active = false
    }
  }, [reloadToken])

  const reload = useCallback(() => setReloadToken(n => n + 1), [])

  return (
    <section className="settings-section support-section">
      <div className="section-heading">
        <div>
          <h2>Soporte</h2>
          <p>Respuestas rápidas, y un canal directo con el equipo de FinanControl.</p>
        </div>
      </div>

      <div className="support-layout">
        <div className="support-main">
          <FaqBlock />
          <SupportForm account={account} onSent={reload} />
        </div>

        <section className="support-block support-history" aria-labelledby="support-history-title">
          <div className="support-history-head">
            <h3 id="support-history-title">Mis solicitudes</h3>
            <button type="button" className="secondary-button" onClick={reload} disabled={loading}>
              ↻ Actualizar
            </button>
          </div>
          {loadError ? (
            <p className="error-message" role="alert">
              No se pudieron cargar tus solicitudes.
            </p>
          ) : loading ? (
            <p className="support-muted">Cargando...</p>
          ) : tickets.length === 0 ? (
            <p className="support-muted">Aún no has enviado ninguna solicitud.</p>
          ) : (
            <ul className="support-ticket-list">
              {tickets.map(t => (
                <li key={t.id} className="support-ticket">
                  <div className="support-ticket-head">
                    <strong>{t.subject}</strong>
                    <span className={`support-status support-status-${t.status}`}>
                      {SUPPORT_STATUS_LABELS[t.status]}
                    </span>
                  </div>
                  <small className="support-muted">
                    {categoryLabel(t.category)} · {formatDateTime(t.created_at)}
                  </small>
                  <p className="support-ticket-message">{t.message}</p>
                  {t.admin_reply && (
                    <div className="support-reply">
                      <small>Respuesta del equipo · {formatDateTime(t.replied_at)}</small>
                      <p>{t.admin_reply}</p>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </section>
  )
}
