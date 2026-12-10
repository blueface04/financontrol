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
import { CHART_COLORS, CHART_THEME } from '../constants'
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
          <h3>Ingresos y gastos</h3>
          <div className="chart-container">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyData}>
                <CartesianGrid strokeDasharray="2 6" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={compactNumber} width={48} tickLine={false} axisLine={false} />
                <Tooltip formatter={money} cursor={{ fillOpacity: 0.06 }} />
                <Legend iconType="circle" iconSize={8} />
                <Bar dataKey="ingresos" name="Ingresos" fill={CHART_THEME.income} radius={[3, 3, 0, 0]} maxBarSize={22} />
                <Bar dataKey="gastos" name="Gastos" fill={CHART_THEME.expense} radius={[3, 3, 0, 0]} maxBarSize={22} />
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
                    innerRadius={68}
                    outerRadius={96}
                    paddingAngle={2}
                    label={({ percent }) => `${((percent ?? 0) * 100).toFixed(0)} %`}
                    labelLine={false}
                  >
                    {categoryData.map((entry, index) => (
                      <Cell key={entry.name} fill={CHART_COLORS[index % CHART_COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip formatter={money} />
                  <Legend iconType="circle" iconSize={8} />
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
                    <stop offset="5%" stopColor={CHART_THEME.accent} stopOpacity={0.32} />
                    <stop offset="95%" stopColor={CHART_THEME.accent} stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="2 6" vertical={false} />
                <XAxis dataKey="month" tickLine={false} axisLine={false} />
                <YAxis tickFormatter={compactNumber} width={48} tickLine={false} axisLine={false} />
                <Tooltip formatter={money} />
                <Area
                  type="monotone"
                  dataKey="balance"
                  name="Balance acumulado"
                  stroke={CHART_THEME.accent}
                  strokeWidth={2}
                  dot={{ r: 3, strokeWidth: 0, fill: CHART_THEME.accent }}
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
