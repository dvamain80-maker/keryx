/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: [
    './index.html',
    './projector.html',
    './identify.html',
    './src/**/*.{js,html}'
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['Merriweather', 'Georgia', 'serif'],
        display: ['"Playfair Display"', 'Georgia', 'serif']
      },
      colors: {
        alba: {
          canvas: 'var(--alba-canvas)',
          panel: 'var(--alba-panel)',
          elevated: 'var(--alba-elevated)',
          inset: 'var(--alba-inset)',
          hover: 'var(--alba-hover)',
          border: 'var(--alba-border)',
          'border-strong': 'var(--alba-border-strong)',
          ink: 'var(--alba-ink)',
          'ink-2': 'var(--alba-ink-2)',
          'ink-3': 'var(--alba-ink-3)',
          muted: 'var(--alba-ink-muted)',
          accent: 'var(--alba-accent)',
          'accent-hover': 'var(--alba-accent-hover)',
          'accent-soft': 'var(--alba-accent-soft)',
          'accent-ink': 'var(--alba-accent-ink)',
          live: 'var(--alba-live)',
          freeze: 'var(--alba-freeze)',
          danger: 'var(--alba-danger)',
          'danger-soft': 'var(--alba-danger-soft)'
        }
      }
    }
  },
  plugins: []
};
