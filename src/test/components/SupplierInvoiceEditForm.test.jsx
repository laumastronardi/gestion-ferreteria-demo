import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import SupplierInvoiceEditForm, {
  computeTotals,
  normalizeIvaPercentage,
  parseDecimalInput,
  formatDecimalDisplay,
} from '../../components/suppliers/SupplierInvoiceEditForm';
import { hoy, haceDias, comoSeMuestra } from '../fechas';
import { addDays } from '../../utils/dateTime';

// Fecha relativa: con el plazo de 30 días del proveedor vence dentro de 20, así la
// factura de ejemplo nunca queda vencida por el paso del tiempo.
const FECHA_FACTURA = haceDias(10);

const suppliers = [
  { id: 1, name: 'Proveedor Uno', payment_term_days: 30 },
  { id: 2, name: 'Proveedor Dos', discount: 5 },
];

const invoice = (overrides = {}) => ({
  id: 10,
  supplier_id: 1,
  suppliers: { id: 1, name: 'Proveedor Uno', payment_term_days: 30 },
  invoice_number: '00001234',
  invoice_date: FECHA_FACTURA,
  net_amount: '10000.00',
  iva_percentage: '21.00', // así lo devuelve MySQL
  iva_amount: '2100.00',
  apply_gross_income: 1,
  gross_income_percentage: '3.00',
  discount: '0.00',
  other_charges: '0.00',
  payment_status: 'A pagar',
  payment_date: null,
  notes: '',
  ...overrides,
});

const renderForm = (props = {}) => {
  const onSave = vi.fn();
  const onClose = vi.fn();
  const utils = render(
    <SupplierInvoiceEditForm invoice={invoice()} suppliers={suppliers} onSave={onSave} onClose={onClose} {...props} />
  );
  return { ...utils, onSave, onClose, form: document.querySelector('form') };
};

const totalCard = () => within(screen.getByRole('region', { name: 'Total' }));
const previewCard = () => within(screen.getByRole('region', { name: 'Así queda en el listado' }));

afterEach(() => vi.restoreAllMocks());

