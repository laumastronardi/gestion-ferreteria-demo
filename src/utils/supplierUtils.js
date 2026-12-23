// src/utils/supplierUtils.js
// Utilidades para mejorar la visualización de proveedores

/**
 * Genera un color de fondo único basado en el nombre del proveedor
 * @param {string} supplierName - Nombre del proveedor
 * @returns {object} - Objeto con color de fondo y texto
 */
export const getSupplierColor = (supplierName) => {
  if (!supplierName) return { bg: 'bg-gray-200', text: 'text-black' };
  
  // Crear hash simple del nombre
  let hash = 0;
  for (let i = 0; i < supplierName.length; i++) {
    const char = supplierName.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convertir a 32bit entero
  }
  
  // Paleta de colores de fondo distintivos con texto negro
  const colors = [
    { bg: 'bg-blue-300', text: 'text-black' },
    { bg: 'bg-green-300', text: 'text-black' },
    { bg: 'bg-purple-300', text: 'text-black' },
    { bg: 'bg-red-300', text: 'text-black' },
    { bg: 'bg-indigo-300', text: 'text-black' },
    { bg: 'bg-pink-300', text: 'text-black' },
    { bg: 'bg-teal-300', text: 'text-black' },
    { bg: 'bg-orange-300', text: 'text-black' },
    { bg: 'bg-cyan-300', text: 'text-black' },
    { bg: 'bg-lime-300', text: 'text-black' },
    { bg: 'bg-emerald-300', text: 'text-black' },
    { bg: 'bg-violet-300', text: 'text-black' },
    { bg: 'bg-amber-300', text: 'text-black' },
    { bg: 'bg-rose-300', text: 'text-black' },
    { bg: 'bg-sky-300', text: 'text-black' },
    { bg: 'bg-slate-300', text: 'text-black' }
  ];
  
  const index = Math.abs(hash) % colors.length;
  return colors[index];
};

/**
 * Genera colores alternados para grupos de proveedores en una lista ordenada
 * Cambia de color cada vez que cambia el proveedor
 * @param {Array} invoices - Lista de facturas ordenadas
 * @returns {Map} - Mapa con supplierName -> color para cada factura
 */
export const getAlternatingSupplierColors = (invoices) => {
  if (!invoices || invoices.length === 0) {
    return new Map();
  }
  
  // Dos colores alternados más visibles
  const colorA = { bg: 'bg-orange-300', text: 'text-black' };
  const colorB = { bg: 'bg-slate-300', text: 'text-black' };
  
  const supplierColorMap = new Map();
  let currentColor = colorA;
  let previousSupplierName = null;
  
  invoices.forEach((invoice) => {
    const supplierName = invoice.suppliers?.name || 'Sin proveedor';
    
    // Si cambia el proveedor, cambiar el color
    if (supplierName !== previousSupplierName && previousSupplierName !== null) {
      currentColor = currentColor === colorA ? colorB : colorA;
    }
    
    // Asignar el color actual a este proveedor
    const key = `${invoice.id}-${supplierName}`;
    supplierColorMap.set(key, currentColor);
    
    previousSupplierName = supplierName;
  });
  
  return supplierColorMap;
};