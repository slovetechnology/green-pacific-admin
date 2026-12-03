/** Scoped to the customer portal only — admin pages use hand-authored app.css. */
module.exports = {
  content: [
    "./src/features/portal/**/*.{ts,tsx}",
  ],
  prefix: "tw-",
  corePlugins: { preflight: false },
  theme: {
    extend: {
      colors: {
        ink: "#0B5A42",
        "ink-soft": "#12805C",
        paper: "#F6F8F7",
        live: "#067647",
        soon: "#B54708",
        lapsed: "#B42318",
      },
      fontFamily: {
        display: ["Plus Jakarta Sans", "Segoe UI", "sans-serif"],
      },
    },
  },
  plugins: [],
};