describe('SupplierInvoiceEditForm (editor a pantalla completa)', () => {
  it('es un diálogo con la ruta y el proveedor como título', () => {
    renderForm();
    expect(screen.getByRole('dialog', { name: 'Proveedor Uno' })).toBeInTheDocument();
    expect(screen.getByRole('navigation', { name: 'Ruta' })).toHaveTextContent('Factura Nº 00001234');
    expect(screen.getByRole('button', { name: /guardar cambios/i })).toBeInTheDocument();
  });

  describe('IIBB', () => {
    it('no tiene campo para cambiar el porcentaje', () => {
      renderForm();
      expect(screen.queryByLabelText(/porcentaje/i)).toBeNull();
      expect(screen.getByRole('switch', { name: /retención de iibb/i })).toBeChecked();
    });

    it('muestra el porcentaje guardado y lo suma en el total', () => {
      renderForm();
      expect(screen.getByText('3 % sobre el monto neto')).toBeInTheDocument();
      expect(totalCard().getByText('IIBB 3 %')).toBeInTheDocument();
    });

    it('una factura sin porcentaje guardado usa 4 %', () => {
      renderForm({ invoice: invoice({ gross_income_percentage: null }) });
      expect(screen.getByText('4 % sobre el monto neto')).toBeInTheDocument();
    });
  });

  it('el IVA "21.00" de MySQL queda seleccionado como 21 %', () => {
    renderForm();
    expect(normalizeIvaPercentage('21.00')).toBe('21');
    expect(normalizeIvaPercentage('10.50')).toBe('10.5');
    expect(screen.getByRole('radio', { name: '21 %' })).toBeChecked();
  });

  describe('montos', () => {
    it('sin foco se muestran con formato argentino', () => {
      renderForm();
      expect(screen.getByLabelText('Monto neto')).toHaveValue('10.000,00');
    });

    it('aceptan coma decimal y separador de miles', () => {
      expect(parseDecimalInput('1.234,50')).toBe('1234.50');
      expect(parseDecimalInput('1234,5')).toBe('1234.5');
      expect(parseDecimalInput('1234.5')).toBe('1234.5');
      expect(parseDecimalInput('-15.000')).toBe('-15.000');
      expect(formatDecimalDisplay('1234.5')).toBe('1.234,50');
      expect(formatDecimalDisplay('5', 'percent')).toBe('5');
      expect(formatDecimalDisplay('0.00')).toBe('');
    });

    it('cambiar un monto recalcula el total', () => {
      renderForm();
      const input = screen.getByLabelText('Monto neto');
      fireEvent.focus(input);
      fireEvent.change(input, { target: { value: '20.000,00' } });
      fireEvent.blur(input);
      // 20.000 + 21 % IVA + 3 % IIBB = 24.800
      expect(totalCard().getByText(/24\.800,00/)).toBeInTheDocument();
      expect(input).toHaveValue('20.000,00');
    });
  });

  it('el total muestra sólo las líneas con valor', () => {
    renderForm();
    expect(totalCard().getByText('Monto neto')).toBeInTheDocument();
    expect(totalCard().getByText('IVA 21 %')).toBeInTheDocument();
    expect(totalCard().queryByText('Otros cargos')).toBeNull();
    expect(totalCard().queryByText(/Descuento/)).toBeNull();
    // 10.000 + 21 % IVA + 3 % IIBB = 12.400
    expect(totalCard().getAllByText(/12\.400,00/).length).toBeGreaterThan(0);
  });

  it('el descuento se muestra con su monto', () => {
    renderForm();
    fireEvent.change(screen.getByLabelText('Descuento'), { target: { value: '10' } });
    expect(totalCard().getByText('Descuento 10 %')).toBeInTheDocument();
    expect(totalCard().getAllByText(/11\.160,00/).length).toBeGreaterThan(0);
  });

  it('la vista del listado muestra tipo, estado y vencimiento según el plazo del proveedor', () => {
    renderForm();
    expect(previewCard().getByText('Factura')).toBeInTheDocument();
    expect(previewCard().getByText('A pagar')).toBeInTheDocument();
    // Se calcula desde la misma fecha de la factura, no desde hoy: si el test cruzara
    // la medianoche, "dentro de 20 días" ya sería otro día.
    expect(previewCard().getByText(`Vence el ${comoSeMuestra(addDays(FECHA_FACTURA, 30))}`)).toBeInTheDocument();
  });

  it('una factura que pasó el plazo se ve vencida', () => {
    // 40 días con plazo de 30: venció hace unos 10. El número exacto depende de la
    // hora y de la zona horaria de la máquina, así que no se fija.
    renderForm({ invoice: invoice({ invoice_date: haceDias(40) }) });
    expect(previewCard().getByText(/Vencida hace \d+ días/)).toBeInTheDocument();
  });

  it('una nota de crédito se identifica', () => {
    renderForm({ invoice: invoice({ net_amount: '-1000.00' }) });
    expect(screen.getAllByText('Nota de crédito').length).toBeGreaterThan(0);
  });

  describe('pago', () => {
    it('la fecha de pago aparece sólo al marcar "Pagado", con la fecha de hoy propuesta', () => {
      renderForm();
      expect(screen.queryByLabelText(/Fecha de pago/)).toBeNull();
      fireEvent.click(screen.getByRole('radio', { name: /^Pagado/ }));
      expect(screen.getByLabelText(/Fecha de pago/).value).toBe(hoy());
      fireEvent.click(screen.getByRole('radio', { name: /^A pagar/ }));
      expect(screen.queryByLabelText(/Fecha de pago/)).toBeNull();
    });
  });

  it('elegir un proveedor con descuento habitual lo propone', () => {
    renderForm();
    fireEvent.change(screen.getByRole('combobox', { name: /Proveedor/ }), { target: { value: '2' } });
    expect(screen.getByLabelText('Descuento')).toHaveValue('5');
  });

  describe('guardar', () => {
    it('manda el mismo payload que antes y conserva el porcentaje de IIBB', async () => {
      const { form, onSave } = renderForm();
      fireEvent.submit(form);
      await waitFor(() => expect(onSave).toHaveBeenCalled());
      const [data, newSupplierName] = onSave.mock.calls[0];
      expect(data).toMatchObject({
        supplier_id: '1',
        invoice_number: '00001234',
        invoice_date: FECHA_FACTURA,
        net_amount: 10000,
        iva_percentage: 21,
        iva_amount: 2100,
        apply_gross_income: true,
        gross_income_percentage: 3,
        gross_income_amount: 300,
        discount: 0,
        other_charges: 0,
        total_amount: 12400,
        payment_status: 'A pagar',
        payment_date: null,
      });
      expect(newSupplierName).toBe('');
    });

    it('Ctrl+S guarda', async () => {
      const { form, onSave } = renderForm();
      form.requestSubmit = () => fireEvent.submit(form); // jsdom no implementa requestSubmit
      fireEvent.keyDown(document, { key: 's', ctrlKey: true });
      await waitFor(() => expect(onSave).toHaveBeenCalled());
    });

    it('con datos faltantes no guarda, avisa y marca los campos', async () => {
      const { form, onSave } = renderForm({ invoice: invoice({ invoice_number: '', net_amount: '0' }) });
      fireEvent.submit(form);
      expect(await screen.findByRole('alert')).toHaveTextContent('Hay 2 datos para revisar');
      expect(screen.getByLabelText(/Número de factura/)).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByLabelText('Monto neto')).toHaveAttribute('aria-invalid', 'true');
      expect(onSave).not.toHaveBeenCalled();
    });

    it('"Pagado" sin fecha no guarda', async () => {
      const { form, onSave } = renderForm();
      fireEvent.click(screen.getByRole('radio', { name: /^Pagado/ }));
      fireEvent.change(screen.getByLabelText(/Fecha de pago/), { target: { value: '' } });
      fireEvent.submit(form);
      expect(await screen.findByText('Ingresá la fecha en que se pagó')).toBeInTheDocument();
      expect(onSave).not.toHaveBeenCalled();
    });
  });

  describe('cerrar', () => {
    it('sin cambios cierra directo', () => {
      const { onClose } = renderForm();
      const confirm = vi.spyOn(window, 'confirm');
      fireEvent.click(screen.getByRole('button', { name: 'Cancelar' }));
      expect(confirm).not.toHaveBeenCalled();
      expect(onClose).toHaveBeenCalled();
    });

    it('con cambios pide confirmación y respeta la respuesta', () => {
      const { onClose } = renderForm();
      fireEvent.change(screen.getByLabelText('Descuento'), { target: { value: '10' } });
      expect(screen.getByRole('status')).toHaveTextContent('Cambios sin guardar');
      const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
      fireEvent.click(screen.getByRole('button', { name: /volver al listado/i }));
      expect(confirm).toHaveBeenCalled();
      expect(onClose).not.toHaveBeenCalled();

      confirm.mockReturnValue(true);
      fireEvent.keyDown(document, { key: 'Escape' });
      expect(onClose).toHaveBeenCalled();
    });
  });
});

describe('computeTotals', () => {
  it('misma fórmula que antes: descuento sobre el subtotal, IIBB sobre el neto', () => {
    const t = computeTotals(
      { net_amount: '1000', other_charges: '100', discount: '10', apply_gross_income: true, gross_income_percentage: '4' },
      '21'
    );
    expect(t.iva).toBe(210);
    expect(t.grossIncome).toBe(40);
    expect(t.subtotal).toBe(1350);
    expect(t.discountAmount).toBe(135);
    expect(t.total).toBe(1215);
  });
});
