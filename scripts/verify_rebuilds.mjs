#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const runA = path.resolve(ROOT, process.argv[2] || "generated/run1");
const runB = path.resolve(ROOT, process.argv[3] || "generated/run2");
const rawPath = path.join(ROOT, "data/raw/ar_sanad/Narrators data.csv");
const outputPath = process.argv[4]
  ? path.resolve(ROOT, process.argv[4])
  : path.join(path.dirname(runA), "reproducibility_report.json");
const DOWNSTREAM_DIRECTORIES = new Set(["narrator_cards"]);

const filesA = await describeDirectory(runA);
const filesB = await describeDirectory(runB);
const relativeFiles = [...new Set([...Object.keys(filesA), ...Object.keys(filesB)])].sort();
const directoryDifferences = relativeFiles
  .filter(
    (file) =>
      !filesA[file] ||
      !filesB[file] ||
      filesA[file].sha256 !== filesB[file].sha256,
  )
  .map((file) => ({ file, run_a: filesA[file] || null, run_b: filesB[file] || null }));

const rawRows = parseCsv(await fs.readFile(rawPath, "utf8"));
const rawHeader = rawRows[0];
const rawById = new Map(rowsToObjects(rawRows).map((row) => [row.id, row]));
const runManifest = JSON.parse(
  await fs.readFile(path.join(runA, "manifest.json"), "utf8"),
);
const policies = runManifest.policies.map((policy) => policy.policy);
const directCopyChecks = [];

for (const policy of policies) {
  const narratorPath = path.join(runA, policy, "narrators.csv");
  const provenancePath = path.join(runA, policy, "field_provenance.csv");
  const narrators = rowsToObjects(parseCsv(await fs.readFile(narratorPath, "utf8")));
  const provenance = rowsToObjects(parseCsv(await fs.readFile(provenancePath, "utf8")));
  const violations = [];
  for (const narrator of narrators) {
    const raw = rawById.get(narrator.ar_sanad_id);
    if (!raw) {
      violations.push({ ar_sanad_id: narrator.ar_sanad_id, issue: "missing_raw_record" });
      continue;
    }
    for (const column of rawHeader) {
      const outputField = `source_${column}`;
      if (narrator[outputField] !== raw[column]) {
        violations.push({
          ar_sanad_id: narrator.ar_sanad_id,
          issue: "field_value_changed",
          field: outputField,
          raw_value: raw[column],
          output_value: narrator[outputField],
        });
      }
    }
  }
  const provenanceViolations = provenance.filter((row) => {
    const raw = rawById.get(row.ar_sanad_id);
    return (
      !raw ||
      row.transformation !== "direct_copy" ||
      row.exact_source_value !== raw[row.source_column] ||
      row.output_field !== `source_${row.source_column}`
    );
  });
  directCopyChecks.push({
    policy,
    narrator_count: narrators.length,
    raw_field_count: rawHeader.length,
    expected_provenance_rows: narrators.length * rawHeader.length,
    actual_provenance_rows: provenance.length,
    direct_copy_violations: violations.length,
    provenance_violations: provenanceViolations.length,
    passed:
      violations.length === 0 &&
      provenanceViolations.length === 0 &&
      provenance.length === narrators.length * rawHeader.length,
  });
}

const report = {
  schema_version: 1,
  run_a: path.relative(ROOT, runA),
  run_b: path.relative(ROOT, runB),
  compared_file_count: relativeFiles.length,
  byte_identical: directoryDifferences.length === 0,
  directory_differences: directoryDifferences,
  raw_source_sha256: sha256(await fs.readFile(rawPath)),
  direct_copy_checks: directCopyChecks,
  all_checks_passed:
    directoryDifferences.length === 0 && directCopyChecks.every((check) => check.passed),
};

await fs.mkdir(path.dirname(outputPath), { recursive: true });
await fs.writeFile(outputPath, `${stableJson(report)}\n`, "utf8");
console.log(stableJson(report));

async function describeDirectory(directory) {
  const result = {};
  for (const file of await walk(directory)) {
    const relative = path.relative(directory, file);
    if (DOWNSTREAM_DIRECTORIES.has(relative.split(path.sep)[0])) continue;
    const bytes = await fs.readFile(file);
    result[relative] = { bytes: bytes.length, sha256: sha256(bytes) };
  }
  return result;
}

async function walk(directory) {
  const entries = await fs.readdir(directory, { withFileTypes: true });
  const files = [];
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    const resolved = path.join(directory, entry.name);
    if (entry.isDirectory()) files.push(...(await walk(resolved)));
    else if (entry.isFile()) files.push(resolved);
  }
  return files;
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (inQuotes) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') inQuotes = false;
      else field += char;
    } else if (char === '"') inQuotes = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (field || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((candidate) => candidate.some((value) => value !== ""));
}

function rowsToObjects(rows) {
  const header = rows[0];
  return rows.slice(1).map((row) =>
    Object.fromEntries(header.map((column, index) => [column, row[index] ?? ""])),
  );
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function stableJson(value) {
  return JSON.stringify(sortObject(value), null, 2);
}

function sortObject(value) {
  if (Array.isArray(value)) return value.map(sortObject);
  if (value && typeof value === "object" && value.constructor === Object) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortObject(value[key])]),
    );
  }
  return value;
}
