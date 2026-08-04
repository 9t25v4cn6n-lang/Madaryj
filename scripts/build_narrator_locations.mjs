#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const authorityOverride = argumentValue("--authority");
const INPUTS = {
  narrators: path.join(ROOT, "generated", "v2", "run1", "structured_context", "narrators.csv"),
  authority: authorityOverride ? path.resolve(ROOT, authorityOverride) : path.join(ROOT, "data", "reference", "historical_places.json"),
};
const OUTPUT_DIR = path.join(ROOT, "generated", "v2", "run1", "narrator_cards");

const [narratorBytes, authorityBytes] = await Promise.all([
  fs.readFile(INPUTS.narrators),
  fs.readFile(INPUTS.authority),
]);
const narrators = rowsToObjects(parseCsv(narratorBytes.toString("utf8")))
  .filter((row) => row.evidence_tier.startsWith("A"));
const authority = JSON.parse(authorityBytes.toString("utf8"));
if (authorityOverride && authority.promotionSummary?.productionReady !== true) {
  throw new Error(`External authority override is not approved for production: ${INPUTS.authority}`);
}

const FIELD_RULES = [
  { field: "source_living_city", role: "residence_or_association" },
  { field: "source_death_city", role: "death" },
  { field: "source_journey_city", role: "journey_association" },
];
const UNCERTAINTY = /(?:^|[\s،,:])(?:وقيل|ويقال|أو|قيل|لعله|ربما|زعم)(?=$|[\s،,:])/;
const NARRATIVE = /(?:^|[\s،,:])(?:ناحية|قرية|من أعمال|سكن|كان ينزل|وكان ينزل|ينزل|قدم|رحل|خرج|مات|توفي|قتل|استشهد|ولد|نشأ)(?=$|[\s،,:])/;

validateAuthority(authority);
const placeById = new Map(authority.places.map((place) => [place.id, place]));
const aliasIndex = buildAliasIndex(authority.places);
const assertions = [];
const profileLocations = [];

for (const narrator of narrators) {
  const narratorAssertions = [];
  for (const { field, role } of FIELD_RULES) {
    const rawValue = cleanMissing(narrator[field]);
    if (!rawValue) continue;
    const fragments = rawValue.split(/[،,؛;]/).map(clean).filter(Boolean);
    fragments.forEach((rawFragment, index) => {
      const resolution = resolveFragment(rawFragment, aliasIndex);
      const assertion = {
        id: `location-${narrator.source_id}-${field.replace("source_", "")}-${index + 1}`,
        profileId: Number(narrator.source_id),
        role,
        sourceField: field.replace("source_", ""),
        rawSourceValue: rawValue,
        rawFragment,
        sourceOrder: index + 1,
        sourceOrderMeaning: "textual_only_not_chronological",
        certainty: resolution.uncertain ? "reported_or_disputed" : "reported",
        matchStatus: resolution.status,
        ...(resolution.placeId ? { placeId: resolution.placeId } : {}),
        normalizedMatchKey: resolution.normalizedMatchKey,
        provenance: {
          dataset: "data/raw/ar_sanad/Narrators data.csv",
          sourceId: Number(narrator.source_id),
          sourceRow: Number(narrator.source_row_number),
          sourceCommit: narrator.source_repository_commit,
        },
      };
      assertions.push(assertion);
      narratorAssertions.push(assertion);
    });
  }
  profileLocations.push(buildProfileLocation(Number(narrator.source_id), narratorAssertions, placeById));
}

const output = {
  schemaVersion: 1,
  contract: "madarij-narrator-locations/v1",
  semantics: {
    birthPlaceAvailable: false,
    journeyOrderSupported: false,
    livingCityRole: "residence_or_association_not_birth",
    nisbahIncluded: false,
    quickSelectionPolicy: "A principal association is selected only when one unique, confidently matched explicit living-city assertion exists. Death is selected only when one unique non-disputed match exists. Journey locations are unnumbered and unordered.",
  },
  authority: {
    id: authority.authorityId,
    status: authority.status,
    coordinatePolicy: authority.coordinatePolicy,
  },
  tables: {
    places: authority.places,
    narratorPlaceAssertions: assertions,
    profileLocations,
  },
  counts: buildCounts(narrators, assertions, profileLocations, authority.places),
  inputs: {
    narrators: { path: path.relative(ROOT, INPUTS.narrators), sha256: sha256(narratorBytes) },
    authority: { path: path.relative(ROOT, INPUTS.authority), sha256: sha256(authorityBytes) },
  },
};

