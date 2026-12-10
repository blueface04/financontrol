import {
  cloneElement,
  useEffect,
  useId,
  useRef,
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
