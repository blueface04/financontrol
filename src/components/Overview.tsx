import { useState } from 'react'
import type { Currency, Transaction } from '../types'
import type { Variation } from '../utils/finance'
import { formatCurrencyValue } from '../utils/money'

export function RecurringBanner({
  pending,
  onRegister,
  onStop
}: {
  pending: Transaction[]
  onRegister: (template: Transaction) => Promise<void>
  onStop: (template: Transaction) => Promise<void>
}) {
  const [busyId, setBusyId] = useState<string | null>(null)

  if (pending.length === 0) return null

  const run = async (id: string, action: () => Promise<void>) => {
    setBusyId(id)
    await action()
    setBusyId(null)
  }

  return (
    <section className="recurring-banner" aria-labelledby="recurring-title">
      <div className="section-heading" style={{ marginBottom: 0 }}>
        <div>
          <h2 id="recurring-title">↻ Movimientos recurrentes pendientes ({pending.length})</h2>
          <p>Registra tus ingresos o gastos fijos de este mes con un clic.</p>
        </div>
      </div>

      <div className="recurring-list">
        {pending.map(item => (
          <div className="recurring-pill" key={item.id}>
            <div>
              <strong>{item.description}</strong>
              <small>
                {item.type === 'income' ? '+' : '-'}
                {formatCurrencyValue(item.amount, item.currency)} ·{' '}
                {item.recurrence_frequency === 'biweekly' ? 'Quincenal' : 'Mensual'}
              </small>
            </div>
            <div className="header-actions">
              <button
                type="button"
                className="primary-button"
                style={{ width: 'auto', minHeight: '36px', padding: '0 12px', fontSize: '12.5px' }}
                disabled={busyId !== null}
                onClick={() => run(item.id, () => onRegister(item))}
              >
                {busyId === item.id ? 'Procesando...' : 'Registrar ahora'}
              </button>
              <button
                type="button"
                className="close-button"
                title="Dejar de recordar este movimiento"
                aria-label={`Dejar de recordar ${item.description}`}
                disabled={busyId !== null}
                onClick={() => run(item.id, () => onStop(item))}
              >
                Detener
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

const TrendBadge = ({
  variation,
  newLabel,
  higherIsGood
}: {
  variation: Variation
  newLabel: string
  higherIsGood: boolean
}) => {
  if (!variation) return null
  if (variation.isNew) return <div className="kpi-trend neutral">{newLabel}</div>
  if (Math.abs(variation.pct) < 0.05) {
    return <div className="kpi-trend neutral">= Igual que el mes anterior</div>
  }
  const up = variation.pct > 0
  const good = up === higherIsGood
  return (
    <div className={`kpi-trend ${good ? 'positive' : 'negative'}`}>
      {up ? '↑' : '↓'} {Math.abs(variation.pct).toFixed(1)}% vs. mes anterior
    </div>
  )
}

export function SummaryCards({
  currency,
  totalBalance,
  monthIncome,
  monthExpense,
  monthBalance,
  incomeVariation,
  expenseVariation
}: {
  currency: Currency
  totalBalance: number
  monthIncome: number
  monthExpense: number
  monthBalance: number
  incomeVariation: Variation
  expenseVariation: Variation
}) {
  const money = (v: number) => formatCurrencyValue(v, currency)

  return (
    <div className="summary-grid">
      <article className="summary-card balance-card">
        <span>Balance disponible</span>
        <h2>{money(totalBalance)}</h2>
        <small>Todos tus ingresos menos gastos en {currency}</small>
        <div className={`kpi-trend ${monthBalance >= 0 ? 'positive' : 'negative'}`}>
          Este mes: {monthBalance >= 0 ? '+' : ''}
          {money(monthBalance)}
        </div>
      </article>

      <article className="summary-card">
        <span>Ingresos del mes</span>
        <h2 className="income-text">{money(monthIncome)}</h2>
        <small>Registrados en el mes en curso</small>
        <TrendBadge variation={incomeVariation} newLabel="Primer ingreso este mes" higherIsGood />
      </article>

      <article className="summary-card">
        <span>Gastos del mes</span>
        <h2 className="expense-text">{money(monthExpense)}</h2>
        <small>Registrados en el mes en curso</small>
        <TrendBadge
          variation={expenseVariation}
          newLabel="Primer gasto este mes"
          higherIsGood={false}
        />
      </article>
    </div>
  )
}
