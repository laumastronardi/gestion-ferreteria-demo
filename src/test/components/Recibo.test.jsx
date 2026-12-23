// src/test/components/Recibo.test.jsx
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import Recibo from '../../components/Recibo'

describe('Recibo', () => {
  const mockSummary = {
    employeeName: 'Juan Pérez',
    month: 'Julio',
    year: 2025,
    hourlyRateData: {
      baseRate: 5000,
      finalRate: 5000,
      overtimeRate: 7500
    },
    worked: 160,
    regularPay: 800000,
    overtime: 10,
    overtimePay: 75000,
    sunday: 1,
    holiday: 0,
    sundayPay: 50000,
    holidayPay: 0,
    // Para compatibilidad legacy
    weekend: 1,
    weekendPay: 50000,
    totalSalary: 925000,
    advances: 50000,
    expenses: [
      { description: 'Viáticos', amount: 25000 },
      { description: 'Descuento uniforme', amount: -15000 }
    ],
    expensesTotal: 10000,
    netSalary: 885000,
    comments: 'Trabajo excelente este mes'
  }

  it('debe renderizar el recibo correctamente', () => {
    render(<Recibo summary={mockSummary} />)

    expect(screen.getByText(/recibo de sueldo – juan pérez – julio 2025/i)).toBeInTheDocument()
  })

  it('debe mostrar información del empleado y período', () => {
    render(<Recibo summary={mockSummary} />)

    expect(screen.getByText(/Juan Pérez/)).toBeInTheDocument()
    expect(screen.getByText(/Julio/)).toBeInTheDocument()
    expect(screen.getByText(/2025/)).toBeInTheDocument()
  })

  it('debe mostrar las tarifas por hora', () => {
    render(<Recibo summary={mockSummary} />)

    expect(screen.getByText('Valor por Hora Regular')).toBeInTheDocument()
    expect(screen.getByText('Valor por Hora Extra')).toBeInTheDocument()
    expect(screen.getByText('$5.000,00')).toBeInTheDocument()
    expect(screen.getByText('$7.500,00')).toBeInTheDocument()
  })

  it('debe mostrar las horas trabajadas y pagos', () => {
    render(<Recibo summary={mockSummary} />)

    expect(screen.getByText('Horas Trabajadas')).toBeInTheDocument()
    expect(screen.getByText('160 hs')).toBeInTheDocument()
    expect(screen.getByText('$800.000,00')).toBeInTheDocument()

    expect(screen.getByText('Horas Extras')).toBeInTheDocument()
    expect(screen.getByText('10 hs')).toBeInTheDocument()
    expect(screen.getByText('$75.000,00')).toBeInTheDocument()

    // Con 1 domingo, debe mostrar "Días Domingos"
    expect(screen.getByText('Días Domingos')).toBeInTheDocument()
    expect(screen.getByText('1 días')).toBeInTheDocument()
    expect(screen.getByText('$50.000,00')).toBeInTheDocument()
  })

  it('debe mostrar el sueldo total', () => {
    render(<Recibo summary={mockSummary} />)

    expect(screen.getByText('Sueldo total')).toBeInTheDocument()
    expect(screen.getByText('$925.000,00')).toBeInTheDocument()
  })

  it('debe mostrar los gastos extras', () => {
    render(<Recibo summary={mockSummary} />)

    expect(screen.getByText('Extras')).toBeInTheDocument()
    expect(screen.getByText('Viáticos')).toBeInTheDocument()
    expect(screen.getByText('$25.000,00')).toBeInTheDocument()
    expect(screen.getByText('Descuento uniforme')).toBeInTheDocument()
    expect(screen.getByText(/\$-15\.000,00/)).toBeInTheDocument()
  })

  it('debe mostrar adelantos si existen', () => {
    render(<Recibo summary={mockSummary} />)

    expect(screen.getByText('Descuentos')).toBeInTheDocument()
    expect(screen.getByText('Adelantos')).toBeInTheDocument()
    expect(screen.getAllByText('-$50.000,00')[0]).toBeInTheDocument() // Hay dos elementos con este texto
  })

  it('debe mostrar el total final', () => {
    render(<Recibo summary={mockSummary} />)

    expect(screen.getByText('Total a pagar')).toBeInTheDocument()
    expect(screen.getByText('$885.000,00')).toBeInTheDocument()
  })

  it('debe mostrar comentarios si existen', () => {
    render(<Recibo summary={mockSummary} />)

    expect(screen.getByText(/Comentarios:/)).toBeInTheDocument()
    expect(screen.getByText('Trabajo excelente este mes')).toBeInTheDocument()
  })

  it('no debe renderizar nada si no hay summary', () => {
    const { container } = render(<Recibo summary={null} />)
    expect(container.firstChild).toBeNull()
  })

  it('debe manejar recibo sin horas extras', () => {
    const summaryWithoutOvertime = {
      ...mockSummary,
      overtime: 0,
      overtimePay: 0,
      totalSalary: 880000
    }

    render(<Recibo summary={summaryWithoutOvertime} />)

    expect(screen.getByText('0 hs')).toBeInTheDocument()
    expect(screen.getByText('$0,00')).toBeInTheDocument()
  })

  it('debe manejar recibo sin gastos extras', () => {
    const summaryWithoutExpenses = {
      ...mockSummary,
      expenses: [],
      expensesTotal: 0
    }

    render(<Recibo summary={summaryWithoutExpenses} />)

    // La sección de extras debe estar presente pero vacía
    expect(screen.getByText('Extras')).toBeInTheDocument()
  })

  it('debe manejar recibo sin adelantos', () => {
    const summaryWithoutAdvances = {
      ...mockSummary,
      advances: 0
    }

    render(<Recibo summary={summaryWithoutAdvances} />)

    // No debe mostrar la fila de adelantos si es 0
    expect(screen.queryByText('Adelantos')).not.toBeInTheDocument()
  })

  it('debe manejar recibo sin comentarios', () => {
    const summaryWithoutComments = {
      ...mockSummary,
      comments: ''
    }

    render(<Recibo summary={summaryWithoutComments} />)

    // No debe mostrar la sección de comentarios si está vacía
    expect(screen.queryByText('Comentarios')).not.toBeInTheDocument()
  })
})
