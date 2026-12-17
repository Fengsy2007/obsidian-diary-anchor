// Collects the built plugin files into dist/diary-anchor for direct installation.
// Usage: npm run package            (runs type-check + build first)
//        npm run package -- --skip-build
import { execSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const skipBuild = process.argv.includes("--skip-build");

function fail(message) {
  console.error(`[package] ${message}`);
  process.exit(1);
}

function formatSize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(1)} KB`;
}

if (!skipBuild) {
  console.log("[package] Running type-check and production build...");
  try {
    execSync("npm run build", { cwd: root, stdio: "inherit" });
  } catch {
    fail("Build failed; nothing was packaged.");
  }
}

const manifestPath = join(root, "manifest.json");
if (!existsSync(manifestPath)) fail("manifest.json is missing.");
const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
if (!manifest.id || !manifest.version) fail("manifest.json must contain id and version.");

const runtimeFiles = ["main.js", "manifest.json", "styles.css"];
const optionalDocs = [
  "README.md",
  "README.en.md",
  "CHANGELOG.md",
  "LICENSE",
  "THIRD-PARTY-NOTICES.md",
];

for (const file of runtimeFiles) {
  const fullPath = join(root, file);
  if (!existsSync(fullPath) || statSync(fullPath).size === 0) {
    fail(`${file} is missing or empty. ${skipBuild ? "Run npm run build first." : ""}`.trim());
  }
}

const outDir = join(root, "dist", manifest.id);
rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

const copied = [];
for (const file of [...runtimeFiles, ...optionalDocs]) {
  const source = join(root, file);
  if (!existsSync(source)) continue;
  copyFileSync(source, join(outDir, file));
  copied.push({ file, size: statSync(source).size });
}

console.log(`[package] Packaged ${manifest.name ?? manifest.id} v${manifest.version}`);
console.log(`[package] Output directory: ${outDir}`);
for (const item of copied) {
  console.log(`  - ${item.file} (${formatSize(item.size)})`);
}
console.log("");
console.log("[package] To install, copy the whole folder into:");
console.log("  <your-vault>\\.obsidian\\plugins\\" + manifest.id + "\\");
console.log("Then enable it in Obsidian: Settings -> Community plugins -> 日记锚点.");
