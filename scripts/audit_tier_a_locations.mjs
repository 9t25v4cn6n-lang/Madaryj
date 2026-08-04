#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const INPUT = path.join(ROOT, "generated", "v2", "run1", "structured_context", "narrators.csv");
const OUTPUT = path.join(ROOT, "outputs", "source_discovery", "tier_a_location_audit.json");
const bytes = await fs.readFile(INPUT);
const narrators = rowsToObjects(parseCsv(bytes.toString("utf8")))
  .filter((row) => row.evidence_tier.startsWith("A"));

const FIELD_RULES = [
  ["source_living_city", "residence_or_association"],
  ["source_death_city", "death"],
  ["source_journey_city", "journey_association"],
];
const UNCERTAINTY = /(?:^|\s|،|,)(?:وقيل|ويقال|أو|قيل|لعله|ربما)(?:\s|:|،|,|$)/;
const NARRATIVE = /(?:^|[\s،,:])(?:ناحية|قرية|من أعمال|سكن|كان ينزل|وكان ينزل|ينزل|قدم|رحل|مات|توفي|قتل|استشهد|ولد|نشأ)(?=$|[\s،,:])/;

const assertions = [];
for (const narrator of narrators) {
  for (const [field, role] of FIELD_RULES) {
    const raw = cleanMissing(narrator[field]);
    if (!raw) continue;
    const fragments = raw.split(/[،,؛;]/).map(clean).filter(Boolean);
    assertions.push({
      narrator_id: narrator.source_id,
      narrator_name: narrator.source_name,
      source_field: field,
      proposed_role: role,
      raw_value: raw,
      fragments: fragments.map((value) => ({
        raw: value,
        normalized_for_matching: normalizeArabic(value),
        requires_review: UNCERTAINTY.test(value) || NARRATIVE.test(value),
      })),
      has_uncertainty_language: UNCERTAINTY.test(raw),
      has_narrative_language: NARRATIVE.test(raw),
      multiple_comma_fragments: fragments.length > 1,
      route_order_supported: false,
    });
  }
}

const byField = {};
for (const [field, role] of FIELD_RULES) {
  const rows = assertions.filter((row) => row.source_field === field);
  byField[field] = {
    proposed_role: role,
    narrator_coverage: rows.length,
    narrator_coverage_percent: round(rows.length / narrators.length * 100),
    unique_raw_values: new Set(rows.map((row) => row.raw_value)).size,
    values_with_multiple_fragments: rows.filter((row) => row.multiple_comma_fragments).length,
    values_with_uncertainty_language: rows.filter((row) => row.has_uncertainty_language).length,
    values_with_narrative_language: rows.filter((row) => row.has_narrative_language).length,
  };
}

const fragmentCounts = new Map();
for (const assertion of assertions) {
  for (const fragment of assertion.fragments) {
    const key = `${assertion.source_field}\u0000${fragment.normalized_for_matching}`;
    const current = fragmentCounts.get(key) || {
      source_field: assertion.source_field,
      normalized_for_matching: fragment.normalized_for_matching,
      raw_forms: new Set(),
      narrator_ids: new Set(),
      requires_review: false,
    };
    current.raw_forms.add(fragment.raw);
    current.narrator_ids.add(assertion.narrator_id);
    current.requires_review ||= fragment.requires_review;
    fragmentCounts.set(key, current);
  }
}

const fragments = [...fragmentCounts.values()]
  .map((row) => ({
    source_field: row.source_field,
    normalized_for_matching: row.normalized_for_matching,
    raw_forms: [...row.raw_forms].sort(),
    narrator_count: row.narrator_ids.size,
    narrator_ids: [...row.narrator_ids].sort((a, b) => Number(a) - Number(b)),
    requires_review: row.requires_review,
  }))
  .sort((a, b) => b.narrator_count - a.narrator_count || a.source_field.localeCompare(b.source_field) || a.normalized_for_matching.localeCompare(b.normalized_for_matching, "ar"));

const payload = {
  schema_version: 1,
  rules_version: "tier-a-location-audit/v1",
  input: {
    path: path.relative(ROOT, INPUT),
    sha256: crypto.createHash("sha256").update(bytes).digest("hex"),
  },
  population: { evidence_tier: "A", narrators: narrators.length },
  source_semantics: {
    birth_city: "not_present_in_source_schema",
    living_city: "reported residence or geographic association; not proof of birth",
    death_city: "reported death place when present",
    journey_city: "place-list or narrative association; source contains no dates or explicit itinerary-order field",
    nisbah: "may support a geographic association after separate interpretation; not an explicit city event",
  },
  field_summary: byField,
  totals: {
    explicit_location_assertions: assertions.length,
    narrators_with_any_explicit_location: new Set(assertions.map((row) => row.narrator_id)).size,
    normalized_fragments: fragments.length,
    fragments_marked_for_review: fragments.filter((row) => row.requires_review).length,
  },
  matching_policy: {
    raw_values_are_immutable: true,
    normalized_values_are_matching_keys_only: true,
    split_delimiters: ["Arabic comma", "Latin comma", "Arabic semicolon", "Latin semicolon"],
    fuzzy_match_auto_accept: false,
    route_order_inference_allowed: false,
  },
  fragments,
  assertions,
};

await fs.mkdir(path.dirname(OUTPUT), { recursive: true });
await fs.writeFile(OUTPUT, `${JSON.stringify(payload, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ output: path.relative(ROOT, OUTPUT), population: payload.population, field_summary: byField, totals: payload.totals }, null, 2));

function clean(value) { return String(value ?? "").replace(/^\uFEFF/, "").replace(/\s+/g, " ").trim(); }
function cleanMissing(value) { const result = clean(value); return result && result !== "-" ? result : ""; }
function round(value) { return Math.round(value * 10) / 10; }
function normalizeArabic(value) {
  return clean(value)
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/ة/g, "ه").replace(/ـ/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') { field += '"'; index += 1; }
      else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") { row.push(field); field = ""; }
    else if (char === "\n") { row.push(field); rows.push(row); row = []; field = ""; }
    else if (char !== "\r") field += char;
  }
  if (field.length || row.length) { row.push(field); rows.push(row); }
  if (rows[0]?.[0]) rows[0][0] = rows[0][0].replace(/^\uFEFF/, "");
  return rows.filter((current) => current.some((value) => value !== ""));
}
function rowsToObjects(rows) {
  const [headers, ...values] = rows;
  return values.map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])));
}
