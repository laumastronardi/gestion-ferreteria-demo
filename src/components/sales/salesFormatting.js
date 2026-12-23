export function formatSalesAmount(amount, { minimumFractionDigits = 2 } = {}) {
  return new Intl.NumberFormat('es-AR', {
    style: 'currency',
    currency: 'ARS',
    minimumFractionDigits,
  }).format(amount || 0);
}
