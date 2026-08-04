import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { generateDesignTokens, validateDesignSettings } from "./design_system.mjs";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "generated/v2/run1/structured_context");
const INPUT_DIR = path.join(ROOT, "data/input");
const TEMPLATE_PATH = path.join(ROOT, "templates/quiz-site.html");
const OUTPUT_DIR = path.join(ROOT, "site");
const DESIGN_DIR = path.join(ROOT, "design");
const QUESTION_POLICY_PATH = path.join(ROOT, "config/question-types.json");
const NARRATOR_CARD_REFERENCE_DIR = path.join(DESIGN_DIR, "references/narrator-card/external-v1/narrator-card-exact-v2");

const [
  narratorText,
  relationshipText,
  occurrenceText,
  pptRelationshipText,
  slideContextText,
  pptNodeText,
  semanticRelationshipText,
  boxGeometryText,
  slideAssetManifestText,
  pipelineManifestText,
  reproducibilityText,
  template,
  designSettingsText,
  siteCss,
  designStudioCss,
  designStudioHtml,
  designStudioJs,
  locationText,
  cardText,
  narratorMapText,
  narratorCardReferenceCss,
  narratorCardReferenceJs,
  narratorCardMap,
  narratorCardNeutralMap,
  narratorCardReferenceImage,
  questionPolicyText,
] = await Promise.all([
  fs.readFile(path.join(DATA_DIR, "narrators.csv"), "utf8"),
  fs.readFile(path.join(DATA_DIR, "relationships_confirmed.csv"), "utf8"),
  fs.readFile(path.join(DATA_DIR, "occurrence_matches.csv"), "utf8"),
  fs.readFile(path.join(INPUT_DIR, "ppt_relationships.csv"), "utf8"),
  fs.readFile(path.join(INPUT_DIR, "ppt_slide_context.csv"), "utf8"),
  fs.readFile(path.join(INPUT_DIR, "ppt_nodes.csv"), "utf8"),
  fs.readFile(path.join(INPUT_DIR, "ppt_semantic_relationships.csv"), "utf8"),
  fs.readFile(path.join(INPUT_DIR, "ppt_box_geometry.csv"), "utf8"),
  fs.readFile(path.join(OUTPUT_DIR, "slides/manifest.json"), "utf8"),
  fs.readFile(path.join(ROOT, "generated/v2/run1/manifest.json"), "utf8"),
  fs.readFile(path.join(ROOT, "generated/v2/reproducibility_report.json"), "utf8"),
  fs.readFile(TEMPLATE_PATH, "utf8"),
  fs.readFile(path.join(DESIGN_DIR, "design-settings.json"), "utf8"),
  fs.readFile(path.join(DESIGN_DIR, "site.css"), "utf8"),
  fs.readFile(path.join(DESIGN_DIR, "design-studio.css"), "utf8"),
  fs.readFile(path.join(DESIGN_DIR, "design-studio.html"), "utf8"),
  fs.readFile(path.join(DESIGN_DIR, "design-studio.js"), "utf8"),
  fs.readFile(path.join(ROOT, "generated/v2/run1/narrator_cards/locations.json"), "utf8"),
  fs.readFile(path.join(ROOT, "generated/v2/run1/narrator_cards/cards.json"), "utf8"),
  fs.readFile(path.join(ROOT, "generated/v2/run1/narrator_cards/map-card-data.json"), "utf8"),
  fs.readFile(path.join(NARRATOR_CARD_REFERENCE_DIR, "narrator-card.css"), "utf8"),
  fs.readFile(path.join(NARRATOR_CARD_REFERENCE_DIR, "narrator-card.js"), "utf8"),
  fs.readFile(path.join(NARRATOR_CARD_REFERENCE_DIR, "assets/map-placeholder.png")),
  fs.readFile(path.join(NARRATOR_CARD_REFERENCE_DIR, "assets/map-neutral-v1.png")),
  fs.readFile(path.join(NARRATOR_CARD_REFERENCE_DIR, "reference.png")),
  fs.readFile(QUESTION_POLICY_PATH, "utf8"),
]);

const designSettings = validateDesignSettings(JSON.parse(designSettingsText));
const designCss = [generateDesignTokens(designSettings), siteCss, designStudioCss].join("\n\n");
const embeddedDesignSettings = JSON.stringify(designSettings).replaceAll("<", "\\u003c");
const narratorCardCssForShadowRoot = narratorCardReferenceCss.replace(":root{", ":host{");
const narratorCardRenderer = narratorCardReferenceJs.replace("export function renderNarratorCard", "function renderReferenceNarratorCard");
const embeddedNarratorMapData = JSON.stringify(JSON.parse(narratorMapText)).replaceAll("<", "\\u003c");
const narratorCardAssets = {
  exactMap: `data:image/png;base64,${narratorCardMap.toString("base64")}`,
  neutralMap: `data:image/png;base64,${narratorCardNeutralMap.toString("base64")}`,
  reference: `data:image/png;base64,${narratorCardReferenceImage.toString("base64")}`,
};
const questionPolicy = validateQuestionPolicy(JSON.parse(questionPolicyText));
const questionTypeEnabled = (type) => questionPolicy.questionTypes[type].enabled;

const pipelineManifest = JSON.parse(pipelineManifestText);
const reproducibility = JSON.parse(reproducibilityText);
if (!reproducibility.all_checks_passed || !reproducibility.byte_identical) {
  throw new Error("Refusing to build: the two deterministic data runs are not verified identical.");
}
const SOURCE_COMMIT = pipelineManifest.source_commit;
if (!SOURCE_COMMIT) throw new Error("Pinned source commit is missing from the pipeline manifest.");
const RAW_SOURCE_SHA256 = pipelineManifest.inputs?.raw?.sha256;
if (!RAW_SOURCE_SHA256) throw new Error("Raw source hash is missing from the pipeline manifest.");

const narratorRows = rowsToObjects(parseCsv(narratorText));
const relationshipRows = rowsToObjects(parseCsv(relationshipText));
const occurrenceRows = rowsToObjects(parseCsv(occurrenceText));
const pptRelationshipRows = rowsToObjects(parseCsv(pptRelationshipText));
const slideContextRows = rowsToObjects(parseCsv(slideContextText));
const pptNodeRows = rowsToObjects(parseCsv(pptNodeText));
const semanticRelationshipRows = rowsToObjects(parseCsv(semanticRelationshipText));
const boxGeometryRows = rowsToObjects(parseCsv(boxGeometryText));
const slideAssetManifest = JSON.parse(slideAssetManifestText);
const locationData = JSON.parse(locationText);
if (locationData.schemaVersion !== 1 || locationData.contract !== "madarij-narrator-locations/v1") {
  throw new Error("Narrator-location contract is invalid or unsupported.");
}
const cardData = JSON.parse(cardText);
if (cardData.schemaVersion !== 2 || cardData.contract !== "madarij-narrator-cards/v2") {
  throw new Error("Narrator-card contract is invalid or unsupported.");
}
const trusted = narratorRows.filter((row) => row.evidence_tier.startsWith("A"));
const trustedIds = new Set(trusted.map((row) => row.ar_sanad_id));
const relationships = relationshipRows.filter(
  (row) => trustedIds.has(row.teacher_ar_sanad_id) && trustedIds.has(row.student_ar_sanad_id),
);

const independentMethods = new Set(["exact", "structured_fields"]);
const independentNamesById = new Map();
const independentRawNamesById = new Map();
for (const row of occurrenceRows) {
  if (!row.selected_ar_sanad_id || !independentMethods.has(row.match_method)) continue;
  const name = clean(row.policy_source_name);
  const rawName = clean(row.raw_name);
  if (!name || !rawName) continue;
  const names = independentNamesById.get(row.selected_ar_sanad_id) || [];
  const rawNames = independentRawNamesById.get(row.selected_ar_sanad_id) || [];
  names.push(name);
  rawNames.push(rawName);
  independentNamesById.set(row.selected_ar_sanad_id, names);
  independentRawNamesById.set(row.selected_ar_sanad_id, rawNames);
}
for (const [id, names] of independentNamesById) {
  independentNamesById.set(id, preferredCurriculumName(names));
  independentRawNamesById.set(id, preferredCurriculumName(independentRawNamesById.get(id) || []));
}

const profiles = trusted.map((row) => {
  const name = clean(row.source_name);
  const pptName = independentNamesById.get(row.ar_sanad_id) || firstExpression(row.ppt_raw_names);
  const kunya = clean(row.source_kunia);
  const shuhra = clean(row.source_shuhra);
  const famousIdentifier = buildFamousIdentifier({
    canonicalName: name,
    pptRawNames: clean(row.ppt_raw_names),
    kunya,
    shuhra,
  });
  return {
    id: Number(row.ar_sanad_id),
    name,
    pptName,
    pptRawName: independentRawNamesById.get(row.ar_sanad_id) || firstExpression(row.ppt_raw_names),
    kunya,
    kunyaPromptName: buildKunyaPromptName(pptName || name, kunya),
    shuhra,
    laqab: clean(row.source_laqab),
    famousIdentifier: famousIdentifier?.value || "",
    famousIdentifierBasis: famousIdentifier?.basis || "",
    nasab: clean(row.source_nasab),
    death: clean(row.source_death_year),
    tabaqa: clean(row.source_tabaqa),
    grade: clean(row.source_Ibnhajar_rank),
    zahabi: clean(row.source_zahabi_rank),
    city: clean(row.source_living_city),
    birth: clean(row.source_birth_year),
    slides: clean(row.ppt_slides),
    methods: clean(row.match_methods),
  };
});

