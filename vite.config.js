import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { resolve } from "node:path";
import { fieldWorker } from "./tools/field-worker-plugin.js";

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

const FIELD_PHOTO = "/portal/reports/20260616-150555-e65ab2/images/img-042.webp"; // the photo in the sample brief

export default defineConfig(({ mode }) => ({
  plugins: [react(), fieldWorker([FIELD_PHOTO]), askDev(loadEnv(mode, process.cwd(), ""))],
  // index.html is dev+staging; field.html is the inspector app at /i/<token> (vercel.json). Inspectors use the
  // inspectd-app repo's copy; this one is for testing changes first.
  build: { rollupOptions: { input: { main: resolve("index.html"), field: resolve("field.html") } } },
}));
