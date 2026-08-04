#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { buildGazetteerIndex, classifyCandidateSet, normalizeArabicStrict, rankCandidates } from "./lib/matching.mjs";
import { sha256, writeCsv, writeJson } from "./lib/io.mjs";

const ROOT = process.cwd();
const INPUTS = {
  gazetteer: path.join(ROOT, "data", "reference", "external", "althurayya", "places.json"),
  authority: path.join(ROOT, "data", "reference", "historical_places.json"),
  locations: path.join(ROOT, "generated", "v2", "run1", "narrator_cards", "locations.json"),
};
const OUTPUT = path.join(ROOT, "outputs", "gazetteer-reconciliation");

const inputBytes = Object.fromEntries(await Promise.all(Object.entries(INPUTS).map(async ([key, filename]) => [key, await fs.readFile(filename)])));
const gazetteer = JSON.parse(inputBytes.gazetteer.toString("utf8"));
const authority = JSON.parse(inputBytes.authority.toString("utf8"));
const locations = JSON.parse(inputBytes.locations.toString("utf8"));
validateInputs(gazetteer, authority, locations);

const index = buildGazetteerIndex(gazetteer.records);
const authorityById = new Map(authority.places.map((place) => [place.id, place]));
const authorityCandidates = authority.places.map((place) => {
  if (place.kind === "historical_region") {
    return {
      localPlaceId: place.id,
      localNameAr: place.nameAr,
      localAliasesAr: place.aliasesAr || [],
      localKind: place.kind,
      currentGeometry: place.geometry,
      classification: "region_requires_non_point_geometry",
      autoApprovalAllowed: false,
      candidates: [],
    };
  }
  const query = [place.nameAr, ...(place.aliasesAr || [])].join("، ");
  const referenceCoordinates = place.kind === "historical_region" ? null : place.geometry?.coordinates;
  const candidates = rankCandidates(query, index, { referenceCoordinates, limit: 5 });
  return {
    localPlaceId: place.id,
    localNameAr: place.nameAr,
    localAliasesAr: place.aliasesAr || [],
    localKind: place.kind,
    currentGeometry: place.geometry,
    classification: classifyCandidateSet(candidates),
    autoApprovalAllowed: false,
    candidates,
  };
});

const assertionGroups = groupAssertions(locations.tables.narratorPlaceAssertions);
const assertionCandidates = assertionGroups.map((group) => {
  const currentPlaces = group.currentPlaceIds.map((placeId) => authorityById.get(placeId)).filter(Boolean);
  if (currentPlaces.length && currentPlaces.every((place) => place.kind === "historical_region")) {
    return {
      normalizedFragment: group.normalizedFragment,
      representativeRawFragment: group.representativeRawFragment,
      rawForms: group.rawForms,
      occurrenceCount: group.occurrenceCount,
      narratorIds: group.narratorIds,
      roles: group.roles,
      currentMatchStatuses: group.currentMatchStatuses,
      currentPlaceIds: group.currentPlaceIds,
      classification: "existing_region_requires_non_point_geometry",
      autoApprovalAllowed: false,
      candidates: [],
    };
  }
  const candidates = rankCandidates(group.representativeRawFragment, index, { limit: 5 });
  return {
    normalizedFragment: group.normalizedFragment,
    representativeRawFragment: group.representativeRawFragment,
    rawForms: group.rawForms,
    occurrenceCount: group.occurrenceCount,
    narratorIds: group.narratorIds,
    roles: group.roles,
    currentMatchStatuses: group.currentMatchStatuses,
    currentPlaceIds: group.currentPlaceIds,
    classification: classifyCandidateSet(candidates),
    autoApprovalAllowed: false,
    candidates,
  };
});

const report = {
  schemaVersion: 1,
  contract: "madarij-gazetteer-reconciliation/v1",
  status: "candidate_generation_only_requires_human_approval",
  policies: {
    candidateScoresAreApproval: false,
    fuzzyAutoAccept: false,
    exactHomonymAutoAccept: false,
    rawSourceValuesImmutable: true,
    externalSpellingsPreserved: true,
    productionAuthorityModified: false,
  },
  counts: {
    externalGazetteerRecords: gazetteer.records.length,
    currentAuthorityPlaces: authorityCandidates.length,
    sourceAssertions: locations.tables.narratorPlaceAssertions.length,
    uniqueNormalizedFragments: assertionCandidates.length,
    authorityClassifications: countBy(authorityCandidates, (row) => row.classification),
    assertionClassifications: countBy(assertionCandidates, (row) => row.classification),
  },
  authorityCandidates,
  assertionCandidates,
  inputs: Object.fromEntries(Object.entries(INPUTS).map(([key, filename]) => [key, {
    path: path.relative(ROOT, filename),
    sha256: sha256(inputBytes[key]),
  }])),
};

await fs.mkdir(OUTPUT, { recursive: true });
const reportFile = await writeJson(path.join(OUTPUT, "reconciliation.json"), report);
const authorityReview = await writeCsv(path.join(OUTPUT, "authority_crosswalk_review.csv"), authorityCandidates.map(authorityReviewRow));
const assertionReview = await writeCsv(path.join(OUTPUT, "assertion_reconciliation_review.csv"), assertionCandidates.map(assertionReviewRow));
const summary = renderSummary(report);
await fs.writeFile(path.join(OUTPUT, "SUMMARY.md"), summary, "utf8");
await writeJson(path.join(OUTPUT, "manifest.json"), {
  schemaVersion: 1,
  rulesVersion: "tools/historical-gazetteer/reconcile.mjs/v1",
  inputs: report.inputs,
  outputs: {
    reconciliation: { path: "reconciliation.json", sha256: reportFile.sha256 },
    authorityReview: { path: "authority_crosswalk_review.csv", sha256: authorityReview.sha256 },
    assertionReview: { path: "assertion_reconciliation_review.csv", sha256: assertionReview.sha256 },
    summary: { path: "SUMMARY.md", sha256: sha256(summary) },
  },
  counts: report.counts,
});