const profileById = new Map(profiles.map((profile) => [String(profile.id), profile]));
const allRelationData = relationships.map((row) => ({
  teacherId: Number(row.teacher_ar_sanad_id),
  teacher:
    profileById.get(row.teacher_ar_sanad_id)?.pptName ||
    profileById.get(row.teacher_ar_sanad_id)?.name ||
    clean(row.teacher_name),
  studentId: Number(row.student_ar_sanad_id),
  student:
    profileById.get(row.student_ar_sanad_id)?.pptName ||
    profileById.get(row.student_ar_sanad_id)?.name ||
    clean(row.student_name),
  slides: clean(row.slides),
  relationshipIds: splitIds(row.relationship_ids),
}));

const occurrenceBySlideAndNodeId = new Map(
  occurrenceRows
    .filter((row) => row.node_id)
    .map((row) => [`${Number(row.slide)}::${row.node_id}`, row]),
);
const pptRelationshipById = new Map(
  pptRelationshipRows.map((row) => [row.Relationship_ID, row]),
);
const relationData = allRelationData.map((relation) => {
  const anchoredSources = relation.relationshipIds.map((id) => {
    const source = pptRelationshipById.get(id);
    if (!source) return null;
    const independentlyAnchored = (
      independentlyResolves(occurrenceBySlideAndNodeId.get(`${Number(source.Slide)}::${source.Source_Node_ID}`), relation.teacherId) &&
      independentlyResolves(occurrenceBySlideAndNodeId.get(`${Number(source.Slide)}::${source.Target_Node_ID}`), relation.studentId)
    );
    if (!independentlyAnchored) return null;
    return {
      sourceRelationshipId: id,
      contextSlideId: `slide-${Number(source.Slide)}`,
      teacherNodeId: source.Source_Node_ID,
      studentNodeId: source.Target_Node_ID,
    };
  }).filter(Boolean).sort((a, b) => Number(a.contextSlideId.replace("slide-", "")) - Number(b.contextSlideId.replace("slide-", "")) || a.sourceRelationshipId.localeCompare(b.sourceRelationshipId, "en"));
  if (!anchoredSources.length) return null;
  const firstAnchor = anchoredSources[0];
  return {
    ...relation,
    ...firstAnchor,
    anchors: anchoredSources,
  };
}).filter(Boolean);

const slides = buildSlides(slideContextRows, slideAssetManifest);
const occurrences = buildContextOccurrences({
  occurrenceRows,
  trustedIds,
  slides,
  pptNodeRows,
  semanticRelationshipRows,
  boxGeometryRows,
});
const occurrenceBySlideNode = new Map(
  occurrences.filter((row) => row.nodeId).map((row) => [`${row.slideId}::${row.nodeId}`, row]),
);
const primaryOccurrenceByProfile = new Map();
for (const occurrence of [...occurrences].sort(compareContextOccurrences)) {
  if (!primaryOccurrenceByProfile.has(occurrence.profileId)) {
    primaryOccurrenceByProfile.set(occurrence.profileId, occurrence.id);
  }
}
for (const relation of relationData) {
  relation.anchors = relation.anchors.map((anchor) => ({
    ...anchor,
    teacherOccurrenceId: occurrenceBySlideNode.get(`${anchor.contextSlideId}::${anchor.teacherNodeId}`)?.id,
    studentOccurrenceId: occurrenceBySlideNode.get(`${anchor.contextSlideId}::${anchor.studentNodeId}`)?.id,
  })).filter((anchor) => anchor.teacherOccurrenceId && anchor.studentOccurrenceId);
  if (!relation.anchors.length) throw new Error(`${relationshipId(relation)}: no independently resolved relationship slide context.`);
  const firstAnchor = relation.anchors[0];
  Object.assign(relation, firstAnchor);
}

const classifiedRelationData = buildClassifiedRelationships({
  profiles,
  confirmedRelationships: allRelationData,
  pptRelationshipRows,
  occurrenceRows,
  occurrences,
});
const chainData = buildSameSlideChains(relationData, profiles);
const questions = buildQuestions({
  allProfiles: profiles,
  eligibleRelationships: relationData,
  allRelationships: allRelationData,
  classifiedRelationships: classifiedRelationData,
  chains: chainData,
  cardData,
  primaryOccurrenceByProfile,
  questionTypeEnabled,
});
validateQuestionBank({
  questions,
  allProfiles: profiles,
  eligibleRelationships: relationData,
  allRelationships: allRelationData,
  classifiedRelationships: classifiedRelationData,
  chains: chainData,
  cardData,
});
const categoryCounts = Object.fromEntries(
  [...questions.reduce((map, question) => {
    map.set(question.category, (map.get(question.category) || 0) + 1);
    return map;
  }, new Map())].sort(),
);

const database = buildPortableDatabase({
  profiles,
  relationships: relationData,
  classifiedRelationships: classifiedRelationData,
  chains: chainData,
  slides,
  occurrences,
  questions,
  categoryCounts,
  tierAConfirmedRelationshipCount: allRelationData.length,
  locationData,
  cardData,
  questionPolicy,
});
validatePortableDatabase(database);
const databaseJson = JSON.stringify(database);
const embeddedDatabaseJson = databaseJson.replaceAll("<", "\\u003c");
const questionReview = {
  schemaVersion: 1,
  generatedAt: "deterministic-build",
  policyPath: "config/question-types.json",
  policy: questionPolicy,
  counts: categoryCounts,
  sourceCandidates: {
    sameSlideChains: chainData.length,
    classifiedRelationships: Object.fromEntries(
      ["teacher_companion", "teacher_successor"].map((code) => [
        code,
        classifiedRelationData.filter((row) => row.relationshipCode === code).length,
      ]),
    ),
    famousIdentifiers: profiles.filter((profile) => valid(profile.famousIdentifier)).length,
  },
  disabledTypes: Object.entries(questionPolicy.questionTypes).filter(([, value]) => !value.enabled).map(([key]) => key),
  sampleQuestionRecords: Object.fromEntries(
    Object.keys(categoryCounts).map((category) => [
      category,
      database.tables.questions.filter((question) => question.category === category).slice(0, 3),
    ]),
  ),
};
const renderTemplate = (slideAssets) => template
  .replace("__DESIGN_CSS__", designCss)
  .replace("__DESIGN_STUDIO_HTML__", designStudioHtml)
  .replace("__DESIGN_CONFIG__", embeddedDesignSettings)
  .replace("__NARRATOR_CARD_COMPONENT_CSS__", JSON.stringify(narratorCardCssForShadowRoot).replaceAll("<", "\\u003c"))
  .replace("__NARRATOR_CARD_COMPONENT_JS__", narratorCardRenderer)
  .replace("__NARRATOR_CARD_ASSETS__", JSON.stringify(narratorCardAssets).replaceAll("<", "\\u003c"))
  .replace("__NARRATOR_MAP_DATA__", embeddedNarratorMapData)
  .replace("__QUIZ_DATABASE__", embeddedDatabaseJson)
  .replace("__SLIDE_ASSETS__", slideAssets)
  .replace("__DESIGN_STUDIO_JS__", designStudioJs);
const output = renderTemplate("{}");
const unresolvedMarkers = output.match(/__[A-Z][A-Z0-9_]+__/g);
if (unresolvedMarkers) throw new Error(`Unresolved template markers: ${[...new Set(unresolvedMarkers)].join(", ")}`);
const embeddedSlideAssets = Object.fromEntries(
  await Promise.all(slideAssetManifest.assets.map(async (asset) => {
    const image = await fs.readFile(path.join(OUTPUT_DIR, asset.path));
    return [asset.path, `data:image/jpeg;base64,${image.toString("base64")}`];
  })),
);
const offlineOutput = renderTemplate(JSON.stringify(embeddedSlideAssets));

