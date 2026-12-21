// Validates that build outputs and the distributable folder are consistent.
// Run after `npm run package` (also executed by CI).
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const root = process.cwd();
const distDir = join(root, "dist", "diary-anchor");
const problems = [];
const passed = [];

function check(condition, message) {
  if (condition) passed.push(message);
  else problems.push(message);
}

function readJson(relativePath) {
  return JSON.parse(readFileSync(join(root, relativePath), "utf8"));
}

function isNonEmpty(absolutePath) {
  return existsSync(absolutePath) && statSync(absolutePath).size > 0;
}

try {
  const pkg = readJson("package.json");
  const manifest = readJson("manifest.json");
  const versions = readJson("versions.json");

  check(manifest.id === "diary-anchor", "manifest.id is diary-anchor");
  check(manifest.author === "Fengsy2007", "manifest.author is set");
  check(manifest.minAppVersion === "1.7.2", "manifest.minAppVersion is set");
  check(
    manifest.isDesktopOnly === false,
    "manifest.isDesktopOnly is false (desktop and mobile supported)",
  );
  check(manifest.version === pkg.version, "manifest.version matches package.json");
  check(
    versions[manifest.version] === manifest.minAppVersion,
    `versions.json maps ${manifest.version} to minAppVersion`,
  );

  for (const file of ["main.js", "manifest.json", "styles.css"]) {
    check(isNonEmpty(join(root, file)), `${file} exists at repository root`);
  }
  for (const file of [
    "main.js",
    "manifest.json",
    "styles.css",
    "README.md",
    "LICENSE",
    "THIRD-PARTY-NOTICES.md",
  ]) {
    check(isNonEmpty(join(distDir, file)), `dist/diary-anchor/${file} exists`);
  }

  check(!existsSync(join(distDir, "data.json")), "dist folder does not contain personal data.json");
  if (isNonEmpty(join(root, "main.js")) && isNonEmpty(join(distDir, "main.js"))) {
    check(
      readFileSync(join(root, "main.js"), "utf8") ===
        readFileSync(join(distDir, "main.js"), "utf8"),
      "dist main.js matches the current build",
    );
  }
} catch (error) {
  problems.push(`Could not read release metadata: ${error instanceof Error ? error.message : String(error)}`);
}

if (problems.length > 0) {
  console.error("[check:release] FAILED:");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(`[check:release] OK (${passed.length} checks passed)`);
