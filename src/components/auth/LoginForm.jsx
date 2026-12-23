import React, { useState } from 'react';
import { useAuth } from '../../contexts/AuthContext';
import { APP_CONFIG } from '../../constants';
import { USE_LOCAL } from '../../api/client';
import { Button } from '../ui/Button';

const inputClass =
  'w-full rounded border border-gray-600 bg-gray-900 px-3 py-2 text-gray-100 focus:outline-none focus-visible:ring-2 focus-visible:ring-brand-400';

export default function LoginForm() {
  const { login, loading, error } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleSubmit = (e) => {
    e.preventDefault();
    login(email.trim(), password);
  };

  return (
    <div className="min-h-screen flex items-center justify-center px-4">
      <form onSubmit={handleSubmit} className="w-full max-w-sm space-y-4 rounded-lg bg-gray-800 p-8 shadow-lg">
        <div className="text-center">
          <img src="/logo.svg" alt="" className="mx-auto h-12 w-12" />
          <h1 className="mt-3 text-2xl font-bold">{APP_CONFIG.name}</h1>
        </div>

        {USE_LOCAL ? (
          <>
            <p className="text-center text-sm text-gray-300">
              Es una demo: los datos son inventados y se guardan solo en tu navegador.
            </p>
            {error && <p role="alert" className="text-sm text-red-300">{error}</p>}
            <Button type="button" disabled={loading} className="w-full" onClick={() => login('admin@demo.test', 'demo')}>
              Entrar como administrador
            </Button>
            <Button type="button" variant="outline" disabled={loading} className="w-full" onClick={() => login('empleado@demo.test', 'demo')}>
              Entrar como empleado
            </Button>
          </>
        ) : (
          <>
        <div>
          <label htmlFor="email" className="mb-1 block text-sm text-gray-300">Email</label>
          <input id="email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} className={inputClass} />
        </div>
        <div>
          <label htmlFor="password" className="mb-1 block text-sm text-gray-300">Contraseña</label>
          <input id="password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className={inputClass} />
        </div>

        {error && <p role="alert" className="text-sm text-red-300">{error}</p>}

        <Button type="submit" disabled={loading} className="w-full">{loading ? 'Ingresando…' : 'Ingresar'}</Button>
          </>
        )}
      </form>
    </div>
  );
}
