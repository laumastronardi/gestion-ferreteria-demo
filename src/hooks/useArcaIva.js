// El IVA del período elegido en Análisis. Se pide aparte y recién al abrir la solapa: los comprobantes son miles y el
// servidor ya los suma.
import { useEffect, useState } from 'react';
import { getArcaStatus, getComprobantesTotales } from '../services/api/arcaApi';
import { resumirIva } from '../utils/arcaIva';

export function useArcaIva({ startDate, endDate }) {
  const [state, setState] = useState({ iva: null, failed: false });

  useEffect(() => {
    let cancelled = false;
    setState({ iva: null, failed: false });
    Promise.all([getComprobantesTotales({ from: startDate, to: endDate }), getArcaStatus()])
      .then(([totales, estado]) => { if (!cancelled) setState({ iva: resumirIva(totales, estado, startDate), failed: false }); })
      .catch(() => { if (!cancelled) setState({ iva: null, failed: true }); });
    return () => { cancelled = true; };
  }, [startDate, endDate]);

  return state;
}
