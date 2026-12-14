import type { DashboardAnchor, NavSection, ThemeMode } from '../types'
import { ResponsiveSidebar } from './ResponsiveSidebar'
import { InstallAppButton } from './InstallAppButton'
import { ThemeToggle } from './ThemeToggle'
import { BrandLink } from './ui'

const DASHBOARD_LINKS: { anchor: DashboardAnchor; icon: string; label: string }[] = [
  { anchor: 'overview', icon: '▦', label: 'Resumen' },
  { anchor: 'budgets', icon: '◈', label: 'Presupuestos' },
  { anchor: 'goals', icon: '◎', label: 'Metas' },
  { anchor: 'reports', icon: '◔', label: 'Reportes' },
  { anchor: 'transactions', icon: '⇅', label: 'Movimientos' }
]

export function Sidebar({
  activeSection,
  activeAnchor,
  onNavigate,
  onOpenSettings,
  onOpenSupport,
  theme,
  onToggleTheme,
  userName,
  onLogout,
  onOpenAdmin
}: {
  activeSection: NavSection
  activeAnchor: DashboardAnchor
  onNavigate: (anchor: DashboardAnchor) => void
  onOpenSettings: () => void
  onOpenSupport: () => void
  theme: ThemeMode
  onToggleTheme: () => void
  userName: string
  onLogout: () => void
  onOpenAdmin?: () => void
}) {
  return (
    <ResponsiveSidebar
      panelLabel="Menú"
      brand={<BrandLink onHome={() => onNavigate('overview')} />}
    >
      <nav className="side-navigation" aria-label="Navegación principal">
        {DASHBOARD_LINKS.map(link => {
          const isActive = activeSection === 'dashboard' && activeAnchor === link.anchor
          return (
            <button
              key={link.anchor}
              type="button"
              className={`nav-item ${isActive ? 'active' : ''}`}
              aria-current={isActive ? 'page' : undefined}
              onClick={() => onNavigate(link.anchor)}
            >
              <span aria-hidden="true">{link.icon}</span>&nbsp; {link.label}
            </button>
          )
        })}

        <button
          type="button"
          className={`nav-item ${activeSection === 'settings' ? 'active' : ''}`}
          aria-current={activeSection === 'settings' ? 'page' : undefined}
          onClick={onOpenSettings}
        >
          <span aria-hidden="true">⚙</span>&nbsp; Configuración
        </button>

        <button
          type="button"
          className={`nav-item ${activeSection === 'support' ? 'active' : ''}`}
          aria-current={activeSection === 'support' ? 'page' : undefined}
          onClick={onOpenSupport}
        >
          <span aria-hidden="true">?</span>&nbsp; Soporte
        </button>
      </nav>

      {onOpenAdmin && (
        <button type="button" className="view-switch-button" onClick={onOpenAdmin}>
          <span aria-hidden="true">⛨</span>
          <span>
            <strong>Consola de admin</strong>
            <small>Volver a administrar</small>
          </span>
        </button>
      )}

      <InstallAppButton />

      <div className="sidebar-bottom">
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />

        <div className="user-info">
          <div className="user-avatar" aria-hidden="true">
            {userName.charAt(0).toUpperCase()}
          </div>
          <div>
            <strong>{userName}</strong>
            <small>{onOpenAdmin ? 'Vista de cliente' : 'Mi cuenta'}</small>
          </div>
        </div>
        <button type="button" className="logout-button" onClick={onLogout}>
          Cerrar sesión
        </button>
      </div>
    </ResponsiveSidebar>
  )
}
