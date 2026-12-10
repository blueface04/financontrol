import type {
  Budget,
  BudgetAlertLevel,
  Currency,
  SortOption,
  Transaction,
  TransactionType
} from '../types'
import { getYearMonth, sumAmounts, toISODate } from './money'

// ---------- Totales ----------

export const sumByType = (list: Transaction[]) => {
  const income = sumAmounts(list.filter(t => t.type === 'income').map(t => t.amount))
  const expense = sumAmounts(list.filter(t => t.type === 'expense').map(t => t.amount))
  return { income, expense, balance: sumAmounts([income, -expense]) }
}

// ---------- Comparativa mensual ----------

export type Variation = { pct: number; isNew: boolean } | null

export const calcVariation = (current: number, previous: number): Variation => {
  if (previous === 0) {
    if (current === 0) return null
    return { pct: 100, isNew: true }
  }
  return { pct: ((current - previous) / Math.abs(previous)) * 100, isNew: false }
}

const inMonth = (t: Transaction, year: number, month: number) => {
  const ym = getYearMonth(t.transaction_date)
  return ym.year === year && ym.month === month
}

/** Totales del mes en curso y su variación frente al mes anterior. */
export const getMonthlyComparison = (transactions: Transaction[], todayISO: string) => {
  const { year, month } = getYearMonth(todayISO)
  const prevYear = month === 1 ? year - 1 : year
  const prevMonth = month === 1 ? 12 : month - 1

  const current = sumByType(transactions.filter(t => inMonth(t, year, month)))
  const previous = sumByType(transactions.filter(t => inMonth(t, prevYear, prevMonth)))

  return {
    current,
    income: calcVariation(current.income, previous.income),
    expense: calcVariation(current.expense, previous.expense),
    balance: calcVariation(current.balance, previous.balance)
  }
}

// ---------- Series para gráficos ----------

/** Primer día (YYYY-MM-DD) del mes que está `monthsBack` meses antes de hoy. */
export const getMonthStart = (todayISO: string, monthsBack: number) => {
  const { year, month } = getYearMonth(todayISO)
  return toISODate(new Date(year, month - 1 - monthsBack, 1, 12))
}

/**
 * Ingresos, gastos y balance acumulado de los últimos `count` meses.
 * El balance acumulado parte del saldo real anterior a la ventana, no de 0.
 */
export const buildMonthlySeries = (transactions: Transaction[], todayISO: string, count = 6) => {
  const windowStart = getMonthStart(todayISO, count - 1)
  let runningBalance = sumByType(transactions.filter(t => t.transaction_date < windowStart)).balance

  const series = []
  for (let i = count - 1; i >= 0; i--) {
    const start = getMonthStart(todayISO, i)
    const { year, month } = getYearMonth(start)
    const totals = sumByType(transactions.filter(t => inMonth(t, year, month)))
    runningBalance = sumAmounts([runningBalance, totals.balance])

    series.push({
      month: new Date(year, month - 1, 1, 12).toLocaleDateString('es-DO', { month: 'short' }),
      ingresos: totals.income,
      gastos: totals.expense,
      balance: runningBalance
    })
  }
  return series
}

export const getCategoryBreakdown = (transactions: Transaction[], fromDate?: string) => {
  const categories = new Map<string, number[]>()
  transactions
    .filter(t => t.type === 'expense' && (!fromDate || t.transaction_date >= fromDate))
    .forEach(t => {
      const name = t.category || 'Otros'
      const list = categories.get(name) ?? []
      list.push(t.amount)
      categories.set(name, list)
    })

  return Array.from(categories, ([name, values]) => ({ name, value: sumAmounts(values) })).sort(
    (a, b) => b.value - a.value
  )
}

// ---------- Presupuestos ----------

export const getBudgetSpent = (transactions: Transaction[], budget: Budget) =>
  sumAmounts(
    transactions
      .filter(
        t =>
          t.type === 'expense' &&
          t.category === budget.category &&
          t.currency === budget.currency &&
          inMonth(t, budget.year, budget.month)
      )
      .map(t => t.amount)
  )

