import type { DashboardAnchor, NavSection, ThemeMode } from '../types'
import { ResponsiveSidebar } from './ResponsiveSidebar'
import { ThemeToggle } from './ThemeToggle'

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
  onLogout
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
}) {
  return (
    <ResponsiveSidebar
      panelLabel="Menú"
      brand={
        <div className="brand">
          <div className="brand-icon">FC</div>
          <span>FinanControl</span>
        </div>
      }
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

      <div className="sidebar-bottom">
        <ThemeToggle theme={theme} onToggle={onToggleTheme} />

        <div className="user-info">
          <div className="user-avatar" aria-hidden="true">
            {userName.charAt(0).toUpperCase()}
          </div>
          <div>
            <strong>{userName}</strong>
            <small>Mi cuenta</small>
          </div>
        </div>
        <button type="button" className="logout-button" onClick={onLogout}>
          Cerrar sesión
        </button>
      </div>
    </ResponsiveSidebar>
  )
}