await fs.mkdir(OUTPUT_DIR, { recursive: true });
await Promise.all([
  fs.writeFile(path.join(OUTPUT_DIR, "index.html"), output),
  fs.writeFile(path.join(OUTPUT_DIR, "madarij-offline.html"), offlineOutput),
  fs.writeFile(path.join(OUTPUT_DIR, "quiz-database.json"), `${JSON.stringify(database, null, 2)}\n`),
  fs.writeFile(path.join(OUTPUT_DIR, "question-bank-review.json"), `${JSON.stringify(questionReview, null, 2)}\n`),
  fs.writeFile(
    path.join(OUTPUT_DIR, "data-manifest.json"),
    `${JSON.stringify({
      schemaVersion: 9,
      generatedAt: "deterministic-build",
      releaseStatus: "private-preview-pending-source-reuse-permission",
      sourceCommit: SOURCE_COMMIT,
      rawSourcePath: "Narrators data.csv",
      rawSourceSha256: RAW_SOURCE_SHA256,
      inputFiles: {
        narrators: fileDigest(narratorText),
        relationships: fileDigest(relationshipText),
        occurrences: fileDigest(occurrenceText),
        pptRelationships: fileDigest(pptRelationshipText),
        pptSlideContext: fileDigest(slideContextText),
        pptNodes: fileDigest(pptNodeText),
        pptSemanticRelationships: fileDigest(semanticRelationshipText),
        pptBoxGeometry: fileDigest(boxGeometryText),
        slideAssetManifest: fileDigest(slideAssetManifestText),
        pipelineManifest: fileDigest(pipelineManifestText),
        reproducibilityReport: fileDigest(reproducibilityText),
        template: fileDigest(template),
        designSettings: fileDigest(designSettingsText),
        siteCss: fileDigest(siteCss),
        designStudioCss: fileDigest(designStudioCss),
        designStudioHtml: fileDigest(designStudioHtml),
        designStudioJs: fileDigest(designStudioJs),
        narratorLocations: fileDigest(locationText),
        narratorCards: fileDigest(cardText),
        narratorCardReferenceCss: fileDigest(narratorCardReferenceCss),
        narratorCardReferenceJs: fileDigest(narratorCardReferenceJs),
        narratorCardExactMap: fileDigest(narratorCardMap),
        narratorCardNeutralMap: fileDigest(narratorCardNeutralMap),
        narratorCardReferenceImage: fileDigest(narratorCardReferenceImage),
        questionTypePolicy: fileDigest(questionPolicyText),
      },
      designArtifact: {
        schemaVersion: designSettings.schemaVersion,
        settingsPath: "design/design-settings.json",
        settingsSha256: fileDigest(designSettingsText),
      },
      databaseArtifact: {
        path: "quiz-database.json",
        schemaVersion: database.schemaVersion,
        canonicalSha256: fileDigest(databaseJson),
      },
      counts: {
        trustedProfiles: profiles.length,
        independentlyAnchoredRelationships: relationData.length,
        tierAConfirmedRelationships: allRelationData.length,
        questions: questions.length,
        slides: slides.length,
        occurrences: occurrences.length,
        narratorPlaceAssertions: locationData.tables.narratorPlaceAssertions.length,
        historicalPlaces: locationData.tables.places.length,
        narratorCards: cardData.tables.narratorCards.length,
        cardRelationshipSelections: cardData.tables.relationshipSelections.length,
        classifiedRelationships: classifiedRelationData.length,
        chains: chainData.length,
        categories: categoryCounts,
      },
      outputSha256: fileDigest(output),
      offlineArtifact: {
        path: "madarij-offline.html",
        sha256: fileDigest(offlineOutput),
        embeddedSlideCount: Object.keys(embeddedSlideAssets).length,
      },
    }, null, 2)}\n`,
  ),
  fs.writeFile(
    path.join(OUTPUT_DIR, "robots.txt"),
    "# Private preview pending confirmation of source-data reuse rights.\nUser-agent: *\nDisallow: /\n",
  ),
  fs.writeFile(
    path.join(OUTPUT_DIR, "favicon.svg"),
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="18" fill="#173c36"/><path d="M15 47c13-2 23-12 25-30M24 50c11-6 19-16 24-31M16 37c7 2 13 6 18 12M30 27c6 2 12 6 16 11" fill="none" stroke="#ead39e" stroke-width="4" stroke-linecap="round"/></svg>\n',
  ),
  fs.writeFile(
    path.join(OUTPUT_DIR, "manifest.webmanifest"),
    `${JSON.stringify({
      name: "مدارج الرواة",
      short_name: "مدارج",
      description: "اختبار تفاعلي لتعلّم أشهر رواة الحديث وأسانيدهم",
      lang: "ar",
      dir: "rtl",
      start_url: ".",
      display: "standalone",
      background_color: "#f5f1e8",
      theme_color: "#173c36",
      icons: [{ src: "favicon.svg", sizes: "any", type: "image/svg+xml" }],
    }, null, 2)}\n`,
  ),
]);

console.log(JSON.stringify({
  output: path.join(OUTPUT_DIR, "index.html"),
  trustedProfiles: profiles.length,
  independentlyAnchoredRelationships: relationData.length,
  tierAConfirmedRelationships: allRelationData.length,
  questions: questions.length,
  categoryCounts,
}, null, 2));

function buildQuestions({
  allProfiles,
  eligibleRelationships,
  allRelationships,
  classifiedRelationships,
  chains,
  cardData,
  primaryOccurrenceByProfile,
  questionTypeEnabled,
}) {
  const questions = [];
  const usable = allProfiles.filter((profile) => profile.name);
  const fields = ["death", "tabaqa", "grade"].filter(questionTypeEnabled);
  for (const field of fields) {
    const candidates = usable
      .map((profile) => ({ profile, value: quizFieldValue(field, profile[field]) }))
      .filter((candidate) => valid(candidate.value));
    const values = uniqueByOptionKey(candidates.map((candidate) => candidate.value));
    if (values.length < 4) continue;
    for (const { profile, value } of candidates) {
      const options = makeOptions(value, values, `${field}:${profile.id}`);
      if (options.length !== 4) continue;
      questions.push({
        id: `${field}-${profile.id}`,
        category: field,
        templateId: "source_field_match",
        field,
        options,
        answer: options.indexOf(value),
        profileId: profile.id,
        contextOccurrenceId: primaryOccurrenceByProfile.get(profile.id),
      });
    }
  }

  if (questionTypeEnabled("famous_identifier")) {
    const clueCounts = new Map();
    for (const profile of usable.filter((candidate) => valid(candidate.famousIdentifier))) {
      const key = optionKey(profile.famousIdentifier);
      clueCounts.set(key, (clueCounts.get(key) || 0) + 1);
    }
    const famousProfiles = usable.filter((profile) =>
      valid(profile.famousIdentifier) &&
      optionKey(profile.famousIdentifier) !== optionKey(profile.name) &&
      clueCounts.get(optionKey(profile.famousIdentifier)) === 1 &&
      profile.name.length <= 100,
    );
    const identityPool = famousProfiles.map((profile) => profile.name);
    for (const profile of famousProfiles) {
      const options = makeOptions(profile.name, identityPool, `famous-identifier:${profile.id}`);
      if (options.length !== 4) continue;
      questions.push({
        id: `famous-identifier-${profile.id}`,
        category: "famous_identifier",
        templateId: "famous_identifier_match",
        clue: profile.famousIdentifier,
        clueField: profile.famousIdentifierBasis === "repository_shuhra" ? "shuhra" : "kunya",
        options,
        answer: options.indexOf(profile.name),
        profileId: profile.id,
        contextOccurrenceId: primaryOccurrenceByProfile.get(profile.id),
      });
    }
  }

  const names = uniqueByOptionKey(usable.map((profile) => profile.pptName || profile.name));
  const teachersByStudent = groupRelationLabels(allRelationships, "studentId", "teacher");
  const studentsByTeacher = groupRelationLabels(allRelationships, "teacherId", "student");
  for (const relation of eligibleRelationships) {
    if (questionTypeEnabled("teacher")) {
      const options = makeOptions(
        relation.teacher,
        names,
        `teacher:${relation.teacherId}:${relation.studentId}`,
        teachersByStudent.get(relation.studentId),
      );
      if (options.length === 4) {
        questions.push({
          id: `teacher-${relation.teacherId}-${relation.studentId}`,
          category: "teacher",
          templateId: "teacher_match",
          relationId: relationshipId(relation),
          options,
          answer: options.indexOf(relation.teacher),
          profileId: relation.teacherId,
          subjectProfileId: relation.studentId,
          contextOccurrenceId: relation.teacherOccurrenceId,
        });
      }
    }
    if (questionTypeEnabled("student")) {
      const options = makeOptions(
        relation.student,
        names,
        `student:${relation.teacherId}:${relation.studentId}`,
        studentsByTeacher.get(relation.teacherId),
      );
      if (options.length === 4) {
        questions.push({
          id: `student-${relation.teacherId}-${relation.studentId}`,
          category: "student",
          templateId: "student_match",
          relationId: relationshipId(relation),
          options,
          answer: options.indexOf(relation.student),
          profileId: relation.studentId,
          subjectProfileId: relation.teacherId,
          contextOccurrenceId: relation.studentOccurrenceId,
        });
      }
    }
  }

  if (questionTypeEnabled("chain_completion")) {
    for (const chain of chains) {
      const answer = profileDisplayName(chain.middleId, allProfiles);
      const options = makeOptions(
        answer,
        names,
        `chain-completion:${chain.id}`,
        [profileDisplayName(chain.teacherId, allProfiles), profileDisplayName(chain.studentId, allProfiles)],
      );
      if (options.length !== 4) continue;
      questions.push({
        id: `chain-completion-${chain.id}`,
        category: "chain_completion",
        templateId: "chain_completion",
        chainId: chain.id,
        options,
        answer: options.indexOf(answer),
        profileId: chain.middleId,
        subjectProfileIds: [chain.studentId, chain.teacherId],
        contextOccurrenceId: chain.middleOccurrenceId,
      });
    }
  }

  if (questionTypeEnabled("chain_order")) {
    for (const chain of chains) {
      const correctOrder = [chain.studentId, chain.middleId, chain.teacherId];
      const alternatives = permutations(correctOrder)
        .filter((order) => order.join(":") !== correctOrder.join(":"))
        .sort((a, b) => hash(`${chain.id}:${a.join(":")}`).localeCompare(hash(`${chain.id}:${b.join(":")}`)))
        .slice(0, 3);
      const orderOptions = deterministicSortObjects(
        [correctOrder, ...alternatives],
        (order) => order.join(":"),
        `chain-order:${chain.id}`,
      );
      questions.push({
        id: `chain-order-${chain.id}`,
        category: "chain_order",
        templateId: "chain_order",
        chainId: chain.id,
        orderOptions,
        answer: orderOptions.findIndex((order) => order.join(":") === correctOrder.join(":")),
        profileId: chain.middleId,
        subjectProfileIds: [chain.studentId, chain.teacherId],
        contextOccurrenceId: chain.middleOccurrenceId,
      });
    }
  }

  if (questionTypeEnabled("chronology_compare")) {
    const dateAssertionById = new Map(cardData.tables.dateAssertions.map((row) => [row.id, row]));
    const cardByProfileId = new Map(cardData.tables.narratorCards.map((row) => [row.profileId, row]));
    const chronologyCandidates = usable.map((profile) => {
      const card = cardByProfileId.get(profile.id);
      const assertion = dateAssertionById.get(card?.detail.chronology.deathAssertionId);
      const years = unique((assertion?.candidatesAh || []).filter(Number.isFinite)).sort((a, b) => a - b);
      return years.length ? { profile, assertion, min: years[0], max: years.at(-1) } : null;
    }).filter(Boolean).sort((a, b) => a.min - b.min || a.max - b.max || a.profile.id - b.profile.id);
    for (const group of nonOverlappingChronologyGroups(chronologyCandidates, 4)) {
      const answerProfile = group[0].profile;
      const optionNames = group.map((item) => item.profile.pptName || item.profile.name);
      const options = deterministicSort(optionNames, `chronology:${group.map((item) => item.profile.id).join(":")}`);
      questions.push({
        id: `chronology-earliest-${group.map((item) => item.profile.id).join("-")}`,
        category: "chronology_compare",
        templateId: "chronology_earliest",
        comparisonProfileIds: group.map((item) => item.profile.id),
        comparisonDateAssertionIds: group.map((item) => item.assertion.id),
        options,
        answer: options.indexOf(answerProfile.pptName || answerProfile.name),
        profileId: answerProfile.id,
        contextOccurrenceId: primaryOccurrenceByProfile.get(answerProfile.id),
      });
    }
  }

  for (const code of ["teacher_companion", "teacher_successor"]) {
    if (!questionTypeEnabled(code)) continue;
    const eligible = classifiedRelationships.filter((row) => row.relationshipCode === code);
    const pool = code === "teacher_companion"
      ? uniqueByOptionKey(usable
        .filter((profile) => /(?:^|[،؛. ]|مخضرم\s*،\s*)صحابي(?=$|[ ،؛.])/.test(profile.grade))
        .map((profile) => profile.pptName || profile.name))
      : uniqueByOptionKey(eligible.map((row) => row.teacher));
    const validTeachersByStudent = groupRelationLabels(eligible, "studentId", "teacher");
    for (const relation of eligible) {
      const options = makeOptions(
        relation.teacher,
        pool,
        `${code}:${relation.teacherId}:${relation.studentId}`,
        validTeachersByStudent.get(relation.studentId),
      );
      if (options.length !== 4) continue;
      questions.push({
        id: `${code}-${relation.teacherId}-${relation.studentId}`,
        category: code,
        templateId: "classified_teacher_match",
        classifiedRelationId: relation.id,
        options,
        answer: options.indexOf(relation.teacher),
        profileId: relation.teacherId,
        subjectProfileId: relation.studentId,
        contextOccurrenceId: relation.teacherOccurrenceId,
      });
    }
  }
  return questions.sort((a, b) => a.id.localeCompare(b.id, "en"));
}

