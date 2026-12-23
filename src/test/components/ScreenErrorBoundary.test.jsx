// Aviso de "no se pudo abrir esta pantalla".
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import ScreenErrorBoundary from '../../components/ScreenErrorBoundary';

const Falla = ({ error }) => { throw error; };

beforeEach(() => vi.spyOn(console, 'error').mockImplementation(() => {}));
afterEach(() => vi.restoreAllMocks());

it('si no se pudo bajar la pantalla ofrece recargar, y al ir a otra se recupera', () => {
  const error = Object.assign(new Error('Failed to fetch'), { noSePudoBajar: true });
  const { rerender } = render(<ScreenErrorBoundary pathname="/receipts"><Falla error={error} /></ScreenErrorBoundary>);
  expect(screen.getByRole('button', { name: 'Volver a cargar' })).toBeInTheDocument();

  rerender(<ScreenErrorBoundary pathname="/suppliers"><p>Proveedores</p></ScreenErrorBoundary>);
  expect(screen.getByText('Proveedores')).toBeInTheDocument();
});

it('cualquier otro error sigue hasta el aviso general', () => {
  expect(() => render(<ScreenErrorBoundary pathname="/"><Falla error={new Error('otro error')} /></ScreenErrorBoundary>)).toThrow('otro error');
});
