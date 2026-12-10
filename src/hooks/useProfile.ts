import { useCallback, useEffect, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { isAlertThreshold, isCurrency } from '../constants'
import { supabase } from '../lib/supabase'
import type { ActionResult, Preferences } from '../types'
import { contactOf } from '../utils/phone'

const fallbackNameOf = (user: User) => user.user_metadata?.full_name || contactOf(user) || 'Usuario'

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
          setLoadError('No se pudo cargar el perfil: ' + error.message)
          return
        }
        if (data?.full_name) setDisplayName(data.full_name)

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
      setLoading(false)
      return authError ? 'Perfil guardado, pero no se pudo actualizar tu sesión: ' + authError.message : null
    },
    [user.id]
  )

  return { displayName, loading, loadError, saveName, syncPreferences }
}
