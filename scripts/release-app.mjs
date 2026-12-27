/* Copies the inspector app from here into a checkout of inspectd-app, the repo inspectors' phones run.
     node scripts/release-app.mjs ../inspectd-app
   Then review the difference there, and open a pull request. Nothing reaches inspectors until that is merged.
   Changes start here, so anything edited only in inspectd-app under these paths is replaced. */
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";

const COPIED = [
  "field.html", "src/app", "supabase/functions/capture", "supabase/migrations", "tools/field-worker.js", "tools/field-worker-plugin.js",
  "tailwind.config.js", "postcss.config.js", "public/favicon-32x32.png", "public/favicon.ico", "public/apple-touch-icon.png",
  "src/platform/assets/fonts/PierSans-Regular.otf", "src/platform/assets/fonts/PierSansMedium.otf", "src/platform/assets/fonts/PierSans-Bold.otf",
];
// The shareable demo, at /demo. Its photo is kept out of public/ there, so only the demo has it.
const DEMO = [["capture-demo.html", "capture-demo.html"], ["public/portal/reports/20260616-150555-e65ab2/images/img-042.webp", "demo/client-photo.webp"]];

const to = resolve(process.argv[2] || "../inspectd-app");
if (!existsSync(resolve(to, "vercel.json"))) throw new Error(`${to} is not a checkout of inspectd-app`);
const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).trim();
if (git("status", "--porcelain")) throw new Error("Commit or put away your changes first, so the release matches a commit.");
for (const path of COPIED) {
  rmSync(resolve(to, path), { recursive: true, force: true });
  mkdirSync(dirname(resolve(to, path)), { recursive: true });
  cpSync(path, resolve(to, path), { recursive: true });
}
for (const [path, name] of DEMO) {
  mkdirSync(dirname(resolve(to, name)), { recursive: true });
  cpSync(path, resolve(to, name));
}
const commit = git("rev-parse", "HEAD");
writeFileSync(resolve(to, "RELEASED_FROM"), `inspectd-dev ${commit}\n`);
console.log(`Copied from ${commit.slice(0, 7)} to ${to}`);
