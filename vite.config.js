import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/*
 * In development, serve the Vercel functions api/ask.js and api/tools.js at /api/ask and /api/tools, so `npm run dev`
 * runs the app and Inspection Intelligence together. Its environment (ANTHROPIC_API_KEY, ASK_MODEL, ASK_DAILY_CAP) comes from .env.local, which is
 * git-ignored; only the server side reads it (nothing here reaches the browser bundle). Production uses Vercel's own
 * function, configured in vercel.json.
 */
function askDev(env){
  return {
    name: "ask-dev", apply: "serve",
    configureServer(server){
      for (const name of ["ask", "tools"]) server.middlewares.use(`/api/${name}`, async (req, res) => {
        for (const k of ["ANTHROPIC_API_KEY", "ASK_MODEL", "ASK_DAILY_CAP"]) if (env[k] && !process.env[k]) process.env[k] = env[k];
        try { const { default: handler } = await server.ssrLoadModule(`/api/${name}.js`); await handler(req, res); }
        catch (e) { server.config.logger.error(`api/${name}: ${e?.name || "error"}`); res.statusCode = 503; res.setHeader("content-type", "application/json"); res.end('{"error":"unavailable"}'); }
      });
    },
  };
}

/* Writes /i/sw.js, the inspector app's offline worker, with the exact files its page needs. */
const FIELD_PHOTO = "/portal/reports/20260616-150555-e65ab2/images/img-042.webp"; // the client's reference photo in the brief
function fieldWorker() {
  return {
    name: "field-worker",
    apply: "build",
    generateBundle(_, bundle) {
      const files = new Set([FIELD_PHOTO, "/favicon-32x32.png"]);
      const walk = (name) => {
        const chunk = bundle[name];
        if (!chunk || files.has(`/${name}`)) return;
        files.add(`/${name}`);
        chunk.viteMetadata?.importedCss?.forEach((css) => files.add(`/${css}`));
        chunk.viteMetadata?.importedAssets?.forEach((asset) => files.add(`/${asset}`));
        [...(chunk.imports || []), ...(chunk.dynamicImports || [])].forEach(walk);
      };
      const entry = Object.values(bundle).find((chunk) => chunk.type === "chunk" && chunk.isEntry && chunk.facadeModuleId?.endsWith("field.html"));
      if (!entry) this.error("field.html is not in the build");
      walk(entry.fileName);
      // fonts named inside the styles
      for (const name of [...files]) {
        const css = bundle[name.slice(1)];
        if (!name.endsWith(".css") || !css) continue;
        for (const [, url] of String(css.source).matchAll(/url\(["']?(\/assets\/[^"')]+)/g)) files.add(url);
      }
      const list = [...files].sort();
      const source = readFileSync(resolve("tools/field-worker.js"), "utf8");
      const version = createHash("sha256").update(source + list.join()).digest("hex").slice(0, 12);
      this.emitFile({ type: "asset", fileName: "i/sw.js", source: source.replace("__VERSION__", version).replace("__FILES__", JSON.stringify(list)) });
    },
  };
}

export default defineConfig(({ mode }) => ({
  plugins: [react(), fieldWorker(), askDev(loadEnv(mode, process.cwd(), ""))],
  // index.html is dev+staging; field.html is the real inspector app, served at /i/<token>; staff.html is
  // /inspections, where Inspectd makes those links and sees what came in (vercel.json).
  build: { rollupOptions: { input: { main: resolve("index.html"), field: resolve("field.html"), staff: resolve("staff.html") } } },
}));
