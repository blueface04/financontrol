import { useCallback, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { isAlertThreshold, isCurrency } from '../constants'
import { supabase } from '../lib/supabase'
import { isNetworkError } from '../lib/sync'
import type { ActionResult, Preferences } from '../types'

// El nombre se recuerda en el dispositivo para mostrarlo también sin internet.
const nameKey = (userId: string) => `fc-name:${userId}`

const fallbackNameOf = (user: User) => {
  try {
    const saved = localStorage.getItem(nameKey(user.id))
    if (saved) return saved
  } catch {
    // Sin almacenamiento: se usa el nombre de la sesión.
  }
  return user.user_metadata?.full_name || user.email || 'Usuario'
}

const rememberName = (userId: string, name: string) => {
  try {
    localStorage.setItem(nameKey(userId), name)
  } catch {
    // Sin almacenamiento: no pasa nada, se vuelve a leer del servidor.
  }
}

/**
 * Perfil del usuario en la tabla `profiles`. Al cargarlo aplica las preferencias
 * guardadas en el servidor sobre las locales.
 */
export function useProfile(user: User, applyPreferences: (p: Partial<Preferences>) => void) {
  const [displayName, setDisplayName] = useState(() => fallbackNameOf(user))
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    let active = true
    supabase
      .from('profiles')
      .select('*')
      .eq('id', user.id)
      .maybeSingle()
      .then(({ data, error }) => {
        if (!active) return
        setLoading(false)
        if (error) {
          // Sin internet se queda el nombre guardado, sin avisar de un error.
          if (!isNetworkError(error)) setLoadError('No se pudo cargar el perfil: ' + error.message)
          return
        }
        if (data?.full_name) {
          setDisplayName(data.full_name)
          rememberName(user.id, data.full_name)
        }

        const fromServer: Partial<Preferences> = {}
        if (isCurrency(data?.default_currency)) fromServer.defaultCurrency = data.default_currency
        if (isAlertThreshold(data?.alert_threshold)) fromServer.alertThreshold = data.alert_threshold
        if (data?.theme === 'dark' || data?.theme === 'light') fromServer.theme = data.theme
        if (Object.keys(fromServer).length > 0) applyPreferences(fromServer)
      })
    return () => {
      active = false
    }
  }, [user.id, applyPreferences])

  const syncPreferences = useCallback(
    async (updates: Partial<Preferences>): Promise<ActionResult> => {
      const row: Record<string, unknown> = { id: user.id, full_name: displayName }
      if (updates.defaultCurrency) row.default_currency = updates.defaultCurrency
      if (updates.alertThreshold) row.alert_threshold = updates.alertThreshold
      if (updates.theme) row.theme = updates.theme
      const { error } = await supabase.from('profiles').upsert(row, { onConflict: 'id' })
      return error ? 'No se pudo guardar la preferencia en tu cuenta: ' + error.message : null
    },
    [user.id, displayName]
  )

  const saveName = useCallback(
    async (name: string): Promise<ActionResult> => {
      setLoading(true)
      const { error } = await supabase
        .from('profiles')
        .upsert({ id: user.id, full_name: name }, { onConflict: 'id' })
      if (error) {
        setLoading(false)
        return 'No se pudo actualizar el perfil: ' + error.message
      }
      const { error: authError } = await supabase.auth.updateUser({ data: { full_name: name } })
      setDisplayName(name)
      rememberName(user.id, name)
      setLoading(false)
      return authError ? 'Perfil guardado, pero no se pudo actualizar tu sesión: ' + authError.message : null
    },
    [user.id]
  )

  return { displayName, loading, loadError, saveName, syncPreferences }
}