function buildPortableDatabase({
  profiles,
  relationships,
  classifiedRelationships,
  chains,
  slides,
  occurrences,
  questions,
  categoryCounts,
  tierAConfirmedRelationshipCount,
  locationData,
  cardData,
  questionPolicy,
}) {
  const valueTextById = new Map();
  const questionOptions = [];
  const chainOrderById = new Map();
  const questionOrderOptions = [];
  const questionRows = questions.map((question) => {
    let correctValueId;
    let correctOrderId;
    if (question.orderOptions) {
      question.orderOptions.forEach((profileIds, position) => {
        const orderId = `chain-order-${hash(profileIds.join(":")).slice(0, 20)}`;
        const existing = chainOrderById.get(orderId);
        if (existing && existing.join(":") !== profileIds.join(":")) throw new Error(`${question.id}: chain-order ID collision.`);
        chainOrderById.set(orderId, profileIds);
        questionOrderOptions.push({ questionId: question.id, position, orderId });
      });
      correctOrderId = `chain-order-${hash(question.orderOptions[question.answer].join(":")).slice(0, 20)}`;
    } else {
      question.options.forEach((text, position) => {
        const valueId = `value-${hash(text).slice(0, 20)}`;
        const existing = valueTextById.get(valueId);
        if (existing && existing !== text) throw new Error(`${question.id}: value ID collision.`);
        valueTextById.set(valueId, text);
        questionOptions.push({ questionId: question.id, position, valueId });
      });
      correctValueId = `value-${hash(question.options[question.answer]).slice(0, 20)}`;
    }
    let clueValueId;
    if (question.clue) {
      clueValueId = `value-${hash(question.clue).slice(0, 20)}`;
      const existing = valueTextById.get(clueValueId);
      if (existing && existing !== question.clue) throw new Error(`${question.id}: clue value ID collision.`);
      valueTextById.set(clueValueId, question.clue);
    }
    return {
      id: question.id,
      templateId: question.templateId,
      category: question.category,
      ...(question.field ? { field: question.field } : {}),
      profileId: question.profileId,
      ...(question.subjectProfileId ? { subjectProfileId: question.subjectProfileId } : {}),
      ...(question.subjectProfileIds ? { subjectProfileIds: question.subjectProfileIds } : {}),
      contextOccurrenceId: question.contextOccurrenceId,
      ...(question.relationId ? { relationId: question.relationId } : {}),
      ...(question.classifiedRelationId ? { classifiedRelationId: question.classifiedRelationId } : {}),
      ...(question.chainId ? { chainId: question.chainId } : {}),
      ...(question.comparisonProfileIds ? { comparisonProfileIds: question.comparisonProfileIds } : {}),
      ...(question.comparisonDateAssertionIds ? { comparisonDateAssertionIds: question.comparisonDateAssertionIds } : {}),
      ...(clueValueId ? { clueValueId, clueField: question.clueField } : {}),
      ...(correctValueId ? { correctValueId } : {}),
      ...(correctOrderId ? { correctOrderId } : {}),
    };
  });
  const values = [...valueTextById]
    .map(([id, text]) => ({ id, text }))
    .sort((a, b) => a.id.localeCompare(b.id, "en"));
  const valueSources = [];
  const addValueSource = (text, entityType, entityId, field) => {
    if (!valid(text)) return;
    const valueId = `value-${hash(text).slice(0, 20)}`;
    if (!valueTextById.has(valueId)) return;
    valueSources.push({ valueId, entityType, entityId, field });
  };
  for (const profile of profiles) {
    for (const field of ["name", "pptName", "pptRawName", "kunya", "shuhra", "famousIdentifier", "death", "tabaqa", "grade"]) {
      addValueSource(profile[field], "profile", profile.id, field);
    }
  }
  for (const relation of relationships) {
    const id = relationshipId(relation);
    addValueSource(relation.teacher, "relationship", id, "teacher");
    addValueSource(relation.student, "relationship", id, "student");
  }
  for (const relation of classifiedRelationships) {
    addValueSource(relation.teacher, "classifiedRelationship", relation.id, "teacher");
    addValueSource(relation.student, "classifiedRelationship", relation.id, "student");
  }
  valueSources.sort((a, b) =>
    a.valueId.localeCompare(b.valueId, "en") ||
    String(a.entityId).localeCompare(String(b.entityId), "en") ||
    a.field.localeCompare(b.field, "en"),
  );
  return {
    schemaVersion: 9,
    format: "madarij-portable-relational-json",
    metadata: {
      generatedFrom: "generated/v2/run1/structured_context",
      sourceCommit: SOURCE_COMMIT,
      rawSourcePath: "Narrators data.csv",
      rawSourceSha256: RAW_SOURCE_SHA256,
      trustedProfileCount: profiles.length,
      confirmedRelationshipCount: relationships.length,
      tierAConfirmedRelationshipCount,
      categoryCounts,
      enabledQuestionTypes: Object.entries(questionPolicy.questionTypes)
        .filter(([, value]) => value.enabled)
        .map(([key]) => key),
      questionTypePolicy: questionPolicy,
      locationContract: locationData.contract,
      locationAuthority: locationData.authority,
      locationSemantics: locationData.semantics,
      locationCounts: locationData.counts,
      narratorCardContract: cardData.contract,
      narratorCardCounts: cardData.counts,
    },
    tables: {
      profiles,
      slides,
      occurrences,
      relationships: relationships.map((relation) => ({
        id: relationshipId(relation),
        ...relation,
      })),
      classifiedRelationships,
      chains,
      values,
      valueSources,
      questions: questionRows,
      questionOptions,
      chainOrders: [...chainOrderById]
        .map(([id, profileIds]) => ({ id, profileIds }))
        .sort((a, b) => a.id.localeCompare(b.id, "en")),
      questionOrderOptions,
      places: locationData.tables.places,
      narratorPlaceAssertions: locationData.tables.narratorPlaceAssertions,
      profileLocations: locationData.tables.profileLocations,
      narratorCards: cardData.tables.narratorCards,
      cardDateAssertions: cardData.tables.dateAssertions,
      cardGradingFlags: cardData.tables.gradingFlags,
      cardRelationshipSelections: cardData.tables.relationshipSelections,
      cardMemorableFactCandidates: cardData.tables.memorableFactCandidates,
      cardFieldProvenance: cardData.tables.fieldProvenance,
    },
  };
}

