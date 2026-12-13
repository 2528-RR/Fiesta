// A single portable preview, with no account calls or live credentials.
import { build } from "vite";
import { readFile, writeFile } from "node:fs/promises";
process.env.VITE_PREVIEW = "true";
await build({
  build: {
    outDir: "dist/preview",
    assetsInlineLimit: 1000000,
    cssCodeSplit: false,
    rollupOptions: {
      output: {
        inlineDynamicImports: true,
        entryFileNames: "bundle.js",
        assetFileNames: "[name][extname]",
      },
    },
  },
});
const base = "dist/preview/";
const [html, js, css] = await Promise.all(
  ["index.html", "bundle.js", "style.css"].map((x) =>
    readFile(base + x, "utf8"),
  ),
);
const result = html
  .replace(/<script [^>]*src="[^"]+"[^>]*><\/script>/, "")
  .replace(/<link rel="stylesheet"[^>]*>/, () => "<style>" + css + "</style>")
  .replace(
    "</body>",
    () =>
      '<script type="module">' +
      js.replaceAll(/<\/script/gi, "<\\/script") +
      "</script></body>",
  );
await writeFile(base + "index.html", result);
