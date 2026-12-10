import { forwardRef, useState } from 'react'
import type { ActionResult, Currency, SavingsGoal } from '../types'
import { formatCurrencyValue, sumAmounts } from '../utils/money'
import { ConfirmDelete, Field } from './ui'

type Props = {
  goals: SavingsGoal[]
  currency: Currency
  loading: boolean
  onCreate: () => void
  onEdit: (goal: SavingsGoal) => void
  onDelete: (goal: SavingsGoal) => Promise<ActionResult>
  onContribute: (goal: SavingsGoal, amount: number, deduct: boolean) => Promise<ActionResult>
}

export const GoalsSection = forwardRef<HTMLElement, Props>(function GoalsSection(
  { goals, currency, loading, onCreate, onEdit, onDelete, onContribute },
  ref
) {
  return (
    <section ref={ref} className="budget-section" style={{ scrollMarginTop: '24px' }}>
      <div className="section-heading">
        <div>
          <h2>Metas de ahorro ({currency})</h2>
          <p>Acumula fondos para tus objetivos personales o proyectos.</p>
        </div>
      </div>

      {loading ? (
        <p>Cargando metas de ahorro...</p>
      ) : goals.length === 0 ? (
        <div className="transactions-card">
          <div className="empty-state">
            <span aria-hidden="true">◎</span>
            <h3>Aún no tienes metas de ahorro en {currency}</h3>
            <p>Crea una meta para ver tu avance y registrar aportes periódicos.</p>
            <button type="button" className="primary-button" onClick={onCreate}>
              Crear meta de ahorro
            </button>
          </div>
        </div>
      ) : (
        <div className="budget-grid">
          {goals.map(goal => (
            <GoalCard
              key={goal.id}
              goal={goal}
              onEdit={() => onEdit(goal)}
              onDelete={() => onDelete(goal)}
              onContribute={(amount, deduct) => onContribute(goal, amount, deduct)}
            />
          ))}
        </div>
      )}
    </section>
  )
})

type Mode = 'idle' | 'contributing' | 'confirm-delete'

function GoalCard({
  goal,
  onEdit,
  onDelete,
  onContribute
}: {
  goal: SavingsGoal
  onEdit: () => void
  onDelete: () => Promise<ActionResult>
  onContribute: (amount: number, deduct: boolean) => Promise<ActionResult>
}) {
  const [mode, setMode] = useState<Mode>('idle')
  const [busy, setBusy] = useState(false)
  const [amount, setAmount] = useState('')
  const [deduct, setDeduct] = useState(true)
  const [error, setError] = useState('')

  const currentVal = goal.current_amount
  const targetVal = goal.target_amount
  const missingVal = Math.max(sumAmounts([targetVal, -currentVal]), 0)
  const rawPct = targetVal > 0 ? (currentVal / targetVal) * 100 : 0
  const barPct = Math.min(Math.max(rawPct, 0), 100)
  const isCompleted = targetVal > 0 && currentVal >= targetVal
  const money = (v: number) => formatCurrencyValue(v, goal.currency)

  const handleContribute = async () => {
    const value = Number(amount)
    if (!Number.isFinite(value) || value <= 0) {
      setError('Escribe un monto válido mayor a 0.')
      return
    }
    setError('')
    setBusy(true)
    const result = await onContribute(value, deduct)
    setBusy(false)
    if (result) {
      setError(result)
    } else {
      setMode('idle')
      setAmount('')
    }
  }

  const handleDelete = async () => {
    setBusy(true)
    const result = await onDelete()
    if (result) setBusy(false)
  }

  return (
    <div className="budget-card">
      <div className="section-heading">
        <h3>{goal.title}</h3>
        <span
          className={`budget-badge ${isCompleted ? 'budget-badge-normal' : 'budget-badge-warning'}`}
        >
          {isCompleted ? '✓ Meta lograda' : `${rawPct.toFixed(0)}%`}
        </span>
      </div>

      <p>{goal.target_date ? `Fecha objetivo: ${goal.target_date}` : 'Sin fecha límite definida'}</p>

      <div className="budget-amounts">
        <span>Ahorrado: {money(currentVal)}</span>
        <span>Objetivo: {money(targetVal)}</span>
      </div>

      <div
        className="budget-progress"
        role="progressbar"
        aria-valuenow={Math.round(barPct)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Progreso de ${goal.title}`}
      >
        <div
          className={`budget-progress-fill ${isCompleted ? '' : 'budget-progress-warning'}`}
          style={{ width: `${barPct}%` }}
        />
      </div>

      <p>{rawPct.toFixed(1)}% completado</p>

      <strong>{isCompleted ? '¡Objetivo alcanzado!' : `Faltan: ${money(missingVal)}`}</strong>

      {mode === 'contributing' && (
        <div className="report-filters" style={{ margin: '12px 0 0', padding: '12px' }}>
          <Field label="Monto a abonar">
            <input
              type="number"
              min="0.01"
              step="0.01"
              value={amount}
              onChange={e => setAmount(e.target.value)}
              placeholder="0.00"
              autoFocus
            />
          </Field>
          <label className="checkbox-row" style={{ width: '100%', fontSize: '12.5px' }}>
            <input type="checkbox" checked={deduct} onChange={e => setDeduct(e.target.checked)} />
            <span>Descontar de mi balance disponible (crear movimiento)</span>
          </label>
          {error && (
            <div className="error-message" style={{ width: '100%' }}>
              {error}
            </div>
          )}
          <button
            type="button"
            className="primary-button"
            style={{ width: 'auto' }}
            onClick={handleContribute}
            disabled={busy}
          >
            {busy ? 'Guardando...' : 'Abonar'}
          </button>
          <button
            type="button"
            className="secondary-button"
            disabled={busy}
            onClick={() => {
              setMode('idle')
              setAmount('')
              setError('')
            }}
          >
            Cancelar
          </button>
        </div>
      )}

      {mode === 'confirm-delete' && (
        <ConfirmDelete onConfirm={handleDelete} onCancel={() => setMode('idle')} busy={busy} />
      )}

      {mode === 'idle' && (
        <div className="header-actions">
          <button
            type="button"
            className="primary-button"
            style={{ padding: '0 12px', minHeight: '36px', fontSize: '12.5px' }}
            onClick={() => {
              setDeduct(true)
              setMode('contributing')
            }}
          >
            + Abonar
          </button>
          <button
            type="button"
            className="edit-button"
            onClick={onEdit}
            title="Editar meta"
            aria-label={`Editar meta ${goal.title}`}
          >
            ✎
          </button>
          <button type="button" className="delete-button" onClick={() => setMode('confirm-delete')}>
            Eliminar
          </button>
        </div>
      )}
    </div>
  )
}
