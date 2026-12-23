import { useState } from 'react';
import { getCurrentDateArgentina } from '../utils/dateTime';

export function useSalaryForm() {
  const [formData, setFormData] = useState({
    employeeName: '',
    employeeId: null,
    month: 'Enero',
    year: getCurrentDateArgentina().getFullYear(),
    hoursWorked: '',
    overtimeHours: 0,
    sundayHours: 0,
    holidayHours: 0,
    advances: 0,
    comments: ''
  });

  const [hourlyRateData, setHourlyRateData] = useState({
    baseRate: 0,
    finalRate: 0,
    overtimeRate: 0
  });
  const [expenses, setExpenses] = useState([]);

  const updateField = (field, value) => {
    setFormData(prev => ({
      ...prev,
      [field]: value
    }));
  };

  const updateEmployee = (employeeName, employeeId) => {
    updateField('employeeName', employeeName);
    updateField('employeeId', employeeId);
  };

  const updateHourlyRateData = (rateData) => {
    setHourlyRateData(rateData);
  };

  const addExpense = (expense) => {
    setExpenses(prev => [...prev, expense]);
  };

  const removeExpense = (index) => {
    setExpenses(prev => prev.filter((_, i) => i !== index));
  };

  const setAllExpenses = (expensesList) => {
    setExpenses(expensesList);
  };

  const resetForm = () => {
    setFormData({
      employeeName: '',
      employeeId: null,
      month: 'Enero',
      year: getCurrentDateArgentina().getFullYear(),
      hoursWorked: '',
      overtimeHours: 0,
      sundayHours: 0,
      holidayHours: 0,
      advances: 0,
      comments: ''
    });
    setHourlyRateData({
      baseRate: 0,
      finalRate: 0,
      overtimeRate: 0
    });
    setExpenses([]);
  };

  return {
    formData,
    hourlyRateData,
    expenses,
    updateField,
    updateEmployee,
    updateHourlyRateData,
    addExpense,
    removeExpense,
    setAllExpenses,
    resetForm
  };
}
