import { describe, expect, it } from 'vitest'
import type { Transaction } from '../types'
import {
  buildMonthlySeries,
  calcVariation,
  filterTransactions,
  getMonthlyComparison,
  getPendingRecurring,
  sumByType
} from './finance'
import { sumAmounts } from './money'

let seq = 0
const tx = (partial: Partial<Transaction>): Transaction => ({
  id: String(++seq),
  user_id: 'u1',
  type: 'expense',
  description: 'Algo',
  amount: 100,
  currency: 'DOP',
  category: 'Otros',
  transaction_date: '2026-12-05',
  is_recurring: false,
  recurrence_frequency: null,
  created_at: `2026-12-05T00:00:${String(seq).padStart(2, '0')}Z`,
  ...partial
})

describe('sumAmounts', () => {
  it('evita errores de coma flotante', () => {
    expect(sumAmounts([0.1, 0.2])).toBe(0.3)
    expect(sumAmounts([1000.1, -0.1])).toBe(1000)
  })
})

describe('sumByType', () => {
  it('calcula ingresos, gastos y balance', () => {
    const r = sumByType([
      tx({ type: 'income', amount: 500.55 }),
      tx({ type: 'expense', amount: 100.25 })
    ])
    expect(r).toEqual({ income: 500.55, expense: 100.25, balance: 400.3 })
  })
})

describe('calcVariation', () => {
  it('devuelve null sin datos y marca como nuevo si antes era 0', () => {
    expect(calcVariation(0, 0)).toBeNull()
    expect(calcVariation(50, 0)).toEqual({ pct: 100, isNew: true })
    expect(calcVariation(150, 100)).toEqual({ pct: 50, isNew: false })
  })
})

describe('getMonthlyComparison', () => {
  it('compara con el mes anterior, también en enero', () => {
    const r = getMonthlyComparison(
      [
        tx({ type: 'income', amount: 200, transaction_date: '2027-01-10' }),
        tx({ type: 'income', amount: 100, transaction_date: '2026-12-10' })
      ],
      '2027-01-15'
    )
    expect(r.current.income).toBe(200)
    expect(r.income).toEqual({ pct: 100, isNew: false })
  })
})

describe('buildMonthlySeries', () => {
  it('parte del saldo anterior a la ventana de 6 meses', () => {
    const series = buildMonthlySeries(
      [
        tx({ type: 'income', amount: 1000, transaction_date: '2025-01-01' }),
        tx({ type: 'expense', amount: 200, transaction_date: '2026-12-01' })
      ],
      '2026-12-09'
    )
    expect(series).toHaveLength(6)
    expect(series[0].balance).toBe(1000)
    expect(series[5].balance).toBe(800)
    expect(series[5].gastos).toBe(200)
  })
})

describe('getPendingRecurring', () => {
  it('avisa de un recurrente mensual no registrado este mes', () => {
    const rent = tx({
      description: 'Alquiler',
      is_recurring: true,
      recurrence_frequency: 'monthly',
      transaction_date: '2026-11-01'
    })
    expect(getPendingRecurring([rent], 'DOP', '2026-12-09')).toEqual([rent])
  })

  it('no avisa si ya se registró este mes', () => {
    const list = [
      tx({ description: 'Alquiler', is_recurring: true, transaction_date: '2026-11-01' }),
      tx({ description: 'alquiler ', is_recurring: true, transaction_date: '2026-12-01' })
    ]
    expect(getPendingRecurring(list, 'DOP', '2026-12-09')).toEqual([])
  })

  it('una serie se detiene si su último movimiento ya no es recurrente', () => {
    const list = [
      tx({ description: 'Gym', is_recurring: true, transaction_date: '2026-10-01' }),
      tx({ description: 'Gym', is_recurring: false, transaction_date: '2026-11-01' })
    ]
    expect(getPendingRecurring(list, 'DOP', '2026-12-09')).toEqual([])
  })

  it('quincenal exige dos registros al mes', () => {
    const list = [
      tx({
        type: 'income',
        description: 'Salario',
        is_recurring: true,
        recurrence_frequency: 'biweekly',
        transaction_date: '2026-12-01'
      })
    ]
    expect(getPendingRecurring(list, 'DOP', '2026-12-20')).toHaveLength(1)
  })
})

describe('filterTransactions', () => {
  it('filtra por moneda, texto y tipo, y ordena por monto', () => {
    const list = [
      tx({ description: 'Super A', amount: 50 }),
      tx({ description: 'Super B', amount: 80 }),
      tx({ description: 'Super USD', currency: 'USD' }),
      tx({ description: 'Salario', type: 'income' })
    ]
    const r = filterTransactions(list, {
      currency: 'DOP',
      search: 'super',
      type: 'expense',
      category: 'all',
      startDate: '',
      endDate: '',
      sortBy: 'amount-desc'
    })
    expect(r.map(t => t.description)).toEqual(['Super B', 'Super A'])
  })
})
