import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import type { AdminStats, AdminUser, AuditEntry } from '../lib/admin'
import { categoryLabel, SUPPORT_STATUS_LABELS, type AdminSupportTicket } from '../lib/support'
import { ACTION_LABELS, isRecentlyActive } from './admin'
import * as XL from './excelReport'
import { getTodayISO } from './money'
import * as P from './pdfReport'
import { longDate, shortDate } from './reportFormat'

/*
 * Reporte de la consola de administración. Solo lleva lo que la consola ya
 * muestra: totales, actividad por mes, la lista de cuentas (con cuántos
 * registros tiene cada una, nunca montos), soporte e historial de acciones.
 * Ningún movimiento ni cantidad de dinero de una persona.
 */

export type AdminReportData = {
  stats: AdminStats | null
  users: AdminUser[]
  tickets: AdminSupportTicket[]
  audit: AuditEntry[]
  /** Nombre de quien descarga el reporte. */
  generatedBy: string
  now: number
}

type Cell = string | number | Date
type Section = {
  title: string
  head: string[]
  rows: Cell[][]
  /** Columnas alineadas a la derecha (números). */
  right?: number[]
  empty: string
}

const TITLE = 'Reporte de administración'
const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic']

const monthLabel = (ym: string) => {
  const [y, m] = ym.split('-').map(Number)
  return `${MONTHS[m - 1]} ${y}`
}

/** Fecha y hora locales como valor de Excel (que no maneja husos horarios). */
const localDate = (iso: string) => {
  const d = new Date(iso)
  return new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes()))
}

const userStatus = (u: AdminUser, now: number) => {
  if (u.is_banned) return 'Suspendida'
  if (!u.email_confirmed) return 'Sin confirmar'
  return isRecentlyActive(u, now) ? 'Activa' : 'Inactiva'
}

const buildSections = (data: AdminReportData): Section[] => {
  const s = data.stats
  const summary: Cell[][] = s
    ? [
        ['Clientes registrados', s.total_users],
        ['Nuevos (últimos 30 días)', s.new_users_30d],
        ['Activos (últimos 30 días)', s.active_users_30d],
        ['Sin confirmar correo', s.unconfirmed_users],
        ['Suspendidos', s.banned_users],
        ['Administradores', s.admins],
        ['Movimientos registrados', s.total_transactions],
        ['Movimientos (últimos 30 días)', s.transactions_30d],
        ...Object.entries(s.transactions_by_currency ?? {}).map(
          ([currency, n]) => [`Movimientos en ${currency}`, n] as Cell[]
        ),
        ['Presupuestos', s.total_budgets],
        ['Metas de ahorro', s.total_goals],
        ['Metas completadas', s.completed_goals],
        [
          'Solicitudes de soporte abiertas',
          data.tickets.filter(t => t.status === 'open').length
        ]
      ]
    : []

  return [
    {
      title: 'Resumen',
      head: ['Indicador', 'Total'],
      rows: summary,
      right: [1],
      empty: 'No se pudieron cargar las estadísticas.'
    },
    {
      title: 'Actividad por mes',
      head: ['Mes', 'Registros', 'Movimientos'],
      rows: (s?.by_month ?? []).map(m => [monthLabel(m.month), m.signups, m.transactions]),
      right: [1, 2],
      empty: 'Sin actividad registrada.'
    },
    {
      title: 'Cuentas',
      head: ['Nombre', 'Correo', 'Registro', 'Último acceso', 'Estado', 'Rol', 'Movimientos'],
      rows: data.users.map(u => [
        u.full_name || '—',
        u.email,
        localDate(u.created_at),
        u.last_sign_in_at ? localDate(u.last_sign_in_at) : '—',
        userStatus(u, data.now),
        u.is_admin ? 'Administrador' : 'Cliente',
        u.transactions_count
      ]),
      right: [6],
      empty: 'No hay cuentas.'
    },
    {
      title: 'Solicitudes de soporte',
      // El orden de columnas pone lo largo (nombre, correo, asunto) en las
      // columnas anchas de la hoja de Excel, que comparten todas las tablas.
      head: ['Nombre', 'Correo', 'Fecha', 'Categoría', 'Asunto', 'Estado'],
      rows: data.tickets.map(t => [
        t.name,
        t.email,
        localDate(t.created_at),
        categoryLabel(t.category),
        t.subject,
        SUPPORT_STATUS_LABELS[t.status] ?? t.status
      ]),
      empty: 'No hay solicitudes de soporte.'
    },
    {
      title: 'Historial de acciones',
      head: ['Acción', 'Cuenta afectada', 'Fecha', 'Administrador'],
      rows: data.audit.map(a => [
        (ACTION_LABELS[a.action] ?? a.action).replace(/ (de|a)$/, ''),
        a.target_email ?? '—',
        localDate(a.created_at),
        a.admin_email ?? '—'
      ]),
      empty: 'Todavía no hay acciones registradas.'
    }
  ]
}

