// src/test/utils/excelRecibo.test.js
// Excel del recibo de sueldo: los subtotales tienen que dar lo mismo se exporte desde la calculadora
// o desde el historial, y los importes tienen que ir como números (no como texto).
import { describe, it, expect } from 'vitest'
import { ExcelGenerator } from '../../utils/excel/ExcelGenerator'
import { ExcelDataProcessor } from '../../utils/excel/ExcelDataProcessor'
import { generateSalarySummary } from '../../utils/salary'
import { convertReceiptToSummary } from '../../utils/receiptConverter'

const FORMATO_PESOS = '"$"#,##0.00'

// Un mismo recibo con un extra positivo (premio), uno negativo (rotura) y un adelanto:
//   160 hs × $5.000 = $800.000      10 hs extra × $7.500 = $75.000
//   1 domingo = $50.000             1 feriado = $25.000             premio = $20.000
//   Remuneración: $970.000          Descuentos: $30.000 + $5.000 = $35.000          A cobrar: $935.000
const GASTOS = [
  { description: 'Premio', amount: 20000 },
  { description: 'Rotura', amount: -5000 }
]

const DATOS_CALCULADORA = {
  employeeName: 'Juan Perez',
  month: 'Noviembre',
  year: 2026,
  hoursWorked: '160',
  overtimeHours: '10',
  sundayHours: '1',
  holidayHours: '1',
  advances: '30000',
  comments: ''
}

const TARIFAS = { baseRate: 5000, finalRate: 5000, overtimeRate: 7500 }

const reciboDesdeCalculadora = (cambios = {}, gastos = GASTOS, tarifas = TARIFAS) => generateSalarySummary({
  formData: { ...DATOS_CALCULADORA, ...cambios },
  hourlyRateData: tarifas,
  expenses: gastos
})

// La base devuelve los decimales como texto ("30000.00"): el recibo del historial llega así.
const reciboDesdeHistorial = (cambios = {}) => convertReceiptToSummary({
  employees: { name: 'Juan Perez' },
  month: 'Noviembre',
  year: 2026,
  hours_worked: '160.00',
  overtime_hours: '10.00',
  sunday_hours: '1.00',
  holiday_hours: '1.00',
  base_hourly_rate: '5000.00',
  overtime_hourly_rate: '7500.00',
  advances: '30000.00',
  expenses: GASTOS,
  comments: null,
  ...cambios
})

const totalesDe = (recibo) => new ExcelDataProcessor(recibo).calculateTotals()

const hojaDe = (recibo) => {
  const generador = new ExcelGenerator(recibo, 'Juan Perez')
  generador.build()
  return generador.worksheet
}

// Busca la fila por el texto de la primera columna, para no depender del número de fila.
const filaDe = (hoja, texto) => {
  let encontrada = null
  hoja.eachRow((fila) => {
    if (!encontrada && String(fila.getCell('A').value ?? '').startsWith(texto)) encontrada = fila
  })
  if (!encontrada) throw new Error(`No hay una fila que empiece con "${texto}"`)
  return encontrada
}

const remuneracionDe = (hoja, texto) => filaDe(hoja, texto).getCell('F')
const descuentoDe = (hoja, texto) => filaDe(hoja, texto).getCell('G')

