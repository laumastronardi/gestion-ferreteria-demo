// Pantallas que se bajan al abrirlas: qué pasa si el archivo ya no existe porque se publicó otra versión.
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { importOrExplain, importOrReload } from '../../utils/lazyWithReload';

const falla = () => Promise.reject(new TypeError('Failed to fetch dynamically imported module'));

it('una librería que no se puede bajar no recarga la página: explica qué hacer', async () => {
  await expect(importOrExplain(falla)).rejects.toMatchObject({ userMessage: expect.stringContaining('volvé a cargar la página') });
});

describe('importOrReload', () => {
  beforeEach(() => sessionStorage.clear());
  afterEach(() => vi.restoreAllMocks());

  it('devuelve el módulo si se puede bajar', async () => {
    const reload = vi.fn();
    await expect(importOrReload(async () => ({ default: 'Vista' }), reload)).resolves.toEqual({ default: 'Vista' });
    expect(reload).not.toHaveBeenCalled();
  });

  it('recarga una sola vez; si sigue fallando, muestra el error', async () => {
    const reload = vi.fn();
    importOrReload(falla, reload);
    await vi.waitFor(() => expect(reload).toHaveBeenCalledTimes(1));
    await expect(importOrReload(falla, reload)).rejects.toThrow('Failed to fetch');
    expect(reload).toHaveBeenCalledTimes(1);
  });

  it('sin conexión no recarga', async () => {
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const reload = vi.fn();
    await expect(importOrReload(falla, reload)).rejects.toThrow('Failed to fetch');
    expect(reload).not.toHaveBeenCalled();
  });
});
