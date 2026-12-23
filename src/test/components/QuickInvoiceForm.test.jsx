import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within, act } from '@testing-library/react';

vi.mock('../../services/api/suppliersApi', () => ({ getSupplierInvoices: vi.fn() }));

import { getSupplierInvoices } from '../../services/api/suppliersApi';
import QuickInvoiceForm, { rankSuppliers, normalizeInvoiceNumber } from '../../components/suppliers/QuickInvoiceForm';
import * as QuickInvoiceFormModule from '../../components/suppliers/QuickInvoiceForm';

const suppliers = [
  { id: 1, name: 'Distribuidora Ferrosur S.A.', payment_term_days: 30 },
  { id: 2, name: 'Pinturerías del Plata', payment_term_days: 15, discount: 5 },
  { id: 3, name: 'Ferretería Ferrari', payment_term_days: 30 },
];

const invoicesOf = {
  1: [
    { id: 11, invoice_number: '00012345', invoice_date: '2026-11-10', created_at: '2026-11-10 10:12:00', total_amount: 156250, payment_status: 'A pagar' },
    { id: 12, invoice_number: '00012301', invoice_date: '2026-11-03', created_at: '2026-11-04 09:40:00', total_amount: 90000, payment_status: 'Pagado' },
  ],
  2: [],
  3: [],
};

const renderForm = (props = {}) => {
  const onSave = vi.fn().mockResolvedValue(true);
  const onClose = vi.fn();
  render(<QuickInvoiceForm suppliers={suppliers} onSave={onSave} onClose={onClose} {...props} />);
  return { onSave, onClose, search: screen.getByRole('combobox', { name: /^proveedor/i }) };
};

const history = () => within(screen.getAllByRole('region', { name: /últimas boletas/i })[0]);

const pickSupplier = async (search, text) => {
  fireEvent.change(search, { target: { value: text } });
  fireEvent.keyDown(search, { key: 'Enter' });
  await act(async () => {});
};

beforeEach(() => {
  getSupplierInvoices.mockImplementation(async ({ supplierId }) => ({ data: invoicesOf[supplierId] || [], error: null }));
});
afterEach(() => vi.restoreAllMocks());

describe('búsqueda de proveedores', () => {
  it('ignora tildes y ordena: primero los que empiezan igual', () => {
    expect(rankSuppliers(suppliers, 'ferr').map((s) => s.id)).toEqual([3, 1]);
    expect(rankSuppliers(suppliers, 'pintureria').map((s) => s.id)).toEqual([2]);
    expect(rankSuppliers(suppliers, '')).toEqual([]);
  });

  it('normaliza números de factura', () => {
    expect(normalizeInvoiceNumber('0000-00012345')).toBe('12345');
    expect(normalizeInvoiceNumber('12345')).toBe('12345');
  });

  it('muestra sugerencias y la opción de crear un proveedor nuevo', () => {
    const { search } = renderForm();
    fireEvent.change(search, { target: { value: 'ferr' } });
    const list = screen.getByRole('listbox', { name: 'Proveedores' });
    const options = within(list).getAllByRole('option');
    expect(options.map((o) => o.textContent)).toEqual(['Ferretería Ferrari', 'Distribuidora Ferrosur S.A.', 'Crear proveedor «ferr»']);
    expect(search).toHaveAttribute('aria-expanded', 'true');
  });

  it('con las flechas se resalta un proveedor y ya se ven sus últimas boletas (vista previa)', async () => {
    const { search } = renderForm();
    fireEvent.change(search, { target: { value: 'ferr' } });
    fireEvent.keyDown(search, { key: 'ArrowDown' }); // Ferrosur
    expect(await screen.findAllByText('Vista previa')).not.toHaveLength(0);
    await waitFor(() => expect(getSupplierInvoices).toHaveBeenCalledWith({ supplierId: '1', limit: 30 }));
    expect(await history().findByText('Nº 00012345')).toBeInTheDocument();
  });

  it('Enter elige el proveedor, propone su descuento y pasa al número', async () => {
    const { search } = renderForm();
    await pickSupplier(search, 'pint');
    expect(search).toHaveValue('Pinturerías del Plata');
    expect(screen.getByLabelText('Descuento')).toHaveValue('5');
    await waitFor(() => expect(screen.getByLabelText(/Número/)).toHaveFocus());
  });

  it('Esc con la lista abierta cierra la lista, no la pantalla', () => {
    const { search, onClose } = renderForm();
    fireEvent.change(search, { target: { value: 'ferr' } });
    fireEvent.keyDown(search, { key: 'Escape' });
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });
});

