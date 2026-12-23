/** @type {import('tailwindcss').Config} */
module.exports = {
  darkMode: 'class', // siempre oscuro: index.html trae class="dark"
  content: ["./index.html", "./src/**/*.{js,jsx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Naranja de marca (#EB6A22 = brand-500).
        brand: {
          50: '#FDF2EC',
          100: '#FBE3D5',
          200: '#F7C3A6',
          300: '#F2A478',
          400: '#EF874E',
          500: '#EB6A22',
          600: '#D25814',
          700: '#B14A10',
          800: '#913C0D',
          900: '#75310B',
        },
      },
      spacing: {
        // Padding del shell/nav, centralizado para no repetirlo en cada variante
        // de NavigationButton.jsx.
        'nav-x': '1rem',       // 16px — padding horizontal de botones desktop
        'nav-y': '0.625rem',   // 10px — padding vertical de botones desktop
        'nav-x-sm': '0.75rem', // 12px — padding horizontal de botones mobile
        'nav-y-sm': '0.5rem',  // 8px  — padding vertical de botones mobile
        'nav-gap': '0.25rem',  // 4px  — gap entre ítems de nav desktop
      },
    },
  },
  plugins: [],
}
