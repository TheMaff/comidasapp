/** @type {import('tailwindcss').Config} */
const token = (name) => `var(--meal-${name})`;

module.exports = {
  content: ['./src/**/*.{html,ts}'],
  theme: {
    extend: {
      colors: {
        canvas: { default: token('surface'), subtle: token('warm'), inset: token('inset'), page: token('page') },
        border: { default: token('line'), muted: token('line-soft') },
        fg: { default: token('ink'), muted: token('muted') },
        primary: { default: token('olive'), hover: token('olive-hover'), bg: token('olive-soft') },
        accent: { default: token('clay'), hover: token('clay-hover'), bg: token('clay-soft') },
        danger: { DEFAULT: token('danger'), bg: token('danger-soft') }
      }
    }
  }
};
