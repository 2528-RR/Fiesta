export default {
  content: ["./index.html", "./src/**/*.{jsx,js}"],
  theme: {
    extend: {
      colors: {
        paper: "var(--paper)",
        ink: "var(--ink)",
        accent: "var(--lime)",
      },
      fontFamily: { display: ["Space Grotesk", "sans-serif"] },
      borderRadius: { card: "var(--radius)" },
      boxShadow: { card: "var(--shadow)" },
      spacing: { gutter: "var(--gap)" },
      fontSize: { display: "clamp(3rem,7vw,7rem)" },
    },
  },
};
