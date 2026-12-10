import {
  cloneElement,
  useEffect,
  useId,
  useRef,
  useState,
  type InputHTMLAttributes,
  type ReactElement,
  type ReactNode
} from 'react'
import { CURRENCIES } from '../constants'
import type { Currency } from '../types'

/** Etiqueta + control, enlazados con htmlFor/id para lectores de pantalla. */
export function Field({
  label,
  children,
  className = 'form-group'
}: {
  label: ReactNode
  children: ReactElement<{ id?: string }>
  className?: string
}) {
  const id = useId()
  return (
    <div className={className}>
      <label htmlFor={id}>{label}</label>
      {cloneElement(children, { id })}
    </div>
  )
}

/**
 * Logo de FinanControl que lleva a la vista principal. Es un enlace real a
 * "/" (Ctrl+clic abre otra pestaña); el clic normal navega dentro de la app.
 */
export function BrandLink({
  onHome,
  iconClassName = ''
}: {
  onHome: () => void
  iconClassName?: string
}) {
  return (
    <a
      href="/"
      className="brand brand-link"
      aria-label="FinanControl, ir a la página principal"
      onClick={e => {
        if (e.ctrlKey || e.metaKey || e.shiftKey || e.button !== 0) return
        e.preventDefault()
        onHome()
        window.scrollTo({ top: 0, behavior: 'smooth' })
      }}
    >
      <div className={`brand-icon ${iconClassName}`.trim()} aria-hidden="true">
        FC
      </div>
      <span aria-hidden="true">FinanControl</span>
    </a>
  )
}

/** Campo de contraseña con botón para mostrar u ocultar lo escrito. */
export function PasswordInput(props: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'>) {
  const [visible, setVisible] = useState(false)
  return (
    <div className="password-input">
      <input {...props} type={visible ? 'text' : 'password'} />
      <button
        type="button"
        className="password-toggle"
        onClick={() => setVisible(v => !v)}
        aria-label={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
        aria-pressed={visible}
        aria-controls={props.id}
        title={visible ? 'Ocultar contraseña' : 'Mostrar contraseña'}
      >
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" />
          <circle cx="12" cy="12" r="3" />
          {visible && <path d="M4 4l16 16" />}
        </svg>
      </button>
    </div>
  )
}

export function CurrencySelect({
  value,
  onChange,
  long = false,
  id,
  ariaLabel
}: {
  value: Currency
  onChange: (c: Currency) => void
  long?: boolean
  id?: string
  ariaLabel?: string
}) {
  return (
    <select
      id={id}
      aria-label={ariaLabel}
      value={value}
      onChange={e => onChange(e.target.value as Currency)}
    >
      {CURRENCIES.map(c => (
        <option key={c.value} value={c.value}>
          {long ? c.label : c.value}
        </option>
      ))}
    </select>
  )
}

const FOCUSABLE = 'input:not([disabled]), select:not([disabled]), textarea:not([disabled])'

/** Diálogo modal: cierra con Escape o clic fuera, enfoca el primer campo y devuelve el foco al cerrar. */
export function Modal({
  title,
  description,
  onClose,
  children
}: {
  title: string
  description?: string
  onClose: () => void
  children: ReactNode
}) {
  const titleId = useId()
  const cardRef = useRef<HTMLElement | null>(null)

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null
    cardRef.current?.querySelector<HTMLElement>(FOCUSABLE)?.focus()
    return () => previouslyFocused?.focus()
  }, [])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="modal-backdrop"
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <section
        ref={cardRef}
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
      >
        <div className="section-heading">
          <div>
            <h2 id={titleId}>{title}</h2>
            {description && <p>{description}</p>}
          </div>
          <button type="button" className="close-button" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>
        {children}
      </section>
    </div>
  )
}

export function Toasts({
  message,
  error,
  onCloseMessage,
  onCloseError
}: {
  message: string
  error: string
  onCloseMessage: () => void
  onCloseError: () => void
}) {
  if (!message && !error) return null
  return (
    <div className="toast-container" role="status" aria-live="polite">
      {error && (
        <div className="toast-item error-message" role="alert">
          <span>{error}</span>
          <button type="button" onClick={onCloseError} aria-label="Cerrar aviso">
            ✕
          </button>
        </div>
      )}
      {message && (
        <div className="toast-item success-message">
          <span>{message}</span>
          <button type="button" onClick={onCloseMessage} aria-label="Cerrar aviso">
            ✕
          </button>
        </div>
      )}
    </div>
  )
}

/** Botones "Sí, eliminar / Cancelar" para confirmar un borrado. */
export function ConfirmDelete({
  onConfirm,
  onCancel,
  busy,
  confirmLabel = 'Sí, eliminar'
}: {
  onConfirm: () => void
  onCancel: () => void
  busy?: boolean
  confirmLabel?: string
}) {
  return (
    <div className="header-actions">
      <button type="button" className="delete-button" onClick={onConfirm} disabled={busy}>
        {busy ? 'Eliminando...' : confirmLabel}
      </button>
      <button type="button" className="secondary-button" onClick={onCancel} disabled={busy}>
        Cancelar
      </button>
    </div>
  )
}