console.log(JSON.stringify({ outputDirectory: path.relative(ROOT, OUTPUT), counts: report.counts }, null, 2));

function groupAssertions(assertions) {
  const grouped = new Map();
  for (const assertion of assertions) {
    const normalizedFragment = normalizeArabicStrict(assertion.rawFragment);
    if (!normalizedFragment) continue;
    const row = grouped.get(normalizedFragment) || {
      normalizedFragment,
      representativeRawFragment: assertion.rawFragment,
      rawForms: new Set(), narratorIds: new Set(), roles: new Set(), currentMatchStatuses: new Set(), currentPlaceIds: new Set(), occurrenceCount: 0,
    };
    row.rawForms.add(assertion.rawFragment);
    row.narratorIds.add(assertion.profileId);
    row.roles.add(assertion.role);
    row.currentMatchStatuses.add(assertion.matchStatus);
    if (assertion.placeId) row.currentPlaceIds.add(assertion.placeId);
    row.occurrenceCount += 1;
    grouped.set(normalizedFragment, row);
  }
  return [...grouped.values()].map((row) => ({
    ...row,
    rawForms: [...row.rawForms].sort(),
    narratorIds: [...row.narratorIds].sort((a, b) => a - b),
    roles: [...row.roles].sort(),
    currentMatchStatuses: [...row.currentMatchStatuses].sort(),
    currentPlaceIds: [...row.currentPlaceIds].sort(),
  })).sort((a, b) => b.occurrenceCount - a.occurrenceCount || a.normalizedFragment.localeCompare(b.normalizedFragment, "ar"));
}

function authorityReviewRow(row) {
  return {
    local_place_id: row.localPlaceId,
    local_name_ar: row.localNameAr,
    local_kind: row.localKind,
    classification: row.classification,
    candidate_1: candidateCell(row.candidates[0]),
    candidate_2: candidateCell(row.candidates[1]),
    candidate_3: candidateCell(row.candidates[2]),
    reviewer_decision: "",
    approved_external_id: "",
    approved_canonical_name_ar: "",
    reviewer_note: "",
  };
}

function assertionReviewRow(row) {
  return {
    normalized_fragment: row.normalizedFragment,
    representative_raw_fragment: row.representativeRawFragment,
    occurrence_count: row.occurrenceCount,
    roles: row.roles.join(" | "),
    current_statuses: row.currentMatchStatuses.join(" | "),
    current_place_ids: row.currentPlaceIds.join(" | "),
    classification: row.classification,
    candidate_1: candidateCell(row.candidates[0]),
    candidate_2: candidateCell(row.candidates[1]),
    candidate_3: candidateCell(row.candidates[2]),
    reviewer_decision: "",
    approved_external_id: "",
    approved_alias_for_place_id: "",
    reviewer_note: "",
  };
}

function candidateCell(candidate) {
  if (!candidate) return "";
  return JSON.stringify({
    id: candidate.externalId,
    ar: candidate.names.arabic,
    score: candidate.score,
    type: candidate.matchType,
    placeType: candidate.placeType,
    region: candidate.region,
    coordinates: candidate.geometry.coordinates,
    distanceKm: candidate.distanceKm,
  });
}

function renderSummary(report) {
  const { counts } = report;
  const lines = [
    "# Gazetteer reconciliation summary",
    "",
    "This is an isolated candidate-generation result. It has not changed the production historical-place authority.",
    "",
    `- External al-Thurayya records: ${counts.externalGazetteerRecords}`,
    `- Existing Madarij authority places evaluated: ${counts.currentAuthorityPlaces}`,
    `- Narrator place assertions evaluated: ${counts.sourceAssertions}`,
    `- Unique normalized source fragments: ${counts.uniqueNormalizedFragments}`,
    "",
    "## Existing authority candidate classes",
    "",
    ...Object.entries(counts.authorityClassifications).sort().map(([key, value]) => `- ${key}: ${value}`),
    "",
    "## Source-fragment candidate classes",
    "",
    ...Object.entries(counts.assertionClassifications).sort().map(([key, value]) => `- ${key}: ${value}`),
    "",
    "## Safety boundary",
    "",
    "Exact and fuzzy results are review candidates only. Homonyms, settlement/region duplicates, coordinate uncertainty and compound narrative statements prevent automatic promotion.",
    "",
  ];
  return lines.join("\n");
}

function countBy(rows, selector) {
  const counts = {};
  for (const row of rows) counts[selector(row)] = (counts[selector(row)] || 0) + 1;
  return counts;
}

function validateInputs(gazetteer, authority, locations) {
  if (gazetteer.contract !== "madarij-external-gazetteer-snapshot/v1" || !Array.isArray(gazetteer.records)) throw new Error("Invalid al-Thurayya snapshot.");
  if (!Array.isArray(authority.places)) throw new Error("Invalid Madarij historical-place authority.");
  if (!Array.isArray(locations.tables?.narratorPlaceAssertions)) throw new Error("Invalid narrator-location contract.");
}
