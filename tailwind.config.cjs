/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        "brand-navy": "#fafafa",
        "green-correct": "#27ae60",
        "red-incorrect": "#ed7a73",
        // Mirrors src/styles/_variables.scss so Tailwind UI matches SCSS pages
        primary: "#3719e6",
        brand: "#de8302",
        line: "#dfe4e6",
        "header-bg": "#f8fbfd",
        ink: "#21242b",
        muted: "#64676d",
        correct: "#099243",
        incorrect: "#d01d12",
      },
      boxShadow: {
        card: "0 2px 4px rgb(0 0 0 / 8%)",
      },
    },
  },
  plugins: [],
};
