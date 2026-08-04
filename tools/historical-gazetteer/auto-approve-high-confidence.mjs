#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { sha256, writeJson } from "./lib/io.mjs";

const ROOT = process.cwd();
const reconciliationPath = path.join(ROOT, "outputs", "gazetteer-reconciliation", "reconciliation.json");
const approvalsPath = path.join(ROOT, "tools", "historical-gazetteer", "review", "approved_crosswalk.json");
const RULE_ID = "deterministic_high_confidence_v1";
const ASSERTION_RULE_ID = "deterministic_assertion_identity_v1";
const REVIEWER = "Codex-assisted deterministic review";
const reviewedAt = new Date().toISOString().slice(0, 10);

const [reconciliationBytes, existing] = await Promise.all([
  fs.readFile(reconciliationPath),
  fs.readFile(approvalsPath, "utf8").then(JSON.parse),
]);
const reconciliation = JSON.parse(reconciliationBytes.toString("utf8"));

const preserved = (existing.authorityApprovals || []).filter((row) => row.reviewMethod !== RULE_ID);
const preservedByPlace = new Map(preserved.map((row) => [row.localPlaceId, row]));
const assisted = reconciliation.authorityCandidates
  .map((row) => ({ row, candidate: selectHighConfidenceAuthorityCandidate(row) }))
  .filter(({ candidate }) => candidate)
  .filter(({ row }) => !preservedByPlace.has(row.localPlaceId))
  .map(({ row, candidate }) => {
    return {
      localPlaceId: row.localPlaceId,
      externalId: candidate.externalId,
      decision: "approved",
      reviewer: REVIEWER,
      reviewedAt,
      reviewMethod: RULE_ID,
      evidence: {
        localNameAr: row.localNameAr,
        matchType: candidate.matchType,
        score: candidate.score,
        candidatePlaceType: candidate.placeType?.homogenized || null,
        coordinateCertainty: candidate.coordinateCertainty,
        distanceFromProvisionalKm: candidate.distanceKm,
      },
      note: `Assisted approval: exactly one geographically plausible exact Arabic settlement candidate after excluding region entities and distant homonyms; certain gazetteer coordinate; ${candidate.distanceKm} km from the provisional point.`,
    };
  });

const authorityApprovals = [...preserved, ...assisted].sort((a, b) => a.localPlaceId.localeCompare(b.localPlaceId));
const approvedExternalByPlace = new Map(authorityApprovals.filter((row) => row.decision === "approved").map((row) => [row.localPlaceId, row.externalId]));
const preservedAssertionDecisions = (existing.assertionReviewDecisions || []).filter((row) => row.reviewMethod !== ASSERTION_RULE_ID);
const preservedAssertionKeys = new Set(preservedAssertionDecisions.map((row) => row.normalizedFragment));
const assistedAssertionDecisions = reconciliation.assertionCandidates
  .map((row) => ({ row, candidate: selectHighConfidenceAssertionCandidate(row, approvedExternalByPlace) }))
  .filter(({ candidate }) => candidate)
  .filter(({ row }) => !preservedAssertionKeys.has(row.normalizedFragment))
  .map(({ row, candidate }) => ({
    normalizedFragment: row.normalizedFragment,
    rawFragment: row.representativeRawFragment,
    currentPlaceId: row.currentPlaceIds[0],
    externalId: candidate.externalId,
    decision: "same_place",
    reviewer: REVIEWER,
    reviewedAt,
    reviewMethod: ASSERTION_RULE_ID,
    note: "Assisted decision: the source phrase resolves to the already-approved city entity; no parent/child place inference is required.",
  }));

const output = {
  ...existing,
  status: "assisted_review_in_progress",
  description: "High-confidence city crosswalks may be approved by the documented deterministic rule. Ambiguous names, regions and exceptions require explicit review. Promotion remains blocked.",
  authorityApprovals,
  assertionReviewDecisions: [...preservedAssertionDecisions, ...assistedAssertionDecisions].sort((a, b) => a.normalizedFragment.localeCompare(b.normalizedFragment, "ar")),
  assertionAliasApprovals: existing.assertionAliasApprovals || [],
  assistedReview: {
    ruleId: RULE_ID,
    sourceReconciliationSha256: sha256(reconciliationBytes),
    generatedAt: new Date().toISOString(),
    approvedAuthorityPlaces: assisted.length,
    approvedAssertionIdentities: assistedAssertionDecisions.length,
    rule: {
      localKind: "historical_city",
      acceptedClassifications: ["exact_unique_candidate", "exact_ambiguous_candidate"],
      uniquePlausibleExactArabicSettlementCandidate: true,
      score: 100,
      coordinateCertainty: "certain",
      maximumDistanceFromProvisionalKm: 75,
      excludedCandidateTypes: ["regions"],
    },
  },
};

await writeJson(approvalsPath, output);
console.log(JSON.stringify({
  output: path.relative(ROOT, approvalsPath),
  approved: assisted.length,
  approvedAssertionIdentities: assistedAssertionDecisions.length,
  preservedManualDecisions: preserved.length,
  unresolvedCityCrosswalks: reconciliation.authorityCandidates.filter((row) => row.localKind === "historical_city" && !assisted.some((approval) => approval.localPlaceId === row.localPlaceId) && !preservedByPlace.has(row.localPlaceId)).map((row) => ({ localPlaceId: row.localPlaceId, nameAr: row.localNameAr, classification: row.classification })),
}, null, 2));

function selectHighConfidenceAuthorityCandidate(row) {
  if (row.localKind !== "historical_city") return null;
  const plausibleExactSettlementCandidates = row.candidates.filter((candidate) =>
    candidate.matchType === "exact_arabic"
    && candidate.score === 100
    && candidate.coordinateCertainty === "certain"
    && candidate.placeType?.homogenized !== "regions"
    && Number.isFinite(candidate.distanceKm)
    && candidate.distanceKm <= 75
  );
  return plausibleExactSettlementCandidates.length === 1 ? plausibleExactSettlementCandidates[0] : null;
}

function selectHighConfidenceAssertionCandidate(row, approvedExternalByPlace) {
  if (row.currentPlaceIds.length !== 1) return null;
  const approvedExternalId = approvedExternalByPlace.get(row.currentPlaceIds[0]);
  if (!approvedExternalId) return null;
  const candidate = row.candidates.find((item) => item.externalId === approvedExternalId);
  if (!candidate) return null;
  if (["exact_unique_candidate", "exact_ambiguous_candidate"].includes(row.classification) && candidate.matchType === "exact_arabic") return candidate;
  if (row.classification === "contextual_candidate" && (row.normalizedFragment === "او" || row.normalizedFragment.startsWith("او ")) && candidate.matchType === "contained_context") return candidate;
  return null;
}
