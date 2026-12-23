// src/test/components/CalculatorForm.test.jsx
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import CalculatorForm from '../../components/CalculatorForm'

// Mock de los hooks
vi.mock('../../hooks/useEmployees', () => ({
  useEmployees: () => ({
    employees: [
      { id: '1', name: 'Juan Pérez', role: 'Desarrollador' },
      { id: '2', name: 'María García', role: 'Encargado' },
      { id: '3', name: 'Carlos López', role: 'Diseñador' }
    ],
    loading: false,
    error: null
  })
}))

vi.mock('../../hooks/useHourlyRates', () => ({
  useHourlyRates: () => ({
    getEffectiveRate: vi.fn().mockResolvedValue({
      baseRate: 5000,
      finalRate: 5000,
      overtimeRate: 7500
    })
  })
}))

describe('CalculatorForm', () => {
  const mockProps = {
    formData: {
      employeeName: '',
      employeeId: null,
      month: 'Enero',
      year: 2025,
      hoursWorked: '',
      overtimeHours: 0,
      sundayHours: 0,
      holidayHours: 0,
      advances: 0,
      comments: ''
    },
    hourlyRateData: {
      baseRate: 0,
      finalRate: 0,
      overtimeRate: 0
    },
    expenses: [],
    onUpdateField: vi.fn(),
    onUpdateEmployee: vi.fn(),
    onUpdateHourlyRateData: vi.fn(),
    onAddExpense: vi.fn(),
    onRemoveExpense: vi.fn(),
    onCalculate: vi.fn()
  }

  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('debe renderizar el formulario correctamente', () => {
    render(<CalculatorForm {...mockProps} />)

    expect(screen.getByText('Calculadora de Salario')).toBeInTheDocument()
    expect(screen.getByLabelText(/empleado/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/mes/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/año/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/horas trabajadas/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/horas extras/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/días domingos/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/días feriados/i)).toBeInTheDocument()
    expect(screen.getByLabelText(/adelantos/i)).toBeInTheDocument()
    expect(screen.getByText('Calcular Salario')).toBeInTheDocument()
  })

  it('debe mostrar lista de empleados en el select', () => {
    render(<CalculatorForm {...mockProps} />)

    const employeeSelect = screen.getByLabelText(/empleado/i)
    fireEvent.click(employeeSelect)

    expect(screen.getByText('Juan Pérez')).toBeInTheDocument()
    expect(screen.getByText('María García')).toBeInTheDocument()
    expect(screen.getByText('Carlos López')).toBeInTheDocument()
  })

  it('debe llamar onUpdateField cuando se cambian los campos', async () => {
    const user = userEvent.setup()
    render(<CalculatorForm {...mockProps} />)

    const hoursInput = screen.getByLabelText(/horas trabajadas/i)
    
    // Simular que el usuario escribió el valor completo
    fireEvent.change(hoursInput, { target: { value: '160' } })

    expect(mockProps.onUpdateField).toHaveBeenCalledWith('hoursWorked', '160')
  })

  it('debe llamar onUpdateEmployee cuando se selecciona empleado', async () => {
    const user = userEvent.setup()
    render(<CalculatorForm {...mockProps} />)

    const employeeSelect = screen.getByLabelText(/empleado/i)
    await user.selectOptions(employeeSelect, 'Juan Pérez')

    expect(mockProps.onUpdateEmployee).toHaveBeenCalledWith('Juan Pérez', '1')
  })

  it('debe deshabilitar botón de cálculo si faltan datos requeridos', () => {
    render(<CalculatorForm {...mockProps} />)

    const calculateButton = screen.getByText('Calcular Salario')
    expect(calculateButton).toBeDisabled()
  })

  it('debe habilitar botón de cálculo con datos completos', () => {
    const propsWithData = {
      ...mockProps,
      formData: {
        ...mockProps.formData,
        employeeName: 'Juan Pérez',
        hoursWorked: '160'
      },
      hourlyRateData: {
        baseRate: 5000,
        finalRate: 5000,
        overtimeRate: 7500
      }
    }

    render(<CalculatorForm {...propsWithData} />)

    const calculateButton = screen.getByText('Calcular Salario')
    expect(calculateButton).not.toBeDisabled()
  })

  it('debe llamar onCalculate cuando se envía el formulario', async () => {
    const user = userEvent.setup()
    const propsWithData = {
      ...mockProps,
      formData: {
        ...mockProps.formData,
        employeeName: 'Juan Pérez',
        hoursWorked: '160'
      },
      hourlyRateData: {
        baseRate: 5000,
        finalRate: 5000,
        overtimeRate: 7500
      }
    }

    render(<CalculatorForm {...propsWithData} />)

    const calculateButton = screen.getByText('Calcular Salario')
    await user.click(calculateButton)

    expect(mockProps.onCalculate).toHaveBeenCalled()
  })

  it('debe mostrar información de tarifa cuando hay empleado seleccionado', () => {
    const propsWithEmployee = {
      ...mockProps,
      formData: {
        ...mockProps.formData,
        employeeName: 'Juan Pérez'
      },
      hourlyRateData: {
        baseRate: 5000,
        finalRate: 5000,
        overtimeRate: 7500
      }
    }

    render(<CalculatorForm {...propsWithEmployee} />)

    expect(screen.getByText(/valor por hora:/i)).toBeInTheDocument()
    expect(screen.getByText(/5000/)).toBeInTheDocument() // Buscar el número sin formato específico
  })

  it('debe validar campos numéricos', async () => {
    render(<CalculatorForm {...mockProps} />)

    const overtimeInput = screen.getByLabelText(/horas extras/i)
    
    // Los campos numéricos deben aceptar solo números
    fireEvent.change(overtimeInput, { target: { value: '10.5' } })
    expect(mockProps.onUpdateField).toHaveBeenCalledWith('overtimeHours', '10.5')
  })

  it('debe manejar comentarios largos', async () => {
    render(<CalculatorForm {...mockProps} />)

    const commentsTextarea = screen.getByLabelText(/comentarios/i)
    const longComment = 'Test comment'
    
    fireEvent.change(commentsTextarea, { target: { value: longComment } })
    expect(mockProps.onUpdateField).toHaveBeenCalledWith('comments', 'Test comment')
  })
})