function validatePortableDatabase(database) {
  const { metadata, tables } = database;
  if (database.schemaVersion !== 9 || database.format !== "madarij-portable-relational-json") {
    throw new Error("Portable database schema metadata is invalid.");
  }
  const profileById = new Map(tables.profiles.map((profile) => [profile.id, profile]));
  const relationById = new Map(tables.relationships.map((relation) => [relation.id, relation]));
  const classifiedRelationById = new Map(tables.classifiedRelationships.map((relation) => [relation.id, relation]));
  const chainById = new Map(tables.chains.map((chain) => [chain.id, chain]));
  const chainOrderById = new Map(tables.chainOrders.map((order) => [order.id, order]));
  const valueById = new Map(tables.values.map((value) => [value.id, value.text]));
  const slideById = new Map(tables.slides.map((slide) => [slide.id, slide]));
  const occurrenceById = new Map(tables.occurrences.map((occurrence) => [occurrence.id, occurrence]));
  const placeById = new Map(tables.places.map((place) => [place.id, place]));
  const profileLocationById = new Map(tables.profileLocations.map((row) => [row.profileId, row]));
  if (profileById.size !== tables.profiles.length) throw new Error("Duplicate profile primary key.");
  if (relationById.size !== tables.relationships.length) throw new Error("Duplicate relationship primary key.");
  if (classifiedRelationById.size !== tables.classifiedRelationships.length) throw new Error("Duplicate classified-relationship primary key.");
  if (chainById.size !== tables.chains.length) throw new Error("Duplicate chain primary key.");
  if (chainOrderById.size !== tables.chainOrders.length) throw new Error("Duplicate chain-order primary key.");
  if (valueById.size !== tables.values.length) throw new Error("Duplicate value primary key.");
  if (slideById.size !== tables.slides.length) throw new Error("Duplicate slide primary key.");
  if (occurrenceById.size !== tables.occurrences.length) throw new Error("Duplicate occurrence primary key.");
  if (placeById.size !== tables.places.length) throw new Error("Duplicate historical-place primary key.");
  if (profileLocationById.size !== tables.profileLocations.length || profileLocationById.size !== tables.profiles.length) {
    throw new Error("Profile-location table must contain exactly one row per profile.");
  }
  const assertionIds = new Set();
  for (const assertion of tables.narratorPlaceAssertions) {
    if (assertionIds.has(assertion.id)) throw new Error(`${assertion.id}: duplicate narrator-place assertion.`);
    assertionIds.add(assertion.id);
    if (!profileById.has(assertion.profileId)) throw new Error(`${assertion.id}: unknown profile foreign key.`);
    if (assertion.placeId && !placeById.has(assertion.placeId)) throw new Error(`${assertion.id}: unknown historical-place foreign key.`);
    if (assertion.sourceOrderMeaning !== "textual_only_not_chronological") throw new Error(`${assertion.id}: journey/source order semantics are invalid.`);
  }
  const narratorCardById = new Map(tables.narratorCards.map((card) => [card.profileId, card]));
  if (narratorCardById.size !== tables.narratorCards.length || narratorCardById.size !== tables.profiles.length) {
    throw new Error("Narrator-card table must contain exactly one row per profile.");
  }
  const dateAssertionIds = new Set(tables.cardDateAssertions.map((row) => row.id));
  const gradingFlagIds = new Set(tables.cardGradingFlags.map((row) => row.id));
  const cardRelationshipIds = new Set(tables.cardRelationshipSelections.map((row) => row.id));
  const factCandidateIds = new Set(tables.cardMemorableFactCandidates.map((row) => row.id));
  const cardProvenanceIds = new Set(tables.cardFieldProvenance.map((row) => row.id));
  for (const card of tables.narratorCards) {
    if (!profileById.has(card.profileId)) throw new Error(`${card.profileId}: narrator-card profile foreign key is invalid.`);
    if (card.contractVersion !== 2) throw new Error(`${card.profileId}: narrator-card contract version is invalid.`);
    if (!Array.isArray(card.quick.chronology.biographicalStatuses) || !Array.isArray(card.detail.chronology.biographicalStatuses)) throw new Error(`${card.profileId}: narrator-card biographical status fields are invalid.`);
    if (!profileLocationById.has(card.quick.locationProfileId) || !profileLocationById.has(card.detail.locationProfileId)) throw new Error(`${card.profileId}: narrator-card location foreign key is invalid.`);
    for (const id of [card.detail.chronology.deathAssertionId, card.detail.chronology.birthAssertionId]) if (!dateAssertionIds.has(id)) throw new Error(`${card.profileId}: narrator-card date foreign key is invalid.`);
    for (const id of card.detail.grading.flagIds) if (!gradingFlagIds.has(id)) throw new Error(`${card.profileId}: narrator-card grading-flag foreign key is invalid.`);
    for (const id of [...card.detail.teacherSelectionIds, ...card.detail.studentSelectionIds]) if (!cardRelationshipIds.has(id)) throw new Error(`${card.profileId}: narrator-card relationship foreign key is invalid.`);
    for (const id of [...card.detail.memorableFactCandidateIds, ...card.detail.approvedMemorableFactIds]) if (!factCandidateIds.has(id)) throw new Error(`${card.profileId}: narrator-card fact foreign key is invalid.`);
    for (const id of card.detail.provenanceIds) if (!cardProvenanceIds.has(id)) throw new Error(`${card.profileId}: narrator-card provenance foreign key is invalid.`);
  }
  for (const occurrence of tables.occurrences) {
    if (!profileById.has(occurrence.profileId)) throw new Error(`${occurrence.id}: unknown occurrence profile.`);
    if (!slideById.has(occurrence.slideId)) throw new Error(`${occurrence.id}: unknown occurrence slide.`);
  }
  const sourcedValueIds = new Set();
  for (const source of tables.valueSources) {
    if (!valueById.has(source.valueId)) throw new Error(`${source.valueId}: unknown sourced value.`);
    sourcedValueIds.add(source.valueId);
    if (source.entityType === "profile" && !profileById.has(source.entityId)) {
      throw new Error(`${source.valueId}: unknown source profile.`);
    }
    if (source.entityType === "relationship" && !relationById.has(source.entityId)) {
      throw new Error(`${source.valueId}: unknown source relationship.`);
    }
    if (source.entityType === "classifiedRelationship" && !classifiedRelationById.has(source.entityId)) {
      throw new Error(`${source.valueId}: unknown source classified relationship.`);
    }
  }
  if (sourcedValueIds.size !== valueById.size) throw new Error("One or more assessed values lack provenance links.");
  const optionsByQuestion = new Map();
  for (const link of tables.questionOptions) {
    if (!valueById.has(link.valueId)) throw new Error(`${link.questionId}: unknown option value.`);
    const links = optionsByQuestion.get(link.questionId) || [];
    links.push(link);
    optionsByQuestion.set(link.questionId, links);
  }
  const orderOptionsByQuestion = new Map();
  for (const link of tables.questionOrderOptions) {
    if (!chainOrderById.has(link.orderId)) throw new Error(`${link.questionId}: unknown chain-order option.`);
    const links = orderOptionsByQuestion.get(link.questionId) || [];
    links.push(link);
    orderOptionsByQuestion.set(link.questionId, links);
  }
  const questionIds = new Set();
  const allowedTemplates = new Set([
    "source_field_match",
    "famous_identifier_match",
    "teacher_match",
    "student_match",
    "chain_completion",
    "chain_order",
    "chronology_earliest",
    "classified_teacher_match",
  ]);
  const forbiddenQuestionKeys = ["prompt", "evidence", "categoryLabel", "options", "answer", "answerPosition"];
  for (const question of tables.questions) {
    if (questionIds.has(question.id)) throw new Error(`${question.id}: duplicate question primary key.`);
    questionIds.add(question.id);
    if (forbiddenQuestionKeys.some((key) => Object.hasOwn(question, key))) {
      throw new Error(`${question.id}: contains precomposed or denormalized assessment content.`);
    }
    if (!allowedTemplates.has(question.templateId)) throw new Error(`${question.id}: unknown template ID.`);
    const profile = profileById.get(question.profileId);
    if (!profile) throw new Error(`${question.id}: unknown profile foreign key.`);
    if (question.subjectProfileId && !profileById.has(question.subjectProfileId)) {
      throw new Error(`${question.id}: unknown subject profile foreign key.`);
    }
    for (const subjectProfileId of question.subjectProfileIds || []) {
      if (!profileById.has(subjectProfileId)) throw new Error(`${question.id}: unknown subject profile foreign key.`);
    }
    const contextOccurrence = occurrenceById.get(question.contextOccurrenceId);
    if (!contextOccurrence) throw new Error(`${question.id}: unknown context occurrence foreign key.`);
    if (contextOccurrence.profileId !== question.profileId) {
      throw new Error(`${question.id}: context occurrence does not belong to the answer profile.`);
    }
    const valueLinks = (optionsByQuestion.get(question.id) || []).sort((a, b) => a.position - b.position);
    const orderLinks = (orderOptionsByQuestion.get(question.id) || []).sort((a, b) => a.position - b.position);
    const links = question.templateId === "chain_order" ? orderLinks : valueLinks;
    if (links.length !== 4 || links.some((link, index) => link.position !== index)) {
      throw new Error(`${question.id}: option links must contain positions 0 through 3.`);
    }
    if (question.templateId === "chain_order") {
      if (!chainOrderById.has(question.correctOrderId)) throw new Error(`${question.id}: unknown correct chain order.`);
      if (links.filter((link) => link.orderId === question.correctOrderId).length !== 1) {
        throw new Error(`${question.id}: correct chain order must occur exactly once among its options.`);
      }
    } else {
      if (!valueById.has(question.correctValueId)) throw new Error(`${question.id}: unknown correct value.`);
      if (links.filter((link) => link.valueId === question.correctValueId).length !== 1) {
        throw new Error(`${question.id}: correct value must occur exactly once among its options.`);
      }
    }
    const answerText = valueById.get(question.correctValueId);
    if (question.templateId === "source_field_match") {
      if (!question.field || quizFieldValue(question.field, profile[question.field]) !== answerText) {
        throw new Error(`${question.id}: source-field answer does not resolve to its profile value.`);
      }
    } else if (question.templateId === "famous_identifier_match") {
      if (profile.name !== answerText) throw new Error(`${question.id}: identity answer mismatch.`);
      if (!question.clueValueId || valueById.get(question.clueValueId) !== profile.famousIdentifier) {
        throw new Error(`${question.id}: famous-identifier clue mismatch.`);
      }
      if (optionKey(profile.famousIdentifier) === optionKey(profile.name)) throw new Error(`${question.id}: tautological identifier clue.`);
    } else if (question.templateId === "teacher_match" || question.templateId === "student_match") {
      const relation = relationById.get(question.relationId);
      if (!relation) throw new Error(`${question.id}: unknown relationship foreign key.`);
      const expected = question.templateId === "teacher_match" ? relation.teacher : relation.student;
      if (expected !== answerText) throw new Error(`${question.id}: relationship answer mismatch.`);
    } else if (question.templateId === "classified_teacher_match") {
      const relation = classifiedRelationById.get(question.classifiedRelationId);
      if (!relation || relation.teacher !== answerText) throw new Error(`${question.id}: classified teacher answer mismatch.`);
      if (relation.relationshipCode !== question.category) throw new Error(`${question.id}: classified relationship category mismatch.`);
    } else if (question.templateId === "chain_completion") {
      const chain = chainById.get(question.chainId);
      if (!chain || chain.middleId !== question.profileId) throw new Error(`${question.id}: chain middle profile mismatch.`);
      const expected = profileById.get(chain.middleId)?.pptName || profileById.get(chain.middleId)?.name;
      if (expected !== answerText) throw new Error(`${question.id}: chain-completion answer mismatch.`);
    } else if (question.templateId === "chain_order") {
      const chain = chainById.get(question.chainId);
      const order = chainOrderById.get(question.correctOrderId);
      const expected = [chain.studentId, chain.middleId, chain.teacherId];
      if (!order || order.profileIds.join(":") !== expected.join(":")) throw new Error(`${question.id}: chain order mismatch.`);
    } else if (question.templateId === "chronology_earliest") {
      const dateAssertions = question.comparisonDateAssertionIds.map((id) => tables.cardDateAssertions.find((row) => row.id === id));
      if (dateAssertions.some((row) => !row)) throw new Error(`${question.id}: unknown chronology assertion.`);
      const ranges = dateAssertions.map((row) => {
        const years = unique(row.candidatesAh.filter(Number.isFinite)).sort((a, b) => a - b);
        return { min: years[0], max: years.at(-1) };
      });
      if (ranges.some((range, index) => index > 0 && ranges[index - 1].max >= range.min)) {
        throw new Error(`${question.id}: chronology ranges overlap.`);
      }
      const expected = profileById.get(question.comparisonProfileIds[0])?.pptName || profileById.get(question.comparisonProfileIds[0])?.name;
      if (expected !== answerText || question.profileId !== question.comparisonProfileIds[0]) throw new Error(`${question.id}: chronology answer mismatch.`);
    }
  }
  const categoryTotal = Object.values(metadata.categoryCounts).reduce((sum, count) => sum + count, 0);
  if (questionIds.size !== categoryTotal) {
    throw new Error("Question total does not match category metadata.");
  }
  if ([...optionsByQuestion].some(([questionId]) => !questionIds.has(questionId))) {
    throw new Error("Question-option link references an unknown question.");
  }
  if ([...orderOptionsByQuestion].some(([questionId]) => !questionIds.has(questionId))) {
    throw new Error("Question-order-option link references an unknown question.");
  }
}

