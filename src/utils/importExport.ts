import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { TRANSACTION_CATEGORIES, isCurrency } from '../constants'
import type { Currency, Transaction, TransactionInput, TransactionType } from '../types'
import { formatCurrencyValue, roundMoney, toISODate } from './money'
import { sumByType } from './finance'

// ---------- Importación ----------

const normalizeText = (value: unknown) =>
  String(value ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .trim()
    .toLowerCase()

/** Busca el valor de una columna aceptando variantes con/sin tilde y en inglés. */
const pick = (row: Record<string, unknown>, names: string[]) => {
  const wanted = names.map(normalizeText)
  const key = Object.keys(row).find(k => wanted.includes(normalizeText(k)))
  return key === undefined ? undefined : row[key]
}

const INCOME_WORDS = ['ingreso', 'ingresos', 'income', 'entrada', 'credito']
const EXPENSE_WORDS = ['gasto', 'gastos', 'expense', 'egreso', 'egresos', 'salida', 'debito']

export const parseType = (raw: unknown): TransactionType | null => {
  const value = normalizeText(raw)
  if (INCOME_WORDS.includes(value)) return 'income'
  if (EXPENSE_WORDS.includes(value)) return 'expense'
  return null
}

/** Acepta 1500, "1500.50", "1,500.50", "RD$ 1,500", "1.500,50" y "-200". */
export const parseAmount = (raw: unknown): number | null => {
  if (typeof raw === 'number') return Number.isFinite(raw) ? raw : null
  let text = String(raw ?? '').replace(/[^\d.,-]/g, '')
  if (!text) return null

  const hasComma = text.includes(',')
  const hasDot = text.includes('.')

  if (hasComma && hasDot) {
    // El separador que aparece último es el decimal: 1,500.50 o 1.500,50
    text =
      text.lastIndexOf(',') > text.lastIndexOf('.')
        ? text.replace(/\./g, '').replace(',', '.')
        : text.replace(/,/g, '')
  } else if (hasComma) {
    // "1,200" o "1,200,000" son miles; "12,5" es decimal.
    text = /^-?\d{1,3}(,\d{3})+$/.test(text) ? text.replace(/,/g, '') : text.replace(',', '.')
  } else if ((text.match(/\./g) ?? []).length > 1) {
    // "1.500.000" son miles.
    text = text.replace(/\./g, '')
  }

  const value = Number(text)
  return Number.isFinite(value) ? value : null
}

/** Acepta fechas reales de Excel, YYYY-MM-DD y DD/MM/YYYY. */
export const parseDate = (raw: unknown): string | null => {
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) return toISODate(raw)

  const text = String(raw ?? '').trim()
  let match = text.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/)
  if (match) return buildDate(+match[1], +match[2], +match[3])

  match = text.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/)
  if (match) return buildDate(+match[3], +match[2], +match[1])

  return null
}

const buildDate = (y: number, m: number, d: number) => {
  const date = new Date(y, m - 1, d, 12)
  if (date.getFullYear() !== y || date.getMonth() !== m - 1 || date.getDate() !== d) return null
  return toISODate(date)
}

const matchCategory = (raw: unknown) => {
  const value = normalizeText(raw)
  return TRANSACTION_CATEGORIES.find(c => normalizeText(c) === value) ?? 'Otros'
}

export type ImportResult = {
  rows: TransactionInput[]
  skipped: { row: number; reason: string }[]
}

export const parseImportRows = (
  rows: Record<string, unknown>[],
  fallbackCurrency: Currency
): ImportResult => {
  const result: ImportResult = { rows: [], skipped: [] }

  rows.forEach((row, index) => {
    const rowNumber = index + 2 // +1 por la cabecera, +1 porque Excel empieza en 1
    const skip = (reason: string) => result.skipped.push({ row: rowNumber, reason })

    // 200 = límite de la base de datos (transactions_description_length).
    const description = String(pick(row, ['Descripción', 'description']) ?? '').trim().slice(0, 200)
    if (!description) return skip('sin descripción')

    const amount = parseAmount(pick(row, ['Monto', 'amount', 'Importe']))
    if (amount === null || amount === 0) return skip('monto inválido')

    const rawType = pick(row, ['Tipo', 'type'])
    let type = parseType(rawType)
    if (!type) {
      if (normalizeText(rawType)) return skip(`tipo desconocido "${String(rawType)}"`)
      // Sin columna de tipo: el signo del monto decide.
      type = amount < 0 ? 'expense' : 'income'
    }

    const rawCurrency = String(pick(row, ['Moneda', 'currency']) ?? '').trim().toUpperCase()
    const currency = rawCurrency || fallbackCurrency
    if (!isCurrency(currency)) return skip(`moneda no soportada "${rawCurrency}"`)

    const rawDate = pick(row, ['Fecha', 'date', 'transaction_date'])
    const date = parseDate(rawDate)
    if (!date) return skip(`fecha inválida "${String(rawDate ?? '')}"`)

    result.rows.push({
      type,
      description,
      amount: roundMoney(Math.abs(amount)),
      currency,
      category: matchCategory(pick(row, ['Categoría', 'category'])),
      transaction_date: date,
      is_recurring: false,
      recurrence_frequency: null
    })
  })

  return result
}

export const readSpreadsheet = async (file: File) => {
  const buffer = await file.arrayBuffer()
  // cellDates: las celdas de fecha llegan como Date y no como número de serie.
  const workbook = XLSX.read(buffer, { type: 'array', cellDates: true })
  const sheet = workbook.Sheets[workbook.SheetNames[0]]
  return XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { raw: true })
}

// ---------- Exportación ----------

export const exportToExcel = (list: Transaction[], fileSuffix: string) => {
  const data = list.map(t => ({
    Descripción: t.description,
    Tipo: t.type === 'income' ? 'Ingreso' : 'Gasto',
    Categoría: t.category,
    Monto: t.amount,
    Moneda: t.currency,
    Fecha: t.transaction_date
  }))

  const worksheet = XLSX.utils.json_to_sheet(data)
  const workbook = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(workbook, worksheet, 'Movimientos')
  XLSX.writeFile(workbook, `FinanControl_${fileSuffix}.xlsx`)
}

export const exportToPDF = (
  list: Transaction[],
  options: { currency: Currency; periodLabel: string; fileName?: string }
) => {
  const { income, expense, balance } = sumByType(list)
  const money = (v: number) => formatCurrencyValue(v, options.currency)
  const doc = new jsPDF()

  doc.setFontSize(20)
  doc.text('FinanControl', 14, 20)
  doc.setFontSize(12)
  doc.text('Reporte financiero', 14, 30)
  doc.setFontSize(10)
  doc.text(`Período: ${options.periodLabel}`, 14, 39)
  doc.text(`Moneda: ${options.currency}`, 14, 46)
  doc.text(`Total de ingresos: ${money(income)}`, 14, 58)
  doc.text(`Total de gastos: ${money(expense)}`, 14, 65)
  doc.text(`Balance: ${money(balance)}`, 14, 72)

  autoTable(doc, {
    startY: 82,
    head: [['Descripción', 'Tipo', 'Categoría', 'Monto', 'Fecha']],
    body: list.map(t => [
      t.description,
      t.type === 'income' ? 'Ingreso' : 'Gasto',
      t.category,
      formatCurrencyValue(t.amount, t.currency),
      t.transaction_date
    ]),
    styles: { fontSize: 8 },
    headStyles: { fillColor: [2, 132, 199] }
  })

  doc.save(options.fileName ?? 'FinanControl_Reporte_Financiero.pdf')
}
