/**
 * Validación pura del contrato de `POST /api/arca/comprobantes`.
 *
 * Valida contra el contrato interno estable, no contra la forma del portal: si
 * ARCA cambia una columna, se arregla en el proceso que los lee, sin tocar este
 * archivo ni redeployar la API.
 *
 * El body tiene tres formas posibles, según qué está haciendo el worker:
 *   - lote:  { runId?, triggerSrc?, range?, direccion, comprobantes[] }
 *            runId ausente => crea la corrida (requiere triggerSrc + range).
 *   - final: { runId, final: true, tramosCount? }       cierra la corrida en éxito.
 *   - error: { runId?, triggerSrc?, range?, error }      cierra (o crea-y-cierra) en error.
 */

const DIRECCIONES = new Set(['emitido', 'recibido']);
const TRIGGERS = new Set(['cron', 'manual']);
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const MAX_LOTE = 5000;

const CAMPOS_MONTO = [
  'imp_neto_gravado_iva_0', 'iva_2_5', 'imp_neto_gravado_iva_2_5',
  'iva_5', 'imp_neto_gravado_iva_5',
  'iva_10_5', 'imp_neto_gravado_iva_10_5',
  'iva_21', 'imp_neto_gravado_iva_21',
  'iva_27', 'imp_neto_gravado_iva_27',
  'imp_neto_gravado_total', 'imp_neto_no_gravado', 'imp_op_exentas',
  'otros_tributos', 'total_iva', 'imp_total',
];

function esNumeroFinito(v) {
  return typeof v === 'number' && Number.isFinite(v);
}

function esRangoValido(range) {
  return range && typeof range === 'object' && DATE_RE.test(range.from) && DATE_RE.test(range.to);
}

/** @returns {string|null} mensaje de error, o null si la fila es válida */
export function validateComprobante(c, index) {
  const err = (msg) => `comprobantes[${index}]: ${msg}`;

  if (!c || typeof c !== 'object') return err('no es un objeto');
  if (!DATE_RE.test(c.fecha_emision)) return err('fecha_emision inválida (esperado YYYY-MM-DD)');
  if (!Number.isInteger(c.tipo_comprobante)) return err('tipo_comprobante inválido');
  if (!Number.isInteger(c.punto_venta)) return err('punto_venta inválido');
  if (!Number.isInteger(c.numero_desde)) return err('numero_desde inválido');
  if (!Number.isInteger(c.numero_hasta)) return err('numero_hasta inválido');
  // Nulo es válido: confirmado con datos reales que no todos los comprobantes
  // recibidos tienen CAE (ej. documentos de contrapartes no electrónicas).
  if (c.cae != null && (typeof c.cae !== 'string' || !c.cae)) return err('cae inválido');
  if (!Number.isInteger(c.tipo_doc_contraparte)) return err('tipo_doc_contraparte inválido');
  if (typeof c.nro_doc_contraparte !== 'string' || !c.nro_doc_contraparte) {
    return err('nro_doc_contraparte inválido');
  }
  if (c.denominacion_contraparte != null && typeof c.denominacion_contraparte !== 'string') {
    return err('denominacion_contraparte inválido');
  }
  if (typeof c.moneda !== 'string' || !c.moneda) return err('moneda inválida');
  if (!esNumeroFinito(c.tipo_cambio)) return err('tipo_cambio inválido');

  for (const campo of CAMPOS_MONTO) {
    if (!esNumeroFinito(c[campo])) return err(`${campo} inválido`);
  }

  return null;
}

/** @returns {{ok: true, kind: 'batch'|'final'|'error'} | {ok: false, error: string}} */
export function validatePayload(body) {
  if (!body || typeof body !== 'object') return { ok: false, error: 'body inválido' };

  if (body.runId !== undefined && !Number.isInteger(body.runId)) {
    return { ok: false, error: 'runId inválido' };
  }

  if (typeof body.error === 'string' && body.error) {
    if (body.runId === undefined && !TRIGGERS.has(body.triggerSrc)) {
      return { ok: false, error: 'triggerSrc requerido al reportar un error sin runId' };
    }
    if (body.runId === undefined && !esRangoValido(body.range)) {
      return { ok: false, error: 'range.from/range.to requeridos al reportar un error sin runId' };
    }
    return { ok: true, kind: 'error' };
  }

  if (body.final === true) {
    if (!Number.isInteger(body.runId)) return { ok: false, error: 'runId requerido para cerrar la corrida' };
    if (body.tramosCount !== undefined && !Number.isInteger(body.tramosCount)) {
      return { ok: false, error: 'tramosCount inválido' };
    }
    return { ok: true, kind: 'final' };
  }

  if (!DIRECCIONES.has(body.direccion)) {
    return { ok: false, error: 'direccion inválida (esperado "emitido" o "recibido")' };
  }
  if (!Array.isArray(body.comprobantes)) {
    return { ok: false, error: 'comprobantes debe ser un array' };
  }
  if (body.comprobantes.length > MAX_LOTE) {
    return { ok: false, error: `el lote supera el máximo de ${MAX_LOTE} comprobantes` };
  }
  if (body.runId === undefined) {
    if (!TRIGGERS.has(body.triggerSrc)) {
      return { ok: false, error: 'triggerSrc requerido ("cron" o "manual") al crear una corrida' };
    }
    if (!esRangoValido(body.range)) {
      return { ok: false, error: 'range.from/range.to requeridos (YYYY-MM-DD) al crear una corrida' };
    }
  }

  for (let i = 0; i < body.comprobantes.length; i++) {
    const err = validateComprobante(body.comprobantes[i], i);
    if (err) return { ok: false, error: err };
  }

  return { ok: true, kind: 'batch' };
}