function buildSlides(contextRows, assetManifest) {
  const contextBySlide = new Map();
  for (const row of contextRows) {
    const slideNumber = Number(row.Slide);
    const rows = contextBySlide.get(slideNumber) || [];
    rows.push(row);
    contextBySlide.set(slideNumber, rows);
  }
  return assetManifest.assets.map((asset) => {
    const rows = (contextBySlide.get(asset.slideNumber) || [])
      .filter((row) => clean(row.Text_Exact))
      .sort((a, b) => Number(a.Y_EMU) - Number(b.Y_EMU) || Number(a.X_EMU) - Number(b.X_EMU));
    const positiveRows = rows.filter((row) => Number(row.Y_EMU) > 0);
    const topY = positiveRows.length ? Number(positiveRows[0].Y_EMU) : Number(rows[0]?.Y_EMU || 0);
    const headings = rows
      .filter((row) => Number(row.Y_EMU) === topY)
      .sort((a, b) => Number(a.X_EMU) - Number(b.X_EMU));
    const subjectExact = clean(headings[0]?.Text_Exact);
    const sectionLabelExact = clean(headings[1]?.Text_Exact);
    if (!subjectExact) throw new Error(`Slide ${asset.slideNumber}: no exact display context found.`);
    return {
      id: `slide-${asset.slideNumber}`,
      number: asset.slideNumber,
      subjectExact,
      sectionLabelExact,
      displayLabel: `Slide ${asset.slideNumber} — ${subjectExact}${sectionLabelExact ? ` — ${sectionLabelExact}` : ""}`,
      imagePath: asset.path,
      imageSha256: asset.sha256,
    };
  });
}

function buildContextOccurrences({
  occurrenceRows,
  trustedIds,
  slides,
  pptNodeRows,
  semanticRelationshipRows,
  boxGeometryRows,
}) {
  const slideByNumber = new Map(slides.map((slide) => [slide.number, slide]));
  const nodeBySlideAndId = new Map(
    pptNodeRows
      .filter((row) => row.Node_ID)
      .map((row) => [`${Number(row.Slide)}::${row.Node_ID}`, row]),
  );
  const semanticBySlideAndNode = new Map(
    semanticRelationshipRows
      .filter((row) => row.SmartArt_Node_ID)
      .map((row) => [`${Number(row.Slide)}::${row.SmartArt_Node_ID}`, row]),
  );
  const smartArtBoxBySlideAndNode = new Map(
    boxGeometryRows
      .filter((row) => row.Target_Type === "smartart" && row.Target_ID)
      .map((row) => [`${Number(row.Slide)}::${row.Target_ID}`, row]),
  );
  const shapeBoxesBySlideAndText = new Map();
  for (const row of boxGeometryRows.filter((item) => item.Target_Type === "shape" && clean(item.Text_Exact))) {
    const key = `${Number(row.Slide)}::${clean(row.Text_Exact)}`;
    const values = shapeBoxesBySlideAndText.get(key) || [];
    values.push(row);
    shapeBoxesBySlideAndText.set(key, values);
  }
  const occurrences = [];
  for (const row of occurrenceRows) {
    if (!row.selected_ar_sanad_id || !trustedIds.has(row.selected_ar_sanad_id)) continue;
    if (!independentMethods.has(row.match_method)) continue;
    for (const slideNumber of splitSlideNumbers(row.slide)) {
      const slide = slideByNumber.get(slideNumber);
      if (!slide) continue;
      const node = nodeBySlideAndId.get(`${slideNumber}::${row.node_id}`);
      const semantic = semanticBySlideAndNode.get(`${slideNumber}::${row.node_id}`);
      const directBox = row.node_id
        ? smartArtBoxBySlideAndNode.get(`${slideNumber}::${row.node_id}`)
        : null;
      const subjectBoxes = shapeBoxesBySlideAndText.get(`${slideNumber}::${slide.subjectExact}`) || [];
      const box = directBox || (row.source_type === "Section subject" && subjectBoxes.length === 1 ? subjectBoxes[0] : null);
      if (!box) throw new Error(`${row.occurrence_id} on slide ${slideNumber}: no deterministic PowerPoint box geometry.`);
      occurrences.push({
        id: `occurrence-${row.occurrence_id}-slide-${slideNumber}`,
        sourceOccurrenceId: row.occurrence_id,
        profileId: Number(row.selected_ar_sanad_id),
        slideId: slide.id,
        sourceType: clean(row.source_type),
        role: clean(row.role),
        rawName: clean(row.raw_name),
        nodeId: clean(row.node_id),
        diagramId: clean(node?.Diagram) || diagramIdFromPath(semantic?.Diagram_XML),
        path: clean(node?.Path) || clean(row.path),
        subjectExact: clean(semantic?.Subject_Exact) || slide.subjectExact,
        sectionLabelExact: clean(semantic?.Relationship_Label) || slide.sectionLabelExact,
        highlight: {
          boxId: clean(box.Box_ID),
          targetType: clean(box.Target_Type),
          targetId: clean(box.Target_ID),
          textExact: clean(box.Text_Exact),
          x: Number(box.X_Pct),
          y: Number(box.Y_Pct),
          width: Number(box.Width_Pct),
          height: Number(box.Height_Pct),
          resolutionMethod: directBox ? "smartart_node_id" : "unique_exact_section_subject_shape",
        },
      });
    }
  }
  occurrences.sort((a, b) => a.id.localeCompare(b.id, "en"));
  if (new Set(occurrences.map((row) => row.id)).size !== occurrences.length) {
    throw new Error("Duplicate occurrence context primary key.");
  }
  const coveredProfiles = new Set(occurrences.map((row) => String(row.profileId)));
  const uncovered = [...trustedIds].filter((id) => !coveredProfiles.has(id));
  if (uncovered.length) throw new Error(`Trusted profiles without slide context: ${uncovered.join(", ")}`);
  return occurrences;
}

function compareContextOccurrences(a, b) {
  const typeRank = (value) => value === "Section subject" ? 0 : 1;
  return typeRank(a.sourceType) - typeRank(b.sourceType) ||
    Number(a.slideId.replace("slide-", "")) - Number(b.slideId.replace("slide-", "")) ||
    a.id.localeCompare(b.id, "en");
}

function diagramIdFromPath(value) {
  return String(value || "").match(/data(\d+)\.xml$/)?.[1] || "";
}

function splitSlideNumbers(value) {
  return String(value || "")
    .split(/\s*,\s*/)
    .map((part) => Number(part.trim()))
    .filter((number) => Number.isInteger(number) && number > 0);
}

function relationshipId(relation) {
  return `relationship-${relation.teacherId}-${relation.studentId}`;
}

