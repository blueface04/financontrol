import { forwardRef } from 'react'
import type { Currency, Transaction } from '../types'
import { sumByType } from '../utils/finance'
import { formatCurrencyValue } from '../utils/money'
import { Field } from './ui'

type Props = {
  transactions: Transaction[]
  currency: Currency
  startDate: string
  endDate: string
  onChangeDates: (dates: { startDate: string; endDate: string }) => void
  onExportExcel: () => void
  onExportPDF: () => void
}

export const ReportsSection = forwardRef<HTMLElement, Props>(function ReportsSection(
  { transactions, currency, startDate, endDate, onChangeDates, onExportExcel, onExportPDF },
  ref
) {
  const { income, expense, balance } = sumByType(transactions)
  const money = (v: number) => formatCurrencyValue(v, currency)

  return (
    <section ref={ref} className="report-section" style={{ scrollMarginTop: '24px' }}>
      <div className="section-heading">
        <div>
          <h2>Reportes financieros ({currency})</h2>
          <p>Consulta tus ingresos y gastos por período.</p>
        </div>
        <div className="header-actions">
          <button type="button" className="primary-button" onClick={onExportExcel}>
            <span aria-hidden="true">📊</span> Exportar a Excel
          </button>
          <button type="button" className="primary-button" onClick={onExportPDF}>
            <span aria-hidden="true">📄</span> Descargar reporte PDF
          </button>
        </div>
      </div>

      <div className="report-filters">
        <Field label="Desde">
          <input
            type="date"
            value={startDate}
            max={endDate || undefined}
            onChange={e => onChangeDates({ startDate: e.target.value, endDate })}
          />
        </Field>

        <Field label="Hasta">
          <input
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={e => onChangeDates({ startDate, endDate: e.target.value })}
          />
        </Field>

        <button
          type="button"
          className="secondary-button"
          onClick={() => onChangeDates({ startDate: '', endDate: '' })}
        >
          Limpiar fechas
        </button>
      </div>

      <div className="report-grid">
        <div className="report-card">
          <span>Total de ingresos</span>
          <h3>{money(income)}</h3>
        </div>
        <div className="report-card">
          <span>Total de gastos</span>
          <h3>{money(expense)}</h3>
        </div>
        <div className="report-card">
          <span>Balance del período</span>
          <h3>{money(balance)}</h3>
        </div>
        <div className="report-card">
          <span>Cantidad de movimientos</span>
          <h3>{transactions.length}</h3>
        </div>
      </div>
    </section>
  )
})
