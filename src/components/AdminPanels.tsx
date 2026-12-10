import { useMemo, useState } from 'react'
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import {
  deleteUser,
  setUserAdmin,
  setUserBanned,
  type AdminStats,
  type AdminUser,
  type AuditEntry
} from '../lib/admin'
import {
  ACTION_LABELS,
  USER_STATUS_FILTERS,
  filterAdminUsers,
  formatDate,
  formatDateTime,
  formatMonthKey,
  formatRelative,
  isRecentlyActive,
  type UserStatusFilter
} from '../utils/admin'
import { CHART_THEME } from '../constants'
import { Field } from './ui'

// ---------- Resumen ----------

export function OverviewPanel({ stats }: { stats: AdminStats }) {
  const chartData = (stats.by_month ?? []).map(m => ({
    month: formatMonthKey(m.month),
    Registros: m.signups,
    Movimientos: m.transactions
  }))
  const currencies = Object.entries(stats.transactions_by_currency ?? {})
  const activePct = stats.total_users > 0 ? (stats.active_users_30d / stats.total_users) * 100 : 0

  const cards: { label: string; value: number | string; hint?: string }[] = [
    { label: 'Usuarios registrados', value: stats.total_users, hint: `+${stats.new_users_30d} en 30 días` },
    {
      label: 'Activos (30 días)',
      value: stats.active_users_30d,
      hint: `${activePct.toFixed(0)}% del total`
    },
    { label: 'Movimientos registrados', value: stats.total_transactions, hint: `+${stats.transactions_30d} en 30 días` },
    { label: 'Presupuestos', value: stats.total_budgets },
    {
      label: 'Metas de ahorro',
      value: stats.total_goals,
      hint: `${stats.completed_goals} completadas`
    },
    { label: 'Administradores', value: stats.admins },
    { label: 'Cuentas suspendidas', value: stats.banned_users },
    { label: 'Correo sin confirmar', value: stats.unconfirmed_users }
  ]

  return (
    <>
      <div className="report-grid admin-kpis">
        {cards.map(card => (
          <div className="report-card" key={card.label}>
            <span>{card.label}</span>
            <h3>{card.value}</h3>
            {card.hint && <small className="admin-hint">{card.hint}</small>}
          </div>
        ))}
      </div>

      <div className="charts-grid">
        <div className="chart-card full-width-chart">
          <h3>Registros y actividad (6 meses)</h3>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" />
                <YAxis allowDecimals={false} width={40} />
                <Tooltip />
                <Legend />
                <Bar dataKey="Registros" fill={CHART_THEME.platinum} radius={[3, 3, 0, 0]} maxBarSize={22} />
                <Bar dataKey="Movimientos" fill={CHART_THEME.accent} radius={[3, 3, 0, 0]} maxBarSize={22} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="chart-card">
          <h3>Movimientos por moneda</h3>
          {currencies.length === 0 ? (
            <div className="empty-chart">Todavía no hay movimientos.</div>
          ) : (
            <ul className="admin-currency-list">
              {currencies.map(([currency, count]) => (
                <li key={currency}>
                  <strong>{currency}</strong>
                  <span>
                    {count} {count === 1 ? 'movimiento' : 'movimientos'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </>
  )
}

// ---------- Usuarios ----------

export function UsersPanel({
  users,
  now,
  currentUserId,
  onChanged,
  onSuccess,
  onError
}: {
  users: AdminUser[]
  now: number
  currentUserId: string
  onChanged: () => void
  onSuccess: (text: string) => void
  onError: (text: string) => void
}) {
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<UserStatusFilter>('all')
  const filtered = useMemo(
    () => filterAdminUsers(users, search, status, now),
    [users, search, status, now]
  )

  return (
    <>
      <div className="transaction-filters admin-user-filters">
        <Field label="Buscar usuario" className="filter-group">
          <input
            type="search"
            placeholder="Nombre o correo..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </Field>
        <Field label="Estado" className="filter-group">
          <select value={status} onChange={e => setStatus(e.target.value as UserStatusFilter)}>
            {USER_STATUS_FILTERS.map(f => (
              <option key={f.value} value={f.value}>
                {f.label}
              </option>
            ))}
          </select>
        </Field>
        <span className="movement-count">
          {filtered.length} de {users.length}
        </span>
      </div>

      {filtered.length === 0 ? (
        <p className="empty-state">No hay usuarios que coincidan con la búsqueda.</p>
      ) : (
        <div className="admin-table-wrapper">
          <table className="admin-table">
            <thead>
              <tr>
                <th scope="col">Usuario</th>
                <th scope="col">Alta</th>
                <th scope="col">Último acceso</th>
                <th scope="col">Uso</th>
                <th scope="col">Estado</th>
                <th scope="col">
                  <span className="visually-hidden">Acciones</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {filtered.map(u => (
                <UserRow
                  key={u.id}
                  user={u}
                  now={now}
                  isSelf={u.id === currentUserId}
                  onChanged={onChanged}
                  onSuccess={onSuccess}
                  onError={onError}
                />
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}

type PendingAction = 'ban' | 'unban' | 'grant' | 'revoke' | 'delete'

const ACTION_COPY: Record<PendingAction, { question: string; confirm: string; done: string }> = {
  ban: {
    question: 'Se cerrarán sus sesiones y no podrá volver a entrar. Sus datos se conservan.',
    confirm: 'Sí, suspender',
    done: 'Cuenta suspendida'
  },
  unban: {
    question: 'Podrá volver a iniciar sesión con normalidad.',
    confirm: 'Sí, reactivar',
    done: 'Cuenta reactivada'
  },
  grant: {
    question:
      'Su cuenta pasará a ser de administrador: dejará de ver su panel financiero y entrará a esta consola.',
    confirm: 'Sí, hacer administrador',
    done: 'Rol de administrador concedido'
  },
  revoke: {
    question: 'Su cuenta volverá a ser de cliente: verá su panel financiero y no esta consola.',
    confirm: 'Sí, quitar rol',
    done: 'Rol de administrador retirado'
  },
  delete: {
    question:
      'Se borrarán para siempre la cuenta, sus movimientos, presupuestos, metas y solicitudes de soporte. No se puede deshacer.',
    confirm: 'Eliminar definitivamente',
    done: 'Cuenta eliminada'
  }
}

function UserRow({
  user,
  now,
  isSelf,
  onChanged,
  onSuccess,
  onError
}: {
  user: AdminUser
  now: number
  isSelf: boolean
  onChanged: () => void
  onSuccess: (text: string) => void
  onError: (text: string) => void
}) {
  const [pending, setPending] = useState<PendingAction | null>(null)
  const [busy, setBusy] = useState(false)
  const [confirmEmail, setConfirmEmail] = useState('')
  const emailMatches = confirmEmail.trim().toLowerCase() === user.email.toLowerCase()

  const run = async () => {
    if (!pending) return
    if (pending === 'delete' && !emailMatches) return
    setBusy(true)
    const { error } =
      pending === 'delete'
        ? await deleteUser(user.id, confirmEmail)
        : pending === 'ban' || pending === 'unban'
          ? await setUserBanned(user.id, pending === 'ban')
          : await setUserAdmin(user.id, pending === 'grant')
    setBusy(false)
    if (error) {
      onError(error)
      return
    }
    onSuccess(`${ACTION_COPY[pending].done}: ${user.email}`)
    setPending(null)
    onChanged()
  }

  const active = isRecentlyActive(user, now)

  return (
    <tr className={user.is_banned ? 'admin-row-banned' : undefined}>
      <td>
        <div className="admin-user-cell">
          <div className="user-avatar admin-avatar" aria-hidden="true">
            {(user.full_name || user.email).charAt(0).toUpperCase()}
          </div>
          <div>
            <strong>
              {user.full_name || 'Sin nombre'}
              {isSelf && <span className="admin-you"> (tú)</span>}
            </strong>
            <small>{user.email}</small>
          </div>
        </div>
      </td>
      <td data-label="Alta" title={formatDateTime(user.created_at)}>
        {formatDate(user.created_at)}
      </td>
      <td data-label="Último acceso" title={formatDateTime(user.last_sign_in_at)}>
        {formatRelative(user.last_sign_in_at, now)}
      </td>
      <td data-label="Uso">
        <small className="admin-usage">
          {user.transactions_count} mov. · {user.budgets_count} pres. · {user.goals_count} metas
        </small>
      </td>
      <td data-label="Estado">
        <div className="admin-badges">
          {user.is_admin && <span className="admin-badge admin-badge-admin">Admin</span>}
          {user.is_banned ? (
            <span className="admin-badge admin-badge-banned">Suspendida</span>
          ) : active ? (
            <span className="admin-badge admin-badge-active">Activa</span>
          ) : (
            <span className="admin-badge admin-badge-idle">Inactiva</span>
          )}
          {!user.email_confirmed && (
            <span className="admin-badge admin-badge-idle">Sin confirmar</span>
          )}
        </div>
      </td>
      <td className="admin-actions-cell">
        {isSelf ? (
          <small className="admin-hint">Tu cuenta</small>
        ) : pending ? (
          <div className="admin-confirm">
            <small>{ACTION_COPY[pending].question}</small>
            {pending === 'delete' && (
              <Field label="Escribe su correo para confirmar">
                <input
                  type="email"
                  value={confirmEmail}
                  onChange={e => setConfirmEmail(e.target.value)}
                  placeholder={user.email}
                  autoComplete="off"
                />
              </Field>
            )}
            <div className="header-actions">
              <button
                type="button"
                className={
                  pending === 'ban' || pending === 'revoke' || pending === 'delete'
                    ? 'delete-button'
                    : 'primary-button admin-small-button'
                }
                onClick={run}
                disabled={busy || (pending === 'delete' && !emailMatches)}
              >
                {busy ? 'Aplicando...' : ACTION_COPY[pending].confirm}
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setPending(null)}
                disabled={busy}
              >
                Cancelar
              </button>
            </div>
          </div>
        ) : (
          <div className="header-actions">
            {user.is_banned ? (
              <button type="button" className="secondary-button" onClick={() => setPending('unban')}>
                Reactivar
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="secondary-button"
                  onClick={() => setPending(user.is_admin ? 'revoke' : 'grant')}
                >
                  {user.is_admin ? 'Quitar admin' : 'Hacer admin'}
                </button>
                {!user.is_admin && (
                  <button type="button" className="delete-button" onClick={() => setPending('ban')}>
                    Suspender
                  </button>
                )}
              </>
            )}
            {!user.is_admin && (
              <button
                type="button"
                className="delete-button"
                onClick={() => {
                  setConfirmEmail('')
                  setPending('delete')
                }}
              >
                Eliminar
              </button>
            )}
          </div>
        )}
      </td>
    </tr>
  )
}

// ---------- Registro de actividad ----------

export function AuditPanel({ entries }: { entries: AuditEntry[] }) {
  if (entries.length === 0) {
    return (
      <div className="empty-state">
        <span aria-hidden="true">📋</span>
        <h3>Sin actividad todavía</h3>
        <p>Aquí quedará registrada cada acción de un administrador sobre una cuenta.</p>
      </div>
    )
  }

  return (
    <ul className="admin-audit-list">
      {entries.map(entry => (
        <li key={entry.id}>
          <time dateTime={entry.created_at}>{formatDateTime(entry.created_at)}</time>
          <span>
            <strong>{entry.admin_email ?? 'Administrador eliminado'}</strong>{' '}
            {ACTION_LABELS[entry.action] ?? entry.action}{' '}
            <strong>{entry.target_email ?? 'usuario eliminado'}</strong>
          </span>
        </li>
      ))}
    </ul>
  )
}
