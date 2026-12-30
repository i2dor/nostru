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
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [typography],
} satisfies Config;
