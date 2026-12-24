/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#090B16',
        panel: '#111426',
        card: '#171B30',
        line: '#2B3048',
        violet: { DEFAULT: '#8B5CF6', 600: '#7C3AED', 400: '#A78BFA' },
        lav: '#C4B5FD',
        cyan: { DEFAULT: '#22D3EE' },
        mint: '#34D399',
        amber: { DEFAULT: '#FBBF24' },
        rose: { DEFAULT: '#FB7185' },
        ink: '#F1F5F9',
        mute: '#94A3B8',
      },
      fontFamily: {
        sans: ['Geist', 'Inter', 'ui-sans-serif', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'Menlo', 'monospace'],
      },
      boxShadow: {
        glow: '0 0 0 1px rgba(139,92,246,0.35), 0 12px 40px -12px rgba(139,92,246,0.35)',
      },
      keyframes: {
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        rise: { '0%': { opacity: 0, transform: 'translateY(6px)' }, '100%': { opacity: 1, transform: 'none' } },
      },
      animation: { rise: 'rise .35s ease-out both' },
    },
  },
  plugins: [],
}
