/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        orange: {
          50: '#fff7ed',
          100: '#ffedd5',
          200: '#fed7aa',
          300: '#fdba74',
          400: '#fb923c',
          500: '#f97316',
          600: '#ea580c',
          700: '#c2410c',
          800: '#9a3412',
          900: '#7c2d12',
        },
        brand: {
          green: '#004D36',      // Deep forest green
          'green-light': '#0A6B4E',
          gold: '#C5A880',       // Accent premium gold
          cream: '#FAF8F5',      // Elegant off-white background
          charcoal: '#1C1C1C',   // Deep gray/black for body text
          sand: '#F2ECE4',       // Soft gold/cream helper
        }
      },
      fontFamily: {
        outfit: ['Outfit', 'sans-serif'],
        lora: ['Lora', 'serif'],
      },
      boxShadow: {
        'premium': '0 4px 20px -2px rgba(12, 74, 52, 0.08)',
        'premium-hover': '0 10px 30px -4px rgba(12, 74, 52, 0.15)',
        'gold-glow': '0 4px 20px -2px rgba(197, 168, 128, 0.25)',
      }
    },
  },
  plugins: [],
}
