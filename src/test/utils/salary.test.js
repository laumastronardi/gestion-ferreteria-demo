// src/test/utils/salary.test.js
import { describe, it, expect } from 'vitest'
import {
  roundToNearestHundred,
  formatCurrency,
  parseNumericValue,
  calculateSalaryValues,
  calculateExpensesTotal,
  generateSalarySummary
} from '../../utils/salary'

describe('Utilidades de Salario', () => {
  describe('roundToNearestHundred', () => {
    it('debe redondear al centavo más cercano', () => {
      expect(roundToNearestHundred(1234.56)).toBe(1200)
      expect(roundToNearestHundred(1250)).toBe(1300)
      expect(roundToNearestHundred(1249)).toBe(1200)
    })
  })

  describe('formatCurrency', () => {
    it('debe formatear correctamente la moneda argentina', () => {
      expect(formatCurrency(1234.56)).toBe('$1.234,56')
      expect(formatCurrency(1000000)).toBe('$1.000.000,00')
      expect(formatCurrency(0)).toBe('$0,00')
    })

    it('debe manejar valores nulos e inválidos', () => {
      expect(formatCurrency(null)).toBe('$0,00')
      expect(formatCurrency(undefined)).toBe('$0,00')
      expect(formatCurrency(NaN)).toBe('$0,00')
    })
  })

  describe('parseNumericValue', () => {
    it('debe convertir strings a números', () => {
      expect(parseNumericValue('123.45')).toBe(123.45)
      expect(parseNumericValue('0')).toBe(0)
    })

    it('debe retornar 0 para valores inválidos', () => {
      expect(parseNumericValue('abc')).toBe(0)
      expect(parseNumericValue('')).toBe(0)
      expect(parseNumericValue(null)).toBe(0)
    })
  })

  describe('calculateSalaryValues', () => {
    it('debe calcular correctamente salario básico', () => {
      const result = calculateSalaryValues({
        finalHourlyRate: 5000,
        overtimeHourlyRate: 7500,
        hoursWorked: 160,
        overtimeHours: 0,
        sundayHours: 0,
        holidayHours: 0,
        advances: 0
      })

      expect(result.hourlyRate).toBe(5000)
      expect(result.worked).toBe(160)
      expect(result.regularPay).toBe(800000) // 160 * 5000
      expect(result.overtimePay).toBe(0)
      expect(result.weekendPay).toBe(0)
      expect(result.totalSalary).toBe(800000)
      expect(result.netSalary).toBe(800000)
    })

    it('debe calcular correctamente horas extra', () => {
      const result = calculateSalaryValues({
        finalHourlyRate: 5000,
        overtimeHourlyRate: 7500,
        hoursWorked: 160,
        overtimeHours: 10,
        sundayHours: 0,
        holidayHours: 0,
        advances: 0
      })

      expect(result.regularPay).toBe(800000) // 160 * 5000
      expect(result.overtimePay).toBe(75000) // 10 * 7500
      expect(result.totalSalary).toBe(875000)
    })

    it('debe calcular correctamente días de domingo y feriados', () => {
      const result = calculateSalaryValues({
        finalHourlyRate: 5000,
        overtimeHourlyRate: 7500,
        hoursWorked: 160,
        overtimeHours: 0,
        sundayHours: 1, // 1 domingo
        holidayHours: 2, // 2 feriados
        advances: 0
      })

      // 1 domingo: 1 día * 5 horas * 5000 * 2 = 50000
      // 2 feriados: 2 días * 5 horas * 5000 * 1 = 50000
      // Total weekend: 100000
      expect(result.sundayPay).toBe(50000)
      expect(result.holidayPay).toBe(50000)
      expect(result.totalSalary).toBe(900000) // 800000 + 50000 + 50000
    })

    it('debe descontar adelantos correctamente', () => {
      const result = calculateSalaryValues({
        finalHourlyRate: 5000,
        overtimeHourlyRate: 7500,
        hoursWorked: 160,
        overtimeHours: 0,
        sundayHours: 0,
        holidayHours: 0,
        advances: 100000
      })

      expect(result.totalSalary).toBe(800000)
      expect(result.advances).toBe(100000)
      expect(result.netSalary).toBe(700000) // 800000 - 100000
    })

    it('debe usar tarifa por defecto para overtime si no se especifica', () => {
      const result = calculateSalaryValues({
        finalHourlyRate: 5000,
        hoursWorked: 160,
        overtimeHours: 10,
        sundayHours: 0,
        holidayHours: 0,
        advances: 0
      })

      // Sin overtimeHourlyRate especificado, debería usar 1.5x la tarifa base
      expect(result.overtimePay).toBe(75000) // 10 * (5000 * 1.5)
    })
  })

  describe('calculateExpensesTotal', () => {
    it('debe sumar gastos positivos y negativos', () => {
      const expenses = [
        { description: 'Viáticos', amount: 50000 },
        { description: 'Descuento', amount: -20000 },
        { description: 'Bono', amount: 30000 }
      ]

      expect(calculateExpensesTotal(expenses)).toBe(60000) // 50000 - 20000 + 30000
    })

    it('debe manejar array vacío', () => {
      expect(calculateExpensesTotal([])).toBe(0)
    })
  })

  describe('generateSalarySummary', () => {
    it('debe generar resumen completo del salario', () => {
      const formData = {
        employeeName: 'Juan Pérez',
        month: 'Julio',
        year: 2025,
        hoursWorked: 160,
        overtimeHours: 10,
        sundayHours: 1,
        holidayHours: 0,
        advances: 50000,
        comments: 'Trabajo excelente'
      }

      const hourlyRateData = {
        baseRate: 5000,
        finalRate: 5000,
        overtimeRate: 7500
      }

      const expenses = [
        { description: 'Viáticos', amount: 25000 }
      ]

      const result = generateSalarySummary({
        formData,
        hourlyRateData,
        expenses
      })

      expect(result.employeeName).toBe('Juan Pérez')
      expect(result.month).toBe('Julio')
      expect(result.year).toBe(2025)
      expect(result.regularPay).toBe(800000) // 160 * 5000
      expect(result.overtimePay).toBe(75000) // 10 * 7500
      expect(result.weekendPay).toBe(50000) // 1 * 5 * 5000 * 2
      expect(result.totalSalary).toBe(925000) // 800000 + 75000 + 50000
      expect(result.advances).toBe(50000)
      expect(result.expensesTotal).toBe(25000)
      expect(result.netSalary).toBe(900000) // 955000 - 50000 - 5000 (porque expenses incluye -5000)
      expect(result.comments).toBe('Trabajo excelente')
      expect(result.expenses).toEqual(expenses)
    })
  })
})
