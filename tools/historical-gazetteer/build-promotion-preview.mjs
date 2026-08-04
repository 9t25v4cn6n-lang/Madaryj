#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { writeJson } from "./lib/io.mjs";

const ROOT = process.cwd();
const approvalsPath = path.join(ROOT, "tools", "historical-gazetteer", "review", "approved_crosswalk.json");
const gazetteerPath = path.join(ROOT, "data", "reference", "external", "althurayya", "places.json");
const authorityPath = path.join(ROOT, "data", "reference", "historical_places.json");
const outputDirectory = path.join(ROOT, "outputs", "gazetteer-reconciliation");

const [approvals, gazetteer, authority] = await Promise.all([approvalsPath, gazetteerPath, authorityPath].map(async (filename) => JSON.parse(await fs.readFile(filename, "utf8"))));
const externalById = new Map(gazetteer.records.map((record) => [record.externalId, record]));
const approvalByPlace = new Map(approvals.authorityApprovals.filter((row) => row.decision === "approved").map((row) => [row.localPlaceId, row]));
const aliasesByPlace = new Map();
for (const alias of approvals.assertionAliasApprovals.filter((row) => row.decision === "approved")) {
  const values = aliasesByPlace.get(alias.localPlaceId) || [];
  values.push(alias.aliasAr);
  aliasesByPlace.set(alias.localPlaceId, values);
}

const places = authority.places.map((place) => {
  const approval = approvalByPlace.get(place.id);
  const aliases = [...new Set([...(place.aliasesAr || []), ...(aliasesByPlace.get(place.id) || [])])];
  if (!approval) return { ...place, aliasesAr: aliases };
  const external = externalById.get(approval.externalId);
  if (!external) throw new Error(`${place.id}: approved external record ${approval.externalId} is absent from the pinned snapshot.`);
  return {
    ...place,
    aliasesAr: aliases,
    geometry: {
      ...external.geometry,
      precision: external.coordinateCertainty === "certain" ? "gazetteer-reviewed-point" : "gazetteer-approximate-point",
      ...(external.coordinateCertainty === "certain" ? {} : { uncertaintySource: "althurayya-coordinate-certainty" }),
    },
    externalIds: { ...(place.externalIds || {}), althurayya: external.externalId },
    geometryProvenance: {
      dataset: "al-Thurayya Gazetteer",
      sourceCommit: gazetteer.source.commit,
      externalId: external.externalId,
      sourcePath: external.sourcePath,
      coordinateCertainty: external.coordinateCertainty,
      reviewer: approval.reviewer,
      reviewedAt: approval.reviewedAt,
      note: approval.note || "",
    },
    reviewStatus: "reviewed",
  };
});

const preview = {
  ...authority,
  authorityId: "madarij-historical-places/v2-gazetteer-preview",
  status: approvals.status === "approved_for_promotion" ? "approval-complete-preview" : "incomplete-review-preview",
  coordinatePolicy: "Only explicitly reviewed crosswalk decisions replace provisional geometry. Unapproved records retain their prior status.",
  places,
  promotionSummary: {
    approvalStatus: approvals.status,
    reviewedAuthorityPlaces: approvalByPlace.size,
    approvedAliases: approvals.assertionAliasApprovals.filter((row) => row.decision === "approved").length,
    productionReady: approvals.status === "approved_for_promotion" && approvalByPlace.size > 0,
  },
};

await fs.mkdir(outputDirectory, { recursive: true });
await writeJson(path.join(outputDirectory, "historical_places.approved-preview.json"), preview);
console.log(JSON.stringify({
  output: path.relative(ROOT, path.join(outputDirectory, "historical_places.approved-preview.json")),
  ...preview.promotionSummary,
}, null, 2));
