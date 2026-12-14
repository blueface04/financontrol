import type { Borders, Cell, Fill, Font, Workbook, Worksheet } from 'exceljs'
import type { Currency, Transaction } from '../types'
import { getCategoryBreakdown, sumByType } from './finance'
import { getTodayISO } from './money'
import { describePeriod, longDate, type ReportPeriod } from './reportFormat'

export type ExcelOptions = {
  /** Título del documento, por ejemplo "Reporte financiero". */
  title: string
  period: ReportPeriod
  /** Nombre de quien descarga el reporte. */
  owner?: string
  fileName: string
}

// Colores de la marca (ARGB, como los pide Excel).
export const NAVY = 'FF0B1424'
export const GOLD = 'FFD9BC82'
// Dorado claro para las barras: el porcentaje encima se lee bien.
export const GOLD_SOFT = 'FFEEDDB6'
export const TEXT = 'FF0D1828'
export const TEXT_2 = 'FF4C5A70'
export const LINE = 'FFE2E6EC'
export const ZEBRA = 'FFF7F8FA'
export const PANEL = 'FFF3F1EA'
export const INCOME = 'FF1F8A63'
export const EXPENSE = 'FFC3414A'
export const WHITE = 'FFFFFFFF'

const FONT = 'Calibri'
const LAST_COL = 6 // A:F

export const solid = (argb: string): Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } })
export const font = (extra: Partial<Font> = {}): Partial<Font> => ({
  name: FONT,
  size: 11,
  color: { argb: TEXT },
  ...extra
})
export const bottomLine = (argb = LINE, style: 'thin' | 'medium' = 'thin'): Partial<Borders> => ({
  bottom: { style, color: { argb } }
})

/** Símbolo que usa la app para cada moneda: RD$, US$, €. */
const currencySymbol = (currency: Currency) =>
  new Intl.NumberFormat('es-DO', { style: 'currency', currency })
    .formatToParts(0)
    .find(p => p.type === 'currency')?.value ?? currency

/** Formato de número de Excel con el símbolo de la moneda y negativos con signo. */
const moneyFormat = (currency: Currency) => {
  const s = currencySymbol(currency).replace(/"/g, '')
  return `"${s}"#,##0.00;-"${s}"#,##0.00;"${s}"0.00`
}

/** YYYY-MM-DD → fecha real de Excel (a mediodía UTC: ningún huso horario cambia el día). */
export const excelDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1, d, 12))
}

/**
 * Una sola hoja, de arriba abajo: encabezado, datos del reporte, resumen por
 * moneda, gastos por categoría y el detalle de movimientos. La tabla del
 * detalle usa los mismos títulos que el importador, así que el archivo se
 * puede volver a subir a FinanControl tal cual.
 */
