import { useEffect, useState } from 'react'
import type { Session } from '@supabase/supabase-js'
import { openedFromRecoveryLink, supabase } from '../lib/supabase'

// Se guarda en la pestaña: si recarga antes de elegir la contraseña, se la
// vuelve a pedir.
const RECOVERY_KEY = 'fc-password-recovery'

const readRecovery = () => {
  try {
    return openedFromRecoveryLink || sessionStorage.getItem(RECOVERY_KEY) === '1'
  } catch {
    return openedFromRecoveryLink
  }
}

const storeRecovery = (on: boolean) => {
  try {
    if (on) sessionStorage.setItem(RECOVERY_KEY, '1')
    else sessionStorage.removeItem(RECOVERY_KEY)
  } catch {
    // Almacenamiento bloqueado: basta con el estado en memoria.
  }
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null)
  const [authReady, setAuthReady] = useState(false)
  // true mientras la persona entró con el enlace del correo y aún no eligió
  // su contraseña nueva.
  const [recovering, setRecovering] = useState(readRecovery)

  useEffect(() => {
    if (openedFromRecoveryLink) storeRecovery(true)

    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session)
      setAuthReady(true)
    })

    const { data: listener } = supabase.auth.onAuthStateChange((event, newSession) => {
      setSession(newSession)
      if (event === 'PASSWORD_RECOVERY') {
        storeRecovery(true)
        setRecovering(true)
      }
      if (event === 'SIGNED_OUT') {
        storeRecovery(false)
        setRecovering(false)
      }
    })

    return () => listener.subscription.unsubscribe()
  }, [])

  const finishRecovery = () => {
    storeRecovery(false)
    setRecovering(false)
  }

  return { session, authReady, recovering, finishRecovery }
}
