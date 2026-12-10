import { useState, type FormEvent } from 'react'
import { BUDGET_CATEGORIES, MONTHS, TRANSACTION_CATEGORIES } from '../constants'
import type {
  ActionResult,
  Budget,
  BudgetInput,
  Currency,
  GoalInput,
  RecurrenceFrequency,
  SavingsGoal,
  Transaction,
  TransactionInput,
  TransactionType
} from '../types'
import { getTodayISO, roundMoney } from '../utils/money'
import { CurrencySelect, Field, Modal } from './ui'

type ModalProps<TItem, TInput> = {
  initial: TItem | null
  defaultCurrency: Currency
  onSave: (input: TInput) => Promise<ActionResult>
  onClose: () => void
}

/** Envío común: valida, guarda y muestra el error dentro del modal si falla. */
function useSubmit<TInput>(onSave: (input: TInput) => Promise<ActionResult>) {
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const submit = async (build: () => TInput | string) => {
    const result = build()
    if (typeof result === 'string') {
      setError(result)
      return
    }
    setError('')
    setSaving(true)
    const saveError = await onSave(result)
    setSaving(false)
    if (saveError) setError(saveError)
  }

  return { saving, error, submit }
}

const parsePositive = (value: string) => {
  const n = Number(value)
  return Number.isFinite(n) && n > 0 ? roundMoney(n) : null
}

// ---------- Movimiento ----------

