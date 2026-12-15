/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      colors: {
        // Clinical Palette - Single source of truth
        brand: {
          50: '#f0f7ff',
          100: '#e0effe',
          200: '#bae0fd',
          300: '#7cc8fb',
          400: '#36abf6',
          500: '#0c8fe9',
          600: '#0270c7',
          700: '#0359a1',
          800: '#074c85',
          900: '#0c3f6e',
          950: '#082849',
        },
        slate: {
          50: '#f8fafc',
          100: '#f1f5f9',
          200: '#e2e8f0',
          300: '#cbd5e1',
          400: '#94a3b8',
          500: '#64748b',
          600: '#475569',
          700: '#334155',
          800: '#1e293b',
          900: '#0f172a',
        },
        // Risk & Clinical Status Levels
        risk: {
          low: '#10b981',
          lowBg: '#ecfdf5',
          medium: '#f59e0b',
          mediumBg: '#fffbeb',
          high: '#f97316',
          highBg: '#fff7ed',
          urgent: '#ef4444',
          urgentBg: '#fef2f2',
          inconclusive: '#8b5cf6',
          inconclusiveBg: '#f5f3ff',
        },
        // Longitudinal Trends
        trend: {
          improving: '#059669',
          improvingBg: '#d1fae5',
          stable: '#0284c7',
          stableBg: '#e0f2fe',
          deteriorating: '#dc2626',
          deterioratingBg: '#fee2e2',
        }
      },
      fontFamily: {
        sans: ['"Asap"', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
      },
    },
  },
  plugins: [],
}
