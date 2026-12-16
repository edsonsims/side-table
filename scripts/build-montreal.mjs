// A single artifact for Express and a double-clickable offline demo. No runtime CDN for UI.
import { build } from "vite";
import { copyFile, mkdir, writeFile } from "node:fs/promises";
const [bundle] = await build({
  configFile: false,
  publicDir: false,
  define: { "process.env.NODE_ENV": '"production"' },
  esbuild: { jsx: "automatic" },
  build: {
    write: false,
    target: "es2022",
    lib: { entry: "montreal/main.tsx", name: "SideTable", formats: ["iife"] },
    rollupOptions: { output: { inlineDynamicImports: true } },
  },
});
const js = bundle.output.find((o) => o.type === "chunk").code.replace(/<\/script/gi, "<\\/script");
const css = bundle.output.find((o) => o.fileName.endsWith(".css")).source;
await mkdir("public", { recursive: true });
await writeFile(
  "public/montreal.html",
  `<!doctype html><html lang="en-CA"><head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="theme-color" content="#102422"><meta name="referrer" content="no-referrer"><title>Side Table · Montréal</title><style>${css}</style></head><body><div id="root"></div><script>${js}</script></body></html>`,
);
console.log("Built public/montreal.html (" + Math.round((js.length + css.length) / 1024) + " kB)");
for (const name of ["knowledge", "architecture"]) {
  await mkdir("public/" + name, { recursive: true });
  await copyFile("public/montreal.html", "public/" + name + "/index.html");
}
