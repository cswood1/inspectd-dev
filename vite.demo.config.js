import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { copyFileSync, mkdirSync, rmSync } from "node:fs";
import { resolve } from "node:path";

/*
 * The shareable capture app demo: npm run build:demo writes a self-contained static site to dist-demo/,
 * with relative paths (or DEMO_BASE) so it can be hosted anywhere. Its photos are drawn in the page; the only
 * file it copies is the client's reference photo shown in the brief.
 * The dev app (npm run build, Vercel) is untouched.
 */
const ATTACH = "portal/reports/20260616-150555-e65ab2/images/img-042.webp";

function copyDemoImages() {
  return {
    name: "copy-demo-images",
    apply: "build",
    async closeBundle() {
      const out = resolve("dist-demo");
      mkdirSync(resolve(out, ATTACH, ".."), { recursive: true });
      copyFileSync(resolve("public", ATTACH), resolve(out, ATTACH));
      // The demo page becomes the site's index.
      copyFileSync(resolve(out, "capture-demo.html"), resolve(out, "index.html"));
      rmSync(resolve(out, "capture-demo.html"));
    },
  };
}

export default defineConfig({
  // Relative by default, to try it here. The hosted demo, app.inspectd.com/demo, is built in inspectd-app.
  base: process.env.DEMO_BASE || "./",
  define: { "import.meta.env.VITE_CAPTURE_DEMO": JSON.stringify("1") },
  plugins: [react(), copyDemoImages()],
  publicDir: false,
  build: {
    outDir: "dist-demo",
    emptyOutDir: true,
    rollupOptions: { input: resolve("capture-demo.html") },
  },
});
