/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        paper: '#fffcf5',
        ink: '#252b3d',
        brand: '#374375',
        'brand-dark': '#2e395f',
        muted: '#8b8fa0',
        lilac: '#bc88e9',
        'line-soft': '#e9e8e5',
      },
      fontFamily: { sans: ['Raleway', 'Inter', 'system-ui', 'sans-serif'] },
      boxShadow: {
        soft: '0 24px 70px -35px rgba(42, 49, 78, .15)',
        card: '0 10px 35px -25px rgba(29, 35, 57, .19)',
      },
      borderRadius: { '2xl': '18px', '3xl': '24px' },
    },
  },
  plugins: [],
};
