import { useEffect, useState } from 'react'
import { fetchIsAdmin } from '../lib/admin'

export type AccountRole = 'loading' | 'admin' | 'client'

/**
 * Tipo de cuenta del usuario con sesión. Decide qué aplicación se muestra:
 * la consola de administración o el panel financiero de cliente.
 * Si la comprobación falla, se trata como cliente: nunca se concede la
 * vista de administrador por error (y el servidor lo vuelve a comprobar).
 */
export function useAccountRole(userId: string | null): AccountRole {
  const [resolved, setResolved] = useState<{ userId: string; isAdmin: boolean } | null>(null)

  useEffect(() => {
    if (!userId) return
    let active = true
    fetchIsAdmin().then(isAdmin => {
      if (active) setResolved({ userId, isAdmin })
    })
    return () => {
      active = false
    }
  }, [userId])

  if (!userId || resolved?.userId !== userId) return 'loading'
  return resolved.isAdmin ? 'admin' : 'client'
}
