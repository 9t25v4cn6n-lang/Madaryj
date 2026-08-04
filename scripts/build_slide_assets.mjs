#!/usr/bin/env node

import crypto from "node:crypto";
import { execFile } from "node:child_process";
import fs from "node:fs/promises";
import path from "node:path";
import { promisify } from "node:util";

const run = promisify(execFile);
const ROOT = process.cwd();
const PPTX_PATH = path.join(ROOT, "Most Famous Chains v2.1.pptx");
const NARRATORS_PATH = path.join(ROOT, "generated/v2/run1/structured_context/narrators.csv");
const EXPORT_SCRIPT = path.join(ROOT, "scripts/export_powerpoint_pdf.applescript");
const BUILD_DIR = path.join(ROOT, "generated/slide-assets");
const PDF_PATH = path.join(BUILD_DIR, "source-slides.pdf");
const OUTPUT_DIR = path.join(ROOT, "site/slides");

await fs.mkdir(BUILD_DIR, { recursive: true });
await fs.mkdir(OUTPUT_DIR, { recursive: true });
await fs.rm(path.join(OUTPUT_DIR, "box-geometry.json"), { force: true });
for (const fileName of await fs.readdir(OUTPUT_DIR)) {
  if (/^slide-\d+\.(?:png|jpg)$/.test(fileName)) {
    await fs.unlink(path.join(OUTPUT_DIR, fileName));
  }
}

const narratorText = await fs.readFile(NARRATORS_PATH, "utf8");
const narrators = rowsToObjects(parseCsv(narratorText));
const relevantSlides = [...new Set(
  narrators
    .filter((row) => row.evidence_tier.startsWith("A"))
    .flatMap((row) => splitSlides(row.ppt_slides)),
)].sort((a, b) => a - b);

if (relevantSlides.length !== 50) {
  throw new Error(`Expected 50 relevant PowerPoint slides, found ${relevantSlides.length}.`);
}

await run("osascript", [EXPORT_SCRIPT, PPTX_PATH, PDF_PATH], { maxBuffer: 10_000_000 });

const assets = [];
let nextSlideIndex = 0;
await Promise.all(Array.from({ length: 4 }, async () => {
  while (nextSlideIndex < relevantSlides.length) {
    const slideNumber = relevantSlides[nextSlideIndex];
    nextSlideIndex += 1;
    const prefix = path.join(OUTPUT_DIR, `slide-${slideNumber}`);
    await run("pdftoppm", [
      "-jpeg",
      "-jpegopt", "quality=88,progressive=y,optimize=y",
      "-r", "80",
      "-f", String(slideNumber),
      "-l", String(slideNumber),
      "-singlefile",
      PDF_PATH,
      prefix,
    ], { maxBuffer: 10_000_000 });
    const filePath = `${prefix}.jpg`;
    const bytes = await fs.readFile(filePath);
    assets.push({
      slideNumber,
      path: `slides/slide-${slideNumber}.jpg`,
      bytes: bytes.length,
      sha256: sha256(bytes),
    });
  }
}));
assets.sort((a, b) => a.slideNumber - b.slideNumber);

const pptxBytes = await fs.readFile(PPTX_PATH);
const manifest = {
  schemaVersion: 1,
  generatedAt: "deterministic-build",
  renderer: "Microsoft PowerPoint PDF export + Poppler pdftoppm 80 DPI JPEG quality 88",
  source: {
    path: path.basename(PPTX_PATH),
    bytes: pptxBytes.length,
    sha256: sha256(pptxBytes),
  },
  relevantSlideCount: relevantSlides.length,
  assets,
};
await fs.writeFile(path.join(OUTPUT_DIR, "manifest.json"), `${JSON.stringify(manifest, null, 2)}\n`);

console.log(JSON.stringify({
  relevantSlideCount: relevantSlides.length,
  totalAssetBytes: assets.reduce((sum, asset) => sum + asset.bytes, 0),
  sourceSha256: manifest.source.sha256,
  slides: relevantSlides,
}, null, 2));

function splitSlides(value) {
  return String(value || "")
    .split(",")
    .map((part) => Number(part.trim()))
    .filter((number) => Number.isInteger(number) && number > 0);
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function rowsToObjects(rows) {
  const [header, ...data] = rows;
  return data.map((row) => Object.fromEntries(header.map((key, index) => [key, row[index] || ""])));
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        cell += '"';
        index += 1;
      } else if (char === '"') {
        quoted = false;
      } else {
        cell += char;
      }
    } else if (char === '"') {
      quoted = true;
    } else if (char === ",") {
      row.push(cell);
      cell = "";
    } else if (char === "\n") {
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else if (char !== "\r") {
      cell += char;
    }
  }
  if (cell || row.length) {
    row.push(cell);
    rows.push(row);
  }
  return rows;
}
