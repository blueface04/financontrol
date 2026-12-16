import { useCallback, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { useFeedback } from '../hooks/useFeedback'
import { useProfile } from '../hooks/useProfile'
import {
  fetchAdminStats,
  fetchAdminUsers,
  fetchAuditLog,
  type AdminStats,
  type AdminUser,
  type AuditEntry
} from '../lib/admin'
import { supabase } from '../lib/supabase'
import { forgetUser, getOutbox } from '../lib/sync'
import { fetchAdminTickets, type AdminSupportTicket } from '../lib/support'
import { AdminSupportPanel } from './AdminSupportPanel'
import type { Preferences } from '../types'
import { AuditPanel, OverviewPanel, UsersPanel } from './AdminPanels'
import { ResponsiveSidebar } from './ResponsiveSidebar'
import { InstallAppButton } from './InstallAppButton'
import { ChangePasswordForm } from './PasswordForms'
import { ProfileForm } from './SettingsSection'
import { ThemeToggle } from './ThemeToggle'
import { BrandLink, Toasts } from './ui'

type AdminView = 'overview' | 'users' | 'support' | 'audit' | 'account'

const VIEWS: { value: AdminView; icon: string; label: string; title: string; description: string }[] = [
  {
    value: 'overview',
    icon: '▦',
    label: 'Resumen',
    title: 'Resumen de la plataforma',
    description: 'Uso general de FinanControl. Solo se muestran cifras agregadas, nunca importes de usuarios.'
  },
  {
    value: 'users',
    icon: '👥',
    label: 'Usuarios',
    title: 'Gestión de usuarios',
    description: 'Busca cuentas, revisa su actividad, suspéndelas o gestiona los administradores.'
  },
  {
    value: 'support',
    icon: '?',
    label: 'Soporte',
    title: 'Solicitudes de soporte',
    description: 'Mensajes enviados desde Soporte. Responde aquí o por correo, y cierra las resueltas.'
  },
  {
    value: 'audit',
    icon: '📋',
    label: 'Registro de actividad',
    title: 'Registro de actividad',
    description: 'Historial de todas las acciones realizadas por administradores.'
  },
  {
    value: 'account',
    icon: '⚙',
    label: 'Mi cuenta',
    title: 'Mi cuenta de administrador',
    description: 'Tu nombre, la apariencia de la consola y la seguridad de tu cuenta.'
  }
]

export function AdminConsole({
  user,
  preferences,
  updatePreferences,
  onOpenClientView
}: {
  user: User
  preferences: Preferences
  updatePreferences: (p: Partial<Preferences>) => void
  /** Pasa a la vista de cliente con las finanzas propias de esta cuenta. */
  onOpenClientView: () => void
}) {
  const feedback = useFeedback()
  const profile = useProfile(user, updatePreferences)
  const [view, setView] = useState<AdminView>('overview')
  const [now] = useState(() => Date.now())

  const [stats, setStats] = useState<AdminStats | null>(null)
  const [users, setUsers] = useState<AdminUser[]>([])
  const [audit, setAudit] = useState<AuditEntry[]>([])
  const [tickets, setTickets] = useState<AdminSupportTicket[]>([])
  const openTickets = tickets.filter(t => t.status === 'open').length
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [reloadToken, setReloadToken] = useState(0)

  useEffect(() => {
    let active = true
    Promise.all([fetchAdminStats(), fetchAdminUsers(), fetchAuditLog(100), fetchAdminTickets()]).then(
      ([statsResult, usersResult, auditResult, ticketsResult]) => {
        if (!active) return
        setStats(statsResult.data)
        setUsers(usersResult.data ?? [])
        setAudit(auditResult.data ?? [])
        setTickets(ticketsResult.data)
        setLoadError(
          statsResult.error || usersResult.error || auditResult.error || ticketsResult.error
        )
        setLoading(false)
      }
    )
    return () => {
      active = false
    }
  }, [reloadToken])

  const refresh = useCallback(() => {
    setLoading(true)
    setReloadToken(n => n + 1)
  }, [])

  const current = VIEWS.find(v => v.value === view) ?? VIEWS[0]

  // Reporte con lo que muestra la consola (solo totales y cuentas, sin montos
  // de nadie). La librería se descarga solo al exportar.
  const [exporting, setExporting] = useState(false)
  const exportReport = async (format: 'excel' | 'pdf') => {
    setExporting(true)
    try {
      const io = await import('../utils/adminReport')
      const data = { stats, users, tickets, audit, generatedBy: userName, now: Date.now() }
      if (format === 'excel') await io.exportAdminExcel(data)
      else io.exportAdminPDF(data)
      feedback.success(format === 'excel' ? 'Reporte de Excel generado.' : 'Reporte PDF generado.')
    } catch {
      feedback.fail('No se pudo generar el reporte.')
    } finally {
      setExporting(false)
    }
  }
  const userName = profile.displayName

  const toggleTheme = async () => {
    const theme = preferences.theme === 'dark' ? 'light' : 'dark'
    updatePreferences({ theme })
    const error = await profile.syncPreferences({ theme })
    if (error) feedback.fail(error)
  }

  const handleLogout = async () => {
    // Cambios de su vista de cliente hechos sin internet y aún sin subir.
    const pending = getOutbox(user.id).pending
    if (
      pending > 0 &&
      !window.confirm(
        `Tienes ${pending === 1 ? 'un cambio' : `${pending} cambios`} de tu vista de cliente sin subir. ` +
          'Si cierras sesión ahora se perderán. ¿Cerrar sesión de todas formas?'
      )
    ) {
      return
    }
    const { error } = await supabase.auth.signOut(navigator.onLine ? undefined : { scope: 'local' })
    if (error) {
      feedback.fail(error.message)
      return
    }
    await forgetUser(user.id)
  }

  const sendPasswordReset = async () => {
    if (!user.email) return
    const { error } = await supabase.auth.resetPasswordForEmail(user.email, {
      redirectTo: `${window.location.origin}/`
    })
    if (error) feedback.fail(error.message)
    else feedback.success('Te enviamos un enlace para restablecer tu contraseña.')
  }

  return (
    <main className="finance-dashboard admin-console">
      <ResponsiveSidebar
        className="admin-sidebar"
        panelLabel="Menú de administración"
        brand={<BrandLink iconClassName="admin-brand-icon" onHome={() => setView('overview')} />}
      >
        <span className="admin-brand-tag">Consola de administración</span>

        <nav className="side-navigation" aria-label="Navegación de administración">
          {VIEWS.map(v => (
            <button
              key={v.value}
              type="button"
              className={`nav-item ${view === v.value ? 'active' : ''}`}
              aria-current={view === v.value ? 'page' : undefined}
              onClick={() => setView(v.value)}
            >
              <span aria-hidden="true">{v.icon}</span>&nbsp; {v.label}
              {v.value === 'users' && users.length > 0 && (
                <span className="admin-nav-count">{users.length}</span>
              )}
              {v.value === 'support' && openTickets > 0 && (
                <span className="admin-nav-count admin-nav-count-alert">
                  {openTickets}
                  <span className="visually-hidden"> abiertas</span>
                </span>
              )}
            </button>
          ))}
        </nav>

        <button type="button" className="view-switch-button" onClick={onOpenClientView}>
          <span aria-hidden="true">◧</span>
          <span>
            <strong>Mi vista de cliente</strong>
            <small>Tus propias finanzas</small>
          </span>
        </button>

        <InstallAppButton />

        <div className="sidebar-bottom">
          <ThemeToggle theme={preferences.theme} onToggle={toggleTheme} />
          <div className="user-info">
            <div className="user-avatar admin-user-avatar" aria-hidden="true">
              {userName.charAt(0).toUpperCase()}
            </div>
            <div>
              <strong>{userName}</strong>
              <small>Administrador</small>
            </div>
          </div>
          <button type="button" className="logout-button" onClick={handleLogout}>
            Cerrar sesión
          </button>
        </div>
      </ResponsiveSidebar>

      <section className="dashboard-content">
        <header className="dashboard-header">
          <div>
            <h1>{current.title}</h1>
            <p>{current.description}</p>
          </div>
          {view !== 'account' && (
            <div className="header-actions">
              <button
                type="button"
                className="primary-button"
                onClick={() => exportReport('excel')}
                disabled={loading || exporting}
              >
                <span aria-hidden="true">📊</span> Exportar a Excel
              </button>
              <button
                type="button"
                className="primary-button"
                onClick={() => exportReport('pdf')}
                disabled={loading || exporting}
              >
                <span aria-hidden="true">📄</span> Exportar a PDF
              </button>
              <button
                type="button"
                className="secondary-button"
                onClick={refresh}
                disabled={loading}
              >
                {loading ? 'Actualizando...' : '↻ Actualizar datos'}
              </button>
            </div>
          )}
        </header>

        <Toasts
          message={feedback.message}
          error={feedback.error}
          onCloseMessage={() => feedback.setMessage('')}
          onCloseError={() => feedback.setError('')}
        />

        {loadError && view !== 'account' && (
          <div className="error-message" role="alert" style={{ marginBottom: '18px' }}>
            No se pudieron cargar los datos: {loadError}{' '}
            <button type="button" className="secondary-button" onClick={refresh}>
              Reintentar
            </button>
          </div>
        )}

        {view === 'account' ? (
          <section className="settings-section">
            <div className="section-heading">
              <div>
                <h2>Perfil</h2>
                <p>Nombre visible en la consola y en el registro de actividad.</p>
              </div>
            </div>
            <ProfileForm
              email={user.email ?? ''}
              initialName={userName}
              loading={profile.loading}
              onSave={async name => {
                const error = await profile.saveName(name)
                if (!error) feedback.success('Perfil actualizado correctamente.')
                return error
              }}
            />

            <div className="section-heading admin-account-block">
              <div>
                <h2>Seguridad</h2>
                <p>
                  Usa una contraseña larga y única: esta cuenta puede suspender usuarios y nombrar
                  administradores.
                </p>
              </div>
            </div>
            <div className="settings-detail">
              <h3 className="settings-subheading">Cambiar contraseña</h3>
              <ChangePasswordForm
                email={user.email ?? ''}
                onChanged={() => feedback.success('Contraseña actualizada correctamente.')}
              />
              <div className="settings-aside">
                <p>¿No recuerdas tu contraseña actual? Te enviamos un enlace a tu correo para crear una nueva.</p>
                <button type="button" className="secondary-button" onClick={sendPasswordReset}>
                  Enviar enlace al correo
                </button>
              </div>
            </div>

            <div className="section-heading admin-account-block">
              <div>
                <h2>Apariencia</h2>
                <p>Tema actual: {preferences.theme === 'dark' ? 'oscuro' : 'claro'}.</p>
              </div>
            </div>
            <div className="settings-detail">
              <ThemeToggle theme={preferences.theme} onToggle={toggleTheme} className="theme-toggle-inline" />
            </div>
          </section>
        ) : loading && !stats ? (
          <p className="empty-state">Cargando datos de administración...</p>
        ) : (
          <section className="settings-section admin-section">
            {view === 'overview' && stats && <OverviewPanel stats={stats} />}
            {view === 'users' && (
              <UsersPanel
                users={users}
                now={now}
                currentUserId={user.id}
                onChanged={refresh}
                onSuccess={feedback.success}
                onError={feedback.fail}
              />
            )}
            {view === 'support' && (
              <AdminSupportPanel
                tickets={tickets}
                onChanged={refresh}
                onSuccess={feedback.success}
                onError={feedback.fail}
              />
            )}
            {view === 'audit' && <AuditPanel entries={audit} />}
          </section>
        )}

        <footer className="dashboard-footer">
          FinanControl · Consola de administración
        </footer>
      </section>
    </main>
  )
}
