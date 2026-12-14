import { useState } from 'react'
import { createPortal } from 'react-dom'
import { useInstallPrompt } from '../hooks/useInstallPrompt'
import { Modal } from './ui'

/**
 * Botón del menú para instalar FinanControl en el teléfono o la computadora.
 * No aparece si la app ya está instalada o si el navegador no lo permite.
 */
export function InstallAppButton() {
  const { mode, install } = useInstallPrompt()
  const [showSteps, setShowSteps] = useState(false)

  if (!mode) return null

  return (
    <>
      <button
        type="button"
        className="view-switch-button install-app-button"
        onClick={() => (mode === 'prompt' ? void install() : setShowSteps(true))}
      >
        <span aria-hidden="true">⤓</span>
        <span>
          <strong>Instalar app</strong>
          <small>Úsala como una app</small>
        </span>
      </button>

      {showSteps &&
        createPortal(
        <Modal
          title="Instalar FinanControl"
          description="En iPhone y iPad se instala desde Safari, en tres pasos."
          onClose={() => setShowSteps(false)}
        >
          <ol className="install-steps">
            <li>
              Toca el botón <strong>Compartir</strong> <span aria-hidden="true">(□↑)</span> de Safari. Si
              no lo ves, ábrelo primero desde el menú <strong>⋯</strong> o <strong>≡</strong> de la barra.
            </li>
            <li>
              Elige <strong>Agregar a pantalla de inicio</strong>.
            </li>
            <li>
              Toca <strong>Agregar</strong>. FinanControl aparecerá con su ícono, como cualquier app.
            </li>
          </ol>
          <button type="button" className="primary-button" onClick={() => setShowSteps(false)}>
            Entendido
          </button>
        </Modal>,
          // Fuera del menú: en el móvil el menú es un panel que recortaría la
          // ventana. Se queda dentro de la consola de admin para conservar sus colores.
          document.querySelector('.admin-console') ?? document.body
        )}
    </>
  )
}
