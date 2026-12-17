/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        noir: {
          DEFAULT: '#0B0A09',
          elevated: '#151311',
        },
        gold: {
          DEFAULT: '#D4B98A',
          light: '#E8D5A8',
          deep: '#A88B5A',
          warm: '#C9A96E',
        },
        cream: {
          DEFAULT: '#F6EFE6',
        },
        rose: {
          soft: '#E9CFC6',
        },
        ink: {
          dark: '#1C1816',
          mutedLight: '#6B5F55',
          light: '#F5EFE6',
          mutedDark: '#B8AE9F',
        },
      },
      fontFamily: {
        serif: ['"Cormorant Garamond"', 'Georgia', 'serif'],
        script: ['"Pinyon Script"', 'cursive'],
        sans: ['"Manrope"', 'system-ui', 'sans-serif'],
      },
      backgroundImage: {
        'brand-gold': 'linear-gradient(135deg, #C9A96E 0%, #E8D5A8 50%, #C9A96E 100%)',
      },
      boxShadow: {
        'gold-glow': '0 0 36px -4px rgba(212, 185, 138, 0.38)',
        'gold-glow-strong': '0 0 54px -2px rgba(232, 213, 168, 0.56)',
        'editorial-light': '0 24px 60px -16px rgba(28, 24, 22, 0.12)',
      },
      letterSpacing: {
        eyebrow: '0.25em',
        cta: '0.12em',
      },
    },
  },
  plugins: [],
};
