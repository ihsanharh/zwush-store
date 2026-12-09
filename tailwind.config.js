/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./public/index.html",
    "./public/app.js",
    "./public/data/**/*.js",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        mono: ["JetBrains Mono", "monospace"],
      },
    },
  },
  plugins: [],
};
