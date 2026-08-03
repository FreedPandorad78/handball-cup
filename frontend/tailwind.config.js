/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: "#0f1923",
        cream: "#f5f4f0",
        gold: "#c8a84b",
        "gold-dark": "#b0913a",
      },
      fontFamily: {
        display: ['"Bebas Neue"', "cursive"],
        body: ['"DM Sans"', "sans-serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 25, 35, 0.04), 0 6px 20px rgba(15, 25, 35, 0.07)",
      },
    },
  },
  plugins: [],
};