const fileStamp = () => getTodayISO()

// ---------- Excel ----------

export const exportAdminExcel = async (data: AdminReportData) => {
  const { default: ExcelJS } = await import('exceljs')
  const workbook = new ExcelJS.Workbook()
  workbook.creator = 'FinanControl'
  workbook.created = new Date()
  workbook.title = TITLE
  const sheet = workbook.addWorksheet('Administración', { properties: { tabColor: { argb: XL.NAVY } } })

  const COLS = 7
  // A y B anchas (nombres, correos, acciones); C y D caben fecha y hora.
  sheet.columns = [{ width: 34 }, { width: 32 }, { width: 19 }, { width: 26 }, { width: 24 }, { width: 15 }, { width: 14 }]
  sheet.views = [{ showGridLines: false }]

  let r = 1
  const row = (height: number) => {
    sheet.getRow(r).height = height
    return r++
  }
  const fillRow = (n: number, argb: string, to = COLS) => {
    for (let c = 1; c <= to; c++) sheet.getCell(n, c).fill = XL.solid(argb)
  }

  // Encabezado
  fillRow(row(12), XL.NAVY)
  const brandRow = row(30)
  fillRow(brandRow, XL.NAVY)
  sheet.mergeCells(brandRow, 1, brandRow, COLS)
  Object.assign(sheet.getCell(brandRow, 1), {
    value: 'FinanControl',
    font: XL.font({ size: 20, bold: true, color: { argb: XL.WHITE } }),
    alignment: { vertical: 'middle', indent: 1 }
  })
  const titleRow = row(20)
  fillRow(titleRow, XL.NAVY)
  sheet.mergeCells(titleRow, 1, titleRow, COLS)
  Object.assign(sheet.getCell(titleRow, 1), {
    value: TITLE,
    font: XL.font({ size: 12, color: { argb: XL.GOLD } }),
    alignment: { vertical: 'top', indent: 1 }
  })
  fillRow(row(10), XL.NAVY)
  fillRow(row(4), XL.GOLD)
  row(14)

  const details: [string, string][] = [
    ['Generado por', data.generatedBy],
    ['Generado el', longDate(getTodayISO())]
  ]
  details.forEach(([label, value]) => {
    const n = row(18)
    Object.assign(sheet.getCell(n, 1), {
      value: label,
      font: XL.font({ color: { argb: XL.TEXT_2 } }),
      alignment: { indent: 1 }
    })
    sheet.mergeCells(n, 2, n, COLS)
    Object.assign(sheet.getCell(n, 2), { value, font: XL.font({ bold: true }), alignment: { indent: 1 } })
  })

  buildSections(data).forEach(section => {
    row(14)
    const titleN = row(24)
    Object.assign(sheet.getCell(titleN, 1), {
      value: section.title,
      font: XL.font({ size: 13, bold: true, color: { argb: XL.NAVY } }),
      alignment: { vertical: 'bottom' }
    })

    const headN = row(22)
    section.head.forEach((label, i) => {
      const cell = sheet.getCell(headN, i + 1)
      cell.value = label
      cell.fill = XL.solid(XL.NAVY)
      cell.font = XL.font({ bold: true, color: { argb: XL.WHITE } })
      cell.border = XL.bottomLine(XL.GOLD, 'medium')
      cell.alignment = {
        vertical: 'middle',
        horizontal: section.right?.includes(i) ? 'right' : 'left',
        indent: 1
      }
    })

    if (section.rows.length === 0) {
      const n = row(20)
      sheet.mergeCells(n, 1, n, section.head.length)
      Object.assign(sheet.getCell(n, 1), {
        value: section.empty,
        font: XL.font({ italic: true, color: { argb: XL.TEXT_2 } }),
        alignment: { indent: 1 }
      })
      return
    }

    section.rows.forEach((values, i) => {
      const n = row(20)
      values.forEach((value, c) => {
        const cell = sheet.getCell(n, c + 1)
        cell.value = value
        cell.font = XL.font({ bold: c === 0 && section.title === 'Resumen', color: { argb: c === 0 ? XL.TEXT : XL.TEXT_2 } })
        cell.border = XL.bottomLine()
        cell.alignment = {
          vertical: 'middle',
          horizontal: section.right?.includes(c) ? 'right' : 'left',
          indent: 1
        }
        if (value instanceof Date) cell.numFmt = 'dd/mm/yyyy hh:mm'
        if (typeof value === 'number') cell.numFmt = '#,##0'
        if (i % 2 === 1) cell.fill = XL.solid(XL.ZEBRA)
      })
      if (section.title === 'Resumen') {
        sheet.getCell(n, 2).font = XL.font({ bold: true, color: { argb: XL.NAVY } })
      }
    })
  })

  sheet.pageSetup = {
    orientation: 'landscape',
    paperSize: 9,
    fitToPage: true,
    fitToWidth: 1,
    fitToHeight: 0,
    margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.7, header: 0.3, footer: 0.3 }
  }
  sheet.headerFooter.oddFooter = `&L&8FinanControl  |  ${TITLE}&R&8Página &P de &N`

  await XL.saveWorkbook(workbook, `FinanControl_Administracion_${fileStamp()}.xlsx`)
}

