import { build } from "esbuild";

// Embed the compiled browser code so a missing client bundle cannot disable recovery.
const browser = await build({
  entryPoints: ["src/browser.ts"],
  format: "iife",
  target: "es2020",
  minify: true,
  write: false,
});

await build({
  entryPoints: ["src/index.ts"],
  outfile: "dist/index.js",
  format: "esm",
  define: { RECOVERY_SCRIPT: JSON.stringify(browser.outputFiles[0].text) },
});
