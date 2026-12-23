// src/test/hooks/useSalaryForm.test.js
import { describe, it, expect, beforeEach } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useSalaryForm } from '../../hooks/useSalaryForm'

describe('useSalaryForm', () => {
  let result

  beforeEach(() => {
    const { result: hookResult } = renderHook(() => useSalaryForm())
    result = hookResult
  })

  it('debe inicializar con valores por defecto', () => {
    expect(result.current.formData.employeeName).toBe('')
    expect(result.current.formData.employeeId).toBe(null)
    expect(result.current.formData.month).toBe('Enero')
    expect(result.current.formData.year).toBe(new Date().getFullYear())
    expect(result.current.formData.hoursWorked).toBe('')
    expect(result.current.formData.overtimeHours).toBe(0)
    expect(result.current.formData.sundayHours).toBe(0)
    expect(result.current.formData.holidayHours).toBe(0)
    expect(result.current.formData.advances).toBe(0)
    expect(result.current.formData.comments).toBe('')
    expect(result.current.expenses).toEqual([])
    expect(result.current.hourlyRateData.baseRate).toBe(0)
    expect(result.current.hourlyRateData.finalRate).toBe(0)
    expect(result.current.hourlyRateData.overtimeRate).toBe(0)
  })

  it('debe actualizar campos individuales', () => {
    act(() => {
      result.current.updateField('hoursWorked', '160')
    })

    expect(result.current.formData.hoursWorked).toBe('160')
  })

  it('debe actualizar empleado seleccionado', () => {
    act(() => {
      result.current.updateEmployee('Juan Pérez', 'emp-123')
    })

    expect(result.current.formData.employeeName).toBe('Juan Pérez')
    expect(result.current.formData.employeeId).toBe('emp-123')
  })

  it('debe actualizar datos de tarifa por hora', () => {
    const newRateData = {
      baseRate: 5000,
      finalRate: 5500,
      overtimeRate: 7500
    }

    act(() => {
      result.current.updateHourlyRateData(newRateData)
    })

    expect(result.current.hourlyRateData).toEqual(newRateData)
  })

  it('debe agregar gastos', () => {
    const expense = { description: 'Viáticos', amount: 25000 }

    act(() => {
      result.current.addExpense(expense)
    })

    expect(result.current.expenses).toHaveLength(1)
    expect(result.current.expenses[0]).toEqual(expense)
  })

  it('debe remover gastos por índice', () => {
    const expenses = [
      { description: 'Viáticos', amount: 25000 },
      { description: 'Bono', amount: 50000 }
    ]

    act(() => {
      result.current.setAllExpenses(expenses)
    })

    expect(result.current.expenses).toHaveLength(2)

    act(() => {
      result.current.removeExpense(0)
    })

    expect(result.current.expenses).toHaveLength(1)
    expect(result.current.expenses[0].description).toBe('Bono')
  })

  it('debe resetear todo el formulario', () => {
    // Primero llenar el formulario
    act(() => {
      result.current.updateField('employeeName', 'Juan')
      result.current.updateField('hoursWorked', '160')
      result.current.addExpense({ description: 'Test', amount: 1000 })
    })

    // Verificar que tiene datos
    expect(result.current.formData.employeeName).toBe('Juan')
    expect(result.current.formData.hoursWorked).toBe('160')
    expect(result.current.expenses).toHaveLength(1)

    // Resetear
    act(() => {
      result.current.resetForm()
    })

    // Verificar que se reseteo
    expect(result.current.formData.employeeName).toBe('')
    expect(result.current.formData.hoursWorked).toBe('')
    expect(result.current.expenses).toHaveLength(0)
    expect(result.current.hourlyRateData.finalRate).toBe(0)
  })

  it('debe manejar múltiples gastos correctamente', () => {
    const expenses = [
      { description: 'Viáticos', amount: 25000 },
      { description: 'Descuento uniforme', amount: -15000 },
      { description: 'Bono performance', amount: 40000 }
    ]

    act(() => {
      expenses.forEach(expense => result.current.addExpense(expense))
    })

    expect(result.current.expenses).toHaveLength(3)
    expect(result.current.expenses).toEqual(expenses)
  })
})
