import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/* Writes /i/sw.js, the inspector app's offline worker, with the exact files its page needs. */
export function fieldWorker(extra = []) {
  return {
    name: "field-worker",
    apply: "build",
    generateBundle(_, bundle) {
      const files = new Set([...extra, "/favicon-32x32.png"]);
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
