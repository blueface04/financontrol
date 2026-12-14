// Textos compartidos por los reportes descargables (PDF y Excel).

export type ReportPeriod = { start?: string; end?: string } | 'all'

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MONTHS_LONG = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
]

/** 2026-01-05 → 05/01/2026 */
export const shortDate = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/** 2026-01-05 → 5 ene 2026 */
export const mediumDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

/** 2026-01-05 → 5 de enero de 2026 */
export const longDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} de ${MONTHS_LONG[m - 1]} de ${y}`
}

export const describePeriod = (period: ReportPeriod) => {
  if (period === 'all') return 'Todo el historial'
  const { start, end } = period
  if (start && end) return `${mediumDate(start)} al ${mediumDate(end)}`
  if (start) return `Desde el ${mediumDate(start)}`
  if (end) return `Hasta el ${mediumDate(end)}`
  return 'Todo el historial'
}
