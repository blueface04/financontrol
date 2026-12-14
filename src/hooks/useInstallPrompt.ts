import { useEffect, useState } from 'react'

/** El evento que Chrome/Edge/Android lanzan cuando la app se puede instalar. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// Se escucha desde que carga el módulo: el evento puede llegar antes de que
// se monte el menú, y si nadie lo guarda se pierde.
let deferred: BeforeInstallPromptEvent | null = null
const listeners = new Set<() => void>()
const notify = () => listeners.forEach(listener => listener())

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    deferred = event as BeforeInstallPromptEvent
    notify()
  })
  window.addEventListener('appinstalled', () => {
    deferred = null
    notify()
  })
}

const isStandalone = () =>
  window.matchMedia('(display-mode: standalone)').matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true

// iPhone y iPad no tienen botón de instalar: se hace a mano desde Compartir.
// (Los iPad recientes se presentan como Mac, por eso se mira la pantalla táctil.)
const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) ||
  (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1)

export type InstallMode = 'prompt' | 'ios' | null

/** Dice si se puede ofrecer instalar la app y cómo. */
export function useInstallPrompt() {
  const [, setTick] = useState(0)

  useEffect(() => {
    const rerender = () => setTick(tick => tick + 1)
    listeners.add(rerender)
    return () => {
      listeners.delete(rerender)
    }
  }, [])

  const mode: InstallMode = isStandalone() ? null : deferred ? 'prompt' : isIOS() ? 'ios' : null

  const install = async () => {
    if (!deferred) return
    const event = deferred
    deferred = null
    await event.prompt()
    await event.userChoice.catch(() => undefined)
    notify()
  }

  return { mode, install }
}
