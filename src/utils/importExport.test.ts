import { describe, expect, it } from 'vitest'
import { parseAmount, parseDate, parseImportRows, parseType } from './importExport'

describe('parseAmount', () => {
  it('entiende distintos formatos', () => {
    expect(parseAmount(1500)).toBe(1500)
    expect(parseAmount('1,500.50')).toBe(1500.5)
    expect(parseAmount('RD$ 2,000')).toBe(2000)
    expect(parseAmount('1.500,75')).toBe(1500.75)
    expect(parseAmount('-200')).toBe(-200)
    expect(parseAmount('abc')).toBeNull()
  })
})

describe('parseDate', () => {
  it('acepta Date de Excel, ISO y DD/MM/AAAA', () => {
    expect(parseDate(new Date(2026, 2, 15))).toBe('2026-03-15')
    expect(parseDate('2026-03-15')).toBe('2026-03-15')
    expect(parseDate('15/03/2026')).toBe('2026-03-15')
    expect(parseDate('31/02/2026')).toBeNull()
    expect(parseDate(45678)).toBeNull()
  })
})

describe('parseType', () => {
  it('reconoce sinónimos y rechaza lo desconocido', () => {
    expect(parseType('Ingreso')).toBe('income')
    expect(parseType('Egreso')).toBe('expense')
    expect(parseType('GASTO')).toBe('expense')
    expect(parseType('transferencia')).toBeNull()
  })
})

describe('parseImportRows', () => {
  it('importa filas válidas y explica las omitidas', () => {
    const result = parseImportRows(
      [
        { Descripción: 'Super', Tipo: 'Gasto', Categoria: 'alimentacion', Monto: '1,200', Fecha: '01/12/2026' },
        { Descripcion: 'Pago', Tipo: 'Transferencia', Monto: 10, Fecha: '2026-12-01' },
        { Descripción: 'Sin fecha', Tipo: 'Ingreso', Monto: 10 },
        { Descripción: 'Yenes', Tipo: 'Ingreso', Monto: 10, Moneda: 'JPY', Fecha: '2026-12-01' }
      ],
      'DOP'
    )

    expect(result.rows).toEqual([
      {
        type: 'expense',
        description: 'Super',
        amount: 1200,
        currency: 'DOP',
        category: 'Alimentación',
        transaction_date: '2026-12-01',
        is_recurring: false,
        recurrence_frequency: null
      }
    ])
    expect(result.skipped.map(s => s.row)).toEqual([3, 4, 5])
  })

  it('sin columna de tipo usa el signo del monto', () => {
    const { rows } = parseImportRows([{ Descripción: 'Luz', Monto: -300, Fecha: '2026-12-01' }], 'USD')
    expect(rows[0]).toMatchObject({ type: 'expense', amount: 300, currency: 'USD' })
  })
})
