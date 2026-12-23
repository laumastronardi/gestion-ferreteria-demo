import React from 'react';
import { Card } from '../ui/Layout';
import { Button } from '../ui/Button';
import { FormField, SelectField } from '../ui/FormFields';
import DateRangePicker from '../ui/DateRangePicker';
import TipoComprobanteFilter from './TipoComprobanteFilter';

const DIRECCION_OPTIONS = [
  { value: '', label: 'Ambos' },
  { value: 'emitido', label: 'Emitidos' },
  { value: 'recibido', label: 'Recibidos' },
];

export const FILTROS_VACIOS = { from: '', to: '', direccion: '', cuit: '', numero: '', tipos: [] };

/** Filtros del listado: rango de fechas, dirección, CUIT, número, tipo. Reusa FormField/SelectField. */
export default function ComprobantesFilters({ value, onChange }) {
  const set = (campo) => (e) => onChange({ ...value, [campo]: e.target.value });
  const hayFiltrosActivos = Object.entries(value).some(
    ([campo, v]) => (campo === 'tipos' ? v.length > 0 : Boolean(v))
  );

  return (
    <Card className="p-5">
      <form className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4 items-end" onSubmit={(e) => e.preventDefault()}>
        <div className="col-span-2">
          <label className="block font-semibold mb-1">Rango de fechas</label>
          <DateRangePicker
            startDate={value.from}
            endDate={value.to}
            onDateChange={({ startDate, endDate }) => onChange({ ...value, from: startDate, to: endDate })}
          />
        </div>
        <SelectField
          id="arca-filtro-direccion"
          label="Dirección"
          value={value.direccion}
          onChange={set('direccion')}
          options={DIRECCION_OPTIONS}
        />
        <FormField
          id="arca-filtro-cuit"
          label="CUIT"
          value={value.cuit}
          onChange={set('cuit')}
          placeholder="Sin guiones"
        />
        <FormField
          id="arca-filtro-numero"
          label="Número"
          value={value.numero}
          onChange={set('numero')}
        />
        <TipoComprobanteFilter
          value={value.tipos}
          onChange={(tipos) => onChange({ ...value, tipos })}
        />
      </form>
      {hayFiltrosActivos && (
        <div className="mt-4">
          <Button variant="outline" size="sm" onClick={() => onChange(FILTROS_VACIOS)}>
            Limpiar filtros
          </Button>
        </div>
      )}
    </Card>
  );
}
