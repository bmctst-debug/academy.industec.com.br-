import type { Config } from "tailwindcss";

export default {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: "#003B73", 50: "#E6EEF6", 100: "#CCDCEC", 200: "#99B9D9", 300: "#6697C6", 400: "#3374B3", 500: "#003B73", 600: "#00325F", 700: "#00284C", 800: "#001E39", 900: "#001426" },
        leaf: { DEFAULT: "#78BE20", 50: "#F1F9E8", 100: "#E2F2D0", 200: "#C6E5A2", 300: "#A9D873", 400: "#8DCB45", 500: "#78BE20", 600: "#5F981A", 700: "#477213", 800: "#304C0D", 900: "#182606" },
        surface: "#F4F6F8",
        danger: { DEFAULT: "#C62828", 50: "#FDECEC" },
        warn: { DEFAULT: "#B26A00", 50: "#FFF4E0" },
      },
      fontFamily: { sans: ["Inter", "Segoe UI", "system-ui", "-apple-system", "Roboto", "sans-serif"] },
      boxShadow: { card: "0 1px 2px rgba(0,30,57,.06), 0 4px 16px rgba(0,30,57,.06)" },
    },
  },
  plugins: [],
} satisfies Config;
