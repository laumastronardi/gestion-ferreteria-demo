// Análisis → Dashboard: ¿estoy ganando plata?, ¿en qué se me va? y ¿qué tengo que pagar?
// Qué muestra y por qué: docs/funcionalidades/analisis-simplificado.md.
import React, { useState } from 'react';
import { InformationCircleIcon } from '@heroicons/react/24/outline';
import { ErrorMessage, LoadingSpinner } from '../components/ui/Layout';
import DateRangePicker from '../components/ui/DateRangePicker';
import { useBusinessAnalytics } from '../hooks/useBusinessAnalytics';
import SummaryCards from '../components/stats/SummaryCards';
import ResultadoTab from '../components/stats/ResultadoTab';
import GastosTab from '../components/stats/GastosTab';
import PagarTab from '../components/stats/PagarTab';
import { monthKey, monthRange, orderRange, shiftMonth } from '../components/stats/periods';
import { addDays, getCurrentDateString } from '../utils/dateTime';

const CUSTOM = 'custom';

const PRESETS = [
  { key: 'mes', label: 'Mes actual', range: (today) => monthRange(monthKey(today)) },
  { key: 'mesAnt', label: 'Mes anterior', range: (today) => monthRange(shiftMonth(monthKey(today), -1)) },
  { key: 'd30', label: 'Últimos 30 días', range: (today) => ({ startDate: addDays(today, -29), endDate: today }) },
  { key: 'anio', label: 'Este año', range: (today) => ({ startDate: `${today.slice(0, 4)}-01-01`, endDate: `${today.slice(0, 4)}-12-31` }) },
  { key: 'todo', label: 'Todo', range: () => ({ startDate: '', endDate: '' }) },
  { key: CUSTOM, label: 'Elegir fechas' },
];

// En el celular van los nombres cortos: con los largos, las tres solapas no entran en un renglón.
const TABS = [
  { key: 'resultado', label: 'Resultado', short: 'Resultado', Content: ResultadoTab },
  { key: 'gastos', label: 'En qué se va la plata', short: 'En qué se va', Content: GastosTab },
  { key: 'pagar', label: 'Qué tengo que pagar', short: 'Qué pagar', Content: PagarTab },
];

const FOCUS = 'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400';
const buttonColors = (active) => (active ? 'bg-brand-700 text-white' : 'bg-gray-800 text-gray-300 hover:bg-gray-700');

export default function UnifiedStatsView() {
  const [preset, setPreset] = useState(PRESETS[0].key);
  const [dateRange, setDateRange] = useState(() => PRESETS[0].range(getCurrentDateString()));
  const { data, error } = useBusinessAnalytics(dateRange);

  // "Elegir fechas" muestra el selector y deja el período como estaba hasta que se elija otro.
  const choosePreset = (key) => {
    setPreset(key);
    if (key !== CUSTOM) setDateRange(PRESETS.find((p) => p.key === key).range(getCurrentDateString()));
  };

  if (error) {
    return (
      <div className="max-w-7xl mx-auto">
        <ErrorMessage message={error} />
      </div>
    );
  }

  return (
    <div className="max-w-7xl mx-auto space-y-3 md:space-y-5">
      <div className="flex items-center justify-between gap-3">
        <h1 className="text-2xl md:text-3xl font-bold text-white">Análisis</h1>
        <PeriodPicker value={preset} onChange={choosePreset} />
      </div>
      {preset === CUSTOM && (
        <DateRangePicker
          startDate={dateRange.startDate}
          endDate={dateRange.endDate}
          onDateChange={({ startDate, endDate }) => setDateRange(orderRange({ startDate: startDate || '', endDate: endDate || '' }))}
          className="w-full md:w-80 md:ml-auto"
        />
      )}

      {data ? <Results data={data} /> : (
        <div className="flex justify-center py-16" role="status" aria-label="Cargando los datos">
          <LoadingSpinner size="lg" />
        </div>
      )}
    </div>
  );
}

// Botones en la compu y una lista desplegable en el celular, donde los botones ocuparían media pantalla.
function PeriodPicker({ value, onChange }) {
  return (
    <>
      <select
        aria-label="Período"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className={`lg:hidden min-h-[44px] pl-3 pr-8 rounded-lg bg-gray-800 text-gray-50 font-semibold border-0 ${FOCUS}`}
      >
        {PRESETS.map((p) => <option key={p.key} value={p.key}>{p.label}</option>)}
      </select>
      <div role="group" aria-label="Período" className="hidden lg:flex flex-wrap gap-2">
        {PRESETS.map((p) => (
          <button
            key={p.key}
            type="button"
            aria-pressed={value === p.key}
            onClick={() => onChange(p.key)}
            className={`min-h-[44px] px-4 rounded-lg text-sm font-medium transition-colors ${FOCUS} ${buttonColors(value === p.key)}`}
          >
            {p.label}
          </button>
        ))}
      </div>
    </>
  );
}

function Results({ data }) {
  const [activeTab, setActiveTab] = useState(TABS[0].key);
  const { failed, profit } = data;
  const incomplete = failed.length > 0 || profit.hasMissingLabor;
  const { Content } = TABS.find((t) => t.key === activeTab);
  // Si algo no se pudo cargar, los avisos de "falta cargar" no serían ciertos.
  const notes = failed.length
    ? [`No se pudieron cargar ${failed.join(' ni ')}: el resultado está incompleto. Probá de nuevo en un rato.`]
    : profit.notes;

  return (
    <>
      <SummaryCards data={data} incomplete={incomplete} />

      {notes.length > 0 && (
        <div role="status" className="flex items-start gap-2.5 text-[13px] md:text-sm text-gray-300">
          <InformationCircleIcon aria-hidden="true" className="hidden md:block w-5 h-5 shrink-0" />
          <ul className="space-y-1">
            {notes.map((note) => <li key={note}>{note}</li>)}
          </ul>
        </div>
      )}

      <div role="group" aria-label="Qué querés ver" className="grid grid-cols-3 md:flex gap-1.5 md:gap-2">
        {TABS.map((tab) => (
          <button
            key={tab.key}
            type="button"
            aria-pressed={activeTab === tab.key}
            onClick={() => setActiveTab(tab.key)}
            className={`min-h-[48px] px-1 md:px-5 rounded-lg text-sm md:text-base font-semibold transition-colors ${FOCUS} ${buttonColors(activeTab === tab.key)}`}
          >
            <span className="md:hidden">{tab.short}</span>
            <span className="hidden md:inline">{tab.label}</span>
          </button>
        ))}
      </div>

      <Content data={data} />
    </>
  );
}
