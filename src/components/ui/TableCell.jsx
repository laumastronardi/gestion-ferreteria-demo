import React from 'react';

const TableCell = ({ 
  children, 
  className = '', 
  align = 'left', 
  variant = 'default',
  width,
  bold = false,
  ...props 
}) => {
  // Estilos base para todas las celdas
  const baseClasses = 'px-2 py-1.5 whitespace-nowrap text-xs';
  
  // Estilos de alineación
  const alignmentClasses = {
    left: 'text-left',
    center: 'text-center',
    right: 'text-right'
  };
  
  // Variantes de color y estilo
  const variantClasses = {
    default: 'text-gray-300',
    primary: 'text-brand-400',
    success: 'text-green-400',
    warning: 'text-orange-400',
    danger: 'text-red-400',
    muted: 'text-gray-400',
    dark: 'text-white'
  };
  
  // Clases de peso de fuente
  const fontWeightClasses = bold ? 'font-bold' : 'font-medium';
  
  // Combinamos todas las clases
  const combinedClasses = [
    baseClasses,
    alignmentClasses[align],
    variantClasses[variant],
    fontWeightClasses,
    className
  ].filter(Boolean).join(' ');
  
  // Estilos inline para width si se proporciona
  const styles = width ? { width } : {};
  
  return (
    <td 
      className={combinedClasses}
      style={styles}
      {...props}
    >
      {children}
    </td>
  );
};

export default TableCell;