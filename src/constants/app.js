import { getCurrentDateArgentina } from '../utils/dateTime';

export const CURRENCY_FORMAT = {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2
};

export const APP_CONFIG = {
  name: 'Gestión Demo',
  company: 'Ferretería Demo',
  currentYear: getCurrentDateArgentina().getFullYear()
};

// Markup de precios del negocio: cada producto se precifica como
// costo (con impuestos) × (1 + DEFAULT_MARKUP_PCT/100).
export const DEFAULT_MARKUP_PCT = 40;