const buildReport = (sheet: Worksheet, list: Transaction[], options: ExcelOptions) => {
  sheet.columns = [
    { width: 18 }, // A  Fecha / Moneda / Categoría
    { width: 40 }, // B  Descripción / Balance / % del gasto
    { width: 20 }, // C  Categoría / Ingresos / Total
    { width: 18 }, // D  Tipo / Gastos / Moneda
    { width: 18 }, // E  Moneda / Movimientos
    { width: 18 } // F  Monto
  ]
  sheet.views = [{ showGridLines: false }]

  let r = 1
  const row = (height: number) => {
    sheet.getRow(r).height = height
    return r++
  }
  const fillRow = (n: number, argb: string, to = LAST_COL) => {
    for (let c = 1; c <= to; c++) sheet.getCell(n, c).fill = solid(argb)
  }

  // ---------- Encabezado ----------
  fillRow(row(12), NAVY)
  const titleRow = row(30)
  fillRow(titleRow, NAVY)
  sheet.mergeCells(titleRow, 1, titleRow, LAST_COL)
  const brand = sheet.getCell(titleRow, 1)
  brand.value = 'FinanControl'
  brand.font = font({ size: 20, bold: true, color: { argb: WHITE } })
  brand.alignment = { vertical: 'middle', indent: 1 }

  const subtitleRow = row(20)
  fillRow(subtitleRow, NAVY)
  sheet.mergeCells(subtitleRow, 1, subtitleRow, LAST_COL)
  const subtitle = sheet.getCell(subtitleRow, 1)
  subtitle.value = options.title
  subtitle.font = font({ size: 12, color: { argb: GOLD } })
  subtitle.alignment = { vertical: 'top', indent: 1 }

  fillRow(row(10), NAVY)
  fillRow(row(4), GOLD)
  row(14)

  // ---------- Datos del reporte ----------
  const details: [string, string | number][] = [
    ['Período', describePeriod(options.period)],
    ...(options.owner ? ([['Preparado para', options.owner]] as [string, string][]) : []),
    ['Generado el', longDate(getTodayISO())],
    ['Movimientos', list.length]
  ]
  details.forEach(([label, value]) => {
    const n = row(18)
    const l = sheet.getCell(n, 1)
    l.value = label
    l.font = font({ color: { argb: TEXT_2 } })
    l.alignment = { indent: 1 }
    sheet.mergeCells(n, 2, n, LAST_COL)
    const v = sheet.getCell(n, 2)
    v.value = value
    v.font = font({ bold: true })
    v.alignment = { horizontal: 'left', indent: 1 }
  })

  const section = (text: string) => {
    row(14)
    const n = row(24)
    const cell = sheet.getCell(n, 1)
    cell.value = text
    cell.font = font({ size: 13, bold: true, color: { argb: NAVY } })
    cell.alignment = { vertical: 'bottom' }
  }

  const tableHeader = (labels: string[], align: ('left' | 'right')[]) => {
    const n = row(22)
    labels.forEach((label, i) => {
      const cell: Cell = sheet.getCell(n, i + 1)
      cell.value = label
      cell.fill = solid(NAVY)
      cell.font = font({ bold: true, color: { argb: WHITE } })
      cell.alignment = { vertical: 'middle', horizontal: align[i] ?? 'left', indent: 1 }
      cell.border = bottomLine(GOLD, 'medium')
    })
    return n
  }

  const bodyCell = (n: number, col: number, opts: { format?: string; color?: string; bold?: boolean; right?: boolean } = {}) => {
    const cell = sheet.getCell(n, col)
    cell.font = font({ bold: opts.bold, color: { argb: opts.color ?? TEXT } })
    cell.border = bottomLine()
    cell.alignment = { vertical: 'middle', horizontal: opts.right ? 'right' : 'left', indent: 1 }
    if (opts.format) cell.numFmt = opts.format
    return cell
  }

  // Las filas del detalle se conocen de antemano: las fórmulas de arriba las usan.
  const currencies = [...new Set(list.map(t => t.currency))].sort()
  const withExpenses = currencies.filter(c => list.some(t => t.currency === c && t.type === 'expense'))
  const categoryRows = withExpenses.reduce(
    (total, c) => total + getCategoryBreakdown(list.filter(t => t.currency === c)).length,
    0
  )
  // Cada sección ocupa 2 filas (espacio + título), su cabecera 1 y luego sus filas.
  const summaryRows = 2 + 1 + currencies.length
  const categoryBlock = withExpenses.length > 0 ? 2 + 1 + categoryRows : 0
  const detailHeaderRow = r + summaryRows + categoryBlock + 2
  const firstMove = detailHeaderRow + 1
  const lastMove = Math.max(firstMove + list.length - 1, firstMove)
  const col = (letter: string) => `$${letter}$${firstMove}:$${letter}$${lastMove}`
  const categoryRange = col('C')
  const typeRange = col('D')
  const currencyRange = col('E')
  const amountRange = col('F')

  // ---------- Resumen por moneda ----------
  section('Resumen por moneda')
  tableHeader(['Moneda', 'Balance', 'Ingresos', 'Gastos', 'Movimientos'], ['left', 'right', 'right', 'right', 'right'])
  const expenseCell = new Map<Currency, string>()
  currencies.forEach(currency => {
    const own = list.filter(t => t.currency === currency)
    const { income, expense, balance } = sumByType(own)
    const fmt = moneyFormat(currency)
    const n = row(24)
    const cur = `$A$${n}`

    bodyCell(n, 1, { bold: true }).value = currency
    const balanceCell = bodyCell(n, 2, { format: fmt, color: balance < 0 ? EXPENSE : NAVY, bold: true, right: true })
    balanceCell.value = { formula: `C${n}-D${n}`, result: balance }
    balanceCell.font = font({ size: 13, bold: true, color: { argb: balance < 0 ? EXPENSE : NAVY } })
    bodyCell(n, 3, { format: fmt, color: INCOME, bold: true, right: true }).value = {
      formula: `SUMIFS(${amountRange},${currencyRange},${cur},${typeRange},"Ingreso")`,
      result: income
    }
    bodyCell(n, 4, { format: fmt, color: EXPENSE, bold: true, right: true }).value = {
      formula: `-SUMIFS(${amountRange},${currencyRange},${cur},${typeRange},"Gasto")`,
      result: expense
    }
    bodyCell(n, 5, { format: '0', right: true }).value = {
      formula: `COUNTIF(${currencyRange},${cur})`,
      result: own.length
    }
    fillRow(n, PANEL, 5)
    expenseCell.set(currency, `$D$${n}`)
  })

  // ---------- Gastos por categoría ----------
  if (withExpenses.length > 0) {
    section('Gastos por categoría')
    tableHeader(['Categoría', '% del gasto', 'Total', 'Moneda'], ['left', 'left', 'right', 'left'])
    const firstCategory = r
    let i = 0
    withExpenses.forEach(currency => {
      const own = list.filter(t => t.currency === currency)
      const total = sumByType(own).expense
      const totalRef = expenseCell.get(currency)
      getCategoryBreakdown(own).forEach(cat => {
        const n = row(20)
        bodyCell(n, 1).value = cat.name
        bodyCell(n, 2, { format: '0.0%', bold: true }).value = {
          formula: `IF(${totalRef}=0,0,C${n}/${totalRef})`,
          result: total > 0 ? cat.value / total : 0
        }
        bodyCell(n, 3, { format: moneyFormat(currency), bold: true, right: true }).value = {
          formula: `-SUMIFS(${amountRange},${currencyRange},D${n},${categoryRange},A${n},${typeRange},"Gasto")`,
          result: cat.value
        }
        bodyCell(n, 4, { color: TEXT_2 }).value = currency
        if (i++ % 2 === 1) fillRow(n, ZEBRA, 4)
      })
    })

    // Barra dentro de la celda del porcentaje, para leer el reparto de un vistazo.
    sheet.addConditionalFormatting({
      ref: `B${firstCategory}:B${r - 1}`,
      rules: [
        {
          type: 'dataBar',
          priority: 1,
          minLength: 0,
          maxLength: 100,
          gradient: false,
          border: false,
          showValue: true,
          color: { argb: GOLD_SOFT },
          cfvo: [{ type: 'num', value: 0 }, { type: 'max' }]
        } as never
      ]
    })
  }

  // ---------- Detalle de movimientos ----------
  section('Detalle de movimientos')
  const header = tableHeader(
    ['Fecha', 'Descripción', 'Categoría', 'Tipo', 'Moneda', 'Monto'],
    ['left', 'left', 'left', 'left', 'left', 'right']
  )
  if (header !== detailHeaderRow) throw new Error('Filas del reporte desalineadas')

  list.forEach((t, i) => {
    const income = t.type === 'income'
    const n = row(20)
    const cells = [
      excelDate(t.transaction_date),
      t.description,
      t.category,
      income ? 'Ingreso' : 'Gasto',
      t.currency,
      income ? t.amount : -t.amount
    ]
    cells.forEach((value, c) => {
      const cell = bodyCell(n, c + 1, { color: TEXT_2 })
      cell.value = value
      if (i % 2 === 1) cell.fill = solid(ZEBRA)
    })
    sheet.getCell(n, 1).numFmt = 'dd/mm/yyyy'
    sheet.getCell(n, 2).font = font()
    sheet.getCell(n, 2).alignment = { vertical: 'middle', indent: 1, wrapText: true }
    const amount = sheet.getCell(n, 6)
    amount.numFmt = moneyFormat(t.currency)
    amount.font = font({ bold: true, color: { argb: income ? INCOME : EXPENSE } })
    amount.alignment = { vertical: 'middle', horizontal: 'right', indent: 1 }
  })

  // Nada debajo de la tabla: el importador leería esas filas como movimientos.
  sheet.autoFilter = { from: { row: header, column: 1 }, to: { row: Math.max(r - 1, header), column: LAST_COL } }

  sheet.pageSetup = {
    orientation: 'portrait',
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    printTitlesRow: `${header}:${header}`,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.7, header: 0.3, footer: 0.3 }
  }
  sheet.headerFooter.oddFooter = `&L&8FinanControl  |  ${options.title}&R&8Página &P de &N`
}

export const exportToExcel = async (list: Transaction[], options: ExcelOptions) => {
  // exceljs pesa bastante: se descarga solo al exportar.
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'FinanControl'
  workbook.created = new Date()
  workbook.title = options.title
  workbook.calcProperties.fullCalcOnLoad = true

  const sheet = workbook.addWorksheet('Reporte', { properties: { tabColor: { argb: NAVY } } })
  buildReport(sheet, list, options)

  await saveWorkbook(workbook, options.fileName)
}

/** Descarga el libro en el navegador. */
export const saveWorkbook = async (workbook: Workbook, fileName: string) => {
  const buffer = await workbook.xlsx.writeBuffer()
  const blob = new Blob([buffer], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
