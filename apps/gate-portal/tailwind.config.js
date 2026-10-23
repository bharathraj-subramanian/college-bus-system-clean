/** @type {import('tailwindcss').Config} */

// ─────────────────────────────────────────────────────────────────────────────
// Luxe palette — obsidian / platinum / gold.
//
// Applied on a 60-30-10 split:
//   60%  ink       — obsidian blacks, the dominant ground
//   30%  platinum  — silver-greys for text, borders and secondary surfaces
//   10%  gold      — reserved strictly for accent: active nav, primary actions,
//                    focus rings, key figures. Never for large fills.
// ─────────────────────────────────────────────────────────────────────────────
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        // 60% — obsidian
        ink: {
          900: '#08080A',  // page ground
          800: '#0D0D10',  // chrome: sidebar, header
          700: '#131317',  // cards, panels
          600: '#1A1A1F',  // raised / hover
          500: '#232329',  // hairline borders
          400: '#2F2F37',  // stronger borders, inputs
          300: '#3D3D46',
        },
        // 30% — platinum
        platinum: {
          50:  '#FCFCFB',
          100: '#F4F3F0',
          200: '#E5E4E2',  // true platinum
          300: '#D3D2CE',
          400: '#B5B5B1',
          500: '#94948F',  // muted body text on dark
          600: '#6F6F6B',
          700: '#4F4F4C',
        },
        // 10% — gold
        gold: {
          50:  '#FCF8EC',
          100: '#F6EBC8',
          200: '#EBD79A',
          300: '#DEBF66',
          400: '#D4AF37',  // signature
          500: '#BF9A2C',
          600: '#9C7C21',
          700: '#755D18',
        },
        // Muted, desaturated states so semantic colour never competes with the
        // gold accent. Full ramps: every shade the UI references must exist, or
        // Tailwind emits nothing and the element silently loses its colour.
        jade: {
          100: '#D8EAE1', 200: '#B2D6C6', 300: '#8ABFA7',
          400: '#5FA88A', 500: '#3F8A6B', 600: '#2F6B52',
          700: '#234F3D', 800: '#173428', 900: '#0E1F19',
        },
        garnet: {
          100: '#F2D9D7', 200: '#E4B4B0', 300: '#D49189',
          400: '#C4726B', 500: '#A8524B', 600: '#873D37',
          700: '#652C28', 800: '#421C19', 900: '#24100F',
        },
      },
      fontFamily: {
        // Google's own type stack. Google Sans ships with Chrome/Android and is
        // picked up where present; Roboto is the loaded fallback and is what
        // Google uses across its products.
        sans:    ['"Google Sans"', '"Product Sans"', 'Roboto', 'system-ui', 'sans-serif'],
        display: ['"Google Sans Display"', '"Google Sans"', 'Roboto', 'system-ui', 'sans-serif'],
        mono:    ['"Roboto Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      letterSpacing: {
        luxe: '0.18em',   // eyebrow / small-caps labels
      },
      boxShadow: {
        luxe:      '0 1px 2px rgba(0,0,0,.4), 0 8px 24px -8px rgba(0,0,0,.6)',
        'luxe-lg': '0 2px 4px rgba(0,0,0,.4), 0 24px 56px -12px rgba(0,0,0,.7)',
        gold:      '0 0 0 1px rgba(212,175,55,.35), 0 8px 28px -10px rgba(212,175,55,.45)',
        ivory:     '0 1px 2px rgba(26,26,29,.05), 0 10px 30px -12px rgba(26,26,29,.18)',
      },
      backgroundImage: {
        'gold-sheen':  'linear-gradient(135deg,#755D18 0%,#D4AF37 38%,#F6EBC8 52%,#D4AF37 66%,#9C7C21 100%)',
        'gold-line':   'linear-gradient(90deg,transparent,rgba(212,175,55,.55),transparent)',
        'platinum-sheen': 'linear-gradient(135deg,#94948F 0%,#E5E4E2 45%,#FCFCFB 55%,#D3D2CE 100%)',
      },
    },
  },
  plugins: [],
}
