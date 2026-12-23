import React, { useState } from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import CustomerPicker, { filterCustomers, draftFromQuery } from '../../components/accounts/CustomerPicker';

const CUSTOMERS = [
  { id: 1, name: 'COOPERATIVA DE EJEMPLO', code: '133', cuit: '30000000007', payment_type: 'contado' },
  { id: 2, name: 'Pérez Juan Carlos', code: '57', cuit: null, payment_type: 'plazo', payment_term_days: 30 },
  { id: 3, name: 'Constructora Norte', code: '1330', cuit: '30712345671', payment_type: 'contado' },
];

describe('filterCustomers', () => {
  it('sin texto devuelve los primeros', () => {
    expect(filterCustomers(CUSTOMERS, '').items).toHaveLength(3);
  });
  it('código exacto primero, después los que empiezan con ese código', () => {
    expect(filterCustomers(CUSTOMERS, '133').items.map((c) => c.id)).toEqual([1, 3]);
  });
  it('nombre sin tildes ni mayúsculas; los que empiezan van antes', () => {
    expect(filterCustomers(CUSTOMERS, 'perez').items.map((c) => c.id)).toEqual([2]);
    expect(filterCustomers(CUSTOMERS, 'co').items.map((c) => c.id)).toEqual([3, 1]);
  });
  it('por CUIT (al menos 3 dígitos)', () => {
    expect(filterCustomers(CUSTOMERS, '7123').items.map((c) => c.id)).toEqual([3]);
  });
  it('limita la cantidad e informa el total', () => {
    const many = Array.from({ length: 20 }, (_, i) => ({ id: i, name: `Cliente ${i}` }));
    const r = filterCustomers(many, 'cliente', 8);
    expect(r.items).toHaveLength(8);
    expect(r.total).toBe(20);
  });
});

describe('draftFromQuery', () => {
  it('número → código; texto → nombre; vacío → null', () => {
    expect(draftFromQuery(' 57 ')).toEqual({ code: '57' });
    expect(draftFromQuery('Ferretería Sur')).toEqual({ name: 'Ferretería Sur' });
    expect(draftFromQuery('  ')).toBeNull();
  });
});

function Harness({ onNewCustomer = vi.fn(), initial = '' }) {
  const [value, setValue] = useState(initial);
  return (
    <>
      <CustomerPicker id="c" customers={CUSTOMERS} value={value} onChange={setValue} onNewCustomer={onNewCustomer} />
      <output data-testid="value">{value}</output>
    </>
  );
}

describe('CustomerPicker', () => {
  it('un solo campo: escribir muestra sugerencias y Enter elige', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByRole('combobox', { name: /cliente/i });
    await user.type(input, 'perez');
    expect(screen.getByRole('listbox')).toBeVisible();
    expect(screen.getAllByRole('option')[0]).toHaveTextContent('Pérez Juan Carlos');
    await user.keyboard('{Enter}');
    expect(screen.getByTestId('value')).toHaveTextContent('2');
    expect(input).toHaveValue('Pérez Juan Carlos (57)');
    expect(screen.getByText('Plazo 30 días')).toBeInTheDocument();
  });

  it('flechas recorren y el clic elige', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const input = screen.getByRole('combobox');
    await user.type(input, '133');
    await user.keyboard('{ArrowDown}');
    expect(input).toHaveAttribute('aria-activedescendant', screen.getAllByRole('option')[1].id);
    await user.click(screen.getAllByRole('option')[1]);
    expect(screen.getByTestId('value')).toHaveTextContent('3');
  });

  it('Esc cierra la lista sin propagarse (no cierra el modal)', async () => {
    const user = userEvent.setup();
    const onDocKey = vi.fn();
    document.addEventListener('keydown', onDocKey);
    render(<Harness />);
    await user.type(screen.getByRole('combobox'), 'co');
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(onDocKey.mock.calls.some(([e]) => e.key === 'Escape')).toBe(false);
    document.removeEventListener('keydown', onDocKey);
  });

  it('la última opción crea un cliente con lo escrito', async () => {
    const user = userEvent.setup();
    const onNewCustomer = vi.fn();
    render(<Harness onNewCustomer={onNewCustomer} />);
    await user.type(screen.getByRole('combobox'), 'Ferretería Sur');
    expect(screen.getByText(/Ningún cliente coincide/)).toBeInTheDocument();
    await user.click(screen.getByRole('option', { name: /Crear cliente “Ferretería Sur”/ }));
    expect(onNewCustomer).toHaveBeenCalledWith({ name: 'Ferretería Sur' });
  });

  it('con cliente elegido muestra su nombre y la ✕ lo quita', async () => {
    const user = userEvent.setup();
    render(<Harness initial="1" />);
    const input = screen.getByRole('combobox');
    expect(input).toHaveValue('COOPERATIVA DE EJEMPLO (133)');
    await user.click(screen.getByRole('button', { name: /Quitar el cliente/ }));
    expect(screen.getByTestId('value')).toBeEmptyDOMElement();
    expect(input).toHaveValue('');
  });

  it('escribir sobre un cliente elegido lo deselecciona', () => {
    render(<Harness initial="1" />);
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'otro' } });
    expect(screen.getByTestId('value')).toBeEmptyDOMElement();
  });
});
