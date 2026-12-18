import { cp, mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const scriptDir = path.dirname(fileURLToPath(import.meta.url));
const siteDir = path.resolve(scriptDir, "..");
const outputDir = path.resolve(process.argv[2] || path.join(siteDir, "regru-dist"));
const include = ["index.html", "contacts", "cases", "editor", "styles.css", "images", "fonts", "admin", "favicon.svg", "favicon-32.png", "apple-touch-icon.png"];

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });
for (const item of include) await cp(path.join(siteDir, item), path.join(outputDir, item), { recursive: true });
await mkdir(path.join(outputDir, "scripts"), { recursive: true });
for (const file of ["site.js", "data.js", "case-pages.js", "case-detail-data.js", "linked-text.js"]) await cp(path.join(siteDir, "scripts", file), path.join(outputDir, "scripts", file));
await mkdir(path.join(outputDir, "api"), { recursive: true });
await mkdir(path.join(outputDir, "uploads", "cases"), { recursive: true });
await cp(path.join(siteDir, "regru-backend", "index.php"), path.join(outputDir, "api", "index.php"));
await cp(path.join(siteDir, "regru-backend", "api.htaccess"), path.join(outputDir, "api", ".htaccess"));
await cp(path.join(siteDir, "regru-backend", "root.htaccess"), path.join(outputDir, ".htaccess"));
await cp(path.join(siteDir, "regru-backend", "config.example.php"), path.join(outputDir, "api", "config.example.php"));

await mkdir(path.join(outputDir, "content"), { recursive: true });
for (const name of ["case-preview.json", "catalog-categories.json", "ozon-restored.json", "editor-catalog.json"]) {
  await cp(path.join(siteDir, "content", name), path.join(outputDir, "content", name));
}
console.log(`REG.RU web root prepared at ${outputDir}`);
