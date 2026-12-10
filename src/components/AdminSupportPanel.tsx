import { useMemo, useState } from 'react'
import {
  SUPPORT_LIMITS,
  SUPPORT_STATUS_LABELS,
  categoryLabel,
  updateAdminTicket,
  type AdminSupportTicket,
  type SupportStatus
} from '../lib/support'
import { formatDateTime } from '../utils/admin'
import { Field } from './ui'

type StatusFilter = SupportStatus | 'all'

const FILTERS: { value: StatusFilter; label: string }[] = [
  { value: 'open', label: 'Abiertas' },
  { value: 'answered', label: 'Respondidas' },
  { value: 'closed', label: 'Cerradas' },
  { value: 'all', label: 'Todas' }
]

export function AdminSupportPanel({
  tickets,
  onChanged,
  onSuccess,
  onError
}: {
  tickets: AdminSupportTicket[]
  onChanged: () => void
  onSuccess: (text: string) => void
  onError: (text: string) => void
}) {
  const [filter, setFilter] = useState<StatusFilter>('open')
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase()
    return tickets.filter(
      t =>
        (filter === 'all' || t.status === filter) &&
        (!term ||
          t.email.toLowerCase().includes(term) ||
          t.name.toLowerCase().includes(term) ||
          t.subject.toLowerCase().includes(term))
    )
  }, [tickets, filter, search])

  const counts = useMemo(() => {
    const c: Record<StatusFilter, number> = { open: 0, answered: 0, closed: 0, all: tickets.length }
    for (const t of tickets) c[t.status]++
    return c
  }, [tickets])

  return (
    <>
      <div className="transaction-filters admin-user-filters">
        <Field label="Buscar" className="filter-group">
          <input
            type="search"
            placeholder="Nombre, correo o asunto..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </Field>
        <Field label="Estado" className="filter-group">
          <select value={filter} onChange={e => setFilter(e.target.value as StatusFilter)}>
            {FILTERS.map(f => (
              <option key={f.value} value={f.value}>
                {f.label} ({counts[f.value]})
              </option>
            ))}
          </select>
        </Field>
        <span className="movement-count">
          {filtered.length} de {tickets.length}
        </span>
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <h3>{filter === 'open' ? 'No hay solicitudes pendientes' : 'No hay solicitudes aquí'}</h3>
          <p>Las solicitudes que envíen los usuarios desde Soporte aparecerán en esta lista.</p>
        </div>
      ) : (
        <ul className="support-ticket-list admin-ticket-list">
          {filtered.map(t => (
            <AdminTicket
              key={t.id}
              ticket={t}
              onChanged={onChanged}
              onSuccess={onSuccess}
              onError={onError}
            />
          ))}
        </ul>
      )}
    </>
  )
}

function AdminTicket({
  ticket,
  onChanged,
  onSuccess,
  onError
}: {
  ticket: AdminSupportTicket
  onChanged: () => void
  onSuccess: (text: string) => void
  onError: (text: string) => void
}) {
  const [reply, setReply] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async (status: SupportStatus, text: string, done: string) => {
    setBusy(true)
    const error = await updateAdminTicket(ticket.id, text, status)
    setBusy(false)
    if (error) {
      onError(error)
      return
    }
    setReply('')
    onSuccess(done)
    onChanged()
  }

  const mailto = `mailto:${ticket.email}?subject=${encodeURIComponent(`Re: ${ticket.subject}`)}`

  return (
    <li className="support-ticket admin-ticket">
      <div className="support-ticket-head">
        <strong>{ticket.subject}</strong>
        <span className={`support-status support-status-${ticket.status}`}>
          {SUPPORT_STATUS_LABELS[ticket.status]}
        </span>
      </div>
      <small className="support-muted">
        {ticket.name} · <a href={mailto}>{ticket.email}</a> ·{' '}
        {ticket.user_id ? 'Con cuenta' : 'Sin sesión'} · {categoryLabel(ticket.category)} ·{' '}
        {formatDateTime(ticket.created_at)}
      </small>
      <p className="support-ticket-message">{ticket.message}</p>

      {ticket.admin_reply && (
        <div className="support-reply">
          <small>
            Respuesta de {ticket.replied_by_email ?? 'un administrador'} ·{' '}
            {formatDateTime(ticket.replied_at)}
          </small>
          <p>{ticket.admin_reply}</p>
        </div>
      )}

      {!ticket.user_id && ticket.status === 'open' && (
        <p className="support-muted admin-ticket-note">
          Esta persona no tenía sesión iniciada: no verá la respuesta en la app. Contéstale también
          por correo.
        </p>
      )}

      {ticket.status !== 'closed' && (
        <Field label={ticket.admin_reply ? 'Nueva respuesta' : 'Respuesta'}>
          <textarea
            value={reply}
            onChange={e => setReply(e.target.value)}
            maxLength={SUPPORT_LIMITS.message}
            rows={3}
            placeholder={
              ticket.user_id ? 'El usuario la verá en Soporte → Mis solicitudes' : 'Nota interna de la respuesta'
            }
          />
        </Field>
      )}

      <div className="header-actions">
        {ticket.status !== 'closed' && (
          <button
            type="button"
            className="primary-button admin-small-button"
            disabled={busy || !reply.trim()}
            onClick={() => save('answered', reply, 'Respuesta guardada.')}
          >
            Responder
          </button>
        )}
        {ticket.status === 'closed' ? (
          <button
            type="button"
            className="secondary-button"
            disabled={busy}
            onClick={() => save('open', '', 'Solicitud reabierta.')}
          >
            Reabrir
          </button>
        ) : (
          <button
            type="button"
            className="secondary-button"
            disabled={busy}
            onClick={() => save('closed', reply, 'Solicitud cerrada.')}
          >
            {reply.trim() ? 'Responder y cerrar' : 'Cerrar'}
          </button>
        )}
        <a className="secondary-button" href={mailto}>
          Escribir por correo
        </a>
      </div>
    </li>
  )
}
