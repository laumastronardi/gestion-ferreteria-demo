import React from 'react';
import { describe, it, expect, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';

vi.mock('../../components/admin/UserManagement', () => ({ default: () => <div>contenido-usuarios</div> }));
vi.mock('../../views/BackupsView', () => ({ default: () => <div>contenido-backups</div> }));

import AdminView from '../../views/AdminView';

const renderAt = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <AdminView />
    </MemoryRouter>
  );

describe('AdminView', () => {
  it('muestra las dos pestañas', () => {
    renderAt('/admin/users');
    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('href', '/admin/users');
    expect(screen.getByRole('link', { name: 'Copias de seguridad' })).toHaveAttribute('href', '/admin/backups');
  });

  it('/admin/users abre Usuarios', () => {
    renderAt('/admin/users');
    expect(screen.getByText('contenido-usuarios')).toBeInTheDocument();
    expect(screen.queryByText('contenido-backups')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Usuarios' })).toHaveAttribute('aria-current', 'page');
  });

  it('/admin/backups abre Copias de seguridad', () => {
    renderAt('/admin/backups');
    expect(screen.getByText('contenido-backups')).toBeInTheDocument();
    expect(screen.queryByText('contenido-usuarios')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Copias de seguridad' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Usuarios' })).not.toHaveAttribute('aria-current');
  });

  it('una subruta desconocida cae en Usuarios', () => {
    renderAt('/admin/otra-cosa');
    expect(screen.getByText('contenido-usuarios')).toBeInTheDocument();
  });
});
