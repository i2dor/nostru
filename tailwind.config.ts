import type { Config } from 'tailwindcss';
import colors from 'tailwindcss/colors';
import typography from '@tailwindcss/typography';

export default {
  content: [
    './entrypoints/**/*.{html,ts,tsx}',
    './src/**/*.{ts,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        accent: {
          DEFAULT: 'rgb(var(--accent) / <alpha-value>)', // the user chooses it in Settings
          light: '#a78bfa',
        },
        // The darkest two are darker still in the Black theme
        zinc: { ...colors.zinc, 900: 'rgb(var(--zinc-900) / <alpha-value>)', 950: 'rgb(var(--zinc-950) / <alpha-value>)' },
        zap: {
          DEFAULT: '#f59e0b',
        },
      },
      keyframes: {
        // A zap that comes in, in a live
        boost: { '0%': { opacity: '0', scale: '0.6' }, '60%': { opacity: '1', scale: '1.06' }, '100%': { scale: '1' } },
      },
      animation: { boost: 'boost 0.45s ease-out' },
      // One corner for everything, and a softer one for what floats above the page and for the bubbles of a talk
      borderRadius: { DEFAULT: '6px', md: '6px', lg: '6px', xl: '6px', '2xl': '12px' },
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [typography],
} satisfies Config;
