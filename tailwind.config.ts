import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        cream: {
          50: "#FFFDF9",
          100: "#FFF8F0",
          200: "#F7EBDD",
          300: "#EAD8C3",
        },
        tomato: {
          50: "#FFF2EE",
          100: "#FDE0D6",
          500: "#E05232",
          600: "#C93E1F",
          700: "#A83016",
        },
        basil: {
          50: "#EFF8F2",
          100: "#D7EFE0",
          600: "#2E7D4F",
          700: "#23633D",
        },
        crust: {
          100: "#FDF3DF",
          300: "#F2CE88",
          500: "#DDA044",
          700: "#A86C1D",
        },
        espresso: {
          900: "#2B1D16",
          700: "#594236",
          500: "#856B5D",
        },
      },
      fontFamily: {
        display: ["var(--font-fraunces)", "Georgia", "serif"],
        sans: ["var(--font-jakarta)", "system-ui", "sans-serif"],
      },
      boxShadow: {
        warm: "0 10px 30px -10px rgba(89, 54, 32, 0.14)",
        "warm-sm": "0 4px 12px -4px rgba(89, 54, 32, 0.1)",
        oven: "0 0 40px 6px rgba(224, 82, 50, 0.28)",
      },
    },
  },
  plugins: [],
};

export default config;
