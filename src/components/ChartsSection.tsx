import { useMemo } from 'react'
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis
} from 'recharts'
import { CHART_COLORS } from '../constants'
import type { Currency, Transaction } from '../types'
import { buildMonthlySeries, getCategoryBreakdown, getMonthStart } from '../utils/finance'
import { formatCurrencyValue } from '../utils/money'

const compactNumber = (value: number) =>
  new Intl.NumberFormat('es-DO', { notation: 'compact', maximumFractionDigits: 1 }).format(value)

/** Gráficos de los últimos 6 meses. No dependen de los filtros de la lista de movimientos. */
export function ChartsSection({
  transactions,
  currency,
  todayISO
}: {
  transactions: Transaction[]
  currency: Currency
  todayISO: string
}) {
  const monthlyData = useMemo(
    () => buildMonthlySeries(transactions, todayISO, 6),
    [transactions, todayISO]
  )
  const categoryData = useMemo(
    () => getCategoryBreakdown(transactions, getMonthStart(todayISO, 5)),
    [transactions, todayISO]
  )
  const money = (value: unknown) => formatCurrencyValue(Number(value), currency)

  return (
    <section className="charts-section">
      <div className="section-heading">
        <div>
          <h2>Estadísticas financieras ({currency})</h2>
          <p>Resumen y evolución de tus movimientos en los últimos seis meses.</p>
        </div>
      </div>

      <div className="charts-grid">
        <div className="chart-card">
          <h3>Ingresos vs. gastos</h3>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" />
                <YAxis tickFormatter={compactNumber} width={48} />
                <Tooltip formatter={money} />
                <Legend />
                <Bar dataKey="ingresos" name="Ingresos" fill="#10B981" radius={[5, 5, 0, 0]} />
                <Bar dataKey="gastos" name="Gastos" fill="#EF4444" radius={[5, 5, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="chart-card">
          <h3>Gastos por categoría (6 meses)</h3>
          {categoryData.length > 0 ? (
            <div className="chart-container">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    outerRadius={100}
                    label={({ percent }) => `${((percent ?? 0) * 100).toFixed(0)}%`}
                  >
                    {categoryData.map((entry, index) => (
                      <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={money} />
                  <Legend />
                </PieChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <div className="empty-chart">No hay gastos en {currency} en los últimos seis meses.</div>
          )}
        </div>

        <div className="chart-card full-width-chart">
          <h3>Evolución del balance acumulado (6 meses)</h3>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyData}>
                <defs>
                  <linearGradient id="balanceGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#06B6D4" stopOpacity={0.38} />
                    <stop offset="95%" stopColor="#06B6D4" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" vertical={false} />
                <XAxis dataKey="month" />
                <YAxis tickFormatter={compactNumber} width={48} />
                <Tooltip formatter={money} />
                <Area
                  type="monotone"
                  dataKey="balance"
                  name="Balance acumulado"
                  stroke="#06B6D4"
                  strokeWidth={2.5}
                  fillOpacity={1}
                  fill="url(#balanceGrad)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>
    </section>
  )
}
