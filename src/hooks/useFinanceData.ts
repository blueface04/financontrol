import { useCallback } from 'react'
import { normalizeBudget, normalizeGoal, normalizeTransaction } from '../lib/db'
import { supabase } from '../lib/supabase'
import type { ActionResult, Budget, SavingsGoal, Transaction } from '../types'
import { getTodayISO, roundMoney, sumAmounts } from '../utils/money'
import { useTable } from './useTable'

const TX_ORDER = [
  { column: 'transaction_date', ascending: false },
  { column: 'created_at', ascending: false }
]
const BUDGET_ORDER = [
  { column: 'year', ascending: false },
  { column: 'month', ascending: false }
]
const GOAL_ORDER = [{ column: 'created_at', ascending: false }]

const sortTransactions = (a: Transaction, b: Transaction) =>
  b.transaction_date.localeCompare(a.transaction_date) || b.created_at.localeCompare(a.created_at)
const sortBudgets = (a: Budget, b: Budget) => b.year - a.year || b.month - a.month
const sortGoals = (a: SavingsGoal, b: SavingsGoal) => b.created_at.localeCompare(a.created_at)

export function useFinanceData(userId: string) {
  const transactions = useTable<Transaction>({
    table: 'transactions',
    userId,
    orderBy: TX_ORDER,
    normalize: normalizeTransaction,
    sort: sortTransactions
  })
  const budgets = useTable<Budget>({
    table: 'budgets',
    userId,
    orderBy: BUDGET_ORDER,
    normalize: normalizeBudget,
    sort: sortBudgets
  })
  const goals = useTable<SavingsGoal>({
    table: 'goals',
    userId,
    orderBy: GOAL_ORDER,
    normalize: normalizeGoal,
    sort: sortGoals
  })

  const { insert: insertTx, remove: removeTx } = transactions
  const { setItems: setGoals, reload: reloadGoals } = goals

  /**
   * Suma un aporte a una meta y, si se pide, crea el gasto correspondiente.
   * Si la segunda operación falla, se deshace la primera para no dejar datos a medias.
   */
  const contributeToGoal = useCallback(
    async (goal: SavingsGoal, amount: number, deductFromBalance: boolean): Promise<ActionResult> => {
      let createdTxId: string | null = null

      if (deductFromBalance) {
        const { data, error } = await insertTx({
          type: 'expense',
          description: `Aporte a meta: ${goal.title}`,
          amount: roundMoney(amount),
          currency: goal.currency,
          category: 'Ahorro',
          transaction_date: getTodayISO(),
          is_recurring: false,
          recurrence_frequency: null
        })
        if (error || !data) return 'No se pudo crear el movimiento del aporte: ' + error?.message
        createdTxId = data.id
      }

      // Solo actualiza si nadie cambió el monto mientras tanto (evita perder aportes).
      const { data, error } = await supabase
        .from('goals')
        .update({ current_amount: sumAmounts([goal.current_amount, amount]) })
        .eq('id', goal.id)
        .eq('user_id', userId)
        .eq('current_amount', goal.current_amount)
        .select()

      if (error || !data || data.length === 0) {
        if (createdTxId) await removeTx(createdTxId)
        if (error) return 'No se pudo registrar el aporte: ' + error.message
        reloadGoals()
        return 'La meta cambió mientras registrabas el aporte. Hemos recargado los datos: inténtalo de nuevo.'
      }

      const updated = normalizeGoal(data[0] as SavingsGoal)
      setGoals(prev => prev.map(g => (g.id === goal.id ? updated : g)))
      return null
    },
    [userId, insertTx, removeTx, setGoals, reloadGoals]
  )

  return { transactions, budgets, goals, contributeToGoal }
}
