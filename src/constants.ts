import type { Currency } from './types'

export const CURRENCIES: { value: Currency; label: string }[] = [
  { value: 'DOP', label: 'Peso dominicano (DOP)' },
  { value: 'USD', label: 'Dólar estadounidense (USD)' },
  { value: 'EUR', label: 'Euro (EUR)' }
]

export const TRANSACTION_CATEGORIES = [
  'Otros',
  'Salario',
  'Alimentación',
  'Transporte',
  'Vivienda',
  'Salud',
  'Educación',
  'Entretenimiento',
  'Servicios',
  'Ahorro'
] as const

export const BUDGET_CATEGORIES = [
  'Alimentación',
  'Transporte',
  'Vivienda',
  'Salud',
  'Educación',
  'Entretenimiento',
  'Servicios',
  'Otros'
] as const

export const MONTHS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre'
] as const

/** Paleta "Cronógrafo": legible sobre el tema noche y el tema titanio. */
export const CHART_THEME = {
  income: '#3FB68B',
  expense: '#E0656B',
  accent: '#C9A35F',
  platinum: '#7FA6E8'
}

export const CHART_COLORS = ['#C9A35F', '#3FB68B', '#7FA6E8', '#E0656B', '#A58FD6', '#3AA6B9']

export const ALERT_THRESHOLDS = [70, 75, 80, 85, 90] as const

export const STORAGE_KEYS = {
  defaultCurrency: 'financontrol_default_currency',
  alertThreshold: 'financontrol_alert_threshold',
  theme: 'financontrol_theme'
}

export const PAGE_SIZE = 15

/** Tamaño de página que usamos al leer de Supabase (su límite por defecto es 1000 filas). */
export const FETCH_PAGE_SIZE = 1000

export const isCurrency = (value: unknown): value is Currency =>
  value === 'DOP' || value === 'USD' || value === 'EUR'

export const isAlertThreshold = (value: unknown): value is number =>
  typeof value === 'number' && (ALERT_THRESHOLDS as readonly number[]).includes(value)