describe('historial y duplicados', () => {
  it('avisa al tipear un número que ya está cargado para ese proveedor', async () => {
    const { search } = renderForm();
    await pickSupplier(search, 'ferros');
    await history().findByText('Nº 00012345');
    fireEvent.change(screen.getByLabelText(/Número/), { target: { value: '12345' } });
    expect(screen.getByRole('alert')).toHaveTextContent('Esta boleta ya parece cargada: Nº 00012345');
    expect(history().getByText('Mismo número')).toBeInTheDocument();
  });

  it('un proveedor sin boletas lo dice', async () => {
    const { search } = renderForm();
    await pickSupplier(search, 'ferrari');
    expect(await history().findByText('Todavía no hay boletas cargadas de este proveedor.')).toBeInTheDocument();
  });
});

describe('teclado', () => {
  it('Enter pasa al campo siguiente sin guardar', async () => {
    const { search, onSave } = renderForm();
    await pickSupplier(search, 'pint');
    const number = screen.getByLabelText(/Número/);
    fireEvent.keyDown(number, { key: 'Enter' });
    expect(screen.getByLabelText('Fecha')).toHaveFocus();
    expect(onSave).not.toHaveBeenCalled();
  });

  const fillMinimum = async (search, supplierText = 'pint') => {
    await pickSupplier(search, supplierText);
    fireEvent.change(screen.getByLabelText(/Número/), { target: { value: '777' } });
    fireEvent.change(screen.getByLabelText(/^Monto neto/), { target: { value: '1.000,50' } });
  };

  it('Ctrl+Enter guarda, deja el proveedor, limpia los importes y vuelve al buscador', async () => {
    const { search, onSave, onClose } = renderForm();
    await fillMinimum(search);
    fireEvent.keyDown(document, { key: 'Enter', ctrlKey: true });
    await waitFor(() => expect(onSave).toHaveBeenCalledTimes(1));
    const [data, newName] = onSave.mock.calls[0];
    expect(data).toMatchObject({
      supplier_id: 2,
      supplier_name: 'Pinturerías del Plata',
      invoice_number: '777',
      net_amount: 1000.5,
      iva_percentage: 21,
      apply_gross_income: false,
      gross_income_percentage: 4,
      discount: 5,
      other_charges: 0,
      notes: '',
      payment_status: 'A pagar',
    });
    expect(data.iva_amount).toBeCloseTo(210.105);
    expect(newName).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
    await waitFor(() => expect(search).toHaveFocus());
    expect(screen.getByLabelText(/Número/)).toHaveValue('');
    expect(search).toHaveValue('Pinturerías del Plata');
    expect(screen.getByText('1 cargada en esta sesión')).toBeInTheDocument();
  });

  it('Ctrl+S guarda y cierra', async () => {
    const { search, onSave, onClose } = renderForm();
    await fillMinimum(search);
    fireEvent.keyDown(document, { key: 's', ctrlKey: true });
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(onSave.mock.calls[0][0].payment_status).toBe('A pagar');
  });

  it('Ctrl+Shift+Enter guarda como pagada con la fecha de la factura', async () => {
    const { search, onSave } = renderForm();
    await fillMinimum(search);
    fireEvent.keyDown(document, { key: 'Enter', ctrlKey: true, shiftKey: true });
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    const [data] = onSave.mock.calls[0];
    expect(data.payment_status).toBe('Pagado');
    expect(data.payment_date).toBe(data.invoice_date);
  });

  it('con un proveedor que no existe, lo manda como proveedor nuevo', async () => {
    const { search, onSave } = renderForm();
    fireEvent.change(search, { target: { value: 'Bulonera Norte' } });
    fireEvent.keyDown(search, { key: 'Enter' }); // única opción: crear
    expect(screen.getByText('Se va a crear «Bulonera Norte» al guardar')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Número/), { target: { value: '1' } });
    fireEvent.change(screen.getByLabelText(/^Monto neto/), { target: { value: '500' } });
    fireEvent.keyDown(document, { key: 'Enter', ctrlKey: true });
    await waitFor(() => expect(onSave).toHaveBeenCalled());
    expect(onSave.mock.calls[0][1]).toBe('Bulonera Norte');
    expect(onSave.mock.calls[0][0].supplier_id).toBe('');
  });

  it('sin datos no guarda y marca los campos', async () => {
    const { onSave } = renderForm();
    fireEvent.keyDown(document, { key: 'Enter', ctrlKey: true });
    expect(await screen.findByText('Elegí o escribí el proveedor')).toBeInTheDocument();
    expect(screen.getByText('Ingresá el número de la factura')).toBeInTheDocument();
    expect(screen.getByLabelText(/^Monto neto/)).toHaveAttribute('aria-invalid', 'true');
    expect(onSave).not.toHaveBeenCalled();
  });

  it('Esc con una factura a medio cargar pide confirmación', async () => {
    const { search, onClose } = renderForm();
    await fillMinimum(search);
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(confirm).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('arranca con el último proveedor e IVA usados', () => {
    renderForm({ lastInvoiceData: { supplier_id: 1, supplier_name: 'Distribuidora Ferrosur S.A.', iva_percentage: 10.5, apply_gross_income: true } });
    expect(screen.getByRole('combobox', { name: /^proveedor/i })).toHaveValue('Distribuidora Ferrosur S.A.');
    expect(screen.getByRole('radio', { name: '10,5 %' })).toBeChecked();
    expect(screen.getByRole('switch', { name: /retención de iibb/i })).toBeChecked();
  });
});

describe('interruptor de IIBB', () => {
  it('se activa con un clic en la pastilla, no sólo en el título', () => {
    renderForm();
    const sw = screen.getByRole('switch', { name: /retención de iibb/i });
    const track = sw.parentElement.querySelector('span[aria-hidden="true"]');
    expect(sw).not.toBeChecked();
    fireEvent.click(track);
    expect(sw).toBeChecked();
    fireEvent.click(track);
    expect(sw).not.toBeChecked();
  });
});

describe('historial: neto y total', () => {
  const { invoiceBreakdown } = QuickInvoiceFormModule;

  it('el neto va sin impuestos ni descuentos; el total, con todo', () => {
    const b = invoiceBreakdown({ net_amount: '1000.00', iva_amount: '210.00', gross_income: 40, other_charges: '100.00', discount: '10.00' });
    expect(b.net).toBe(1000);
    expect(b.total).toBeCloseTo(1215); // (1000 + 210 + 40 + 100) − 10 %
  });

  it('cada boleta muestra su neto y su total', async () => {
    getSupplierInvoices.mockResolvedValueOnce({
      data: [{ id: 1, invoice_number: '100', invoice_date: '2026-11-10', net_amount: '1000', iva_amount: '210', gross_income: 0, payment_status: 'A pagar' }],
      error: null,
    });
    const { search } = renderForm();
    await pickSupplier(search, 'ferros');
    const row = (await history().findByText('Nº 100')).closest('li');
    expect(within(row).getByText('Neto').closest('div')).toHaveTextContent('1.000,00');
    expect(within(row).getByText('Total').closest('div')).toHaveTextContent('1.210,00');
  });
});
