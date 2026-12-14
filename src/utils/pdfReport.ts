import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { Currency, Transaction } from '../types'
import { getCategoryBreakdown, sumByType } from './finance'
import { formatCurrencyValue, getTodayISO, sumAmounts } from './money'

// Colores de la marca en versión para papel (fondo blanco).
type RGB = [number, number, number]
const NAVY: RGB = [11, 20, 36]
const NAVY_SOFT: RGB = [150, 163, 185]
const GOLD: RGB = [217, 188, 130]
const GOLD_DEEP: RGB = [142, 106, 43]
const TEXT: RGB = [13, 24, 40]
const TEXT_2: RGB = [76, 90, 112]
const TEXT_3: RGB = [122, 135, 155]
const LINE: RGB = [226, 230, 236]
const PANEL: RGB = [246, 247, 249]
const INCOME: RGB = [31, 138, 99]
const EXPENSE: RGB = [195, 65, 74]

const PAGE_W = 210
const PAGE_H = 297
const MARGIN = 16
const CONTENT_W = PAGE_W - MARGIN * 2
const MAX_CATEGORIES = 6

export type PdfPeriod = { start?: string; end?: string } | 'all'

export type PdfOptions = {
  currency: Currency
  period: PdfPeriod
  /** Título del documento, por ejemplo "Reporte financiero". */
  title?: string
  /** Nombre de quien descarga el reporte. */
  owner?: string
  fileName?: string
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']
const MONTHS_LONG = [
  'enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio',
  'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'
]

/** 2026-01-05 → 05/01/2026 */
const shortDate = (iso: string) => {
  const [y, m, d] = iso.split('-')
  return `${d}/${m}/${y}`
}

/** 2026-01-05 → 5 ene 2026 */
const mediumDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} ${MONTHS[m - 1]} ${y}`
}

/** 2026-01-05 → 5 de enero de 2026 */
const longDate = (iso: string) => {
  const [y, m, d] = iso.split('-').map(Number)
  return `${d} de ${MONTHS_LONG[m - 1]} de ${y}`
}

export const describePeriod = (period: PdfPeriod) => {
  if (period === 'all') return 'Todo el historial'
  const { start, end } = period
  if (start && end) return `${mediumDate(start)} al ${mediumDate(end)}`
  if (start) return `Desde el ${mediumDate(start)}`
  if (end) return `Hasta el ${mediumDate(end)}`
  return 'Todo el historial'
}

// Las fuentes estándar del PDF no tienen los espacios finos que a veces usa Intl.
const pdfSafe = (text: string) => text.replace(/[  ]/g, ' ').replace(/−/g, '-')

export const exportToPDF = (list: Transaction[], options: PdfOptions) => {
  const { currency } = options
  const money = (v: number) => pdfSafe(formatCurrencyValue(v, currency))
  const { income, expense, balance } = sumByType(list)
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const title = options.title ?? 'Reporte financiero'

  const fill = (c: RGB) => doc.setFillColor(c[0], c[1], c[2])
  const stroke = (c: RGB) => doc.setDrawColor(c[0], c[1], c[2])
  const ink = (c: RGB) => doc.setTextColor(c[0], c[1], c[2])
  const font = (size: number, style: 'normal' | 'bold' = 'normal') => {
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
  }

  // ---------- Encabezado ----------
  const HEADER_H = 38
  fill(NAVY)
  doc.rect(0, 0, PAGE_W, HEADER_H, 'F')
  fill(GOLD)
  doc.rect(0, HEADER_H, PAGE_W, 1.2, 'F')

  // Monograma
  fill(GOLD)
  doc.roundedRect(MARGIN, 11, 16, 16, 3, 3, 'F')
  font(11, 'bold')
  ink(NAVY)
  doc.text('FC', MARGIN + 8, 20.6, { align: 'center' })

  font(16, 'bold')
  ink([255, 255, 255])
  doc.text('FinanControl', MARGIN + 21, 18)
  font(10)
  ink(GOLD)
  doc.text(title, MARGIN + 21, 24.5)

  const right = PAGE_W - MARGIN
  font(8)
  ink(NAVY_SOFT)
  doc.text('PERÍODO', right, 15, { align: 'right' })
  font(10, 'bold')
  ink([255, 255, 255])
  doc.text(describePeriod(options.period), right, 20.5, { align: 'right' })
  font(8)
  ink(NAVY_SOFT)
  doc.text(`Generado el ${longDate(getTodayISO())}`, right, 26.5, { align: 'right' })

  let y = HEADER_H + 12

  // ---------- Datos del reporte ----------
  font(9)
  ink(TEXT_2)
  const count = list.length
  const details = [
    options.owner ? `Preparado para ${options.owner}` : null,
    `${count} ${count === 1 ? 'movimiento' : 'movimientos'}`,
    `Moneda ${currency}`
  ].filter(Boolean)
  doc.text(details.join('   |   '), MARGIN, y)
  y += 7

  // ---------- Resumen ----------
  const gap = 5
  const tileW = (CONTENT_W - gap * 2) / 3
  const tileH = 25
  const tiles: { label: string; value: string; color: RGB; accent: RGB }[] = [
    { label: 'Ingresos', value: money(income), color: INCOME, accent: INCOME },
    { label: 'Gastos', value: money(expense), color: EXPENSE, accent: EXPENSE },
    {
      label: 'Balance',
      value: money(balance),
      color: balance < 0 ? EXPENSE : NAVY,
      accent: GOLD_DEEP
    }
  ]

  tiles.forEach((tile, i) => {
    const x = MARGIN + i * (tileW + gap)
    fill(PANEL)
    doc.roundedRect(x, y, tileW, tileH, 2.5, 2.5, 'F')
    fill(tile.accent)
    doc.rect(x, y + 4, 1.2, tileH - 8, 'F')
    font(8.5)
    ink(TEXT_2)
    doc.text(tile.label, x + 6, y + 9)
    font(tile.value.length > 16 ? 12 : 14, 'bold')
    ink(tile.color)
    doc.text(tile.value, x + 6, y + 18.5, { maxWidth: tileW - 9 })
  })
  y += tileH + 12

  // ---------- Gastos por categoría ----------
  const breakdown = getCategoryBreakdown(list)
  if (breakdown.length > 0) {
    const top = breakdown.slice(0, MAX_CATEGORIES)
    const rest = breakdown.slice(MAX_CATEGORIES)
    if (rest.length > 0) {
      top.push({ name: 'Otras categorías', value: sumAmounts(rest.map(r => r.value)) })
    }

    font(11, 'bold')
    ink(TEXT)
    doc.text('Gastos por categoría', MARGIN, y)
    y += 7

    const nameW = 44
    const valueW = 46
    const barX = MARGIN + nameW
    const barW = CONTENT_W - nameW - valueW
    // "Otras categorías" puede sumar más que la primera: la barra más larga manda.
    const max = Math.max(...top.map(c => c.value))

    top.forEach(cat => {
      const share = expense > 0 ? (cat.value / expense) * 100 : 0
      font(9)
      ink(TEXT)
      doc.text(cat.name, MARGIN, y + 3, { maxWidth: nameW - 4 })

      fill(PANEL)
      doc.roundedRect(barX, y, barW, 4, 1, 1, 'F')
      const w = max > 0 ? Math.max((cat.value / max) * barW, 1.5) : 0
      fill(GOLD)
      doc.roundedRect(barX, y, w, 4, 1, 1, 'F')

      font(9, 'bold')
      ink(TEXT)
      doc.text(money(cat.value), right - 13, y + 3, { align: 'right' })
      font(8.5)
      ink(TEXT_3)
      doc.text(`${share.toFixed(share < 10 ? 1 : 0)}%`, right, y + 3, { align: 'right' })
      y += 8
    })
    y += 6
  }

  // ---------- Detalle ----------
  font(11, 'bold')
  ink(TEXT)
  doc.text('Detalle de movimientos', MARGIN, y)
  y += 4

  autoTable(doc, {
    startY: y,
    margin: { left: MARGIN, right: MARGIN, top: 20, bottom: 20 },
    head: [['Fecha', 'Descripción', 'Categoría', 'Tipo', 'Monto']],
    body: list.map(t => {
      const sign = t.type === 'income' ? '+' : '-'
      return [
        shortDate(t.transaction_date),
        t.description,
        t.category,
        t.type === 'income' ? 'Ingreso' : 'Gasto',
        `${sign} ${pdfSafe(formatCurrencyValue(t.amount, t.currency))}`
      ]
    }),
    theme: 'plain',
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      textColor: TEXT,
      cellPadding: { top: 2.6, bottom: 2.6, left: 2.5, right: 2.5 },
      lineColor: LINE,
      overflow: 'linebreak',
      valign: 'middle'
    },
    headStyles: {
      fillColor: NAVY,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8
    },
    alternateRowStyles: { fillColor: [250, 251, 252] },
    bodyStyles: { lineWidth: { bottom: 0.2 } },
    columnStyles: {
      0: { cellWidth: 22, textColor: TEXT_2 },
      1: { cellWidth: 'auto' },
      2: { cellWidth: 34, textColor: TEXT_2 },
      3: { cellWidth: 18, textColor: TEXT_2 },
      4: { cellWidth: 34, halign: 'right', fontStyle: 'bold' }
    },
    didParseCell: data => {
      if (data.section === 'head' && data.column.index === 4) data.cell.styles.halign = 'right'
      if (data.section === 'body' && data.column.index === 4) {
        const row = list[data.row.index]
        data.cell.styles.textColor = row?.type === 'income' ? INCOME : EXPENSE
      }
    },
    // A partir de la segunda página, una franja fina con el nombre y el título.
    didDrawPage: data => {
      if (data.pageNumber === 1) return
      fill(NAVY)
      doc.rect(0, 0, PAGE_W, 11, 'F')
      fill(GOLD)
      doc.rect(0, 11, PAGE_W, 0.6, 'F')
      font(8.5, 'bold')
      ink([255, 255, 255])
      doc.text('FinanControl', MARGIN, 7.2)
      font(8)
      ink(GOLD)
      doc.text(`${title}  |  ${describePeriod(options.period)}`, right, 7.2, { align: 'right' })
    }
  })

  // ---------- Pie de página ----------
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    stroke(LINE)
    doc.setLineWidth(0.2)
    doc.line(MARGIN, PAGE_H - 13, right, PAGE_H - 13)
    font(7.5)
    ink(TEXT_3)
    doc.text('FinanControl  |  financontrol.site', MARGIN, PAGE_H - 8.5)
    doc.text(`Página ${p} de ${pages}`, right, PAGE_H - 8.5, { align: 'right' })
  }

  doc.save(options.fileName ?? 'FinanControl_Reporte_Financiero.pdf')
}
