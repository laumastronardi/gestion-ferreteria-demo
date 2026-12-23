import React, { useState, useRef, useEffect } from 'react';
import { Button } from '../ui/Button';
import { formatDateDisplay, getDatePresets } from '../../utils/dateTime';

const DateRangePicker = ({ startDate, endDate, onDateChange, className = '' }) => {
  const [isOpen, setIsOpen] = useState(false);
  const [tempStartDate, setTempStartDate] = useState(startDate || '');
  const [tempEndDate, setTempEndDate] = useState(endDate || '');
  const [preset, setPreset] = useState('');
  const dropdownRef = useRef(null);

  // Sincronizar estado interno con props
  useEffect(() => {
    setTempStartDate(startDate || '');
    setTempEndDate(endDate || '');
  }, [startDate, endDate]);

  // Cerrar dropdown al hacer click fuera
  useEffect(() => {
    const handleClickOutside = (event) => {
      if (dropdownRef.current && !dropdownRef.current.contains(event.target)) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  // Presets de fechas
  const datePresets = getDatePresets();

  const formatDateDisplayLocal = (date) => {
    return formatDateDisplay(date);
  };

  const getDisplayText = () => {
    if (!startDate && !endDate) {
      return 'Seleccionar rango de fechas';
    }
    
    if (startDate && endDate) {
      if (startDate === endDate) {
        return formatDateDisplayLocal(startDate);
      }
      return `${formatDateDisplayLocal(startDate)} - ${formatDateDisplayLocal(endDate)}`;
    }
    
    if (startDate) {
      return `Desde ${formatDateDisplayLocal(startDate)}`;
    }
    
    if (endDate) {
      return `Hasta ${formatDateDisplayLocal(endDate)}`;
    }
    
    return 'Seleccionar rango de fechas';
  };

  const handleApply = () => {
    onDateChange({
      startDate: tempStartDate,
      endDate: tempEndDate
    });
    setIsOpen(false);
  };

  const handleClear = () => {
    setTempStartDate('');
    setTempEndDate('');
    setPreset('');
    onDateChange({
      startDate: '',
      endDate: ''
    });
    setIsOpen(false);
  };

  const handleCancel = () => {
    setTempStartDate(startDate || '');
    setTempEndDate(endDate || '');
    setPreset('');
    setIsOpen(false);
  };

  const handleDateChange = (field, value) => {
    if (field === 'start') {
      setTempStartDate(value);
    } else {
      setTempEndDate(value);
    }
    setPreset(''); // Limpiar preset cuando se cambian las fechas manualmente
  };

  return (
    <div className={`relative ${className}`} ref={dropdownRef}>
      {/* Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-left flex items-center justify-between hover:border-blue-500 focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-blue-500"
      >
        <span className={`flex items-center ${!startDate && !endDate ? 'text-gray-500' : ''}`}>
          <svg className="w-4 h-4 mr-2" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
          </svg>
          {getDisplayText()}
        </span>
        <svg 
          className={`w-4 h-4 transition-transform ${isOpen ? 'rotate-180' : ''}`} 
          fill="none" 
          stroke="currentColor" 
          viewBox="0 0 24 24"
        >
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
        </svg>
      </button>

      {/* Dropdown */}
      {isOpen && (
        <div className="absolute top-full mt-1 left-0 right-0 bg-white dark:bg-gray-800 border border-gray-300 dark:border-gray-600 rounded-md shadow-lg z-50 p-4 min-w-[300px]">
          {/* Quick Presets */}
          <div className="mb-4">
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Fechas rápidas</h4>
            <div className="grid grid-cols-2 gap-2">
              {datePresets.map((presetItem) => (
                <button
                  key={presetItem.value}
                  type="button"
                  onClick={() => {
                    setTempStartDate(presetItem.startDate);
                    setTempEndDate(presetItem.endDate);
                    setPreset(presetItem.value);
                  }}
                  className={`p-2 text-sm rounded-md transition-colors text-left ${
                    preset === presetItem.value 
                      ? 'bg-blue-100 text-blue-700 border border-blue-300 dark:bg-blue-900 dark:text-blue-300 dark:border-blue-600'
                      : 'bg-gray-100 text-gray-700 hover:bg-gray-200 dark:bg-gray-700 dark:text-gray-300 dark:hover:bg-gray-600'
                  }`}
                >
                  {presetItem.label}
                </button>
              ))}
            </div>
          </div>

          {/* Custom Date Inputs */}
          <div className="mb-4">
            <h4 className="text-sm font-medium text-gray-700 dark:text-gray-300 mb-2">Rango personalizado</h4>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">
                  Fecha de inicio
                </label>
                <input
                  type="date"
                  value={tempStartDate}
                  onChange={(e) => handleDateChange('start', e.target.value)}
                  className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
                />
              </div>
              <div>
                <label className="block text-xs text-gray-600 dark:text-gray-400 mb-1">
                  Fecha de fin
                </label>
                <input
                  type="date"
                  value={tempEndDate}
                  onChange={(e) => handleDateChange('end', e.target.value)}
                  className="w-full p-2 border border-gray-300 dark:border-gray-600 rounded-md bg-white dark:bg-gray-700 text-gray-900 dark:text-white text-sm"
                />
              </div>
            </div>
          </div>

          {/* Action Buttons */}
          <div className="flex gap-2 pt-3 border-t border-gray-200 dark:border-gray-600">
            <Button
              onClick={handleClear}
              className="flex-1 bg-gray-600 hover:bg-gray-700 text-white text-sm py-2"
            >
              Limpiar
            </Button>
            <Button
              onClick={handleCancel}
              className="flex-1 bg-gray-400 hover:bg-gray-500 text-white text-sm py-2"
            >
              Cancelar
            </Button>
            <Button
              onClick={handleApply}
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white text-sm py-2"
            >
              Aplicar
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default DateRangePicker;
