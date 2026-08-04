#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { sha256 } from "./lib/io.mjs";

const ROOT = process.cwd();
const reportPath = path.join(ROOT, "outputs", "gazetteer-reconciliation", "reconciliation.json");
const approvalsPath = path.join(ROOT, "tools", "historical-gazetteer", "review", "approved_crosswalk.json");
const basemapPath = path.join(ROOT, "data", "reference", "external", "natural-earth", "ne_110m_admin_0_countries.geojson");
const templatePath = path.join(ROOT, "tools", "historical-gazetteer", "review-workbench-template.html");
const outputPath = path.join(ROOT, "outputs", "gazetteer-reconciliation", "review-workbench.html");

const [reportBytes, approvals, basemapBytes, template] = await Promise.all([
  fs.readFile(reportPath),
  fs.readFile(approvalsPath, "utf8").then(JSON.parse),
  fs.readFile(basemapPath),
  fs.readFile(templatePath, "utf8"),
]);
const report = JSON.parse(reportBytes.toString("utf8"));
const sourceBasemap = JSON.parse(basemapBytes.toString("utf8"));
const calibrationKeys = buildCalibrationKeys(report);
const payload = {
  generatedFrom: { path: path.relative(ROOT, reportPath), sha256: sha256(reportBytes) },
  basemap: {
    source: {
      dataset: "Natural Earth 1:110m Admin 0 Countries",
      path: path.relative(ROOT, basemapPath),
      sha256: sha256(basemapBytes),
      commit: "ca96624a56bd078437bca8184e78163e5039ad19",
      usage: "Present-day geographic orientation only; not historical political boundaries.",
    },
    features: sourceBasemap.features.map(({ geometry }) => ({ geometry })),
  },
  approvedCrosswalk: approvals,
  calibrationKeys,
  report,
};
const serialized = JSON.stringify(payload).replace(/<\/script/giu, "<\\/script").replace(/<!--/gu, "<\\!--");
const html = template.replace("__REVIEW_DATA__", serialized);
if (html === template) throw new Error("Review template data marker was not found.");
await fs.writeFile(outputPath, html, "utf8");

console.log(JSON.stringify({
  output: path.relative(ROOT, outputPath),
  bytes: Buffer.byteLength(html),
  calibrationItems: calibrationKeys.length,
  authorityItems: report.authorityCandidates.length,
  assertionItems: report.assertionCandidates.length,
}, null, 2));

function buildCalibrationKeys(value) {
  const authority = value.authorityCandidates
    .filter((row) => row.localKind !== "historical_region")
    .map((row) => `authority:${row.localPlaceId}`);
  const assertions = [];
  const take = (classification, count = Infinity) => value.assertionCandidates
    .filter((row) => row.classification === classification)
    .slice(0, count)
    .map((row) => `assertion:${row.normalizedFragment}`);
  assertions.push(...take("exact_ambiguous_candidate"));
  assertions.push(...take("contextual_candidate", 10));
  assertions.push(...take("fuzzy_candidate"));
  assertions.push(...take("no_candidate", 5));
  return [...new Set([...authority, ...assertions])];
}
