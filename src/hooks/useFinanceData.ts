import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import { normalizeBudget, normalizeGoal, normalizeTransaction } from '../lib/db'
import { supabase } from '../lib/supabase'
import { getOutbox, isNetworkError, type FlushResult } from '../lib/sync'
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
// Igual que la restricción única de la tabla budgets.
const budgetKey = (b: Budget) => [b.category, b.currency, b.month, b.year].join('|')

// Mientras quede algo por subir, se reintenta cada tanto.
const RETRY_MS = 20_000

const useOnline = () => {
  const [online, setOnline] = useState(() => navigator.onLine)
  useEffect(() => {
    const update = () => setOnline(navigator.onLine)
    window.addEventListener('online', update)
    window.addEventListener('offline', update)
    return () => {
      window.removeEventListener('online', update)
      window.removeEventListener('offline', update)
    }
  }, [])
  return online
}

export function useFinanceData(userId: string, onSynced?: (result: FlushResult) => void) {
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
    sort: sortBudgets,
    uniqueKey: budgetKey
  })
  const goals = useTable<SavingsGoal>({
    table: 'goals',
    userId,
    orderBy: GOAL_ORDER,
    normalize: normalizeGoal,
    sort: sortGoals
  })

  const outbox = getOutbox(userId)
  const online = useOnline()
  // Cuántos cambios esperan a subirse.
  const pending = useSyncExternalStore(
    useCallback(listener => outbox.subscribe(listener), [outbox]),
    () => outbox.pending
  )

  const { insert: insertTx, remove: removeTx, reload: reloadTx } = transactions
  const { reload: reloadBudgets } = budgets
  const { setItems: setGoals, reload: reloadGoals } = goals

  // Al volver la conexión (o cada tanto, si algo quedó sin subir) se suben los
  // cambios hechos sin internet y se recargan los datos del servidor.
  // Solo importa si hay algo o no: no se reinicia con cada cambio subido.
  const hasPending = pending > 0
  useEffect(() => {
    if (!online || !hasPending) return
    let cancelled = false
    const sync = async () => {
      const result = await outbox.flush()
      if (cancelled || result.synced + result.failed.length === 0) return
      reloadTx()
      reloadBudgets()
      reloadGoals()
      onSynced?.(result)
    }
    void sync()
    const timer = window.setInterval(() => void sync(), RETRY_MS)
    return () => {
      cancelled = true
      window.clearInterval(timer)
    }
  }, [online, hasPending, outbox, reloadTx, reloadBudgets, reloadGoals, onSynced])

  /** Sin conexión: el aporte se guarda en la cola y se suma a la meta al subirlo. */
  const contributeOffline = useCallback(
    async (goal: SavingsGoal, amount: number) => {
      await outbox.enqueue({ kind: 'goal-add', table: 'goals', id: goal.id, amount })
      setGoals(prev =>
        prev.map(g => (g.id === goal.id ? { ...g, current_amount: sumAmounts([g.current_amount, amount]) } : g))
      )
    },
    [outbox, setGoals]
  )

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

      if (!navigator.onLine || outbox.pending > 0) {
        await contributeOffline(goal, amount)
        return null
      }

      // Solo actualiza si nadie cambió el monto mientras tanto (evita perder aportes).
      const { data, error } = await supabase
        .from('goals')
        .update({ current_amount: sumAmounts([goal.current_amount, amount]) })
        .eq('id', goal.id)
        .eq('user_id', userId)
        .eq('current_amount', goal.current_amount)
        .select()

      if (error && isNetworkError(error)) {
        // Se cortó la conexión: el gasto ya quedó guardado, el aporte se sube después.
        await contributeOffline(goal, amount)
        return null
      }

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
    [userId, outbox, insertTx, removeTx, setGoals, reloadGoals, contributeOffline]
  )

  return { transactions, budgets, goals, contributeToGoal, online, pending }
}
