/**
 * Hook personalizado para manejo de fechas
 * Centraliza toda la lógica de fechas y zona horaria
 */

import { useState, useEffect, useCallback } from 'react';
import { 
  getCurrentDateString, 
  getCurrentDateTimeString,
  formatDateDisplay,
  normalizeDateToISO,
  createSafeDate,
  isValidDateString,
  getDatePresets,
  addDays,
  getFirstDayOfMonth,
  getLastDayOfMonth
} from '../utils/dateTime';

/**
 * Hook para manejo de fechas individuales
 */
export const useDate = (initialDate = null) => {
  const [date, setDate] = useState(() => {
    if (initialDate) {
      return normalizeDateToISO(initialDate) || getCurrentDateString();
    }
    return getCurrentDateString();
  });

  const [isValid, setIsValid] = useState(true);

  useEffect(() => {
    setIsValid(isValidDateString(date));
  }, [date]);

  const updateDate = useCallback((newDate) => {
    const normalized = normalizeDateToISO(newDate);
    if (normalized) {
      setDate(normalized);
    }
  }, []);

  const resetToToday = useCallback(() => {
    setDate(getCurrentDateString());
  }, []);

  const addDaysToDate = useCallback((days) => {
    const newDate = addDays(date, days);
    if (newDate) {
      setDate(newDate);
    }
  }, [date]);

  const formatForDisplay = useCallback((options = {}) => {
    return formatDateDisplay(date, options);
  }, [date]);

  return {
    date,
    setDate: updateDate,
    isValid,
    resetToToday,
    addDays: addDaysToDate,
    format: formatForDisplay,
    dateObject: createSafeDate(date)
  };
};

/**
 * Hook para manejo de rangos de fechas
 */
export const useDateRange = (initialStart = null, initialEnd = null) => {
  const [startDate, setStartDate] = useState(() => {
    return initialStart ? normalizeDateToISO(initialStart) || '' : '';
  });
  
  const [endDate, setEndDate] = useState(() => {
    return initialEnd ? normalizeDateToISO(initialEnd) || '' : '';
  });

  const [isValidRange, setIsValidRange] = useState(true);

  useEffect(() => {
    if (!startDate && !endDate) {
      setIsValidRange(true);
      return;
    }

    const isStartValid = !startDate || isValidDateString(startDate);
    const isEndValid = !endDate || isValidDateString(endDate);
    
    let isRangeValid = true;
    if (startDate && endDate) {
      const start = createSafeDate(startDate);
      const end = createSafeDate(endDate);
      isRangeValid = start && end && start <= end;
    }

    setIsValidRange(isStartValid && isEndValid && isRangeValid);
  }, [startDate, endDate]);

  const updateRange = useCallback((newStart, newEnd) => {
    if (newStart !== undefined) {
      const normalizedStart = normalizeDateToISO(newStart);
      setStartDate(normalizedStart || '');
    }
    if (newEnd !== undefined) {
      const normalizedEnd = normalizeDateToISO(newEnd);
      setEndDate(normalizedEnd || '');
    }
  }, []);

  const clearRange = useCallback(() => {
    setStartDate('');
    setEndDate('');
  }, []);

  const setPreset = useCallback((presetName) => {
    const presets = getDatePresets();
    const preset = presets.find(p => p.value === presetName);
    if (preset) {
      setStartDate(preset.startDate);
      setEndDate(preset.endDate);
    }
  }, []);

  const setToCurrentMonth = useCallback(() => {
    const firstDay = getFirstDayOfMonth();
    const lastDay = getLastDayOfMonth();
    setStartDate(firstDay);
    setEndDate(lastDay);
  }, []);

  const formatRangeForDisplay = useCallback(() => {
    if (!startDate && !endDate) return 'Sin rango seleccionado';
    
    if (startDate && endDate) {
      if (startDate === endDate) {
        return formatDateDisplay(startDate);
      }
      return `${formatDateDisplay(startDate)} - ${formatDateDisplay(endDate)}`;
    }
    
    if (startDate) return `Desde ${formatDateDisplay(startDate)}`;
    if (endDate) return `Hasta ${formatDateDisplay(endDate)}`;
    
    return 'Rango incompleto';
  }, [startDate, endDate]);

  return {
    startDate,
    endDate,
    setStartDate: (date) => updateRange(date, undefined),
    setEndDate: (date) => updateRange(undefined, date),
    setRange: updateRange,
    clearRange,
    setPreset,
    setToCurrentMonth,
    isValidRange,
    formatForDisplay: formatRangeForDisplay,
    hasRange: Boolean(startDate || endDate),
    presets: getDatePresets()
  };
};

