import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SITE_DIR = path.resolve(__dirname, "..");
const ROOT_DIR = path.resolve(SITE_DIR, "..");
const BUILD_DIR = path.join(SITE_DIR, "build");
const require = createRequire(import.meta.url);

function walkFiles(dir, extFilter) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walkFiles(full, extFilter));
    else if (!extFilter || entry.name.endsWith(extFilter)) out.push(full);
  }
  return out;
}

function validateCssFiles() {
  const cssFiles = walkFiles(path.join(SITE_DIR, "css"), ".css");
  assert(cssFiles.length >= 5, "Expected modular CSS files in site/css/");
  for (const file of cssFiles) {
    const css = fs.readFileSync(file, "utf8");
    let depth = 0;
    for (let i = 0; i < css.length; i++) {
      if (css[i] === "{") depth++;
      else if (css[i] === "}") depth--;
      assert(depth >= 0, `Unmatched closing brace in ${file} at offset ${i}`);
    }
    assert.equal(depth, 0, `Unclosed brace in ${file} (depth=${depth})`);
  }
  return cssFiles;
}

function validateHtmlAssetReferences() {
  const htmlPath = path.join(SITE_DIR, "index.html");
  const html = fs.readFileSync(htmlPath, "utf8");
  const refs = [];
  for (const match of html.matchAll(/(?:href|src)="(\.\/[^"]+)"/g)) {
    const rel = match[1];
    const abs = path.resolve(SITE_DIR, rel);
    assert(fs.existsSync(abs), `Missing HTML asset reference: ${rel}`);
    refs.push(rel);
  }
  assert(refs.includes("./js/main.js"), "index.html must load ./js/main.js");
  return refs;
}

async function bundlePreviewArtifacts() {
  const esbuildPath = path.join(ROOT_DIR, "node_modules", "esbuild");
  if (!fs.existsSync(esbuildPath)) {
    return null;
  }
  const esbuild = require(esbuildPath);
  fs.rmSync(BUILD_DIR, { recursive: true, force: true });
  fs.mkdirSync(BUILD_DIR, { recursive: true });

  const jsResult = await esbuild.build({
    entryPoints: [path.join(SITE_DIR, "js", "main.js")],
    bundle: true,
    format: "esm",
    minify: true,
    outfile: path.join(BUILD_DIR, "app.min.js"),
    metafile: true,
  });

  const cssFiles = [
    "tokens.css",
    "base.css",
    "components.css",
    "sheet.css",
    "responsive.css",
  ];
  const combinedCss = cssFiles
    .map((name) => fs.readFileSync(path.join(SITE_DIR, "css", name), "utf8"))
    .join("\n");
  const cssResult = await esbuild.transform(combinedCss, {
    loader: "css",
    minify: true,
  });
  fs.writeFileSync(path.join(BUILD_DIR, "app.min.css"), cssResult.code, "utf8");

  return {
    jsModules: Object.keys(jsResult.metafile.inputs).length,
    jsBytes: fs.statSync(path.join(BUILD_DIR, "app.min.js")).size,
    cssBytes: fs.statSync(path.join(BUILD_DIR, "app.min.css")).size,
  };
}

async function main() {
  const cssFiles = validateCssFiles();
  const jsFiles = walkFiles(path.join(SITE_DIR, "js"), ".js");
  const htmlRefs = validateHtmlAssetReferences();
  const bundleStats = await bundlePreviewArtifacts();

  console.log(`Validated ${cssFiles.length} CSS files, ${jsFiles.length} JS modules, and ${htmlRefs.length} HTML links.`);
  if (bundleStats) {
    console.log(
      `Built site/build/ preview bundle: ${bundleStats.jsModules} modules -> ` +
        `${(bundleStats.jsBytes / 1024).toFixed(1)}kb JS, ${(bundleStats.cssBytes / 1024).toFixed(1)}kb CSS.`,
    );
  }
}

main().catch((err) => {
  console.error("Build failed:", err);
  process.exit(1);
});
