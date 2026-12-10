import { forwardRef, useState } from 'react'
import { MONTHS } from '../constants'
import type { ActionResult, Budget, Currency, Transaction } from '../types'
import { getBudgetAlert, getBudgetSpent } from '../utils/finance'
import { formatCurrencyValue, sumAmounts } from '../utils/money'
import { ConfirmDelete } from './ui'

type Props = {
  budgets: Budget[]
  transactions: Transaction[]
  currency: Currency
  alertThreshold: number
  loading: boolean
  onCreate: () => void
  onEdit: (budget: Budget) => void
  onDelete: (budget: Budget) => Promise<ActionResult>
}

export const BudgetsSection = forwardRef<HTMLElement, Props>(function BudgetsSection(
  { budgets, transactions, currency, alertThreshold, loading, onCreate, onEdit, onDelete },
  ref
) {
  return (
    <section ref={ref} className="budget-section" style={{ scrollMarginTop: '24px' }}>
      <div className="section-heading">
        <div>
          <h2>Mis presupuestos ({currency})</h2>
          <p>Controla tus límites de gastos mensuales (alerta al {alertThreshold}%).</p>
        </div>
      </div>

      {loading ? (
        <p>Cargando presupuestos...</p>
      ) : budgets.length === 0 ? (
        <div className="transactions-card">
          <div className="empty-state">
            <span aria-hidden="true">◈</span>
            <h3>Aún no tienes presupuestos en {currency}</h3>
            <p>Define un límite mensual por categoría para controlar tus gastos.</p>
            <button type="button" className="primary-button" onClick={onCreate}>
              Crear presupuesto
            </button>
          </div>
        </div>
      ) : (
        <div className="budget-grid">
          {budgets.map(budget => (
            <BudgetCard
              key={budget.id}
              budget={budget}
              spent={getBudgetSpent(transactions, budget)}
              alertThreshold={alertThreshold}
              onEdit={() => onEdit(budget)}
              onDelete={() => onDelete(budget)}
            />
          ))}
        </div>
      )}
    </section>
  )
})

function BudgetCard({
  budget,
  spent,
  alertThreshold,
  onEdit,
  onDelete
}: {
  budget: Budget
  spent: number
  alertThreshold: number
  onEdit: () => void
  onDelete: () => Promise<ActionResult>
}) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const limitValue = budget.monthly_limit
  const remaining = sumAmounts([limitValue, -spent])
  const rawPercentage = limitValue > 0 ? (spent / limitValue) * 100 : 0
  const barPercentage = Math.min(Math.max(rawPercentage, 0), 100)
  const alert = getBudgetAlert(spent, limitValue, rawPercentage, alertThreshold)
  const money = (v: number) => formatCurrencyValue(v, budget.currency)

  const handleDelete = async () => {
    setDeleting(true)
    const error = await onDelete()
    // Si se borró, el componente desaparece; solo reactivamos si falló.
    if (error) setDeleting(false)
  }

  return (
    <div className={`budget-card budget-alert-${alert.level}`} data-alert={alert.level}>
      <div className="section-heading">
        <h3>{budget.category}</h3>
        <span className={`budget-badge budget-badge-${alert.level}`}>{alert.badge}</span>
      </div>

      <p>
        Período: {MONTHS[budget.month - 1]} {budget.year}
      </p>

      <div className="budget-amounts">
        <span>Gastado: {money(spent)}</span>
        <span>Límite: {money(limitValue)}</span>
      </div>

      <div
        className="budget-progress"
        role="progressbar"
        aria-valuenow={Math.round(barPercentage)}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label={`Uso del presupuesto de ${budget.category}`}
      >
        <div
          className={`budget-progress-fill budget-progress-${alert.level}`}
          style={{ width: `${barPercentage}%` }}
        />
      </div>

      <p>{rawPercentage.toFixed(1)}% utilizado</p>

      {alert.level !== 'normal' && (
        <div className={alert.level === 'exceeded' ? 'error-message' : 'warning-message'}>
          {alert.text}
        </div>
      )}

      <strong>
        {remaining >= 0 ? `Disponible: ${money(remaining)}` : `Excedido por: ${money(-remaining)}`}
      </strong>

      {confirming ? (
        <ConfirmDelete
          onConfirm={handleDelete}
          onCancel={() => setConfirming(false)}
          busy={deleting}
        />
      ) : (
        <div className="header-actions">
          <button
            type="button"
            className="edit-button"
            onClick={onEdit}
            title="Editar presupuesto"
            aria-label={`Editar presupuesto de ${budget.category}`}
          >
            ✎
          </button>
          <button type="button" className="delete-button" onClick={() => setConfirming(true)}>
            Eliminar presupuesto
          </button>
        </div>
      )}
    </div>
  )
}
