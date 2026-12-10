import type { Currency } from '../types'

/** Fecha local de hoy en formato YYYY-MM-DD. */
export const getTodayISO = (now: Date = new Date()) => toISODate(now)

export const toISODate = (d: Date) => {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

/** Año y mes (1-12) de una fecha YYYY-MM-DD. */
export const getYearMonth = (isoDate: string) => {
  const [year, month] = isoDate.split('-').map(Number)
  return { year, month }
}

/**
 * Los montos se suman en centavos enteros para evitar errores de coma flotante
 * (0.1 + 0.2 !== 0.3).
 */
export const toCents = (value: number | string) => Math.round(Number(value) * 100)
export const fromCents = (cents: number) => cents / 100

export const sumAmounts = (values: Array<number | string>) =>
  fromCents(values.reduce<number>((total, v) => total + toCents(v), 0))

export const roundMoney = (value: number) => fromCents(toCents(value))

export const formatCurrencyValue = (value: number, currency: Currency) =>
  new Intl.NumberFormat('es-DO', { style: 'currency', currency }).format(value)