/**
 * Hook para campos de formulario que manejan fechas
 */
export const useDateInput = (initialValue = '', required = false) => {
  const [value, setValue] = useState(() => {
    return normalizeDateToISO(initialValue) || (required ? getCurrentDateString() : '');
  });

  const [error, setError] = useState('');
  const [touched, setTouched] = useState(false);

  useEffect(() => {
    if (!touched) return;

    if (required && !value) {
      setError('La fecha es requerida');
      return;
    }

    if (value && !isValidDateString(value)) {
      setError('Formato de fecha inválido');
      return;
    }

    setError('');
  }, [value, required, touched]);

  const handleChange = useCallback((newValue) => {
    setValue(newValue);
    if (!touched) setTouched(true);
  }, [touched]);

  const handleBlur = useCallback(() => {
    setTouched(true);
  }, []);

  const reset = useCallback(() => {
    setValue(required ? getCurrentDateString() : '');
    setError('');
    setTouched(false);
  }, [required]);

  return {
    value,
    setValue: handleChange,
    onBlur: handleBlur,
    error,
    touched,
    hasError: Boolean(error && touched),
    reset,
    isValid: !error
  };
};

/**
 * Hook para filtros con fechas (común en listas y tablas)
 */
export const useDateFilters = () => {
  const [filters, setFilters] = useState({
    startDate: '',
    endDate: '',
    specificDate: '',
    preset: ''
  });

  const updateFilter = useCallback((key, value) => {
    setFilters(prev => ({
      ...prev,
      [key]: value,
      // Limpiar preset si se cambian fechas manualmente
      ...(key !== 'preset' && { preset: '' })
    }));
  }, []);

  const applyPreset = useCallback((presetName) => {
    const presets = getDatePresets();
    const preset = presets.find(p => p.value === presetName);
    if (preset) {
      setFilters({
        startDate: preset.startDate,
        endDate: preset.endDate,
        specificDate: '',
        preset: presetName
      });
    }
  }, []);

  const clearAllFilters = useCallback(() => {
    setFilters({
      startDate: '',
      endDate: '',
      specificDate: '',
      preset: ''
    });
  }, []);

  const hasActiveFilters = Boolean(
    filters.startDate || 
    filters.endDate || 
    filters.specificDate
  );

  // Función para aplicar filtros a un array de datos
  const applyFiltersToData = useCallback((data, dateField = 'date') => {
    if (!hasActiveFilters || !Array.isArray(data)) return data;

    return data.filter(item => {
      const itemDate = item[dateField];
      if (!itemDate) return true;

      const normalizedItemDate = normalizeDateToISO(itemDate);
      if (!normalizedItemDate) return true;

      // Filtro por fecha específica
      if (filters.specificDate) {
        return normalizedItemDate === filters.specificDate;
      }

      // Filtro por rango
      let withinRange = true;
      if (filters.startDate) {
        withinRange = withinRange && normalizedItemDate >= filters.startDate;
      }
      if (filters.endDate) {
        withinRange = withinRange && normalizedItemDate <= filters.endDate;
      }

      return withinRange;
    });
  }, [filters, hasActiveFilters]);

  return {
    filters,
    updateFilter,
    applyPreset,
    clearAllFilters,
    hasActiveFilters,
    applyFiltersToData,
    presets: getDatePresets()
  };
};
