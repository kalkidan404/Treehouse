import type { Config } from 'tailwindcss';

export default {
  darkMode: ['class', '[data-theme="dark"]'],
  content: [
    './index.html',
    './src/**/*.{js,ts,jsx,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        background: 'var(--background)',
        surface: 'var(--surface)',
        'surface-elevated': 'var(--surface-elevated)',
        primary: {
          DEFAULT: 'var(--primary)',
          hover: 'var(--primary-hover)',
          active: 'var(--primary-active)',
        },
        'text-main': 'var(--text-main)',
        'text-muted': 'var(--text-muted)',
        'secondary-text': 'var(--secondary-text)',
        border: 'var(--border)',
        amber: {
          DEFAULT: '#f5c77e',
          soft: '#ffdcb0',
          rich: '#d99b52',
        },
        espresso: {
          DEFAULT: '#3b2618',
          dark: '#231b16',
        },
        walnut: {
          DEFAULT: '#5c3a21',
          dark: '#4a2e1d',
          light: '#75492a',
        },
        forest: {
          DEFAULT: '#3e5242',
          light: '#a9c4ac',
        },
        blue: {
          DEFAULT: '#374c5c',
        },
        oatmeal: '#d6c9b6',
        honey: '#c89d66',
        'toasted-tan': '#8c6a48',
        'dark-tan': '#73563a',
      },
      fontFamily: {
        serif: ['"Libre Caslon Display"', 'Playfair Display', 'Georgia', 'serif'],
        sans: ['"DM Sans"', 'Inter', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        book: '-6px 9px 13px rgba(0, 0, 0, 0.44), inset -5px 0 rgba(0, 0, 0, 0.15)',
        'book-modal': '-10px 17px 28px rgba(0, 0, 0, 0.55)',
        shelf: '0 15px 23px rgba(0, 0, 0, 0.55), inset 0 2px rgba(255, 220, 176, 0.15)',
        'shelf-light': '0 12px 18px rgba(115, 86, 58, 0.2), inset 0 2px rgba(255, 250, 241, 0.6)',
        lamp: '0 15px 55px rgba(245, 199, 126, 0.25)',
        glow: '0 0 35px rgba(245, 199, 126, 0.2)',
      },
    },
  },
  plugins: [],
} satisfies Config;
