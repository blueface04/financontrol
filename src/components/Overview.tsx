import { useState } from 'react'
import type { Currency, Transaction } from '../types'
import type { Variation } from '../utils/finance'
import { formatCurrencyValue } from '../utils/money'
import { Dial } from './Dial'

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
    return <div className="kpi-trend neutral">Igual que el mes pasado</div>
  }
  const up = variation.pct > 0
  const good = up === higherIsGood
  return (
    <div className={`kpi-trend ${good ? 'positive' : 'negative'}`}>
      {up ? '▲' : '▼'} {Math.abs(variation.pct).toFixed(1)} % frente al mes pasado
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
  const spentRatio = monthIncome > 0 ? monthExpense / monthIncome : null
  const spentPct = spentRatio === null ? null : Math.round(spentRatio * 100)

  const dialLabel =
    spentPct === null
      ? 'Aún no hay ingresos registrados este mes'
      : `Has gastado el ${spentPct} % de tus ingresos de este mes`

  return (
    <section className="instrument" aria-label="Resumen del mes">
      <div className="instrument-readout">
        <p className="instrument-label">Balance disponible en {currency}</p>
        <p className={`instrument-figure ${totalBalance < 0 ? 'is-negative' : ''}`}>
          {money(totalBalance)}
        </p>

        <dl className="instrument-month">
          <div>
            <dt>Ingresos del mes</dt>
            <dd className="income-text">{money(monthIncome)}</dd>
            <TrendBadge variation={incomeVariation} newLabel="Primer ingreso del mes" higherIsGood />
          </div>
          <div>
            <dt>Gastos del mes</dt>
            <dd className="expense-text">{money(monthExpense)}</dd>
            <TrendBadge
              variation={expenseVariation}
              newLabel="Primer gasto del mes"
              higherIsGood={false}
            />
          </div>
          <div>
            <dt>Diferencia del mes</dt>
            <dd className={monthBalance >= 0 ? 'income-text' : 'expense-text'}>
              {monthBalance > 0 ? '+' : ''}
              {money(monthBalance)}
            </dd>
          </div>
        </dl>
      </div>

      <Dial ratio={spentRatio} label={dialLabel} className="instrument-dial">
        {spentPct === null ? (
          <>
            <strong className="dial-value">—</strong>
            <small>Sin ingresos este mes</small>
          </>
        ) : (
          <>
            <strong className="dial-value">
              {spentPct}
              <span>%</span>
            </strong>
            <small>de tus ingresos del mes, gastado</small>
          </>
        )}
      </Dial>
    </section>
  )
}
