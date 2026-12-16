import { useEffect, useState } from 'react'
import { fetchIsAdmin } from '../lib/admin'

export type AccountRole = 'loading' | 'admin' | 'client'

// La última respuesta del servidor, para abrir la vista correcta sin internet.
const roleKey = (userId: string) => `fc-role:${userId}`

const readCachedRole = (userId: string) => {
  try {
    return localStorage.getItem(roleKey(userId)) === 'admin'
  } catch {
    return false
  }
}

/**
 * Tipo de cuenta del usuario con sesión. Decide qué aplicación se muestra:
 * la consola de administración o el panel financiero de cliente.
 * Si la comprobación falla, se usa la última respuesta guardada o, si no hay,
 * se trata como cliente: nunca se concede la vista de administrador por error
 * (y el servidor lo vuelve a comprobar en cada acción).
 */
export function useAccountRole(userId: string | null): AccountRole {
  const [resolved, setResolved] = useState<{ userId: string; isAdmin: boolean } | null>(null)

  useEffect(() => {
    if (!userId) return
    let active = true
    fetchIsAdmin().then(isAdmin => {
      if (!active) return
      if (isAdmin !== null) {
        try {
          localStorage.setItem(roleKey(userId), isAdmin ? 'admin' : 'client')
        } catch {
          // Sin almacenamiento: solo se pierde el recuerdo para la próxima vez.
        }
      }
      setResolved({ userId, isAdmin: isAdmin ?? readCachedRole(userId) })
    })
    return () => {
      active = false
    }
  }, [userId])

  if (!userId || resolved?.userId !== userId) return 'loading'
  return resolved.isAdmin ? 'admin' : 'client'
}