export function TransactionModal({
  initial,
  defaultCurrency,
  onSave,
  onClose
}: ModalProps<Transaction, TransactionInput>) {
  const [type, setType] = useState<TransactionType>(initial?.type ?? 'income')
  const [description, setDescription] = useState(initial?.description ?? '')
  const [amount, setAmount] = useState(initial ? String(initial.amount) : '')
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? defaultCurrency)
  const [category, setCategory] = useState(initial?.category ?? 'Otros')
  const [date, setDate] = useState(() => initial?.transaction_date ?? getTodayISO())
  const [isRecurring, setIsRecurring] = useState(Boolean(initial?.is_recurring))
  const [frequency, setFrequency] = useState<RecurrenceFrequency>(
    initial?.recurrence_frequency ?? 'monthly'
  )
  const { saving, error, submit } = useSubmit(onSave)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    submit(() => {
      const parsedAmount = parsePositive(amount)
      if (!description.trim()) return 'Escribe una descripción.'
      if (parsedAmount === null) return 'Escribe un monto válido mayor a 0.'
      if (!date) return 'Selecciona una fecha.'
      return {
        type,
        description: description.trim(),
        amount: parsedAmount,
        currency,
        category,
        transaction_date: date,
        is_recurring: isRecurring,
        recurrence_frequency: isRecurring ? frequency : null
      }
    })
  }

  return (
    <Modal
      title={initial ? 'Editar movimiento' : 'Nuevo movimiento'}
      description={
        initial ? 'Modifica los datos del movimiento seleccionado.' : 'Registra un ingreso o un gasto.'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="transaction-form">
        <Field label="Tipo de movimiento">
          <select value={type} onChange={e => setType(e.target.value as TransactionType)}>
            <option value="income">Ingreso</option>
            <option value="expense">Gasto</option>
          </select>
        </Field>

        <Field label="Descripción">
          <input
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Ej. Salario o supermercado"
            maxLength={120}
            required
          />
        </Field>

        <Field label="Monto">
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={amount}
            onChange={e => setAmount(e.target.value)}
            placeholder="0.00"
            required
          />
        </Field>

        <Field label="Moneda">
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>

        <Field label="Categoría">
          <select value={category} onChange={e => setCategory(e.target.value)}>
            {TRANSACTION_CATEGORIES.map(cat => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Fecha">
          <input type="date" value={date} onChange={e => setDate(e.target.value)} required />
        </Field>

        <div className="form-group full-span">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={isRecurring}
              onChange={e => setIsRecurring(e.target.checked)}
            />
            <span>Es un pago o ingreso fijo (te recordaremos registrarlo cada mes)</span>
          </label>
        </div>

        {isRecurring && (
          <Field label="Frecuencia de repetición" className="form-group full-span">
            <select
              value={frequency}
              onChange={e => setFrequency(e.target.value as RecurrenceFrequency)}
            >
              <option value="monthly">Mensual (1 vez al mes)</option>
              <option value="biweekly">Quincenal (2 veces al mes)</option>
            </select>
          </Field>
        )}

        {initial?.is_recurring && !isRecurring && (
          <div className="warning-message full-span">
            Al desmarcarlo dejarás de recibir el recordatorio de este movimiento fijo.
          </div>
        )}

        {error && <div className="error-message full-span">{error}</div>}

        <button className="primary-button" disabled={saving}>
          {saving ? 'Guardando...' : initial ? 'Guardar cambios' : 'Guardar movimiento'}
        </button>
      </form>
    </Modal>
  )
}

// ---------- Presupuesto ----------

export function BudgetModal({
  initial,
  defaultCurrency,
  onSave,
  onClose
}: ModalProps<Budget, BudgetInput>) {
  const [category, setCategory] = useState(initial?.category ?? 'Alimentación')
  const [limit, setLimit] = useState(initial ? String(initial.monthly_limit) : '')
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? defaultCurrency)
  const [month, setMonth] = useState(() => initial?.month ?? new Date().getMonth() + 1)
  const [year, setYear] = useState(() => initial?.year ?? new Date().getFullYear())
  const { saving, error, submit } = useSubmit(onSave)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    submit(() => {
      const parsedLimit = parsePositive(limit)
      if (parsedLimit === null) return 'Escribe un límite de presupuesto válido.'
      // La base de datos exige year >= 2020.
      if (!Number.isInteger(year) || year < 2020 || year > 2100) {
        return 'Escribe un año entre 2020 y 2100.'
      }
      return { category, monthly_limit: parsedLimit, currency, month, year }
    })
  }

  return (
    <Modal
      title={initial ? 'Editar presupuesto' : 'Nuevo presupuesto'}
      description={
        initial
          ? 'Modifica el límite o período del presupuesto seleccionado.'
          : 'Establece un límite para tus gastos mensuales.'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="transaction-form">
        <Field label="Categoría">
          <select value={category} onChange={e => setCategory(e.target.value)}>
            {BUDGET_CATEGORIES.map(cat => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Límite mensual">
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={limit}
            onChange={e => setLimit(e.target.value)}
            placeholder="Ej. 5000"
            required
          />
        </Field>

        <Field label="Moneda">
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>

        <Field label="Mes">
          <select value={month} onChange={e => setMonth(Number(e.target.value))}>
            {MONTHS.map((name, index) => (
              <option key={name} value={index + 1}>
                {name}
              </option>
            ))}
          </select>
        </Field>

        <Field label="Año" className="form-group full-span">
          <input
            type="number"
            min="2020"
            max="2100"
            value={year}
            onChange={e => setYear(Number(e.target.value))}
            required
          />
        </Field>

        {error && <div className="error-message full-span">{error}</div>}

        <button className="primary-button" disabled={saving}>
          {saving ? 'Guardando...' : initial ? 'Guardar cambios' : 'Guardar presupuesto'}
        </button>
      </form>
    </Modal>
  )
}

// ---------- Meta de ahorro ----------

export function GoalModal({
  initial,
  defaultCurrency,
  onSave,
  onClose
}: ModalProps<SavingsGoal, GoalInput>) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [target, setTarget] = useState(initial ? String(initial.target_amount) : '')
  const [current, setCurrent] = useState(initial ? String(initial.current_amount) : '0')
  const [currency, setCurrency] = useState<Currency>(initial?.currency ?? defaultCurrency)
  const [targetDate, setTargetDate] = useState(initial?.target_date ?? '')
  const { saving, error, submit } = useSubmit(onSave)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    submit(() => {
      const parsedTarget = parsePositive(target)
      const parsedCurrent = Number(current || 0)
      if (!title.trim()) return 'Escribe un nombre para tu meta de ahorro.'
      if (parsedTarget === null) return 'Escribe un monto objetivo válido mayor a 0.'
      if (!Number.isFinite(parsedCurrent) || parsedCurrent < 0) {
        return 'El ahorro actual no puede ser negativo.'
      }
      return {
        title: title.trim(),
        target_amount: parsedTarget,
        current_amount: roundMoney(parsedCurrent),
        currency,
        target_date: targetDate || null
      }
    })
  }

  return (
    <Modal
      title={initial ? 'Editar meta de ahorro' : 'Nueva meta de ahorro'}
      description={
        initial
          ? 'Actualiza los detalles de tu objetivo financiero.'
          : 'Define un objetivo y haz seguimiento a tu progreso.'
      }
      onClose={onClose}
    >
      <form onSubmit={handleSubmit} className="transaction-form">
        <Field label="Nombre de la meta" className="form-group full-span">
          <input
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Ej. Fondo de emergencia o viaje"
            maxLength={80}
            required
          />
        </Field>

        <Field label="Monto objetivo">
          <input
            type="number"
            min="0.01"
            step="0.01"
            value={target}
            onChange={e => setTarget(e.target.value)}
            placeholder="Ej. 50000"
            required
          />
        </Field>

        <Field label="Ahorro actual">
          <input
            type="number"
            min="0"
            step="0.01"
            value={current}
            onChange={e => setCurrent(e.target.value)}
            placeholder="0.00"
            required
          />
        </Field>

        <Field label="Moneda">
          <CurrencySelect value={currency} onChange={setCurrency} />
        </Field>

        <Field label="Fecha objetivo (opcional)">
          <input type="date" value={targetDate} onChange={e => setTargetDate(e.target.value)} />
        </Field>

        {error && <div className="error-message full-span">{error}</div>}

        <button className="primary-button" disabled={saving}>
          {saving ? 'Guardando...' : initial ? 'Guardar cambios' : 'Guardar meta'}
        </button>
      </form>
    </Modal>
  )
}
