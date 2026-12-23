// Sesión vencida: la app vuelve al login con un aviso, y no confunde otros errores con una sesión vencida.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, screen } from '@testing-library/react';
import { api, setSessionExpiredHandler } from '../../api/client';
import { AuthProvider } from '../../contexts/AuthContext';
import ProtectedRoute from '../../components/auth/ProtectedRoute';

const responder = (status, body = {}) => {
  global.fetch = vi.fn(async () => ({ ok: status < 400, status, json: async () => body }));
};

let guardado;
beforeEach(() => {
  guardado = { 'gestion-demo-token': 'token-viejo' };
  localStorage.getItem.mockImplementation((k) => guardado[k] ?? null);
  localStorage.setItem.mockImplementation((k, v) => { guardado[k] = v; });
  localStorage.removeItem.mockImplementation((k) => { delete guardado[k]; });
});
afterEach(() => {
  setSessionExpiredHandler(null);
  vi.restoreAllMocks();
});

describe('cliente de la API', () => {
  let vencida;
  beforeEach(() => {
    vencida = vi.fn();
    setSessionExpiredHandler(vencida);
  });

  it('un 401 con token avisa que venció la sesión y conserva el error', async () => {
    responder(401, { error: 'Token inválido o expirado' });
    await expect(api.get('/employees')).rejects.toMatchObject({ status: 401 });
    expect(vencida).toHaveBeenCalledTimes(1);
  });

  it('contraseña incorrecta en el login no es sesión vencida', async () => {
    responder(401, { error: 'Credenciales inválidas' });
    await expect(api.post('/auth/login', {})).rejects.toThrow('Credenciales inválidas');
    expect(vencida).not.toHaveBeenCalled();
  });

  it('ni la falta de permisos ni un error del servidor cierran la sesión', async () => {
    for (const status of [403, 500]) {
      responder(status);
      await expect(api.get('/users')).rejects.toMatchObject({ status });
    }
    expect(vencida).not.toHaveBeenCalled();
  });

  it('una respuesta tardía de la sesión anterior no cierra la nueva', async () => {
    global.fetch = vi.fn(async () => {
      guardado['gestion-demo-token'] = 'token-nuevo';
      return { ok: false, status: 401, json: async () => ({}) };
    });
    await expect(api.get('/employees')).rejects.toMatchObject({ status: 401 });
    expect(vencida).not.toHaveBeenCalled();
  });
});

it('la pantalla pasa al login con el aviso y borra la sesión guardada', async () => {
  guardado['gestion-demo-user'] = JSON.stringify({ id: 1, email: 'a@test' });
  guardado['gestion-demo-profile'] = JSON.stringify({ id: 1, role: 'admin', is_active: 1 });
  responder(401, { error: 'Token inválido o expirado' });
  render(<AuthProvider><ProtectedRoute><p>Pantalla protegida</p></ProtectedRoute></AuthProvider>);
  expect(await screen.findByText('Pantalla protegida')).toBeInTheDocument();

  await act(async () => { await api.get('/employees').catch(() => {}); });

  expect(screen.queryByText('Pantalla protegida')).not.toBeInTheDocument();
  expect(screen.getByText(/Tu sesión venció/)).toBeInTheDocument();
  expect(guardado['gestion-demo-token']).toBeUndefined();
  expect(guardado['gestion-demo-user']).toBeUndefined();
});
