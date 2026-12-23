/**
 * Arma un año de datos de ejemplo. Las fechas son relativas a hoy, para que
 * siempre haya facturas pagas, por vencer y vencidas y el mes en curso esté a
 * medio cargar. Con la misma fecha, los datos son siempre los mismos.
 */
import { seeded } from '../../server/services/clover/demo.js';
import { addDays, getCurrentDateString } from '../utils/dateTime';
import { insert, now, round2 } from './helpers.js';
import { syncFiscal } from './routes/fiscal.js';
import { cloverTotals, saveCloverTotals } from './routes/sales.js';
import { invoiceOf } from './routes/suppliers.js';
import { EMPLOYEES, EXPENSE_GROUPS, EXPENSE_TEMPLATES, SUPPLIERS, USERS } from './seed.js';

const MONTHS_BACK = 13; // con el mismo mes del año pasado, el dashboard puede proyectar el cierre
const INVOICES_PER_MONTH = 25;

const between = (random, min, max) => min + random() * (max - min);
const roundTo = (n, step) => Math.round(n / step) * step;

/** 'AAAA-MM' de hace n meses. */
function monthAgo(today, n) {
  const index = Number(today.slice(0, 4)) * 12 + Number(today.slice(5, 7)) - 1 - n;
  return `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, '0')}`;
}
const dayOf = (month, day) => `${month}-${String(day).padStart(2, '0')}`;

/** Más viejo, más barato: los importes suben alrededor de un 2 % por mes. */
const inflation = (monthsAgo) => 0.98 ** monthsAgo;

function seedEmployees(db, today) {
  EMPLOYEES.forEach(({ name, role, rate }) => {
    const employee = insert(db, 'employees', { name, role });
    const rates = [MONTHS_BACK, 7, 2].map((ago) => {
      const [year, month] = monthAgo(today, ago).split('-').map(Number);
      const base = roundTo(rate * inflation(ago === 2 ? 0 : ago), 50);
      return insert(db, 'rates', {
        employee_id: employee.id, base_hourly_rate: base, overtime_hourly_rate: base * 1.5, effective_from_month: month, effective_from_year: year,
      });
    });
    for (let ago = MONTHS_BACK; ago >= 1; ago -= 1) {
      const random = seeded(`recibo|${name}|${ago}`);
      const [year, month] = monthAgo(today, ago).split('-').map(Number);
      const current = rates.filter((r) => r.effective_from_year * 12 + r.effective_from_month <= year * 12 + month).at(-1);
      insert(db, 'receipts', {
        employee_id: employee.id, month, year,
        hours_worked: roundTo(between(random, 160, 184), 4), overtime_hours: random() < 0.5 ? roundTo(between(random, 2, 14), 1) : 0,
        sunday_hours: random() < 0.15 ? 1 : 0, holiday_hours: random() < 0.3 ? 1 : 0,
        base_hourly_rate: current.base_hourly_rate, overtime_hourly_rate: current.overtime_hourly_rate,
        advances: random() < 0.3 ? roundTo(between(random, 40000, 150000), 10000) : 0, comments: null,
        expenses: random() < 0.15 ? [{ description: 'Viáticos', amount: 25000 }] : [],
        created_at: `${addDays(dayOf(monthAgo(today, ago - 1), 1), 1)} 13:00:00`,
      });
    }
  });
}

function seedSales(db, start, yesterday) {
  const { buckets, stats } = cloverTotals(start, yesterday);
  saveCloverTotals(db, buckets, start, yesterday);
  insert(db, 'cloverRuns', {
    range_start: start, range_end: yesterday, status: 'ok', trigger_src: 'cron', payments_count: stats.received,
    buckets_count: buckets.length, total_amount: stats.total_amount, unmapped: [], error: null, created_at: `${yesterday} 23:30:00`,
  });
  // El efectivo se carga a mano, una vez por día.
  new Set(buckets.map((b) => b.date)).forEach((date) => {
    insert(db, 'sales', {
      date, amount: roundTo(between(seeded(`efectivo|${date}`), 260000, 640000), 100),
      payment_method: 'efectivo', card_type: null, source: 'manual', external_ref: null,
    });
  });
}

