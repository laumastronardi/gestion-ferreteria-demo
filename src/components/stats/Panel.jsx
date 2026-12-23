import React from 'react';

// Recuadro de Análisis con su título. La app tiene fondo oscuro con Windows en claro o en oscuro: los colores no cambian.
export default function Panel({ title, subtitle, children }) {
  return (
    <section className="bg-gray-800 text-gray-50 rounded-xl p-4 md:p-6">
      <h2 className="text-lg md:text-xl font-semibold">{title}</h2>
      {subtitle && <p className="text-sm text-gray-300 mt-1">{subtitle}</p>}
      {children}
    </section>
  );
}
