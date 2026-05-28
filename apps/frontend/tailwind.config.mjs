/** @type {import('tailwindcss').Config} */
export default {
  content: ["./src/**/*.{astro,html,js,jsx,md,mdx,ts,tsx}"],
  theme: {
    extend: {
      colors: {
        // Desaturated pastel palette for distinct Neubrutalist sections.
        ink: "#111111",
        paper: "#fdfbf6",
        butter: "#ffe8a3",
        mint: "#c8f0d8",
        sky: "#b8e0ff",
        blush: "#ffcdd6",
        lilac: "#e0d2ff",
      },
      fontFamily: {
        sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "sans-serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      boxShadow: {
        // Hard, non-blurred drop shadows — the Neubrutalism signature.
        brutal: "4px 4px 0px 0px rgba(0,0,0,1)",
        "brutal-sm": "2px 2px 0px 0px rgba(0,0,0,1)",
        "brutal-lg": "8px 8px 0px 0px rgba(0,0,0,1)",
      },
    },
  },
  plugins: [],
};
