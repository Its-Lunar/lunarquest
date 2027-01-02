import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import { buildLegalDocs } from "./build-legal.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const publicRoot = path.join(root, "cloudflare-web", "sites", "main");
const landingHtml = path.join(dist, "cloudflare-web", "landing.html");
const sourceAssets = path.join(dist, "assets");
const targetAssets = path.join(publicRoot, "assets");
const manifestPath = path.join(dist, ".vite", "manifest.json");

if (!fs.existsSync(landingHtml) || !fs.existsSync(sourceAssets)) {
  throw new Error("Run pnpm build before preparing the Cloudflare output.");
}

fs.rmSync(targetAssets, { recursive: true, force: true });
fs.cpSync(sourceAssets, targetAssets, { recursive: true });

const landingHtmlContent = fs
  .readFileSync(landingHtml, "utf8")
  .replace(/(?:\.\.\/)+assets\//g, "./assets/")
  .replace(/(?:\.\.\/)+fonts\//g, "./fonts/")
  .replace(/(?:\.\.\/)+lunar-mark\.svg/g, "./lunar-mark.svg");

// Walk Vite's dependency manifest from the landing entry so lazy code-split chunks
// (Three.js, R3F, Drei, GSAP, Lenis, shaders) are never accidentally pruned.
const keepFiles = new Set();
for (const match of landingHtmlContent.matchAll(/(?:src|href)="\.\/assets\/([^"]+)"/g)) {
  keepFiles.add(match[1]);
}

if (fs.existsSync(manifestPath)) {
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  const visited = new Set();
  const visit = (key) => {
    if (!key || visited.has(key)) return;
    visited.add(key);
    const entry = manifest[key];
    if (!entry) return;
    if (entry.file?.startsWith("assets/")) keepFiles.add(entry.file.slice("assets/".length));
    for (const css of entry.css || []) {
      if (css.startsWith("assets/")) keepFiles.add(css.slice("assets/".length));
    }
    for (const imp of entry.imports || []) visit(imp);
    for (const dyn of entry.dynamicImports || []) visit(dyn);
  };
  visit("cloudflare-web/landing.html");
}

for (const entry of fs.readdirSync(targetAssets)) {
  if (!keepFiles.has(entry)) {
    fs.rmSync(path.join(targetAssets, entry), { force: true });
  }
}

fs.writeFileSync(path.join(publicRoot, "index.html"), landingHtmlContent);

// Copy static public assets (install.sh, install.ps1, etc.) into the site root.
const publicDir = path.join(root, "cloudflare-web", "public");
if (fs.existsSync(publicDir)) {
  fs.cpSync(publicDir, publicRoot, { recursive: true });
}

const fontSource = path.join(root, "public", "fonts");
const fontTarget = path.join(publicRoot, "fonts");
if (fs.existsSync(fontSource)) {
  fs.mkdirSync(fontTarget, { recursive: true });
  fs.cpSync(fontSource, fontTarget, { recursive: true });
}

const markSource = path.join(root, "public", "lunar-mark.svg");
if (fs.existsSync(markSource)) {
  fs.copyFileSync(markSource, path.join(publicRoot, "lunar-mark.svg"));
}

const logoSource = path.join(root, "public", "logo.png");
if (fs.existsSync(logoSource)) {
  fs.copyFileSync(logoSource, path.join(publicRoot, "logo.png"));
}

const skySource = path.join(root, "public", "lunar-sky.jpg");
if (fs.existsSync(skySource)) {
  fs.copyFileSync(skySource, path.join(publicRoot, "lunar-sky.jpg"));
}

const previewSource = path.join(root, "public", "preview");
const previewTarget = path.join(publicRoot, "preview");
if (fs.existsSync(previewSource)) {
  fs.mkdirSync(previewTarget, { recursive: true });
  fs.cpSync(previewSource, previewTarget, { recursive: true });
}

// Generate exact release-meta.json from the live GitHub release or local releases directory
// so download sizes on the landing page are 100% accurate and never hardcoded.
async function writeReleaseMeta() {
  const pkg = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8"));
  const meta = {
    version: pkg.version,
    generatedAt: new Date().toISOString(),
    source: "unavailable",
    assets: {},
  };

  try {
    const resp = await fetch("https://api.github.com/repos/Its-Lunar/lunarquest/releases/latest", {
      headers: { Accept: "application/vnd.github+json", "User-Agent": "LunarQuest-Build/1.0" },
    });
    if (resp.ok) {
      const release = await resp.json();
      meta.source = "github";
      meta.tag = release.tag_name;
      for (const asset of release.assets || []) {
        if (asset?.name && Number.isFinite(asset.size)) {
          meta.assets[asset.name] = asset.size;
        }
      }
    }
  } catch {
    // Fall back to local releases dir below when offline.
  }

  if (Object.keys(meta.assets).length === 0) {
    const releasesDir = path.join(publicRoot, "releases");
    if (fs.existsSync(releasesDir)) {
      meta.source = "local";
      for (const name of fs.readdirSync(releasesDir)) {
        const stat = fs.statSync(path.join(releasesDir, name));
        if (stat.isFile()) meta.assets[name] = stat.size;
      }
    }
  }

  fs.writeFileSync(path.join(publicRoot, "release-meta.json"), JSON.stringify(meta, null, 2));
}

await writeReleaseMeta();

buildLegalDocs(publicRoot);

console.log(`Cloudflare Pages output prepared in cloudflare-web/sites/main (${keepFiles.size} assets kept).`);
