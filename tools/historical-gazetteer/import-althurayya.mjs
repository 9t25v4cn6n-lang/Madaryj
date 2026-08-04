#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { sha256, writeJson } from "./lib/io.mjs";

const ROOT = process.cwd();
const sourceRoot = argumentValue("--source");
if (!sourceRoot) throw new Error("Usage: node tools/historical-gazetteer/import-althurayya.mjs --source /path/to/althurayya-repository");

const placesDirectory = path.join(sourceRoot, "places");
const outputDirectory = path.join(ROOT, "data", "reference", "external", "althurayya");
const filenames = (await fs.readdir(placesDirectory)).filter((name) => name.endsWith(".geojson")).sort();
if (filenames.length < 2000) throw new Error(`Expected the complete al-Thurayya place directory; found ${filenames.length} records.`);

const records = [];
for (const filename of filenames) {
  const raw = await fs.readFile(path.join(placesDirectory, filename), "utf8");
  const feature = JSON.parse(raw);
  const cornu = feature.properties?.cornuData || {};
  const externalId = String(cornu.cornu_URI || filename.replace(/\.geojson$/u, "")).trim();
  const geometry = normalizeGeometry(feature.geometry, externalId);
  records.push({
    externalId,
    sourcePath: `places/${filename}`,
    names: {
      arabic: unique([cornu.toponym_arabic, ...splitAliases(cornu.toponym_arabic_other)]),
      transliterated: unique([cornu.toponym_translit, ...splitAliases(cornu.toponym_translit_other)]),
      search: unique([cornu.toponym_search, cornu.toponym_buckwalter]),
    },
    placeType: {
      original: clean(cornu.top_type_orig),
      homogenized: clean(cornu.top_type_hom),
    },
    region: {
      code: clean(cornu.region_code),
      label: clean(cornu.region_spelled),
    },
    coordinateCertainty: clean(cornu.coord_certainty) || "unspecified",
    geometry,
    sourceReferences: {
      arabic: Object.keys(feature.properties?.sources_arabic || {}).sort(),
      english: Object.keys(feature.properties?.sources_english || {}).sort(),
    },
  });
}

const sourceCommit = git(sourceRoot, ["rev-parse", "HEAD"]);
const sourceCommitDate = git(sourceRoot, ["show", "-s", "--format=%cI", "HEAD"]);
const snapshot = {
  schemaVersion: 1,
  contract: "madarij-external-gazetteer-snapshot/v1",
  status: "external-reference-only-not-production-authority",
  source: {
    name: "al-Thurayya Gazetteer",
    repository: "https://github.com/althurayya/althurayya.github.io",
    commit: sourceCommit,
    commitDate: sourceCommitDate,
    sourceBasis: "Georgette Cornu, Atlas du monde arabo-islamique a l'epoque classique, IXe-Xe siecles",
    whgDataset: "https://whgazetteer.org/datasets/830/places",
  },
  licensing: {
    productionClearance: "required_before_public_redistribution",
    note: "The upstream README calls the data open but does not declare a repository licence. The WHG dataset page distributes dataset 830 under CC BY 4.0. Preserve attribution and confirm the chosen distribution basis before release.",
  },
  records,
};

await fs.mkdir(outputDirectory, { recursive: true });
const result = await writeJson(path.join(outputDirectory, "places.json"), snapshot);
const manifest = {
  schemaVersion: 1,
  sourceCommit,
  sourceCommitDate,
  recordCount: records.length,
  output: { path: "places.json", sha256: result.sha256 },
  sourceFilesDigest: sha256(filenames.map((filename, index) => `${filename}\t${records[index].externalId}`).join("\n")),
  importRule: "tools/historical-gazetteer/import-althurayya.mjs/v1",
};
await writeJson(path.join(outputDirectory, "manifest.json"), manifest);

console.log(JSON.stringify({ outputDirectory: path.relative(ROOT, outputDirectory), ...manifest }, null, 2));

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

function git(directory, args) {
  return execFileSync("git", ["-C", directory, ...args], { encoding: "utf8" }).trim();
}

function normalizeGeometry(geometry, externalId) {
  if (geometry?.type !== "Point" || !Array.isArray(geometry.coordinates)) throw new Error(`${externalId}: expected Point geometry.`);
  const coordinates = geometry.coordinates.map(Number);
  if (coordinates.length < 2 || !coordinates.every(Number.isFinite)) throw new Error(`${externalId}: invalid coordinates.`);
  return { type: "Point", coordinates: coordinates.slice(0, 2) };
}

function splitAliases(value) {
  return String(value || "").split(/[;|،]/u).map(clean).filter(Boolean);
}

function clean(value) {
  const normalized = String(value || "").trim();
  return normalized && !["null", "undefined", "none", "na"].includes(normalized.toLowerCase()) ? normalized : "";
}

function unique(values) {
  return [...new Set(values.map(clean).filter(Boolean))];
}
