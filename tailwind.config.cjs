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
      keyframes: {
        // A soft ring that grows out from the live dot and fades away
        "live-ring": {
          "0%": { boxShadow: "0 0 0 0 rgb(208 29 18 / 45%)" },
          "70%": { boxShadow: "0 0 0 5px rgb(208 29 18 / 0%)" },
          "100%": { boxShadow: "0 0 0 0 rgb(208 29 18 / 0%)" },
        },
        // Skeleton sheen sweeping left to right
        shimmer: {
          "0%": { backgroundPosition: "100% 0" },
          "100%": { backgroundPosition: "-100% 0" },
        },
        // New content settling into place
        "fade-up": {
          "0%": { opacity: "0", transform: "translateY(4px)" },
          "100%": { opacity: "1", transform: "none" },
        },
        "pop-in": {
          "0%": { opacity: "0", transform: "scale(0.94)" },
          "100%": { opacity: "1", transform: "none" },
        },
      },
      animation: {
        "live-ring": "live-ring 1.8s ease-out infinite",
        shimmer: "shimmer 1.4s ease-in-out infinite",
        "fade-up": "fade-up 320ms cubic-bezier(0.22, 1, 0.36, 1) both",
        "pop-in": "pop-in 320ms cubic-bezier(0.22, 1, 0.36, 1) both",
      },
    },
  },
  plugins: [],
};
