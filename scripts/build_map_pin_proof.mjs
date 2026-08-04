#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";

const ROOT = process.cwd();
const FEATURED_PLACE_IDS = ["place:basra", "place:damascus", "place:medina"];
const CONTEXT_PLACE_IDS = [
  "place:qayrawan", "place:ramla", "place:taif", "place:hira",
  "place:alexandria", "place:jerusalem", "place:homs", "place:mecca", "place:sanaa",
  "place:kufa", "place:baghdad", "place:wasit", "place:mosul", "place:rayy",
  "place:isfahan", "place:nishapur", "place:merv", "place:herat", "place:balkh", "place:samarkand",
];
const DIRECT_REGION_MAPPINGS = [
  { nameAr: "مصر", regionCode: "Egypt" },
  { nameAr: "الشام", regionCode: "Sham" },
  { nameAr: "العراق", regionCode: "Iraq" },
  { nameAr: "اليمن", regionCode: "Yemen" },
  { nameAr: "خراسان", regionCode: "Khurasan" },
  { nameAr: "فارس", regionCode: "Faris" },
  { nameAr: "الجزيرة العربية", regionCode: "Jazirat al-Arab" },
  { nameAr: "المغرب", regionCode: "Maghrib" },
];
const REVIEWED_APPROXIMATE_REGION_ANCHORS = [
  { nameAr: "إفريقية", coordinates: [10.0963, 35.6781], method: "reviewed_city_proxy", proxyPlaceId: "place:qayrawan", note: "Al-Qayrawan is an explicit proxy, not a regional centroid." },
  { nameAr: "فلسطين", coordinates: [35.2, 31.9], method: "user_approved_approximate_region_anchor", sourcePlaceId: "place:palestine", level: "subregion", parentRegion: "الشام" },
  { nameAr: "أرمينية", coordinates: [45.0, 40.1], method: "user_approved_approximate_region_anchor", sourcePlaceId: "place:armenia" },
  { nameAr: "الحبشة", coordinates: [40.4897, 9.145], method: "user_approved_approximate_region_anchor", sourcePlaceId: "place:abyssinia" },
  { nameAr: "الروم", coordinates: [28.9784, 41.0082], method: "reviewed_city_proxy", note: "Constantinople proxy for Byzantine lands, not the city of Rome." },
  { nameAr: "الهند", coordinates: [78.0, 22.0], method: "user_approved_approximate_region_anchor", sourcePlaceId: "place:india" },
];

const readJson = async (relativePath) => JSON.parse(await fs.readFile(path.join(ROOT, relativePath), "utf8"));
const [authority, approvals, gazetteer, basemap, locationData, quizDatabase] = await Promise.all([
  readJson("data/reference/historical_places.json"),
  readJson("tools/historical-gazetteer/review/approved_crosswalk.json"),
  readJson("data/reference/external/althurayya/places.json"),
  readJson("data/reference/external/natural-earth/ne_110m_admin_0_countries.geojson"),
  readJson("generated/v2/run1/narrator_cards/locations.json"),
  readJson("site/quiz-database.json"),
]);

const authorityById = new Map(authority.places.map((place) => [place.id, place]));
const externalById = new Map(gazetteer.records.map((record) => [record.externalId, record]));
const approvalByPlaceId = new Map(
  approvals.authorityApprovals
    .filter((approval) => approval.decision === "approved")
    .map((approval) => [approval.localPlaceId, approval]),
);

function resolvePlace(id, prominence) {
  const local = authorityById.get(id);
  const approval = approvalByPlaceId.get(id);
  if (!local) throw new Error(`${id}: missing canonical place.`);
  if (!approval) throw new Error(`${id}: no approved gazetteer crosswalk.`);
  const external = externalById.get(approval.externalId);
  if (!external) throw new Error(`${id}: approved external record ${approval.externalId} is missing.`);
  if (external.coordinateCertainty !== "certain") throw new Error(`${id}: coordinate is not marked certain.`);
  return {
    id,
    prominence,
    nameAr: local.nameAr,
    externalId: external.externalId,
    coordinates: external.geometry.coordinates,
    coordinateCertainty: external.coordinateCertainty,
    region: external.region,
    placeType: external.placeType.homogenized,
  };
}

