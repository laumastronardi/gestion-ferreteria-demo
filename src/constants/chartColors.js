/**
 * Paleta de colores estandarizada para gráficos
 */
export const chartColors = {
  primary: [
    'rgba(59, 130, 246, 0.8)',   // blue
    'rgba(34, 197, 94, 0.8)',    // green
    'rgba(168, 85, 247, 0.8)',   // purple
    'rgba(245, 101, 101, 0.8)',  // red
    'rgba(251, 191, 36, 0.8)',   // yellow
    'rgba(6, 182, 212, 0.8)',    // cyan
    'rgba(239, 68, 68, 0.8)',    // red
    'rgba(16, 185, 129, 0.8)',   // emerald
  ],
  borders: [
    'rgb(59, 130, 246)',
    'rgb(34, 197, 94)',
    'rgb(168, 85, 247)',
    'rgb(245, 101, 101)',
    'rgb(251, 191, 36)',
    'rgb(6, 182, 212)',
    'rgb(239, 68, 68)',
    'rgb(16, 185, 129)',
  ],
  gradients: {
    blue: 'rgba(59, 130, 246, 0.1)',
    green: 'rgba(34, 197, 94, 0.1)',
    purple: 'rgba(168, 85, 247, 0.1)',
    red: 'rgba(245, 101, 101, 0.1)',
    yellow: 'rgba(251, 191, 36, 0.1)',
    cyan: 'rgba(6, 182, 212, 0.1)',
  }
};

/**
 * Función para generar colores dinámicamente
 */
export function generateColors(count) {
  const colors = [];
  for (let i = 0; i < count; i++) {
    if (i < chartColors.primary.length) {
      colors.push(chartColors.primary[i]);
    } else {
      const hue = (i * 137.508) % 360;
      colors.push(`hsla(${hue}, 70%, 50%, 0.8)`);
    }
  }
  return colors;
}