describe('Excel del recibo de sueldo', () => {
  it('el subtotal de remuneración incluye los extras positivos al exportar desde la calculadora', () => {
    expect(totalesDe(reciboDesdeCalculadora()).totalRemuneracion).toBe(970000)
  })

  it('el mismo recibo da los mismos totales desde la calculadora y desde el historial', () => {
    const esperado = { totalRemuneracion: 970000, totalDescuentos: 35000, sueldoNetoReal: 935000 }

    expect(totalesDe(reciboDesdeCalculadora())).toEqual(esperado)
    expect(totalesDe(reciboDesdeHistorial())).toEqual(esperado)
  })

  it('el adelanto que llega como texto desde la base se suma con los otros descuentos', () => {
    // Antes "30000.00" + 5000 se pegaba como texto y el subtotal de descuentos salía mal.
    expect(totalesDe(reciboDesdeHistorial()).totalDescuentos).toBe(35000)
  })

  it('los extras que llegan como texto desde la base van a la columna que corresponde', () => {
    const recibo = reciboDesdeHistorial({
      expenses: [
        { description: 'Premio', amount: '20000.00' },
        { description: 'Rotura', amount: '-5000.00' }
      ]
    })
    const hoja = hojaDe(recibo)

    expect(remuneracionDe(hoja, 'PREMIO').value).toBe(20000)
    expect(descuentoDe(hoja, 'ROTURA').value).toBe(5000)
    expect(totalesDe(recibo)).toEqual({ totalRemuneracion: 970000, totalDescuentos: 35000, sueldoNetoReal: 935000 })
  })

  it('con horas y tarifas con decimales, el sueldo a cobrar es la resta exacta de los subtotales', () => {
    // 7,5 hs × $4.321,55 = $32.411,625 y 2,5 hs extra × $6.482,33 = $16.205,825.
    // Cada fila se redondea para arriba ($32.411,63 + $16.205,83 = $48.617,46), pero el neto redondeado
    // de una sola vez da $48.617,45: un centavo menos que lo que suman las filas.
    const recibo = reciboDesdeCalculadora(
      { hoursWorked: '7.5', overtimeHours: '2.5', sundayHours: '0', holidayHours: '0', advances: '0' },
      [],
      { baseRate: 4321.55, finalRate: 4321.55, overtimeRate: 6482.33 }
    )
    const hoja = hojaDe(recibo)

    expect(remuneracionDe(hoja, 'HORAS TRABAJADAS').value).toBe(32411.63)
    expect(remuneracionDe(hoja, 'HORAS EXTRAS').value).toBe(16205.83)
    expect(remuneracionDe(hoja, 'Sub-Totales').value).toBe(48617.46)
    expect(remuneracionDe(hoja, 'SUELDO A COBRAR').value).toBe(48617.46)
  })

  it('un recibo sin extras, sin adelantos y sin horas extra deja los descuentos en cero', () => {
    const recibo = reciboDesdeCalculadora(
      { overtimeHours: '0', sundayHours: '0', holidayHours: '0', advances: '0' },
      []
    )
    const hoja = hojaDe(recibo)

    expect(totalesDe(recibo)).toEqual({ totalRemuneracion: 800000, totalDescuentos: 0, sueldoNetoReal: 800000 })
    expect(new ExcelDataProcessor(recibo).generateDiscounts()).toEqual([['', '', '', '', null, null]])
    expect(() => filaDe(hoja, 'HORAS EXTRAS')).toThrow()
    expect(() => filaDe(hoja, 'ADELANTOS')).toThrow()
  })

  it('un extra sin descripción no hace fallar la exportación', () => {
    const recibo = reciboDesdeHistorial({ expenses: [{ description: null, amount: '1000.00' }] })

    expect(remuneracionDe(hojaDe(recibo), 'EXTRA').value).toBe(1000)
  })

  it('los importes van a la hoja como números con formato de pesos', () => {
    const hoja = hojaDe(reciboDesdeCalculadora())

    const celdas = [
      [remuneracionDe(hoja, 'HORAS TRABAJADAS'), 800000],
      [remuneracionDe(hoja, 'HORAS EXTRAS'), 75000],
      [remuneracionDe(hoja, 'DOMINGOS'), 50000],
      [remuneracionDe(hoja, 'FERIADOS'), 25000],
      [remuneracionDe(hoja, 'PREMIO'), 20000],
      [descuentoDe(hoja, 'ADELANTOS'), 30000],
      [descuentoDe(hoja, 'ROTURA'), 5000],
      [remuneracionDe(hoja, 'Sub-Totales'), 970000],
      [descuentoDe(hoja, 'Sub-Totales'), 35000],
      [remuneracionDe(hoja, 'SUELDO A COBRAR'), 935000]
    ]

    for (const [celda, esperado] of celdas) {
      expect(celda.value, celda.address).toBe(esperado)
      expect(celda.numFmt, celda.address).toBe(FORMATO_PESOS)
    }
  })

  it('las celdas sin importe quedan vacías, no con un cero ni con texto', () => {
    const hoja = hojaDe(reciboDesdeCalculadora())

    expect(remuneracionDe(hoja, 'VALOR POR HORA').value).toBeNull()
    expect(descuentoDe(hoja, 'HORAS TRABAJADAS').value).toBeNull()
    expect(remuneracionDe(hoja, 'ADELANTOS').value).toBeNull()
  })
})
