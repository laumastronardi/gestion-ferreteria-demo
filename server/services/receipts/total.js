/** Calcula el total pagado de un recibo (misma lógica que receiptEnrichment) */
export function calcReceiptTotalPaid(r) {
  const hw = parseFloat(r.hours_worked || 0);
  const ot = parseFloat(r.overtime_hours || 0);
  const sun = parseFloat(r.sunday_hours || 0);
  const hol = parseFloat(r.holiday_hours || 0);
  const base = parseFloat(r.base_hourly_rate || 0);
  const otRate = parseFloat(r.overtime_hourly_rate || 0) || base * 1.5;
  const regularPay = hw * base;
  const overtimePay = ot * otRate;
  const sundayPay = sun * 5 * base * 2;
  const holidayPay = hol * 5 * base;
  let positiveExpenses = 0;
  try {
    const expenses = typeof r.expenses === 'string' ? JSON.parse(r.expenses || '[]') : (r.expenses || []);
    positiveExpenses = expenses.reduce((sum, e) => {
      const amt = parseFloat(e?.amount || 0);
      return amt > 0 ? sum + amt : sum;
    }, 0);
  } catch (_) {}
  return regularPay + overtimePay + sundayPay + holidayPay + positiveExpenses;
}
