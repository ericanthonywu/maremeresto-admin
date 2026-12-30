/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Nunito Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        serif: ['"Nunito Sans"', 'ui-sans-serif', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          50: '#fdf8f0',
          100: '#f9eddc',
          200: '#f2d8b4',
          300: '#e9be84',
          400: '#dfa053',
          500: '#d78833',
          600: '#ac571a',
          700: '#8f4614',
          800: '#763912',
          900: '#602f10',
        },
      },
    },
  },
  plugins: [],
}
