/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./src/pages/**/*.{js,jsx}",
    "./src/components/**/*.{js,jsx}",
  ],
  theme: {
    extend: {
      colors: {
        mauve: {
          50:  "#fdf4f7",
          100: "#fbe8f0",
          200: "#f5c9db",
          300: "#ed99be",
          400: "#e26a9e",
          500: "#d04680",
          600: "#b52d65",
          700: "#952452",
          800: "#7a2044",
          900: "#651e3b",
          950: "#3d0b1e",
        },
        rose: {
          dark: "#4a0e26",
          mid:  "#7b2044",
          soft: "#c45c7d",
        },
      },
      backgroundImage: {
        "psl-gradient": "linear-gradient(135deg, #3d0b1e 0%, #7b2044 45%, #1a0a12 100%)",
        "card-gradient": "linear-gradient(160deg, rgba(122,32,68,0.25) 0%, rgba(61,11,30,0.6) 100%)",
      },
      fontFamily: {
        display: ["'Sora'", "sans-serif"],
        body:    ["'Inter'", "sans-serif"],
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "fade-in":    "fadeIn 0.4s ease-in",
        "slide-up":   "slideUp 0.35s ease-out",
        "float-slow": "floatSlow 10s ease-in-out infinite",
        "float-mid": "floatMid 14s ease-in-out infinite",
        "aurora": "aurora 18s ease-in-out infinite",
        "glow-breathe": "glowBreathe 2.6s ease-in-out infinite",
        "shimmer": "shimmer 2.2s linear infinite",
        "mesh-drift": "meshDrift 24s ease-in-out infinite",
        "soft-ring": "softRing 2.8s ease-in-out infinite",
        "sweep": "sweep 5s ease-in-out infinite",
      },
      keyframes: {
        fadeIn:  { "0%": { opacity: "0" }, "100%": { opacity: "1" } },
        slideUp: { "0%": { opacity: "0", transform: "translateY(16px)" }, "100%": { opacity: "1", transform: "translateY(0)" } },
        floatSlow: {
          "0%, 100%": { transform: "translateY(0px) translateX(0px)" },
          "50%": { transform: "translateY(-18px) translateX(8px)" },
        },
        floatMid: {
          "0%, 100%": { transform: "translateY(0px) translateX(0px)" },
          "50%": { transform: "translateY(-10px) translateX(-10px)" },
        },
        aurora: {
          "0%, 100%": { transform: "translateX(-4%) scale(1)", opacity: "0.35" },
          "50%": { transform: "translateX(4%) scale(1.08)", opacity: "0.6" },
        },
        glowBreathe: {
          "0%, 100%": { boxShadow: "0 0 0 rgba(208, 70, 128, 0.0)" },
          "50%": { boxShadow: "0 0 30px rgba(208, 70, 128, 0.28)" },
        },
        shimmer: {
          "0%": { backgroundPosition: "-220% 0" },
          "100%": { backgroundPosition: "220% 0" },
        },
        meshDrift: {
          "0%, 100%": { transform: "translate3d(0,0,0) rotate(0deg)" },
          "50%": { transform: "translate3d(10px,-8px,0) rotate(3deg)" },
        },
        softRing: {
          "0%, 100%": { boxShadow: "0 0 0 0 rgba(226,106,158,0.0)" },
          "50%": { boxShadow: "0 0 0 10px rgba(226,106,158,0.08)" },
        },
        sweep: {
          "0%, 100%": { transform: "translateX(-12%)" },
          "50%": { transform: "translateX(12%)" },
        },
      },
    },
  },
  plugins: [],
};


