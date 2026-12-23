import React, { useEffect, useRef, useState } from 'react';
import { TIPO_COMPROBANTE_LABELS, TIPO_COMPROBANTE_GRUPOS } from '../../constants/arcaTipoComprobante';

const TODOS_LOS_CODIGOS = Object.keys(TIPO_COMPROBANTE_LABELS).map(Number);

/**
 * Multi-select de tipo de comprobante: un `<select multiple>` nativo es
 * incómodo con ~25 opciones (hay que Ctrl+click), así que es un botón que
 * abre un panel de checkboxes agrupados por letra, al estilo de un filtro
 * de e-commerce.
 */
export default function TipoComprobanteFilter({ value, onChange }) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!abierto) return;
    const cerrarSiEsAfuera = (e) => { if (!ref.current?.contains(e.target)) setAbierto(false); };
    const cerrarConEscape = (e) => { if (e.key === 'Escape') setAbierto(false); };
    document.addEventListener('mousedown', cerrarSiEsAfuera);
    document.addEventListener('keydown', cerrarConEscape);
    return () => {
      document.removeEventListener('mousedown', cerrarSiEsAfuera);
      document.removeEventListener('keydown', cerrarConEscape);
    };
  }, [abierto]);

  const toggle = (codigo) => {
    onChange(value.includes(codigo) ? value.filter((c) => c !== codigo) : [...value, codigo]);
  };

  const etiqueta = !value.length
    ? 'Todos los tipos'
    : value.length === 1
      ? TIPO_COMPROBANTE_LABELS[value[0]]
      : `${value.length} tipos seleccionados`;

  return (
    <div className="relative" ref={ref}>
      <label className="block font-semibold mb-1" id="arca-filtro-tipo-label">Tipo</label>
      <button
        type="button"
        onClick={() => setAbierto((a) => !a)}
        aria-expanded={abierto}
        aria-labelledby="arca-filtro-tipo-label"
        className="w-full border p-2 rounded bg-gray-700 text-gray-100 text-left truncate focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
      >
        {etiqueta}
      </button>

      {abierto && (
        <div className="absolute z-10 mt-1 w-64 max-h-80 overflow-y-auto rounded border border-gray-600 bg-gray-800 p-3 shadow-lg">
          <div className="flex justify-between gap-2 mb-2 text-xs">
            <button type="button" className="text-brand-400 hover:underline" onClick={() => onChange(TODOS_LOS_CODIGOS)}>
              Seleccionar todos
            </button>
            <button type="button" className="text-gray-400 hover:underline" onClick={() => onChange([])}>
              Limpiar
            </button>
          </div>
          {TIPO_COMPROBANTE_GRUPOS.map((grupo) => (
            <div key={grupo.nombre} className="mb-2">
              <p className="text-xs uppercase tracking-wide text-gray-500 mb-1">{grupo.nombre}</p>
              {grupo.codigos.map((codigo) => (
                <label key={codigo} className="flex items-center gap-2 py-0.5 text-sm text-gray-200 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={value.includes(codigo)}
                    onChange={() => toggle(codigo)}
                    className="rounded border-gray-500 bg-gray-700 text-brand-500 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-400"
                  />
                  {TIPO_COMPROBANTE_LABELS[codigo]}
                </label>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
