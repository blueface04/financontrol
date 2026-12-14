import { useCallback, useEffect, useId, useRef, useState } from 'react'
import type { MouseEvent, ReactNode } from 'react'
import { useMediaQuery } from '../hooks/useMediaQuery'

/** Debe coincidir con el punto de corte de App.css. */
const COMPACT_QUERY = '(max-width: 900px)'

/**
 * Barra lateral en escritorio. En tablet y móvil queda solo la marca arriba
 * y un botón que abre las opciones en un panel lateral (con fondo, Escape,
 * foco atrapado y sin desplazar la página mientras está abierto).
 */
export function ResponsiveSidebar({
  className = '',
  brand,
  panelLabel,
  children
}: {
  className?: string
  brand: ReactNode
  panelLabel: string
  children: ReactNode
}) {
  const compact = useMediaQuery(COMPACT_QUERY)
  const [open, setOpen] = useState(false)
  const menuRef = useRef<HTMLButtonElement>(null)
  const panelRef = useRef<HTMLDivElement>(null)
  const panelId = useId()
  const isOpen = compact && open

  const close = useCallback(() => {
    setOpen(false)
    menuRef.current?.focus()
  }, [])

  useEffect(() => {
    if (!isOpen) return
    const panel = panelRef.current
    const previousOverflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panel?.querySelector<HTMLElement>('.sidebar-close')?.focus()

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        close()
        return
      }
      if (event.key !== 'Tab' || !panel) return
      const focusable = panel.querySelectorAll<HTMLElement>('button:not([disabled]), a[href], input, select')
      if (focusable.length === 0) return
      const first = focusable[0]
      const last = focusable[focusable.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first.focus()
      }
    }

    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.body.style.overflow = previousOverflow
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [isOpen, close])

  // Elegir una sección, instalar la app o cerrar sesión cierra el panel; el tema no.
  const handlePanelClick = (event: MouseEvent<HTMLDivElement>) => {
    if (compact && (event.target as HTMLElement).closest('.nav-item, .install-app-button, .logout-button')) {
      setOpen(false)
    }
  }

  return (
    <aside className={`sidebar ${className} ${isOpen ? 'is-open' : ''}`}>
      <div className="sidebar-top">
        {brand}
        <button
          ref={menuRef}
          type="button"
          className="menu-button"
          aria-expanded={isOpen}
          aria-controls={panelId}
          aria-label="Abrir menú"
          onClick={() => setOpen(true)}
        >
          <span className="menu-icon" aria-hidden="true">
            <i />
            <i />
            <i />
          </span>
        </button>
      </div>

      <div className="sidebar-backdrop" aria-hidden="true" onClick={close} />

      <div
        id={panelId}
        ref={panelRef}
        className="sidebar-panel"
        role={compact ? 'dialog' : undefined}
        aria-modal={isOpen ? true : undefined}
        aria-label={compact ? panelLabel : undefined}
        inert={compact && !open}
        onClick={handlePanelClick}
      >
        {compact && (
          <div className="sidebar-panel-head">
            <span>{panelLabel}</span>
            <button type="button" className="sidebar-close" aria-label="Cerrar menú" onClick={close}>
              ✕
            </button>
          </div>
        )}
        {children}
      </div>
    </aside>
  )
}
