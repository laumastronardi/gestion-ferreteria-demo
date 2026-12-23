// Muestra un aviso con botón para recargar cuando no se pudo bajar una pantalla (sin señal, por ejemplo), y deja
// el menú a la vista. Cualquier otro error sigue hasta el aviso general de App.jsx.
import React from 'react';
import { Button } from './ui/Button';

export default class ScreenErrorBoundary extends React.Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  // Al ir a otra pantalla se vuelve a intentar.
  componentDidUpdate(prev) {
    if (this.state.error && prev.pathname !== this.props.pathname) this.setState({ error: null });
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (!error.noSePudoBajar) throw error;

    return (
      <div role="alert" className="flex min-h-[50vh] flex-col items-center justify-center gap-4 text-center">
        <p className="text-lg font-semibold">No se pudo abrir esta pantalla</p>
        <p className="text-sm text-gray-400">Fijate si tenés conexión y volvé a cargar la página.</p>
        <Button onClick={() => window.location.reload()}>Volver a cargar</Button>
      </div>
    );
  }
}