validateOutput(output);
await fs.mkdir(OUTPUT_DIR, { recursive: true });
const json = `${JSON.stringify(output, null, 2)}\n`;
const unresolved = assertions.filter((row) => row.matchStatus !== "resolved");
await Promise.all([
  fs.writeFile(path.join(OUTPUT_DIR, "locations.json"), json, "utf8"),
  writeCsv(path.join(OUTPUT_DIR, "location_review_queue.csv"), unresolved.map((row) => ({
    assertion_id: row.id,
    narrator_id: row.profileId,
    source_field: row.sourceField,
    role: row.role,
    raw_source_value: row.rawSourceValue,
    raw_fragment: row.rawFragment,
    match_status: row.matchStatus,
    candidate_place_id: row.placeId || "",
    certainty: row.certainty,
    reviewer_place_id: "",
    reviewer_status: "",
    reviewer_note: "",
  }))),
  fs.writeFile(path.join(OUTPUT_DIR, "locations.manifest.json"), `${JSON.stringify({
    schemaVersion: 1,
    rulesVersion: "build-narrator-locations/v1",
    inputs: output.inputs,
    output: { path: "locations.json", sha256: sha256(json) },
    counts: output.counts,
  }, null, 2)}\n`, "utf8"),
]);

console.log(JSON.stringify({
  outputDirectory: path.relative(ROOT, OUTPUT_DIR),
  counts: output.counts,
}, null, 2));

function buildProfileLocation(profileId, rows, placeMap) {
  const mapped = rows.filter((row) => row.placeId).map((row) => ({ ...row, place: placeMap.get(row.placeId) }));
  const confirmed = mapped.filter((row) => row.matchStatus === "resolved" && row.certainty === "reported");
  const associations = uniqueBy(confirmed.filter((row) => row.role === "residence_or_association"), (row) => row.placeId);
  const death = uniqueBy(confirmed.filter((row) => row.role === "death"), (row) => row.placeId);
  const journeys = uniqueBy(confirmed.filter((row) => row.role === "journey_association"), (row) => row.placeId);
  const principal = associations.length === 1 ? placeSummary(associations[0].place) : null;
  const selectedDeath = death.length === 1 && !rows.some((row) => row.role === "death" && row.certainty !== "reported")
    ? placeSummary(death[0].place)
    : null;
  const quickJourneyPlaces = journeys.slice(0, 3).map((row) => placeSummary(row.place));
  const matchedPlaceIds = uniqueBy(mapped, (row) => row.placeId).map((row) => row.placeId);
  return {
    profileId,
    quick: {
      principalAssociation: principal,
      associationPlaces: associations.map((row) => placeSummary(row.place)),
      associationSelectionState: principal ? "single_explicit_association" : associations.length > 1 ? "multiple_no_principal_selected" : "unavailable",
      deathPlace: selectedDeath,
      deathSelectionState: selectedDeath ? "single_supported_report" : rows.some((row) => row.role === "death") ? "multiple_disputed_or_unresolved" : "unavailable",
      journeyPlaces: quickJourneyPlaces,
      journeyPlaceCount: journeys.length,
      journeyOrderSupported: false,
      hasMoreJourneyPlaces: journeys.length > quickJourneyPlaces.length,
    },
    detail: {
      assertionIds: rows.map((row) => row.id),
      matchedPlaceIds,
      unresolvedAssertionCount: rows.filter((row) => row.matchStatus !== "resolved").length,
      containsDisputedOrNarrativeEvidence: rows.some((row) => row.certainty !== "reported" || row.matchStatus === "matched_needs_review"),
      mapGeometryStatus: mapped.length ? "provisional_private_preview" : "unavailable",
    },
  };
}

function resolveFragment(rawFragment, aliasMap) {
  const uncertain = UNCERTAINTY.test(rawFragment) || NARRATIVE.test(rawFragment);
  const variants = matchingVariants(rawFragment);
  for (const normalizedMatchKey of variants) {
    const ids = aliasMap.get(normalizedMatchKey) || [];
    if (ids.length === 1) {
      return {
        status: uncertain ? "matched_needs_review" : "resolved",
        placeId: ids[0],
        normalizedMatchKey,
        uncertain,
      };
    }
    if (ids.length > 1) return { status: "ambiguous", normalizedMatchKey, uncertain: true };
  }
  if (uncertain) {
    const contained = containedAliasMatches(variants[0], aliasMap);
    if (contained.length === 1) {
      return { status: "matched_needs_review", placeId: contained[0], normalizedMatchKey: variants[0], uncertain: true };
    }
  }
  return { status: "unresolved", normalizedMatchKey: variants[0], uncertain };
}

function matchingVariants(value) {
  const base = normalizeArabic(value);
  const values = [base];
  let stripped = base
    .replace(/^(?:وقيل|ويقال|قيل|او|والصحيح)\s+/, "")
    .replace(/^(?:في|الى|من)\s+/, "");
  values.push(stripped);
  if (/^وال/.test(stripped)) values.push(`ال${stripped.slice(3)}`);
  if (/^بال/.test(stripped)) values.push(`ال${stripped.slice(3)}`);
  if (/^[وفب]/.test(stripped)) values.push(stripped.slice(1));
  return [...new Set(values.filter(Boolean))];
}