function validateQuestionPolicy(policy) {
  const expected = new Set([
    "chain_completion",
    "chain_order",
    "chronology_compare",
    "teacher_companion",
    "teacher_successor",
    "teacher",
    "student",
    "death",
    "tabaqa",
    "grade",
    "famous_identifier",
    "kunya",
    "nasab",
    "identity",
  ]);
  if (policy?.schemaVersion !== 1 || !policy.questionTypes || typeof policy.questionTypes !== "object") {
    throw new Error("Question-type policy schema is invalid.");
  }
  const actual = new Set(Object.keys(policy.questionTypes));
  const missing = [...expected].filter((key) => !actual.has(key));
  const unknown = [...actual].filter((key) => !expected.has(key));
  if (missing.length || unknown.length) {
    throw new Error(`Question-type policy keys are invalid. Missing: ${missing.join(", ") || "none"}; unknown: ${unknown.join(", ") || "none"}.`);
  }
  for (const [key, value] of Object.entries(policy.questionTypes)) {
    if (!value || typeof value.enabled !== "boolean") throw new Error(`${key}: enabled must be a boolean.`);
  }
  return policy;
}

function buildFamousIdentifier({ canonicalName, pptRawNames, kunya, shuhra }) {
  const rawNames = String(pptRawNames || "").split(" | ").map(clean).filter(Boolean);
  const kunyaCandidates = String(kunya || "")
    .split(/(?:،|,|؛|;|\s+ويقال\s*:|\s+وقيل\s*:)/)
    .map((part) => part.replace(/[()\[\]{}:.]/g, " ").trim())
    .filter((part) => /^(?:أبو|أبي|أبا)\s+/.test(part));
  const curriculumKunya = rawNames.find((rawName) =>
    kunyaCandidates.some((candidate) => optionKey(rawName) === optionKey(candidate)),
  );
  if (curriculumKunya && materiallyDifferentIdentifier(curriculumKunya, canonicalName)) {
    return { value: curriculumKunya, basis: "powerpoint_kunya" };
  }
  if (valid(shuhra) && materiallyDifferentIdentifier(shuhra, canonicalName)) {
    return { value: shuhra, basis: "repository_shuhra" };
  }
  return null;
}

function materiallyDifferentIdentifier(identifier, canonicalName) {
  const clue = optionKey(identifier);
  const answer = optionKey(canonicalName);
  return Boolean(clue && answer && clue !== answer && !answer.includes(clue) && !clue.includes(answer));
}

function buildSameSlideChains(relationships, profiles) {
  const profileIds = new Set(profiles.map((profile) => profile.id));
  const chains = new Map();
  for (const first of relationships) {
    for (const second of relationships) {
      if (first.studentId !== second.teacherId) continue;
      if (![first.teacherId, first.studentId, second.studentId].every((id) => profileIds.has(id))) continue;
      for (const firstAnchor of first.anchors) {
        const secondAnchor = second.anchors.find((anchor) => anchor.contextSlideId === firstAnchor.contextSlideId);
        if (!secondAnchor) continue;
        const id = `chain-${first.teacherId}-${first.studentId}-${second.studentId}-${firstAnchor.contextSlideId}`;
        chains.set(id, {
          id,
          teacherId: first.teacherId,
          middleId: first.studentId,
          studentId: second.studentId,
          relationshipIds: [relationshipId(first), relationshipId(second)],
          sourceRelationshipIds: [firstAnchor.sourceRelationshipId, secondAnchor.sourceRelationshipId],
          slideId: firstAnchor.contextSlideId,
          teacherOccurrenceId: firstAnchor.teacherOccurrenceId,
          middleOccurrenceId: firstAnchor.studentOccurrenceId,
          studentOccurrenceId: secondAnchor.studentOccurrenceId,
        });
      }
    }
  }
  return [...chains.values()].sort((a, b) => a.id.localeCompare(b.id, "en"));
}

function buildClassifiedRelationships({
  profiles,
  confirmedRelationships,
  pptRelationshipRows,
  occurrenceRows,
  occurrences,
}) {
  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const confirmedPairs = new Set(confirmedRelationships.map((row) => `${row.teacherId}:${row.studentId}`));
  const profilesByPowerPointName = new Map();
  for (const profile of profiles) {
    for (const label of unique([profile.pptName, profile.pptRawName].filter(valid))) {
      const key = optionKey(label);
      const values = profilesByPowerPointName.get(key) || [];
      if (!values.some((candidate) => candidate.id === profile.id)) values.push(profile);
      profilesByPowerPointName.set(key, values);
    }
  }
  const rawOccurrenceBySlideAndNodeId = new Map(
    occurrenceRows
      .filter((row) => row.node_id)
      .map((row) => [`${Number(row.slide)}::${row.node_id}`, row]),
  );
  const subjectRowsBySlide = new Map();
  for (const row of occurrenceRows.filter((item) => item.source_type === "Section subject" && independentlyResolves(item, item.selected_ar_sanad_id))) {
    for (const slideNumber of splitSlideNumbers(row.slide)) {
      const values = subjectRowsBySlide.get(slideNumber) || [];
      values.push(row);
      subjectRowsBySlide.set(slideNumber, values);
    }
  }
  const builtBySlideAndNode = new Map(
    occurrences.filter((row) => row.nodeId).map((row) => [`${row.slideId}::${row.nodeId}`, row]),
  );
  const builtBySourceAndSlide = new Map(
    occurrences.map((row) => [`${row.sourceOccurrenceId}::${row.slideId}`, row]),
  );
  const grouped = new Map();
  for (const source of pptRelationshipRows.filter((row) => ["teacher_companion", "teacher_successor"].includes(row.Category))) {
    const slideNumber = Number(source.Slide);
    const teacherRaw = rawOccurrenceBySlideAndNodeId.get(`${slideNumber}::${source.Source_Node_ID}`);
    if (!teacherRaw || !independentlyResolves(teacherRaw, teacherRaw.selected_ar_sanad_id)) continue;
    const subjectOccurrenceCandidates = (subjectRowsBySlide.get(slideNumber) || []).filter((row) =>
      optionKey(row.raw_name) === optionKey(source.Section_Subject),
    );
    const subjectOccurrenceRaw = subjectOccurrenceCandidates.length === 1 ? subjectOccurrenceCandidates[0] : null;
    const subjectProfileCandidates = subjectOccurrenceRaw
      ? [profileById.get(Number(subjectOccurrenceRaw.selected_ar_sanad_id))].filter(Boolean)
      : (profilesByPowerPointName.get(optionKey(source.Section_Subject)) || []);
    if (subjectProfileCandidates.length !== 1) continue;
    const subjectProfile = subjectProfileCandidates[0];
    const teacherId = Number(teacherRaw.selected_ar_sanad_id);
    const studentId = subjectProfile.id;
    if (!profileById.has(teacherId) || !profileById.has(studentId)) continue;
    const repositoryConfirmed = confirmedPairs.has(`${teacherId}:${studentId}`);
    const slideId = `slide-${slideNumber}`;
    const teacherOccurrence = builtBySlideAndNode.get(`${slideId}::${source.Source_Node_ID}`);
    const studentOccurrence = subjectOccurrenceRaw
      ? builtBySourceAndSlide.get(`${subjectOccurrenceRaw.occurrence_id}::${slideId}`)
      : null;
    if (!teacherOccurrence) continue;
    const id = `classified-${source.Category}-${teacherId}-${studentId}`;
    const existing = grouped.get(id) || {
      id,
      relationshipCode: source.Category,
      teacherId,
      teacher: profileById.get(teacherId).pptName || profileById.get(teacherId).name,
      studentId,
      student: profileById.get(studentId).pptName || profileById.get(studentId).name,
      evidenceBasis: "powerpoint_semantic_relationship",
      repositoryConfirmed,
      anchors: [],
    };
    existing.anchors.push({
      sourceRelationshipId: source.Relationship_ID,
      contextSlideId: slideId,
      teacherOccurrenceId: teacherOccurrence.id,
      ...(studentOccurrence ? { studentOccurrenceId: studentOccurrence.id } : {}),
    });
    grouped.set(id, existing);
  }
  return [...grouped.values()].map((relation) => {
    relation.anchors.sort((a, b) => Number(a.contextSlideId.replace("slide-", "")) - Number(b.contextSlideId.replace("slide-", "")) || a.sourceRelationshipId.localeCompare(b.sourceRelationshipId, "en"));
    return { ...relation, ...relation.anchors[0] };
  }).sort((a, b) => a.id.localeCompare(b.id, "en"));
}

function profileDisplayName(profileId, profiles) {
  const profile = profiles.find((candidate) => candidate.id === profileId);
  if (!profile) throw new Error(`Unknown profile ${profileId}.`);
  return profile.pptName || profile.name;
}

function permutations(values) {
  if (values.length <= 1) return [values];
  return values.flatMap((value, index) =>
    permutations(values.filter((_, candidateIndex) => candidateIndex !== index)).map((rest) => [value, ...rest]),
  );
}

function deterministicSortObjects(values, key, seed) {
  return [...values].sort((a, b) => hash(`${seed}:${key(a)}`).localeCompare(hash(`${seed}:${key(b)}`)));
}

function nonOverlappingChronologyGroups(candidates, size) {
  const groups = [];
  let cursor = 0;
  while (cursor < candidates.length) {
    const group = [candidates[cursor]];
    let scan = cursor + 1;
    while (scan < candidates.length && group.length < size) {
      if (group.at(-1).max < candidates[scan].min) group.push(candidates[scan]);
      scan += 1;
    }
    if (group.length === size) {
      groups.push(group);
      cursor = candidates.indexOf(group.at(-1)) + 1;
    } else break;
  }
  return groups;
}

