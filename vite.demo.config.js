import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

/*
 * The shareable capture app demo: npm run build:demo writes a self-contained static site to dist-demo/,
 * with relative paths so it can be hosted anywhere. It copies only the sample photos the demo uses.
 * The dev app (npm run build, Vercel) is untouched.
 */
const REPORT = "portal/reports/20261028-120952-5a7c31/images";
const ATTACH = "portal/reports/20260616-150555-e65ab2/images/img-042.webp";

function copyDemoImages() {
  return {
    name: "copy-demo-images",
    apply: "build",
    async closeBundle() {
      const { DEMO_IMAGE_FILES } = await import("./scripts/demo-images.js");
      const out = resolve("dist-demo");
      mkdirSync(resolve(out, REPORT), { recursive: true });
      for (const file of DEMO_IMAGE_FILES) copyFileSync(resolve("public", REPORT, file), resolve(out, REPORT, file));
      mkdirSync(resolve(out, ATTACH, ".."), { recursive: true });
      copyFileSync(resolve("public", ATTACH), resolve(out, ATTACH));
      // The demo page becomes the site's index.
      copyFileSync(resolve(out, "capture-demo.html"), resolve(out, "index.html"));
      rmSync(resolve(out, "capture-demo.html"));
    },
  };
}

export default defineConfig({
  base: "./",
  define: { "import.meta.env.VITE_CAPTURE_DEMO": JSON.stringify("1") },
  plugins: [react(), copyDemoImages()],
  publicDir: false,
  build: {
    outDir: "dist-demo",
    emptyOutDir: true,
    rollupOptions: { input: resolve("capture-demo.html") },
  },
});
