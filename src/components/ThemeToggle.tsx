import { flushSync } from 'react-dom'
import type { MouseEvent } from 'react'
import type { ThemeMode } from '../types'

type ViewTransitionDocument = Document & {
  startViewTransition?: (update: () => void) => { ready: Promise<void> }
}

/**
 * Interruptor de tema: el sol gira y se convierte en luna, aparecen
 * estrellas, y el tema nuevo se extiende en círculo desde el botón
 * (View Transitions; sin soporte o con movimiento reducido, cambia al
 * instante).
 */
export function ThemeToggle({
  theme,
  onToggle,
  className = ''
}: {
  theme: ThemeMode
  onToggle: () => void
  className?: string
}) {
  const isDark = theme === 'dark'

  const handleClick = (event: MouseEvent<HTMLButtonElement>) => {
    const doc = document as ViewTransitionDocument
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (!doc.startViewTransition || reduceMotion) {
      onToggle()
      return
    }

    const knob = event.currentTarget.querySelector('.theme-toggle-knob') ?? event.currentTarget
    const rect = knob.getBoundingClientRect()
    const x = rect.left + rect.width / 2
    const y = rect.top + rect.height / 2
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    )
    const next: ThemeMode = isDark ? 'light' : 'dark'

    const transition = doc.startViewTransition(() => {
      // El efecto de React aplica el tema después; aquí se aplica ya para
      // que la captura "nueva" de la transición tenga los colores nuevos.
      document.documentElement.setAttribute('data-theme', next)
      flushSync(onToggle)
    })

    transition.ready.then(() => {
      document.documentElement.animate(
        {
          clipPath: [
            `circle(0px at ${x}px ${y}px)`,
            `circle(${radius}px at ${x}px ${y}px)`
          ]
        },
        {
          duration: 650,
          easing: 'cubic-bezier(0.2, 0.7, 0.2, 1)',
          pseudoElement: '::view-transition-new(root)'
        }
      )
    })
  }

  return (
    <button
      type="button"
      role="switch"
      aria-checked={isDark}
      className={`theme-toggle ${isDark ? 'is-dark' : 'is-light'} ${className}`}
      onClick={handleClick}
    >
      <span className="theme-toggle-text">
        Modo oscuro
        <small aria-hidden="true">{isDark ? 'Activado' : 'Desactivado'}</small>
      </span>
      <span className="theme-toggle-track" aria-hidden="true">
        <span className="theme-toggle-stars">
          <i />
          <i />
          <i />
          <i />
        </span>
        <span className="theme-toggle-knob">
          <svg className="theme-sun" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="12" cy="12" r="4" fill="currentColor" stroke="none" />
            <path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4" />
          </svg>
          <svg className="theme-moon" viewBox="0 0 24 24" fill="currentColor">
            <path d="M20.5 14.2A8.5 8.5 0 0 1 9.8 3.5a8.5 8.5 0 1 0 10.7 10.7Z" />
          </svg>
        </span>
      </span>
    </button>
  )
}