const places = [
  ...FEATURED_PLACE_IDS.map((id) => resolvePlace(id, "featured")),
  ...CONTEXT_PLACE_IDS.map((id) => resolvePlace(id, "context")),
];
const selectedPlaceIds = new Set(places.map((place) => place.id));
const assertionById = new Map(locationData.tables.narratorPlaceAssertions.map((assertion) => [assertion.id, assertion]));
const profileById = new Map(quizDatabase.tables.profiles.map((profile) => [profile.id, profile]));
const narrators = locationData.tables.profileLocations.map((profileLocation) => {
  const profile = profileById.get(profileLocation.profileId);
  const assertions = profileLocation.detail.assertionIds
    .map((id) => assertionById.get(id))
    .filter((assertion) => assertion?.matchStatus === "resolved" && selectedPlaceIds.has(assertion.placeId))
    .map((assertion) => ({
      id: assertion.id,
      placeId: assertion.placeId,
      role: assertion.role,
      sourceField: assertion.sourceField,
      rawSourceValue: assertion.rawSourceValue,
    }));
  if (!profile || !assertions.length) return null;
  return { profileId: profile.id, nameAr: profile.name, assertions };
}).filter(Boolean).sort((a, b) => a.nameAr.localeCompare(b.nameAr, "ar"));
const certainGazetteerRecords = gazetteer.records.filter((record) => record.coordinateCertainty === "certain" && record.geometry?.coordinates?.length === 2);
const computedRegionAnchors = DIRECT_REGION_MAPPINGS.map((mapping) => {
  const records = certainGazetteerRecords.filter((record) => record.region?.code === mapping.regionCode);
  if (!records.length) throw new Error(`${mapping.regionCode}: no certain gazetteer places available for region anchor.`);
  return {
    ...mapping,
    coordinates: [
      records.reduce((sum, record) => sum + record.geometry.coordinates[0], 0) / records.length,
      records.reduce((sum, record) => sum + record.geometry.coordinates[1], 0) / records.length,
    ],
    evidencePlaceCount: records.length,
    method: "arithmetic_mean_of_certain_althurayya_region_places",
    evidenceClass: "gazetteer_computed",
  };
});
const regionAnchors = [
  ...computedRegionAnchors,
  ...REVIEWED_APPROXIMATE_REGION_ANCHORS.map((anchor) => ({ ...anchor, evidenceClass: "reviewed_approximate", evidencePlaceCount: null })),
];
const framingCoordinates = places.map((place) => place.coordinates);
const longitudes = framingCoordinates.map((coordinates) => coordinates[0]);
const latitudes = framingCoordinates.map((coordinates) => coordinates[1]);
const longitudeSpan = Math.max(...longitudes) - Math.min(...longitudes);
const latitudeSpan = Math.max(...latitudes) - Math.min(...latitudes);
const longitudePadding = Math.max(2, longitudeSpan * 0.08);
const latitudePadding = Math.max(2, latitudeSpan * 0.1);

const payload = {
  generatedAt: new Date().toISOString(),
  bounds: {
    west: Math.min(...longitudes) - longitudePadding,
    east: Math.max(...longitudes) + longitudePadding,
    south: Math.min(...latitudes) - latitudePadding,
    north: Math.max(...latitudes) + latitudePadding,
  },
  basemap: {
    source: "Natural Earth 1:110m Admin 0 Countries",
    usage: "Present-day geographic orientation only; not historical political boundaries.",
    features: basemap.features.map(({ geometry }) => ({ geometry })),
  },
  gazetteer: {
    source: gazetteer.source.name,
    commit: gazetteer.source.commit,
  },
  places,
  narrators,
  regionAnchors,
};

const output = `/* Generated by scripts/build_map_pin_proof.mjs; do not hand-edit. */\nwindow.MAP_PROOF_DATA=${JSON.stringify(payload)};\n`;
await Promise.all([
  fs.writeFile(path.join(ROOT, "outputs/map-pin-proof-data.js"), output),
  fs.writeFile(path.join(ROOT, "generated/v2/run1/narrator_cards/map-card-data.json"), `${JSON.stringify(payload)}\n`),
]);
console.log(`Built outputs/map-pin-proof-data.js with ${payload.places.length} approved places.`);