function containedAliasMatches(value, aliasMap) {
  if (!value) return [];
  const matches = new Set();
  for (const [alias, ids] of aliasMap) {
    const pattern = new RegExp(`(?:^| )${escapeRegExp(alias)}(?: |$)`, "u");
    if (pattern.test(value)) ids.forEach((id) => matches.add(id));
  }
  return [...matches];
}

function buildAliasIndex(places) {
  const index = new Map();
  for (const place of places) {
    for (const alias of [place.nameAr, ...(place.aliasesAr || [])]) {
      const key = normalizeArabic(alias);
      const ids = index.get(key) || [];
      if (!ids.includes(place.id)) ids.push(place.id);
      index.set(key, ids);
    }
  }
  return index;
}

function placeSummary(place) {
  return {
    placeId: place.id,
    nameAr: place.nameAr,
    kind: place.kind,
    geometryStatus: place.reviewStatus === "reviewed" ? "approved" : "provisional",
  };
}

function buildCounts(profiles, rows, profileRows, places) {
  return {
    profiles: profiles.length,
    placesInAuthority: places.length,
    assertions: rows.length,
    resolvedAssertions: rows.filter((row) => row.matchStatus === "resolved").length,
    matchedNeedsReview: rows.filter((row) => row.matchStatus === "matched_needs_review").length,
    unresolvedAssertions: rows.filter((row) => row.matchStatus === "unresolved").length,
    ambiguousAssertions: rows.filter((row) => row.matchStatus === "ambiguous").length,
    profilesWithAnyLocationSource: profileRows.filter((row) => row.detail.assertionIds.length).length,
    profilesWithQuickPrincipalAssociation: profileRows.filter((row) => row.quick.principalAssociation).length,
    profilesWithQuickDeathPlace: profileRows.filter((row) => row.quick.deathPlace).length,
    profilesWithQuickJourneyPlace: profileRows.filter((row) => row.quick.journeyPlaces.length).length,
  };
}

function validateAuthority(value) {
  if (value.schemaVersion !== 1 || !Array.isArray(value.places)) throw new Error("Historical-place authority schema is invalid.");
  const ids = new Set();
  for (const place of value.places) {
    if (!place.id || !place.nameAr || !place.kind || !place.geometry || !place.reviewStatus) throw new Error(`Incomplete place: ${place.id || "unknown"}`);
    if (ids.has(place.id)) throw new Error(`Duplicate place ID: ${place.id}`);
    ids.add(place.id);
    const [longitude, latitude] = place.geometry.coordinates || [];
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180 || !Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      throw new Error(`${place.id}: invalid coordinates.`);
    }
  }
}

function validateOutput(value) {
  const { places, narratorPlaceAssertions: rows, profileLocations: profiles } = value.tables;
  const placeIds = new Set(places.map((row) => row.id));
  const profileIds = new Set(profiles.map((row) => row.profileId));
  if (profileIds.size !== narrators.length) throw new Error("Profile-location table does not cover every Tier A narrator.");
  if (new Set(rows.map((row) => row.id)).size !== rows.length) throw new Error("Duplicate narrator-place assertion ID.");
  for (const row of rows) {
    if (row.placeId && !placeIds.has(row.placeId)) throw new Error(`${row.id}: unknown place ID.`);
    if (row.sourceOrderMeaning !== "textual_only_not_chronological") throw new Error(`${row.id}: invalid source-order semantics.`);
  }
}

function argumentValue(name) {
  const index = process.argv.indexOf(name);
  return index >= 0 ? process.argv[index + 1] : null;
}

function normalizeArabic(value) {
  return clean(value).normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/ة/g, "ه").replace(/ـ/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}
function escapeRegExp(value) { return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
function uniqueBy(values, key) { const seen = new Set(); return values.filter((value) => { const token = key(value); if (seen.has(token)) return false; seen.add(token); return true; }); }
function clean(value) { return String(value ?? "").replace(/^\uFEFF/, "").replace(/\s+/g, " ").trim(); }
function cleanMissing(value) { const result = clean(value); return result && result !== "-" ? result : ""; }
function sha256(value) { return crypto.createHash("sha256").update(value).digest("hex"); }
function csvCell(value) { const text = String(value ?? ""); return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }
async function writeCsv(file, rows) {
  const headers = rows.length ? Object.keys(rows[0]) : ["assertion_id"];
  const body = [headers.join(","), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(","))].join("\n");
  await fs.writeFile(file, `${body}\n`, "utf8");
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
