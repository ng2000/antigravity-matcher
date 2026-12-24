import type { Config } from "tailwindcss";

// Every neutral and tinted shade resolves to a CSS variable (globals.css), so light and dark
// themes share one set of class names. `primary` is for filled controls that carry white text.
const shades = (name: string, steps: number[]) =>
  Object.fromEntries(steps.map((s) => [s, `rgb(var(--${name}-${s}) / <alpha-value>)`]));

const config: Config = {
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "rgb(var(--canvas) / <alpha-value>)",
        surface: "rgb(var(--surface) / <alpha-value>)",
        seg: "rgb(var(--seg-on) / <alpha-value>)",
        primary: {
          DEFAULT: "rgb(var(--primary) / <alpha-value>)",
          hover: "rgb(var(--primary-hover) / <alpha-value>)",
        },
        plum: { DEFAULT: "#3d0f2f", deep: "#2a0a21" },
        marigold: { DEFAULT: "#f2a31b", soft: "#ffd486" },
        stone: shades("stone", [50, 100, 200, 300, 400, 500, 600, 700, 800, 900]),
        brand: shades("brand", [50, 100, 200, 300, 500, 600, 700, 800]),
        amber: shades("amber", [50, 100, 200, 700, 800, 900]),
        emerald: shades("emerald", [50, 100, 200, 700, 800]),
        rose: shades("rose", [50, 100, 200, 300, 600, 700, 800]),
        slate: shades("slate", [100, 700, 800]),
        blue: shades("blue", [100, 700]),
        purple: shades("purple", [100, 700]),
      },
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
        serif: ["var(--font-display)", "Georgia", "serif"],
      },
      boxShadow: {
        card: "0 1px 2px rgb(42 10 33 / 0.05), 0 8px 24px -12px rgb(42 10 33 / 0.12)",
        lift: "0 2px 4px rgb(42 10 33 / 0.06), 0 20px 40px -16px rgb(42 10 33 / 0.28)",
      },
    },
  },
  plugins: [],
};
export default config;