export const getBudgetAlert = (
  spent: number,
  limitValue: number,
  rawPercentage: number,
  warningThreshold: number
): { level: BudgetAlertLevel; badge: string; text: string } => {
  if (limitValue <= 0) {
    return {
      level: 'normal',
      badge: 'Sin límite configurado',
      text: 'Configura un límite mayor a 0 para monitorear este presupuesto.'
    }
  }
  if (spent > limitValue) {
    return {
      level: 'exceeded',
      badge: '⚠ Límite excedido',
      text: `Has superado el presupuesto mensual (${rawPercentage.toFixed(1)}% del límite).`
    }
  }
  if (spent === limitValue) {
    return {
      level: 'exceeded',
      badge: '⚠ 100% alcanzado',
      text: 'Has alcanzado el límite total de este presupuesto.'
    }
  }
  if (rawPercentage >= warningThreshold) {
    return {
      level: 'warning',
      badge: `⚡ Alerta: +${warningThreshold}% usado`,
      text: 'Estás cerca de agotar el límite mensual de esta categoría.'
    }
  }
  return {
    level: 'normal',
    badge: '✓ Dentro del límite',
    text: 'Tu gasto mensual se mantiene dentro de lo previsto.'
  }
}

// ---------- Movimientos recurrentes ----------

/** Identifica una "serie" de movimientos fijos (mismo tipo, descripción, categoría y moneda). */
export const getSeriesKey = (t: Pick<Transaction, 'type' | 'description' | 'category' | 'currency'>) =>
  `${t.type}__${t.description.trim().toLowerCase()}__${t.category}__${t.currency}`

const isLater = (a: Transaction, b: Transaction) =>
  a.transaction_date > b.transaction_date ||
  (a.transaction_date === b.transaction_date && a.created_at > b.created_at)

/**
 * Movimientos recurrentes que faltan por registrar este mes.
 * El modelo de cada serie es su movimiento más reciente: si ese ya no está
 * marcado como recurrente, la serie se considera detenida.
 */
export const getPendingRecurring = (
  transactions: Transaction[],
  currency: Currency,
  todayISO: string
) => {
  const { year, month } = getYearMonth(todayISO)
  const recurringKeys = new Set(
    transactions.filter(t => t.is_recurring && t.currency === currency).map(getSeriesKey)
  )

  const pending: Transaction[] = []
  recurringKeys.forEach(key => {
    const series = transactions.filter(t => getSeriesKey(t) === key)
    const latest = series.reduce((best, t) => (isLater(t, best) ? t : best))
    if (!latest.is_recurring) return

    const required = latest.recurrence_frequency === 'biweekly' ? 2 : 1
    const thisMonth = series.filter(t => inMonth(t, year, month)).length
    if (thisMonth < required) pending.push(latest)
  })

  return pending.sort((a, b) => a.description.localeCompare(b.description))
}

// ---------- Filtros de la lista ----------

export type TransactionFilters = {
  currency: Currency
  search: string
  type: 'all' | TransactionType
  category: string
  startDate: string
  endDate: string
  sortBy: SortOption
}

export type ListFilters = Omit<TransactionFilters, 'currency'>

export const EMPTY_FILTERS: ListFilters = {
  search: '',
  type: 'all',
  category: 'all',
  startDate: '',
  endDate: '',
  sortBy: 'date-desc'
}

export const countActiveFilters = (f: ListFilters) =>
  [f.search.trim(), f.type !== 'all', f.category !== 'all', f.startDate, f.endDate].filter(Boolean)
    .length

export const filterTransactions = (transactions: Transaction[], f: TransactionFilters) => {
  const search = f.search.trim().toLowerCase()
  const filtered = transactions.filter(
    t =>
      t.currency === f.currency &&
      (!search || t.description.toLowerCase().includes(search)) &&
      (f.type === 'all' || t.type === f.type) &&
      (f.category === 'all' || t.category === f.category) &&
      (!f.startDate || t.transaction_date >= f.startDate) &&
      (!f.endDate || t.transaction_date <= f.endDate)
  )

  return filtered.sort((a, b) => {
    switch (f.sortBy) {
      case 'date-asc':
        return a.transaction_date.localeCompare(b.transaction_date)
      case 'amount-desc':
        return b.amount - a.amount
      case 'amount-asc':
        return a.amount - b.amount
      default:
        return b.transaction_date.localeCompare(a.transaction_date)
    }
  })
}