function paymentOf(random, due, today) {
  const paidOn = addDays(due, -Math.floor(random() * 5));
  const paid = due < addDays(today, -12) || (due < today ? random() < 0.6 : random() < 0.12 && paidOn < today);
  if (paid) return { payment_status: 'Pagado', payment_date: paidOn < today ? paidOn : today };
  return { payment_status: random() < 0.2 ? 'preparado' : 'A pagar' };
}

function seedInvoices(db, today) {
  const suppliers = SUPPLIERS.map(({ name, term, discount = 0 }, i) => insert(db, 'suppliers', {
    name, cuit: `30-000001${String(i + 1).padStart(2, '0')}-0`, cbu: String(i + 1).padStart(22, '0'), address: null, contact_info: {},
    payment_term_days: term, discount, active: 1,
  }));
  const wheel = SUPPLIERS.flatMap((s, i) => Array(s.weight).fill(i));
  let number = 1200;
  for (let ago = MONTHS_BACK; ago >= 0; ago -= 1) {
    const month = monthAgo(today, ago);
    const random = seeded(`facturas|${ago}`);
    Array.from({ length: INVOICES_PER_MONTH }, () => 1 + Math.floor(random() * 28)).sort((a, b) => a - b).forEach((day) => {
      const index = wheel[Math.floor(random() * wheel.length)];
      const model = SUPPLIERS[index];
      const creditNote = random() < 0.04;
      const amount = roundTo(model.net * between(random, 0.5, 1.5) * inflation(ago) * (creditNote ? 0.15 : 1), 10);
      const date = dayOf(month, day);
      const payment = paymentOf(random, addDays(date, model.term), today);
      number += 1 + Math.floor(random() * 9);
      if (date > today) return;
      const net = creditNote ? -amount : amount;
      const iva = model.iva || 21;
      insert(db, 'invoices', {
        ...invoiceOf({
          supplier_id: suppliers[index].id, invoice_number: String(number).padStart(8, '0'), invoice_date: date, net_amount: net,
          iva_percentage: iva, iva_amount: round2((net * iva) / 100), apply_gross_income: model.iibb, discount: model.discount, ...payment,
        }),
        import_batch_id: null, created_at: `${date} 14:${String(10 + (number % 50))}:00`,
      });
    });
  }
}

function seedExpenses(db, today) {
  db.expenseGroups = EXPENSE_GROUPS.map((g, i) => ({ ...g, sort_order: i }));
  db.expenseTemplates = EXPENSE_TEMPLATES.map(({ amount, day, ...t }, i) => ({ ...t, sort_order: i }));
  for (let ago = MONTHS_BACK; ago >= 0; ago -= 1) {
    const month = monthAgo(today, ago);
    EXPENSE_TEMPLATES.forEach((t) => {
      const date = dayOf(month, t.day);
      if (date > today) return;
      const variation = t.id === 'alquiler' ? 1 : between(seeded(`gasto|${t.id}|${month}`), 0.94, 1.06);
      insert(db, 'transactions', {
        date, type: 'expense', category: t.category, subcategory: month, amount: roundTo(t.amount * inflation(ago) * variation, 100),
        description: t.label, reference_number: null, card_type: null, card_method: null, created_at: `${date} 15:00:00`,
      });
    });
  }
}

export function buildSeed(today = getCurrentDateString()) {
  const db = {
    seq: {}, users: USERS.map((u) => ({ ...u, created_at: now() })), employees: [], rates: [], receipts: [], sales: [], cloverRuns: [],
    transactions: [], expenseGroups: [], expenseTemplates: [], suppliers: [], invoices: [], fiscal: [], fiscalRuns: [], backups: [],
  };
  const start = dayOf(monthAgo(today, MONTHS_BACK), 1);
  const yesterday = addDays(today, -1);
  seedEmployees(db, today);
  seedSales(db, start, yesterday);
  seedInvoices(db, today);
  seedExpenses(db, today);
  syncFiscal(db, start, addDays(today, -2), { trigger_src: 'cron', created_at: `${addDays(today, -2)} 23:00:00` });
  return db;
}