// ---------- PDF ----------

const pdfCell = (value: Cell) => {
  if (value instanceof Date) {
    // Date ya trae la hora local en sus campos UTC (ver localDate).
    const iso = value.toISOString()
    return `${shortDate(iso.slice(0, 10))} ${iso.slice(11, 16)}`
  }
  if (typeof value === 'number') return value.toLocaleString('es-DO')
  return value
}

export const exportAdminPDF = (data: AdminReportData) => {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const PAGE_W = 210
  const PAGE_H = 297
  const MARGIN = 16
  const right = PAGE_W - MARGIN

  const fill = (c: P.RGB) => doc.setFillColor(c[0], c[1], c[2])
  const ink = (c: P.RGB) => doc.setTextColor(c[0], c[1], c[2])
  const font = (size: number, style: 'normal' | 'bold' = 'normal') => {
    doc.setFont('helvetica', style)
    doc.setFontSize(size)
  }

  // Encabezado
  fill(P.NAVY)
  doc.rect(0, 0, PAGE_W, 38, 'F')
  fill(P.GOLD)
  doc.rect(0, 38, PAGE_W, 1.2, 'F')
  doc.roundedRect(MARGIN, 11, 16, 16, 3, 3, 'F')
  font(11, 'bold')
  ink(P.NAVY)
  doc.text('FC', MARGIN + 8, 20.6, { align: 'center' })
  font(16, 'bold')
  ink([255, 255, 255])
  doc.text('FinanControl', MARGIN + 21, 18)
  font(10)
  ink(P.GOLD)
  doc.text(TITLE, MARGIN + 21, 24.5)
  font(8)
  ink(P.NAVY_SOFT)
  doc.text('GENERADO POR', right, 15, { align: 'right' })
  font(10, 'bold')
  ink([255, 255, 255])
  doc.text(data.generatedBy, right, 20.5, { align: 'right' })
  font(8)
  ink(P.NAVY_SOFT)
  doc.text(`el ${longDate(getTodayISO())}`, right, 26.5, { align: 'right' })

  let y = 50

  // Cifras principales
  const s = data.stats
  const tiles: [string, number][] = [
    ['Clientes', s?.total_users ?? 0],
    ['Activos (30 días)', s?.active_users_30d ?? 0],
    ['Movimientos (30 días)', s?.transactions_30d ?? 0],
    ['Soporte abierto', data.tickets.filter(t => t.status === 'open').length]
  ]
  const gap = 4
  const tileW = (PAGE_W - MARGIN * 2 - gap * 3) / 4
  tiles.forEach(([label, value], i) => {
    const x = MARGIN + i * (tileW + gap)
    fill(P.PANEL)
    doc.roundedRect(x, y, tileW, 22, 2.5, 2.5, 'F')
    fill(i === 3 && value > 0 ? P.EXPENSE : P.GOLD_DEEP)
    doc.rect(x, y + 4, 1.2, 14, 'F')
    font(8)
    ink(P.TEXT_2)
    doc.text(label, x + 5, y + 8)
    font(15, 'bold')
    ink(P.NAVY)
    doc.text(value.toLocaleString('es-DO'), x + 5, y + 17)
  })
  y += 32

  buildSections(data).forEach(section => {
    // Si el título queda al pie de la página, empieza la sección en la siguiente.
    if (y > PAGE_H - 50) {
      doc.addPage()
      y = 22
    }
    font(11, 'bold')
    ink(P.TEXT)
    doc.text(section.title, MARGIN, y)

    const rightCols = section.right ?? []
    autoTable(doc, {
      startY: y + 3,
      margin: { left: MARGIN, right: MARGIN, top: 20, bottom: 20 },
      head: [section.head],
      body:
        section.rows.length > 0
          ? section.rows.map(r => r.map(pdfCell))
          : [[{ content: section.empty, colSpan: section.head.length, styles: { fontStyle: 'italic', textColor: P.TEXT_3 } }]],
      theme: 'plain',
      styles: {
        font: 'helvetica',
        fontSize: 8,
        textColor: P.TEXT_2,
        cellPadding: { top: 2.2, bottom: 2.2, left: 2.2, right: 2.2 },
        lineColor: P.LINE,
        overflow: 'linebreak',
        valign: 'middle'
      },
      headStyles: { fillColor: P.NAVY, textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 7.5 },
      bodyStyles: { lineWidth: { bottom: 0.2 } },
      alternateRowStyles: { fillColor: [250, 251, 252] },
      columnStyles: Object.fromEntries(
        [0, ...rightCols].map(i => [
          i,
          i === 0 ? { textColor: P.TEXT, fontStyle: section.title === 'Resumen' ? 'bold' : 'normal' } : { halign: 'right' }
        ])
      ),
      didParseCell: cell => {
        if (cell.section === 'head' && rightCols.includes(cell.column.index)) cell.cell.styles.halign = 'right'
      }
    })
    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 12
  })

  // Franja superior (desde la segunda página) y pie de página.
  const pages = doc.getNumberOfPages()
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p)
    if (p > 1) {
      fill(P.NAVY)
      doc.rect(0, 0, PAGE_W, 11, 'F')
      fill(P.GOLD)
      doc.rect(0, 11, PAGE_W, 0.6, 'F')
      font(8.5, 'bold')
      ink([255, 255, 255])
      doc.text('FinanControl', MARGIN, 7.2)
      font(8)
      ink(P.GOLD)
      doc.text(TITLE, right, 7.2, { align: 'right' })
    }
    doc.setDrawColor(P.LINE[0], P.LINE[1], P.LINE[2])
    doc.setLineWidth(0.2)
    doc.line(MARGIN, PAGE_H - 13, right, PAGE_H - 13)
    font(7.5)
    ink(P.TEXT_3)
    doc.text(`FinanControl  |  ${TITLE}  |  Uso interno`, MARGIN, PAGE_H - 8.5)
    doc.text(`Página ${p} de ${pages}`, right, PAGE_H - 8.5, { align: 'right' })
  }

  doc.save(`FinanControl_Administracion_${fileStamp()}.pdf`)
}
