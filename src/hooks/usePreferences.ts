import { useCallback, useEffect, useState } from 'react'
import { STORAGE_KEYS, isAlertThreshold, isCurrency } from '../constants'
import type { Preferences } from '../types'

const readStoredPreferences = (): Preferences => {
  const currency = localStorage.getItem(STORAGE_KEYS.defaultCurrency)
  const threshold = Number(localStorage.getItem(STORAGE_KEYS.alertThreshold))
  return {
    // El tema noche es el diseño principal; "titanio" (claro) es opcional.
    theme: localStorage.getItem(STORAGE_KEYS.theme) === 'light' ? 'light' : 'dark',
    defaultCurrency: isCurrency(currency) ? currency : 'DOP',
    alertThreshold: isAlertThreshold(threshold) ? threshold : 80
  }
}

/** Preferencias locales (tema, moneda, umbral) guardadas en localStorage. */
export function usePreferences() {
  const [preferences, setPreferences] = useState<Preferences>(readStoredPreferences)

  useEffect(() => {
    document.documentElement.setAttribute('data-theme', preferences.theme)
    localStorage.setItem(STORAGE_KEYS.theme, preferences.theme)
    localStorage.setItem(STORAGE_KEYS.defaultCurrency, preferences.defaultCurrency)
    localStorage.setItem(STORAGE_KEYS.alertThreshold, String(preferences.alertThreshold))
  }, [preferences])

  const updatePreferences = useCallback((updates: Partial<Preferences>) => {
    setPreferences(prev => ({ ...prev, ...updates }))
  }, [])

  return { preferences, updatePreferences }
}
