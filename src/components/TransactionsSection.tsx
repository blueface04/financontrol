import { forwardRef, useState } from 'react'
import { PAGE_SIZE, TRANSACTION_CATEGORIES } from '../constants'
import type { ActionResult, SortOption, Transaction, TransactionType } from '../types'
import { EMPTY_FILTERS, countActiveFilters, type ListFilters } from '../utils/finance'
import { formatCurrencyValue } from '../utils/money'
import { Field } from './ui'

type Props = {
  transactions: Transaction[]
  loading: boolean
  filters: ListFilters
  onChangeFilters: (filters: ListFilters) => void
  onCreate: () => void
  onEdit: (t: Transaction) => void
  onDelete: (t: Transaction) => Promise<ActionResult>
  onExportPDF: () => void
}

export const TransactionsSection = forwardRef<HTMLElement, Props>(function TransactionsSection(
  { transactions, loading, filters, onChangeFilters, onCreate, onEdit, onDelete, onExportPDF },
  ref
) {
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE)
  const activeFilterCount = countActiveFilters(filters)

  const update = (changes: Partial<ListFilters>) => {
    onChangeFilters({ ...filters, ...changes })
    if (!('sortBy' in changes)) setVisibleCount(PAGE_SIZE)
  }

  const visible = transactions.slice(0, visibleCount)

  return (
    <section ref={ref} className="transactions-card" style={{ scrollMarginTop: '24px' }}>
      <div className="section-heading">
        <div>
          <h2>Movimientos recientes</h2>
          <p>Consulta, filtra y ordena tus ingresos y gastos.</p>
        </div>
        <div className="header-actions">
          {activeFilterCount > 0 && (
            <span className="movement-count">
              {activeFilterCount} {activeFilterCount === 1 ? 'filtro activo' : 'filtros activos'}
            </span>
          )}
          <span className="movement-count">
            {transactions.length} {transactions.length === 1 ? 'movimiento' : 'movimientos'}
          </span>
          {transactions.length > 0 && (
            <button type="button" className="secondary-button" onClick={onExportPDF}>
              Exportar vista a PDF
            </button>
          )}
        </div>
      </div>

      <div className="transaction-filters">
        <Field label="Buscar movimiento" className="filter-group">
          <input
            type="search"
            placeholder="Escribe una descripción..."
            value={filters.search}
            onChange={e => update({ search: e.target.value })}
          />
        </Field>

        <Field label="Tipo de movimiento" className="filter-group">
          <select
            value={filters.type}
            onChange={e => update({ type: e.target.value as 'all' | TransactionType })}
          >
            <option value="all">Todos</option>
            <option value="income">Ingresos</option>
            <option value="expense">Gastos</option>
          </select>
        </Field>

        <Field label="Categoría" className="filter-group">
          <select value={filters.category} onChange={e => update({ category: e.target.value })}>
            <option value="all">Todas las categorías</option>
            {TRANSACTION_CATEGORIES.map(cat => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Desde" className="filter-group">
          <input
            type="date"
            value={filters.startDate}
            max={filters.endDate || undefined}
            onChange={e => update({ startDate: e.target.value })}
          />
        </Field>

        <Field label="Hasta" className="filter-group">
          <input
            type="date"
            value={filters.endDate}
            min={filters.startDate || undefined}
            onChange={e => update({ endDate: e.target.value })}
          />
        </Field>

        <Field label="Ordenar por" className="filter-group">
          <select
            value={filters.sortBy}
            onChange={e => update({ sortBy: e.target.value as SortOption })}
          >
            <option value="date-desc">Fecha (más recientes)</option>
            <option value="date-asc">Fecha (más antiguos)</option>
            <option value="amount-desc">Monto (mayor a menor)</option>
            <option value="amount-asc">Monto (menor a mayor)</option>
          </select>
        </Field>

        {activeFilterCount > 0 && (
          <button
            type="button"
            className="clear-filters-button"
            onClick={() => update({ ...EMPTY_FILTERS, sortBy: filters.sortBy })}
          >
            Limpiar filtros
          </button>
        )}
      </div>

      {loading ? (
        <p className="empty-state">Cargando movimientos...</p>
      ) : transactions.length === 0 ? (
        <div className="empty-state">
          <span aria-hidden="true">▤</span>
          <h3>
            {activeFilterCount > 0 ? 'No hay movimientos con estos filtros' : 'Aún no tienes movimientos'}
          </h3>
          <p>
            {activeFilterCount > 0
              ? 'Prueba cambiando o limpiando los filtros aplicados.'
              : 'Registra tu primer ingreso o gasto para comenzar.'}
          </p>
          {activeFilterCount > 0 ? (
            <button
              type="button"
              className="secondary-button"
              onClick={() => update({ ...EMPTY_FILTERS, sortBy: filters.sortBy })}
            >
              Limpiar filtros
            </button>
          ) : (
            <button type="button" className="primary-button" onClick={onCreate}>
              Registrar movimiento
            </button>
          )}
        </div>
      ) : (
        <>
          <div className="transaction-list">
            {visible.map(t => (
              <TransactionRow
                key={t.id}
                transaction={t}
                onEdit={() => onEdit(t)}
                onDelete={() => onDelete(t)}
              />
            ))}
          </div>

          {transactions.length > visibleCount && (
            <div style={{ textAlign: 'center', marginTop: '18px' }}>
              <button
                type="button"
                className="secondary-button"
                onClick={() => setVisibleCount(prev => prev + PAGE_SIZE)}
              >
                Ver más movimientos ({transactions.length - visibleCount} restantes)
              </button>
            </div>
          )}
        </>
      )}
    </section>
  )
})

function TransactionRow({
  transaction: t,
  onEdit,
  onDelete
}: {
  transaction: Transaction
  onEdit: () => void
  onDelete: () => Promise<ActionResult>
}) {
  const [confirming, setConfirming] = useState(false)
  const [deleting, setDeleting] = useState(false)

  const handleDelete = async () => {
    setDeleting(true)
    const error = await onDelete()
    if (error) setDeleting(false)
  }

  return (
    <article className="transaction-row">
      <div className={`transaction-icon ${t.type}`} aria-hidden="true">
        {t.type === 'income' ? '↗' : '↘'}
      </div>
      <div className="transaction-description">
        <strong>
          {t.description}
          {t.is_recurring && (
            <span className="recurring-tag">
              ↻ {t.recurrence_frequency === 'biweekly' ? 'Quincenal' : 'Mensual'}
            </span>
          )}
        </strong>
        <small>
          {t.category} · {t.transaction_date}
        </small>
      </div>
      <strong className={t.type === 'income' ? 'income-text' : 'expense-text'}>
        {t.type === 'income' ? '+' : '-'}
        {formatCurrencyValue(t.amount, t.currency)}
      </strong>

      {confirming ? (
        <div className="header-actions">
          <button
            type="button"
            className="delete-button"
            onClick={handleDelete}
            disabled={deleting}
            aria-label={`Confirmar eliminación de ${t.description}`}
          >
            {deleting ? '...' : 'Sí'}
          </button>
          <button
            type="button"
            className="close-button"
            onClick={() => setConfirming(false)}
            disabled={deleting}
            aria-label="Cancelar eliminación"
          >
            No
          </button>
        </div>
      ) : (
        <>
          <button
            type="button"
            className="edit-button"
            onClick={onEdit}
            title="Editar movimiento"
            aria-label={`Editar ${t.description}`}
          >
            ✎
          </button>
          <button
            type="button"
            className="delete-button"
            onClick={() => setConfirming(true)}
            title="Eliminar movimiento"
            aria-label={`Eliminar ${t.description}`}
          >
            ✕
          </button>
        </>
      )}
    </article>
  )
}