function makeOptions(answer, pool, seed, excluded = []) {
  const answerKey = optionKey(answer);
  const excludedKeys = new Set([answerKey, ...[...(excluded || [])].map(optionKey)]);
  const alternatives = uniqueByOptionKey(pool)
    .filter((value) => !excludedKeys.has(optionKey(value)))
    .sort(
      (a, b) =>
        Math.abs(a.length - answer.length) - Math.abs(b.length - answer.length) ||
        hash(`${seed}:${a}`).localeCompare(hash(`${seed}:${b}`)),
    );
  const selected = alternatives.slice(0, 3);
  return deterministicSort([answer, ...selected], `${seed}:options`);
}

function deterministicSort(values, seed) {
  return [...values].sort((a, b) => hash(`${seed}:${a}`).localeCompare(hash(`${seed}:${b}`)));
}

function hash(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function fileDigest(value) {
  return hash(value);
}

function firstExpression(value) {
  return clean(String(value || "").split(" | ")[0]);
}

function quizFieldValue(field, value) {
  const raw = clean(value);
  if (!raw) return "";
  const limits = { kunya: 100, nasab: 100, death: 100, tabaqa: 60, grade: 100 };
  return raw.length <= (limits[field] || 100) ? raw : "";
}

function preferredCurriculumName(values) {
  return uniqueByOptionKey(values).sort(
    (a, b) => a.length - b.length || a.localeCompare(b, "ar"),
  )[0] || "";
}

function independentlyResolves(row, expectedId) {
  return Boolean(
    row &&
      Number(row.selected_ar_sanad_id) === Number(expectedId) &&
      independentMethods.has(row.match_method),
  );
}

function splitIds(value) {
  return String(value || "")
    .split(/\s*,\s*/)
    .map((id) => id.trim())
    .filter(Boolean);
}

function groupRelationLabels(relations, groupKey, labelKey) {
  const grouped = new Map();
  for (const relation of relations) {
    const values = grouped.get(relation[groupKey]) || new Set();
    values.add(relation[labelKey]);
    grouped.set(relation[groupKey], values);
  }
  return grouped;
}

function optionKey(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]/gu, "")
    .toLowerCase();
}

function uniqueByOptionKey(values) {
  const seen = new Set();
  return values.filter((value) => {
    if (!valid(value)) return false;
    const key = optionKey(value);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

function validateQuestionBank({
  questions,
  allProfiles,
  eligibleRelationships,
  allRelationships,
  classifiedRelationships,
  chains,
  cardData,
}) {
  const profileIds = new Set(allProfiles.map((profile) => profile.id));
  const profileById = new Map(allProfiles.map((profile) => [profile.id, profile]));
  const classifiedById = new Map(classifiedRelationships.map((relation) => [relation.id, relation]));
  const chainById = new Map(chains.map((chain) => [chain.id, chain]));
  const dateAssertionById = new Map(cardData.tables.dateAssertions.map((row) => [row.id, row]));
  const eligiblePairs = new Set(
    eligibleRelationships.map((relation) => `${relation.teacherId}:${relation.studentId}`),
  );
  const allPairs = new Set(
    allRelationships.map((relation) => `${relation.teacherId}:${relation.studentId}`),
  );
  for (const question of questions) {
    if (!profileIds.has(question.profileId)) throw new Error(`${question.id}: unknown profile.`);
    const options = question.orderOptions || question.options;
    if (options.length !== 4) throw new Error(`${question.id}: must have four options.`);
    if (question.answer < 0 || question.answer > 3) throw new Error(`${question.id}: invalid answer.`);
    const optionKeys = question.orderOptions ? options.map((option) => option.join(":")) : options.map(optionKey);
    if (new Set(optionKeys).size !== 4) {
      throw new Error(`${question.id}: normalized duplicate options.`);
    }
    if (!question.orderOptions && options.some((option) => option.length > 100)) {
      throw new Error(`${question.id}: option exceeds the 100-character assessment limit.`);
    }
    if (question.templateId === "famous_identifier_match") {
      const profile = profileById.get(question.profileId);
      if (!materiallyDifferentIdentifier(question.clue, profile.name)) throw new Error(`${question.id}: famous identifier exposes the answer.`);
    }
    if (question.templateId === "chain_completion" || question.templateId === "chain_order") {
      const chain = chainById.get(question.chainId);
      if (!chain) throw new Error(`${question.id}: unknown chain.`);
      if (question.profileId !== chain.middleId) throw new Error(`${question.id}: answer card must be the chain middle narrator.`);
      if (question.templateId === "chain_completion") {
        const expected = profileById.get(chain.middleId).pptName || profileById.get(chain.middleId).name;
        if (options[question.answer] !== expected) throw new Error(`${question.id}: chain-completion answer is invalid.`);
      } else {
        const expected = [chain.studentId, chain.middleId, chain.teacherId].join(":");
        if (options[question.answer].join(":") !== expected) throw new Error(`${question.id}: chain-order answer is invalid.`);
      }
    }
    if (question.templateId === "chronology_earliest") {
      const ranges = question.comparisonDateAssertionIds.map((id) => {
        const assertion = dateAssertionById.get(id);
        const years = unique((assertion?.candidatesAh || []).filter(Number.isFinite)).sort((a, b) => a - b);
        if (!years.length) throw new Error(`${question.id}: missing numeric chronology evidence.`);
        return { min: years[0], max: years.at(-1) };
      });
      if (ranges.some((range, index) => index > 0 && ranges[index - 1].max >= range.min)) {
        throw new Error(`${question.id}: chronology comparison is ambiguous.`);
      }
      const expected = profileById.get(question.comparisonProfileIds[0]).pptName || profileById.get(question.comparisonProfileIds[0]).name;
      if (options[question.answer] !== expected) throw new Error(`${question.id}: chronology answer is invalid.`);
    }
    if (question.templateId === "classified_teacher_match") {
      const classified = classifiedById.get(question.classifiedRelationId);
      if (!classified || classified.teacher !== options[question.answer]) throw new Error(`${question.id}: classified teacher answer is invalid.`);
      const validAlternativeLabels = new Set(
        classifiedRelationships
          .filter((relation) => relation.relationshipCode === classified.relationshipCode && relation.studentId === classified.studentId)
          .map((relation) => optionKey(relation.teacher)),
      );
      options.forEach((option, index) => {
        if (index !== question.answer && validAlternativeLabels.has(optionKey(option))) {
          throw new Error(`${question.id}: distractor is another valid classified teacher.`);
        }
      });
    }
    const relationMatch = question.id.match(/^(teacher|student)-(\d+)-(\d+)$/);
    if (!relationMatch) continue;
    const [, type, teacherId, studentId] = relationMatch;
    if (!eligiblePairs.has(`${teacherId}:${studentId}`)) {
      throw new Error(`${question.id}: relationship is not independently anchored.`);
    }
    const alternativeIds = allRelationships.filter((relation) =>
      type === "teacher"
        ? relation.studentId === Number(studentId)
        : relation.teacherId === Number(teacherId),
    );
    const alternativeLabels = new Set(
      alternativeIds.map((relation) => optionKey(type === "teacher" ? relation.teacher : relation.student)),
    );
    options.forEach((option, index) => {
      if (index !== question.answer && alternativeLabels.has(optionKey(option))) {
        throw new Error(`${question.id}: distractor is another confirmed relationship answer.`);
      }
    });
    if (!allPairs.has(`${teacherId}:${studentId}`)) {
      throw new Error(`${question.id}: relationship is absent from the confirmed source graph.`);
    }
  }
}

function clean(value) {
  const text = String(value || "").trim();
  return text === "-" ? "" : text;
}

function buildKunyaPromptName(name, kunya) {
  const nameTokens = clean(name).split(/\s+/).filter(Boolean);
  const candidates = clean(kunya)
    .split(/(?:،|,|؛|;|\s+ويقال\s*:|\s+وقيل\s*:)/)
    .map((part) => part.replace(/^.*?(?=(?:أبو|أبي|أبا)\s)/, "").replace(/[()\[\]{}:.]/g, " ").trim())
    .filter((part) => /^(?:أبو|أبي|أبا)\s+/.test(part))
    .map((part) => part.split(/\s+/).filter(Boolean));
  const normalizedName = nameTokens.map(normalizeKunyaToken);
  const spans = [];
  for (const candidate of candidates) {
    const normalizedCandidate = candidate.map(normalizeKunyaToken);
    let found = false;
    for (let length = normalizedCandidate.length; length >= 2 && !found; length -= 1) {
      for (let start = 0; start <= normalizedName.length - length; start += 1) {
        if (normalizedCandidate.slice(0, length).every((token, offset) => token === normalizedName[start + offset])) {
          spans.push({ start, length });
          found = true;
          break;
        }
      }
    }
  }
  if (!spans.length) return clean(name);
  spans.sort((a, b) => b.length - a.length || a.start - b.start);
  const selected = spans[0];
  const result = nameTokens.filter((_, index) => index < selected.start || index >= selected.start + selected.length).join(" ");
  if (selected.start === 0 || /^(?:بن|ابن|بنت)\s/.test(result) || result.split(/\s+/).length < 2) return "";
  return result;
}

function normalizeKunyaToken(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u064B-\u065F\u0670]/g, "")
    .replace(/[إأآٱ]/g, "ا")
    .replace(/^(?:ابي|ابا)$/, "ابو")
    .replace(/[^\u0621-\u064A]/g, "");
}

function valid(value) {
  return Boolean(clean(value));
}

function unique(values) {
  return [...new Set(values.filter(valid))];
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
  return rows.filter((candidate) => candidate.some(Boolean));
}

function rowsToObjects(rows) {
  const headers = rows[0];
  return rows.slice(1).map((row) =>
    Object.fromEntries(headers.map((header, index) => [header, row[index] || ""])),
  );
}
