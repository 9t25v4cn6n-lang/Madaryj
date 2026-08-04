#!/usr/bin/env node

import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { spawnSync } from "node:child_process";
import { buildGazetteerIndex, classifyCandidateSet, extractQuerySegments, normalizeArabicLoose, normalizeArabicStrict, rankCandidates } from "./lib/matching.mjs";

const snapshot = JSON.parse(await fs.readFile("data/reference/external/althurayya/places.json", "utf8"));
const index = buildGazetteerIndex(snapshot.records);

assert.equal(normalizeArabicStrict("الإِسْكَنْدَرِيَّة"), "الاسكندرية");
assert.equal(normalizeArabicLoose("مكّة"), "مكه");
assert.deepEqual(extractQuerySegments("بالكوفة أو بمكة").slice(1), ["بالكوفة", "بمكة"]);

const kufa = rankCandidates("الكوفة", index);
assert.equal(kufa[0].externalId, "KUFA_443E320N_S");
assert.equal(kufa[0].matchType, "exact_arabic");
assert.equal(classifyCandidateSet(kufa), "exact_unique_candidate");

const isfahan = rankCandidates("أصبهان", index);
assert.equal(classifyCandidateSet(isfahan), "exact_ambiguous_candidate");
assert.deepEqual(isfahan.slice(0, 2).map((row) => row.externalId).sort(), ["ISBAHAN_516E326N_R", "ISBAHAN_516E326N_S"]);

const meccaContext = rankCandidates("بئر ميمون بمكة", index);
assert.equal(meccaContext[0].externalId, "MAKKA_398E213N_S");
assert.equal(meccaContext[0].matchType, "contained_context");

const alternatives = rankCandidates("بالكوفة أو بمكة", index, { limit: 10 });
assert(alternatives.some((row) => row.externalId === "KUFA_443E320N_S"));
assert(alternatives.some((row) => row.externalId === "MAKKA_398E213N_S"));

const genericVillage = rankCandidates("قرية سنبلان", index);
assert(!genericVillage.some((row) => row.externalId === "QURIYA_065W399N_S"));

const reconciliation = JSON.parse(await fs.readFile("outputs/gazetteer-reconciliation/reconciliation.json", "utf8"));
assert.equal(reconciliation.policies.candidateScoresAreApproval, false);
assert.equal(reconciliation.policies.productionAuthorityModified, false);
assert(reconciliation.authorityCandidates.every((row) => row.autoApprovalAllowed === false));
assert(reconciliation.assertionCandidates.every((row) => row.autoApprovalAllowed === false));

const basemap = JSON.parse(await fs.readFile("data/reference/external/natural-earth/ne_110m_admin_0_countries.geojson", "utf8"));
assert.equal(basemap.type, "FeatureCollection");
assert(basemap.features.length > 150);
const reviewWorkbench = await fs.readFile("outputs/gazetteer-reconciliation/review-workbench.html", "utf8");
assert.match(reviewWorkbench, /Modern Natural Earth coastlines and boundaries/u);

const assistedApprovals = JSON.parse(await fs.readFile("tools/historical-gazetteer/review/approved_crosswalk.json", "utf8"));
assert.equal(assistedApprovals.status, "assisted_review_in_progress");
assert.equal(assistedApprovals.authorityApprovals.filter((row) => row.decision === "approved").length, 28);
assert(assistedApprovals.authorityApprovals.every((row) => row.reviewMethod === "deterministic_high_confidence_v1"));
assert.equal(assistedApprovals.assertionReviewDecisions.filter((row) => row.decision === "same_place").length, 29);

const preview = JSON.parse(await fs.readFile("outputs/gazetteer-reconciliation/historical_places.approved-preview.json", "utf8"));
if (!preview.promotionSummary.productionReady) {
  const guardedBuild = spawnSync(process.execPath, [
    "scripts/build_narrator_locations.mjs",
    "--authority",
    "outputs/gazetteer-reconciliation/historical_places.approved-preview.json",
  ], { encoding: "utf8" });
  assert.notEqual(guardedBuild.status, 0);
  assert.match(`${guardedBuild.stdout}\n${guardedBuild.stderr}`, /not approved for production/u);
}

console.log(JSON.stringify({ passed: true, tests: 23, externalRecords: snapshot.records.length }, null, 2));
