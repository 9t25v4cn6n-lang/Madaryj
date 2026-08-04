#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const OUTPUT_DIR = path.join(ROOT, "outputs", "narrator_card_feasibility");
const INPUTS = {
  rawNarrators: path.join(ROOT, "data", "raw", "ar_sanad", "Narrators data.csv"),
  narrators: path.join(ROOT, "generated", "v2", "run1", "structured_context", "narrators.csv"),
  relationships: path.join(ROOT, "generated", "v2", "run1", "structured_context", "relationships_confirmed.csv"),
  occurrences: path.join(ROOT, "data", "input", "ppt_occurrences.csv"),
  pptRelationships: path.join(ROOT, "data", "input", "ppt_relationships.csv"),
  siteDatabase: path.join(ROOT, "site", "quiz-database.json"),
  sourceManifest: path.join(ROOT, "data", "raw", "ar_sanad", "source_manifest.json"),
};

const inputBytes = Object.fromEntries(
  await Promise.all(Object.entries(INPUTS).map(async ([key, file]) => [key, await fs.readFile(file)])),
);
const narrators = rowsToObjects(parseCsv(inputBytes.narrators.toString("utf8")))
  .filter((row) => row.evidence_tier.startsWith("A"));
const rawNarrators = rowsToObjects(parseCsv(inputBytes.rawNarrators.toString("utf8")));
const relationships = rowsToObjects(parseCsv(inputBytes.relationships.toString("utf8")));
const occurrences = rowsToObjects(parseCsv(inputBytes.occurrences.toString("utf8")));
const pptRelationships = rowsToObjects(parseCsv(inputBytes.pptRelationships.toString("utf8")));
const siteDatabase = JSON.parse(inputBytes.siteDatabase.toString("utf8"));
const sourceManifest = JSON.parse(inputBytes.sourceManifest.toString("utf8"));

assert(narrators.length === 167, `Expected 167 Tier A narrators, found ${narrators.length}`);
assert(rawNarrators.length === 18_298, `Expected 18,298 raw narrators, found ${rawNarrators.length}`);

const narratorById = new Map(narrators.map((row) => [row.source_id, row]));
const rawNarratorById = new Map(rawNarrators.map((row) => [row.id, row]));
const tierAIds = new Set(narratorById.keys());
const trustedRelationships = relationships.filter(
  (row) => tierAIds.has(row.teacher_ar_sanad_id) && tierAIds.has(row.student_ar_sanad_id),
);
const strictRelationships = siteDatabase.tables.relationships;
const siteProfiles = new Map(siteDatabase.tables.profiles.map((row) => [String(row.id), row]));
const siteOccurrences = siteDatabase.tables.occurrences;
const strictRelationshipIds = new Set(strictRelationships.map((row) => row.sourceRelationshipId));
const occurrencesByProfile = groupBy(siteOccurrences, (row) => String(row.profileId));

const incoming = groupBy(trustedRelationships, (row) => row.student_ar_sanad_id);
const outgoing = groupBy(trustedRelationships, (row) => row.teacher_ar_sanad_id);
const strictIncoming = groupBy(strictRelationships, (row) => String(row.studentId));
const strictOutgoing = groupBy(strictRelationships, (row) => String(row.teacherId));

let profileById;

async function main() {
const profiles = narrators.map((row) => analyzeNarrator(row));
profileById = new Map(profiles.map((row) => [row.profile_id, row]));

for (const profile of profiles) {
  const relationshipAnalysis = analyzeRelationships(profile.profile_id);
  Object.assign(profile, relationshipAnalysis.flat);
  profile.relationships = relationshipAnalysis.payload;
  const facts = selectMemorableFacts(narratorById.get(profile.profile_id), profile);
  profile.fact_count = facts.length;
  profile.fact_display_state = facts.length ? "pilot_with_review" : "omit";
  profile.memorable_facts = facts;
  profile.overall_score = calculateOverallScore(profile);
}

const ranked = [...profiles].sort((a, b) => b.overall_score - a.overall_score || numericId(a) - numericId(b));
const examples = selectExamples(ranked);
const examplePayloads = examples.map(({ cohort, profile }) => buildExamplePayload(cohort, profile));

const exceptionRows = buildExceptions(profiles);
const summary = buildSummary(profiles, exceptionRows, examplePayloads);
const scorecard = buildScorecard(profiles);
const effort = buildEffortEstimate(profiles, exceptionRows);
summary.effort = effort;
validateAnalysis(profiles, scorecard, examplePayloads, summary);

await fs.mkdir(OUTPUT_DIR, { recursive: true });
await Promise.all([
  writeCsv(path.join(OUTPUT_DIR, "tier_a_feasibility.csv"), profiles.map(flattenProfile)),
  writeCsv(path.join(OUTPUT_DIR, "five_pillar_scorecard.csv"), scorecard),
  writeCsv(path.join(OUTPUT_DIR, "exceptions.csv"), exceptionRows),
  fs.writeFile(path.join(OUTPUT_DIR, "summary.json"), stableJson(summary), "utf8"),
  fs.writeFile(path.join(OUTPUT_DIR, "fifteen_example_payloads.json"), stableJson({ examples: examplePayloads }), "utf8"),
  fs.writeFile(path.join(OUTPUT_DIR, "executive_decision_brief.md"), executiveBrief(summary, scorecard), "utf8"),
  fs.writeFile(path.join(OUTPUT_DIR, "README.md"), outputReadme(summary), "utf8"),
]);

const outputFiles = (await fs.readdir(OUTPUT_DIR)).filter((file) => file !== "manifest.json");
const manifest = {
  schema_version: 1,
  population: { tier: "A", narrators: profiles.length },
  rules_version: "narrator-card-feasibility/v1",
  inputs: Object.fromEntries(
    Object.entries(INPUTS).map(([key, file]) => [key, {
      file: path.relative(ROOT, file),
      sha256: sha256(inputBytes[key]),
    }]),
  ),
  source_pin: {
    repository: sourceManifest.repository,
    commit: sourceManifest.commit,
    sha256: sourceManifest.sha256,
  },
  outputs: Object.fromEntries(
    await Promise.all(outputFiles.map(async (file) => {
      const bytes = await fs.readFile(path.join(OUTPUT_DIR, file));
      return [file, { bytes: bytes.length, sha256: sha256(bytes) }];
    })),
  ),
  deterministic_rules: ruleDocumentation(),
  effort_model: effort.model,
};
await fs.writeFile(path.join(OUTPUT_DIR, "manifest.json"), stableJson(manifest), "utf8");

console.log(stableJson({
  output_directory: path.relative(ROOT, OUTPUT_DIR),
  population: profiles.length,
  scorecard,
  key_counts: summary.counts,
  examples: examplePayloads.map((row) => ({ cohort: row.cohort, profile_id: row.profileId, name: row.identity.frontend.displayName })),
}));
}

function analyzeNarrator(row) {
  const profileId = row.source_id;
  const siteProfile = siteProfiles.get(profileId);
  const displayName = clean(siteProfile?.pptName) || firstExpression(row.ppt_corrected_names) || clean(row.source_name);
  const canonicalName = clean(row.source_name);
  const kunya = analyzeKunya(row.source_kunia);
  const descriptor = selectDescriptor(row.source_nasab, displayName);
  const death = parseDateAssertion(row.source_death_year);
  const birth = parseDateAssertion(row.source_birth_year);
  const tabaqaPresent = present(row.source_tabaqa);
  const geography = analyzeGeography(row);
  const grading = analyzeGrade(row.source_Ibnhajar_rank, row.source_zahabi_rank);

  return {
    profile_id: profileId,
    source_row_number: row.source_row_number,
    evidence_tier: row.evidence_tier,
    display_name: displayName,
    canonical_name: canonicalName,
    display_name_available: Boolean(displayName),
    canonical_name_available: Boolean(canonicalName),
    kunya_raw: cleanMissing(row.source_kunia),
    kunya_primary: kunya.primary,
    kunya_alternatives: kunya.alternatives,
    kunya_available: Boolean(kunya.primary),
    nasab_raw: cleanMissing(row.source_nasab),
    useful_descriptor: descriptor,
    useful_descriptor_available: Boolean(descriptor),
    tabaqa_raw: cleanMissing(row.source_tabaqa),
    tabaqa_available: tabaqaPresent,
    death_raw: cleanMissing(row.source_death_year),
    death_available: present(row.source_death_year),
    death_display: death.display,
    death_parse_status: death.status,
    death_candidates: death.candidates,
    birth_raw: cleanMissing(row.source_birth_year),
    birth_available: present(row.source_birth_year),
    birth_display: birth.display,
    birth_parse_status: birth.status,
    birth_candidates: birth.candidates,
    identity_complete_core: Boolean(displayName && canonicalName && tabaqaPresent && present(row.source_death_year)),
    identity_display_state: displayName && canonicalName ? "show" : "review",
    ...geography.flat,
    geography,
    ...grading.flat,
    grading,
    ppt_occurrence_count: (occurrencesByProfile.get(profileId) || []).length,
    ppt_slides: clean(row.ppt_slides),
    provenance_dataset: "data/raw/ar_sanad/Narrators data.csv",
    provenance_source_id: profileId,
    provenance_source_row: row.source_row_number,
    provenance_commit: row.source_repository_commit,
  };
}

function analyzeKunya(raw) {
  if (!present(raw)) return { primary: "", alternatives: [] };
  const parts = clean(raw)
    .replaceAll("، ويقال :", "|ويقال:")
    .replaceAll("، ويقال:", "|ويقال:")
    .replaceAll(" ، وقيل :", "|وقيل:")
    .replaceAll("، وقيل :", "|وقيل:")
    .replaceAll(" ، ", "|")
    .split("|")
    .map((value) => value.replace(/^(?:ويقال|وقيل)\s*:\s*/, "").trim())
    .filter(Boolean);
  return { primary: parts[0] || clean(raw), alternatives: unique(parts.slice(1)) };
}

function selectDescriptor(rawNasab, displayName) {
  if (!present(rawNasab)) return "";
  const excluded = new Set(["الحافظ", "مولاهم", "مولى", "القاضي", "الإمام", "الفقيه", "العابد", "الزاهد"]);
  const nameNorm = normalizeArabic(displayName);
  const tokens = clean(rawNasab).split(/[،,؛;]/).map((value) => value.trim()).filter(Boolean);
  const locationBearing = tokens.find((value) => NISBAH_PLACES.some(([nisbah]) => normalizeArabic(value).includes(normalizeArabic(nisbah))));
  const candidate = locationBearing || tokens.find((value) =>
    value.length >= 4 && value.length <= 32 && !excluded.has(value) && !value.includes("وقيل") && !nameNorm.includes(normalizeArabic(value)),
  );
  return candidate || "";
}

function parseDateAssertion(raw) {
  if (!present(raw)) return { status: "missing", display: "", candidates: [] };
  const value = clean(raw);
  const candidates = unique([...value.matchAll(/(?<!\d)(\d{1,3})(?!\d)/g)].map((match) => Number(match[1])))
    .filter((year) => year >= 1 && year <= 400)
    .sort((a, b) => a - b);
  const narrative = /(خلافة|عهد|حدود|بعد|قبل|بضع|أيام|سنة من الهجرة|ولد على)/.test(value);
  if (!candidates.length) return { status: "narrative", display: value, candidates: [] };
  if (narrative) return { status: "narrative_with_candidates", display: value, candidates };
  if (candidates.length === 1) return { status: "single_numeric", display: `${candidates[0]} هـ`, candidates };
  const min = candidates[0];
  const max = candidates.at(-1);
  return {
    status: "multiple_numeric",
    display: max - min <= 5 ? `${min}–${max} هـ` : `أقوال بين ${min} و${max} هـ`,
    candidates,
  };
}

function analyzeGeography(row) {
  const assertions = [];
  const unresolvedFragments = [];
  for (const [field, role] of [
    ["source_living_city", "residence"],
    ["source_death_city", "death"],
    ["source_journey_city", "journey"],
  ]) {
    if (!present(row[field])) continue;
    const sourceValue = clean(row[field]);
    const found = extractPlaces(sourceValue);
    for (const place of found) assertions.push({ ...place, role, evidence: "explicit", source_field: field, raw: sourceValue });
    if (!found.length) unresolvedFragments.push(`${field}:${sourceValue}`);
  }

  const inferredOrigins = extractNisbahPlaces(row.source_nasab)
    .filter((place) => !assertions.some((assertion) => assertion.place_id === place.place_id))
    .map((place) => ({ ...place, role: "association_from_nisbah", evidence: "inferred", source_field: "source_nasab", raw: clean(row.source_nasab) }));
  assertions.push(...inferredOrigins);

  const explicit = assertions.filter((row) => row.evidence === "explicit");
  const explicitIds = unique(explicit.map((row) => row.place_id));
  const inferredIds = unique(inferredOrigins.map((row) => row.place_id));
  const roleCount = new Map();
  for (const assertion of explicit) {
    if (!roleCount.has(assertion.place_id)) roleCount.set(assertion.place_id, new Set());
    roleCount.get(assertion.place_id).add(assertion.role);
  }
  const ranked = [...roleCount.entries()].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0], "ar"));
  const dominant = explicitIds.length === 1
    ? explicitIds[0]
    : ranked.length && ranked[0][1].size >= 2 && ranked[0][1].size > (ranked[1]?.[1].size || 0)
      ? ranked[0][0]
      : "";
  const disputed = [row.source_living_city, row.source_death_city, row.source_journey_city]
    .filter(present).some((value) => /(وقيل|\sأو\s|أو :|قال )/.test(value));
  const usableMap = explicitIds.length > 0;
  const derivedMap = !usableMap && inferredIds.length > 0;
  const reviewNeeded = Boolean(unresolvedFragments.length || disputed || (explicitIds.length > 1 && !dominant) || derivedMap);
  const state = usableMap ? (reviewNeeded ? "pilot_with_review" : "show") : derivedMap ? "review" : "omit";

  return {
    flat: {
      explicit_location_count: explicitIds.length,
      inferred_location_count: inferredIds.length,
      location_labels: unique(assertions.map((row) => row.label)),
      location_roles: unique(assertions.map((row) => `${row.label}:${row.role}:${row.evidence}`)),
      map_usable: usableMap,
      map_derivable_from_nisbah: derivedMap,
      dominant_location_direct: Boolean(dominant),
      dominant_location_id: dominant,
      geography_review_required: reviewNeeded,
      geography_unresolved_fragments: unresolvedFragments,
      geography_display_state: state,
    },
    assertions,
    unresolvedFragments,
  };
}

function extractPlaces(raw) {
  if (!present(raw)) return [];
  const normalized = normalizeArabic(raw);
  const found = [];
  for (const place of PLACE_AUTHORITY) {
    if (place.aliases.some((alias) => normalized.includes(normalizeArabic(alias)))) found.push(publicPlace(place));
  }
  return uniqueObjects(found, (row) => row.place_id);
}

function extractNisbahPlaces(raw) {
  if (!present(raw)) return [];
  const normalized = normalizeArabic(raw);
  const found = [];
  for (const [nisbah, placeId] of NISBAH_PLACES) {
    if (normalized.includes(normalizeArabic(nisbah))) {
      const place = PLACE_AUTHORITY.find((row) => row.id === placeId);
      if (place) found.push(publicPlace(place));
    }
  }
  return uniqueObjects(found, (row) => row.place_id);
}

function analyzeGrade(rawGrade, rawZahabi) {
  const raw = cleanMissing(rawGrade);
  if (!raw) {
    return {
      flat: {
        ibn_hajar_raw: "", grade_safe_overall: false, grade_headline: "", grade_non_ordinal: false,
        grade_material_caveat: false, grade_caveat_codes: [], grade_review_required: true,
        grade_display_state: "review", zahabi_available: present(rawZahabi),
      },
      raw: "", headline: "", flags: [], reviewReasons: ["missing_ibn_hajar_wording"],
    };
  }
  const nonOrdinal = /(صحابي|صحبة|له رؤية|سبط رسول|أحد العشرة|أحد السابقين|تابعي كبير)/.test(raw);
  const hasReliabilityTerm = /(^|[،؛ ]|مخضرم، )(ثقة|ثقه|صدوق)(?=$|[ ،؛.])/.test(raw);
  const safeOverall = hasReliabilityTerm && !nonOrdinal;
  const headlineMatch = raw.match(/(?:^|مخضرم\s*،\s*)(ثقة|ثقه|صدوق)(?:\s+(?:ثبت|حافظ|فقيه|عابد|فاضل|متقن|جليل|حجة|مكثر|مشهور|زاهد|صحيح الكتاب))*/);
  const headline = safeOverall ? clean(headlineMatch?.[0] || (/(ثقة|ثقه)/.test(raw) ? "ثقة" : "صدوق")).replace(/^ثقه/, "ثقة") : "";
  const flags = detectGradeFlags(raw);
  const materialCaveat = flags.length > 0;
  const reviewReasons = [];
  if (!safeOverall) reviewReasons.push(nonOrdinal ? "non_ordinal_description" : "unsafe_headline_extraction");
  if (flags.some((flag) => flag.review_required)) reviewReasons.push("complex_or_contextual_caveat");
  const reviewRequired = reviewReasons.length > 0;
  return {
    flat: {
      ibn_hajar_raw: raw,
      grade_safe_overall: safeOverall,
      grade_headline: headline,
      grade_non_ordinal: nonOrdinal,
      grade_material_caveat: materialCaveat,
      grade_caveat_codes: flags.map((flag) => flag.code),
      grade_review_required: reviewRequired,
      grade_display_state: safeOverall ? (reviewRequired ? "pilot_with_review" : "show") : "review",
      zahabi_available: present(rawZahabi),
    },
    raw,
    headline,
    flags,
    reviewReasons: unique(reviewReasons),
    zahabiRaw: cleanMissing(rawZahabi),
  };
}

function detectGradeFlags(raw) {
  const definitions = [
    ["ikhtilat", /(اختلط(?:ت)?[^،؛.]*)/g, false],
    ["late_life_change", /((?:ساء|تغير)[^،؛.]*(?:بآخره|في آخر|لما كبر|بأخرة)|لما كبر[^،؛.]*ساء حفظه|(?:بآخره|في آخر عمره)[^،؛.]*)/g, false],
    ["tadlis", /([^،؛.]*(?:يدلس|التدليس|مدلس)[^،؛.]*)/g, false],
    ["irsal", /([^،؛.]*(?:يرسل|الإرسال|مرسلة)[^،؛.]*)/g, false],
    ["teacher_specific_limitation", /([^،؛.]*(?:في روايته عن|إلا في روايته عن|في حديثه عن)[^،؛.]*)/g, true],
    ["book_vs_memory", /([^،؛.]*(?:كتابه|من حفظه|كتب غيره|من كتب غيره)[^،؛.]*)/g, true],
    ["memory_errors", /([^،؛.]*(?:أوهام|يخطئ|كثير الخطأ|ربما وهم|يهم|له مناكير|له غرائب|وهما|خطأ)[^،؛.]*)/g, true],
    ["weakness_or_layn", /([^،؛.]*(?:فيها لين|فيه لين|ضعف)[^،؛.]*)/g, true],
  ];
  const flags = [];
  for (const [code, pattern, reviewRequired] of definitions) {
    for (const match of raw.matchAll(pattern)) {
      const evidence = clean(match[1]);
      if (!evidence || /لم يثبت|لا يدلس/.test(evidence)) continue;
      flags.push({ code, evidence_text: evidence, review_required: reviewRequired });
    }
  }
  return uniqueObjects(flags, (row) => `${row.code}:${normalizeArabic(row.evidence_text)}`);
}

function analyzeRelationships(profileId) {
  const curriculumTeachers = (incoming.get(profileId) || []).map((edge) => relationshipPerson(edge, "teacher"));
  const curriculumStudents = (outgoing.get(profileId) || []).map((edge) => relationshipPerson(edge, "student"));
  const teachers = mergeRelationshipPeople(sourceGraphPeople(profileId, "teacher"), curriculumTeachers);
  const students = mergeRelationshipPeople(sourceGraphPeople(profileId, "student"), curriculumStudents);
  const strictTeacherEdges = strictIncoming.get(profileId) || [];
  const strictStudentEdges = strictOutgoing.get(profileId) || [];
  const chronologyChecks = [...teachers, ...students].map((person) => chronologicalRelationshipCheck(profileId, person));
  const impossible = chronologyChecks.filter((row) => row.status === "impossible");
  const impossibleKeys = new Set(impossible.map((row) => `${row.direction}:${row.profile_id}`));
  const rankedTeachers = rankRelationships(teachers.filter((row) => !impossibleKeys.has(`teacher:${row.profile_id}`)), profileId, "teacher");
  const rankedStudents = rankRelationships(students.filter((row) => !impossibleKeys.has(`student:${row.profile_id}`)), profileId, "student");
  const curriculumTeacherIds = new Set(curriculumTeachers.map((row) => row.profile_id));
  const curriculumStudentIds = new Set(curriculumStudents.map((row) => row.profile_id));
  const timelineCandidates = chronologyChecks.filter((row) => row.status === "supported" && (
    (row.direction === "teacher" && curriculumTeacherIds.has(row.profile_id)) ||
    (row.direction === "student" && curriculumStudentIds.has(row.profile_id))
  ));
  const hasTeacher = curriculumTeachers.length > 0;
  const hasStudent = curriculumStudents.length > 0;
  const hasSourceTeacherCandidate = rankedTeachers.length > 0;
  const hasSourceStudentCandidate = rankedStudents.length > 0;
  const fullTimeline = hasTeacher && hasStudent && timelineCandidates.some((row) => row.direction === "teacher") && timelineCandidates.some((row) => row.direction === "student");
  const partialTimeline = !fullTimeline && timelineCandidates.length > 0;
  return {
    flat: {
      verified_teacher_count: curriculumTeachers.length,
      verified_student_count: curriculumStudents.length,
      reciprocal_source_teacher_candidate_count: teachers.length,
      reciprocal_source_student_candidate_count: students.length,
      curriculum_verified_teacher_count: curriculumTeachers.length,
      curriculum_verified_student_count: curriculumStudents.length,
      has_verified_teacher: hasTeacher,
      has_verified_student: hasStudent,
      has_verified_both_sides: hasTeacher && hasStudent,
      has_reciprocal_source_teacher_candidate: hasSourceTeacherCandidate,
      has_reciprocal_source_student_candidate: hasSourceStudentCandidate,
      current_chain_relationship_identifiable: strictTeacherEdges.length + strictStudentEdges.length > 0,
      strict_current_relationship_count: strictTeacherEdges.length + strictStudentEdges.length,
      relationship_timeline_state: fullTimeline ? "full" : partialTimeline ? "partial" : "unsupported",
      relationship_timeline_supported: fullTimeline || partialTimeline,
      chronologically_impossible_relationship_count: impossible.length,
      relationship_review_required: impossible.length > 0,
      relationship_display_state: hasTeacher || hasStudent ? "show" : hasSourceTeacherCandidate || hasSourceStudentCandidate ? "pilot_with_review" : "omit",
    },
    payload: {
      featuredTeachers: rankedTeachers.filter((row) => row.evidence?.includes("curriculum_relationship")).slice(0, 3),
      featuredStudents: rankedStudents.filter((row) => row.evidence?.includes("curriculum_relationship")).slice(0, 3),
      reviewCandidateTeachers: rankedTeachers.filter((row) => !row.evidence?.includes("curriculum_relationship")).slice(0, 3),
      reviewCandidateStudents: rankedStudents.filter((row) => !row.evidence?.includes("curriculum_relationship")).slice(0, 3),
      allVerifiedTeacherCount: curriculumTeachers.length,
      allVerifiedStudentCount: curriculumStudents.length,
      allReciprocalSourceTeacherCandidateCount: teachers.length,
      allReciprocalSourceStudentCandidateCount: students.length,
      currentChainRelationshipIds: unique([...strictTeacherEdges, ...strictStudentEdges].map((row) => row.sourceRelationshipId)),
      chronologyChecks,
    },
  };
}

function sourceGraphPeople(profileId, direction) {
  const source = rawNarratorById.get(profileId);
  if (!source) return [];
  const field = direction === "teacher" ? "narrated_from" : "narrated_to";
  const reciprocalField = direction === "teacher" ? "narrated_to" : "narrated_from";
  return parseIdList(source[field]).map(String).flatMap((personId) => {
    const person = rawNarratorById.get(personId);
    if (!person || !parseIdList(person[reciprocalField]).map(String).includes(profileId)) return [];
    return [{
      profile_id: personId,
      name: clean(person.name),
      direction,
      occurrence_count: 0,
      slides: "",
      relationship_ids: [],
      evidence: ["source_graph_reciprocal"],
      source_status: "confirmed_both_directions",
    }];
  });
}

function mergeRelationshipPeople(sourcePeople, curriculumPeople) {
  const merged = new Map(sourcePeople.map((row) => [row.profile_id, { ...row }]));
  for (const row of curriculumPeople) {
    const existing = merged.get(row.profile_id);
    if (!existing) merged.set(row.profile_id, row);
    else merged.set(row.profile_id, {
      ...existing,
      occurrence_count: row.occurrence_count,
      slides: row.slides,
      relationship_ids: row.relationship_ids,
      evidence: unique([...(existing.evidence || []), ...(row.evidence || [])]),
    });
  }
  return [...merged.values()];
}

function relationshipPerson(edge, direction) {
  const personId = direction === "teacher" ? edge.teacher_ar_sanad_id : edge.student_ar_sanad_id;
  return {
    profile_id: personId,
    name: direction === "teacher" ? edge.teacher_name : edge.student_name,
    direction,
    occurrence_count: Number(edge.occurrence_count || 0),
    slides: clean(edge.slides),
    relationship_ids: clean(edge.relationship_ids).split(/\s*\|\s*|\s*,\s*/).filter(Boolean),
    evidence: ["curriculum_relationship", "source_graph_reciprocal"],
    source_status: edge.ar_sanad_edge_status,
  };
}

function rankRelationships(items, profileId, direction) {
  return items.map((item) => {
    const strict = item.relationship_ids.some((id) => strictRelationshipIds.has(id));
    const curriculum = item.evidence?.includes("curriculum_relationship");
    const score = (strict ? 1000 : 0) + (curriculum ? 500 : 0) + 100 + item.occurrence_count * 10 + unique(item.slides.split(/\s*,\s*/).filter(Boolean)).length * 5;
    return { ...item, strict_current_chain_anchor: strict, selection_score: score };
  }).sort((a, b) => b.selection_score - a.selection_score || numericId(a) - numericId(b));
}

function chronologicalRelationshipCheck(subjectId, person) {
  const subject = chronologyProfile(subjectId);
  const other = chronologyProfile(person.profile_id);
  if (!subject || !other) return { profile_id: person.profile_id, direction: person.direction, status: "insufficient_identity" };
  const teacher = person.direction === "teacher" ? other : subject;
  const student = person.direction === "teacher" ? subject : other;
  const teacherDeath = teacher.death_candidates;
  const studentBirth = student.birth_candidates;
  if (teacherDeath.length && studentBirth.length && Math.max(...teacherDeath) < Math.min(...studentBirth)) {
    return {
      profile_id: person.profile_id, direction: person.direction, status: "impossible",
      reason: `teacher_latest_death_${Math.max(...teacherDeath)}_before_student_earliest_birth_${Math.min(...studentBirth)}`,
    };
  }
  if (subject.death_candidates.length && other.death_candidates.length) {
    return { profile_id: person.profile_id, direction: person.direction, status: "supported", reason: "both_death_assertions_parseable" };
  }
  return { profile_id: person.profile_id, direction: person.direction, status: "insufficient_dates" };
}

function chronologyProfile(profileId) {
  const selected = profileById.get(profileId);
  if (selected) return selected;
  const raw = rawNarratorById.get(profileId);
  if (!raw) return null;
  return {
    profile_id: profileId,
    birth_candidates: parseDateAssertion(raw.birth_year).candidates,
    death_candidates: parseDateAssertion(raw.death_year).candidates,
  };
}

function selectMemorableFacts(row, profile) {
  const candidates = [];
  if (present(row.source_laqab)) {
    for (const value of splitPhrases(row.source_laqab)) {
      if (!GENERIC_FACTS.has(normalizeArabic(value)) && value.length <= 50) {
        candidates.push(factCandidate("laqab", value, "source_laqab", 100));
      }
    }
  }
  if (present(row.source_shuhra)) {
    for (const value of splitPhrases(row.source_shuhra)) {
      if (!identityDuplicates(value, profile) && value.length <= 50) {
        candidates.push(factCandidate("shuhra", value, "source_shuhra", 95));
      }
    }
  }
  if (present(row.source_selat_karaba)) {
    for (const value of splitPhrases(row.source_selat_karaba)) {
      if (value.length < 8 || value.length > 105) continue;
      if (!/(أبوه|أمه|أخو|أخوه|أخته|ابنه|بنو|جده|سبط|حفيد|خاله|عمه|زوج|صاحب|ختن|مولى)/.test(value)) continue;
      if (/مولى/.test(value) && !/(أخو|أخوه|أخته|ابنه|جده|سبط|حفيد|خاله|عمه|زوج|صاحب|ختن)/.test(value)) continue;
      if (!knownNarratorMention(value, row.source_id) && !/(رسول الله|صاحب النبي|سبط|كان يؤدب|استعمله|على خاتم|قاضي)/.test(value)) continue;
      candidates.push(factCandidate("family_or_association", value, "source_selat_karaba", 80));
    }
  }
  if (present(row.source_name)) {
    const special = clean(row.source_name).match(/الصحيح أن اسمه كنيته/);
    if (special) candidates.push(factCandidate("identity_distinction", special[0], "source_name", 90));
  }
  if (present(row.source_mazhab) && clean(row.source_mazhab).length <= 55 && !/(قال |وقيل|لم يثبت|رده)/.test(row.source_mazhab)) {
    candidates.push(factCandidate("reported_affiliation", clean(row.source_mazhab), "source_mazhab", 55, true));
  }
  if (present(row.source_zahabi_rank) && clean(row.source_zahabi_rank).length <= 80) {
    const value = clean(row.source_zahabi_rank);
    if (/(سيد الفقهاء|إمام|القارئ|مقرئ|فقيه|عالم|قاضي)/.test(value) && !/^(ثقة|صدوق|وثق)$/.test(value)) {
      candidates.push(factCandidate("scholarly_role", value, "source_zahabi_rank", 60));
    }
  }

  const deduped = [];
  for (const candidate of candidates.sort((a, b) => b.selection_score - a.selection_score || a.text.localeCompare(b.text, "ar"))) {
    if (identityDuplicates(candidate.text, profile)) continue;
    if (deduped.some((existing) => factOverlap(existing.text, candidate.text) >= 0.7)) continue;
    if (profile.grade_caveat_codes.some((code) => normalizeArabic(candidate.text).includes(normalizeArabic(code)))) continue;
    deduped.push(candidate);
    if (deduped.length === 3) break;
  }
  return deduped;
}

function knownNarratorMention(value, currentId) {
  const normalized = normalizeArabic(value);
  for (const [id, profile] of siteProfiles) {
    if (id === currentId) continue;
    for (const name of [profile.pptName, profile.name]) {
      const candidate = normalizeArabic(name);
      if (candidate.length >= 7 && normalized.includes(candidate)) return true;
    }
  }
  return false;
}

function factCandidate(type, text, sourceField, score, reviewRequired = true) {
  return { type, text: clean(text), source_field: sourceField, selection_score: score, review_required: reviewRequired };
}

function splitPhrases(raw) {
  return clean(raw).split(/[،؛;]/).map((value) => value.trim().replace(/[.]$/, "")).filter(Boolean);
}

function identityDuplicates(value, profile) {
  const normalized = normalizeArabic(value);
  return [profile.display_name, profile.canonical_name, profile.kunya_primary, profile.useful_descriptor]
    .filter(Boolean).some((identity) => normalizeArabic(identity).includes(normalized) || normalized.includes(normalizeArabic(identity)));
}

function factOverlap(a, b) {
  const left = new Set(normalizeArabic(a).split(/\s+/).filter((word) => word.length > 2));
  const right = new Set(normalizeArabic(b).split(/\s+/).filter((word) => word.length > 2));
  if (!left.size || !right.size) return 0;
  const intersection = [...left].filter((value) => right.has(value)).length;
  return intersection / Math.min(left.size, right.size);
}

function calculateOverallScore(row) {
  return [
    row.identity_complete_core ? 20 : 0,
    row.kunya_available ? 5 : 0,
    row.useful_descriptor_available ? 5 : 0,
    row.map_usable ? 15 : row.map_derivable_from_nisbah ? 5 : 0,
    row.dominant_location_direct ? 5 : 0,
    row.grade_safe_overall ? 15 : 0,
    row.grade_review_required ? -7 : 0,
    row.has_verified_teacher ? 10 : 0,
    row.has_verified_student ? 10 : 0,
    row.current_chain_relationship_identifiable ? 5 : 0,
    row.relationship_timeline_supported ? 5 : 0,
    row.fact_count * 4,
    row.geography_review_required ? -4 : 0,
    row.relationship_review_required ? -10 : 0,
  ].reduce((sum, value) => sum + value, 0);
}

function selectExamples(ranked) {
  const used = new Set();
  const straightforwardPool = ranked.filter((row) =>
    row.identity_complete_core && row.map_usable && !row.geography_review_required && row.grade_safe_overall &&
    !row.grade_review_required && row.relationship_timeline_supported && row.fact_count >= 1,
  );
  const poorPool = [...ranked].reverse().filter((row) =>
    !row.map_usable || !row.grade_safe_overall || (!row.has_verified_teacher && !row.has_verified_student) || row.fact_count === 0,
  );
  const middle = ranked.filter((row) => row.overall_score >= percentile(ranked, 0.3) && row.overall_score <= percentile(ranked, 0.7));
  const result = [];
  take(result, straightforwardPool.length >= 5 ? straightforwardPool : ranked, "straightforward", used, 5);
  take(result, middle, "moderately_complex", used, 5);
  take(result, poorPool, "poor_or_incomplete", used, 5);
  if (result.length < 15) take(result, ranked, "moderately_complex", used, 15 - result.length);
  return result;
}

function take(result, pool, cohort, used, count) {
  let added = 0;
  for (const profile of pool) {
    if (used.has(profile.profile_id)) continue;
    result.push({ cohort, profile });
    used.add(profile.profile_id);
    added += 1;
    if (added === count) return;
  }
}

function percentile(rows, fraction) {
  const values = rows.map((row) => row.overall_score).sort((a, b) => a - b);
  return values[Math.floor((values.length - 1) * fraction)];
}

function buildExamplePayload(cohort, profile) {
  return {
    cohort,
    profileId: profile.profile_id,
    overallFeasibilityScore: profile.overall_score,
    identity: {
      raw: {
        pptNames: narratorById.get(profile.profile_id).ppt_raw_names,
        sourceName: profile.canonical_name,
        kunya: profile.kunya_raw,
        nasab: profile.nasab_raw,
        tabaqa: profile.tabaqa_raw,
      },
      transformation: "independently resolved curriculum display name; direct canonical name; conservative kunyah split; one deterministic descriptor",
      frontend: {
        displayName: profile.display_name,
        canonicalName: profile.canonical_name,
        primaryKunya: profile.kunya_primary || null,
        alternativeKunyahs: profile.kunya_alternatives,
        descriptor: profile.useful_descriptor || null,
        tabaqa: profile.tabaqa_raw || null,
      },
    },
    map: {
      raw: {
        livingCity: narratorById.get(profile.profile_id).source_living_city,
        deathCity: narratorById.get(profile.profile_id).source_death_city,
        journeyCity: narratorById.get(profile.profile_id).source_journey_city,
        nasab: narratorById.get(profile.profile_id).source_nasab,
      },
      assertions: profile.geography.assertions,
      frontend: {
        state: profile.geography_display_state,
        usable: profile.map_usable,
        dominantLocationId: profile.dominant_location_id || null,
        reviewRequired: profile.geography_review_required,
      },
    },
    chronology: {
      raw: { birth: profile.birth_raw || null, death: profile.death_raw || null },
      transformation: "numeric Hijri candidate extraction; narrative values remain narrative",
      frontend: {
        birth: profile.birth_display || null,
        death: profile.death_display || null,
        relationshipTimelineState: profile.relationship_timeline_state,
      },
    },
    grading: {
      raw: { ibnHajar: profile.ibn_hajar_raw || null, alDhahabi: profile.grading.zahabiRaw || null },
      transformation: "conservative reliability-term headline plus evidence-bearing caveat flags",
      frontend: {
        state: profile.grade_display_state,
        headline: profile.grade_headline || null,
        caveatIndicator: profile.grade_material_caveat,
        caveats: profile.grading.flags,
        reviewRequired: profile.grade_review_required,
      },
    },
    relationships: {
      raw: {
        narratedFromIds: narratorById.get(profile.profile_id).source_narrated_from,
        narratedToIds: narratorById.get(profile.profile_id).source_narrated_to,
      },
      transformation: "reciprocal raw-graph confirmation; impossible-chronology exclusion; curriculum-confirmed and independently anchored edges ranked first",
      frontend: profile.relationships,
    },
    memorableFacts: {
      state: profile.fact_display_state,
      count: profile.fact_count,
      transformation: "short extractive candidates; generic, duplicate, overlong and unconnected family details excluded; human approval required",
      facts: profile.memorable_facts,
    },
    provenance: {
      dataset: profile.provenance_dataset,
      sourceId: profile.provenance_source_id,
      sourceRow: profile.provenance_source_row,
      commit: profile.provenance_commit,
      slides: profile.ppt_slides,
      fieldSources: {
        identity: ["name", "kunia", "nasab", "tabaqa"],
        geography: ["living_city", "death_city", "journey_city", "nasab"],
        chronology: ["birth_year", "death_year", "tabaqa"],
        grading: ["Ibnhajar_rank", "zahabi_rank"],
        relationships: ["narrated_from", "narrated_to", "PowerPoint relationship IDs"],
      },
    },
    missingOrFallbackStates: missingStates(profile),
  };
}

function missingStates(profile) {
  const states = [];
  if (!profile.kunya_available) states.push({ field: "kunya", state: "omit", reason: "not_in_source" });
  if (!profile.birth_available) states.push({ field: "birth", state: "omit", reason: "not_in_source" });
  if (!profile.map_usable) states.push({ field: "map", state: profile.map_derivable_from_nisbah ? "review" : "omit", reason: profile.map_derivable_from_nisbah ? "nisbah_only" : "no_explicit_location" });
  if (!profile.grade_safe_overall) states.push({ field: "overall_grade", state: "review", reason: profile.grade_non_ordinal ? "non_ordinal_description" : "unsafe_or_missing" });
  if (!profile.has_verified_teacher) states.push({ field: "teachers", state: "omit", reason: "no_tier_a_confirmed_curriculum_edge" });
  if (!profile.has_verified_student) states.push({ field: "students", state: "omit", reason: "no_tier_a_confirmed_curriculum_edge" });
  if (!profile.fact_count) states.push({ field: "memorable_facts", state: "omit", reason: "no_eligible_extractive_fact" });
  return states;
}

function buildExceptions(rows) {
  const definitions = [
    ["missing_kunya", (r) => !r.kunya_available, "Omit kunyah; do not show an unknown placeholder."],
    ["missing_birth", (r) => !r.birth_available, "Omit birth on the core card; retain an explicit missing state in data."],
    ["narrative_or_unparsed_death", (r) => r.death_available && !["single_numeric", "multiple_numeric"].includes(r.death_parse_status), "Show the exact narrative death wording; do not place an exact timeline point."],
    ["no_explicit_map_location", (r) => !r.map_usable, "Omit map or hold for review when only a location-bearing nisbah exists."],
    ["geography_requires_review", (r) => r.geography_review_required, "Show role-labelled places as text; do not claim a main pin until reviewed."],
    ["no_direct_dominant_location", (r) => r.map_usable && !r.dominant_location_direct, "Use a multi-pin/role treatment rather than inventing a primary place."],
    ["unsafe_overall_grade", (r) => !r.grade_safe_overall, "Show exact Ibn Hajar wording and route headline selection to review."],
    ["non_ordinal_grade_description", (r) => r.grade_non_ordinal, "Display as status/description, never on an ordinal reliability scale."],
    ["material_grade_caveat", (r) => r.grade_material_caveat, "Show a visible caveat indicator and preserve exact evidence text."],
    ["grade_requires_review", (r) => r.grade_review_required, "Use full wording until a reviewed headline/qualification is approved."],
    ["no_verified_teacher", (r) => !r.has_verified_teacher, "Omit the teacher slot or show only current source context if available."],
    ["no_verified_student", (r) => !r.has_verified_student, "Omit the student slot; never backfill from an unverified raw edge."],
    ["no_both_sides", (r) => !r.has_verified_both_sides, "Use a one-sided relationship module; do not imply a complete local chain."],
    ["relationship_timeline_unsupported", (r) => !r.relationship_timeline_supported, "Omit relationship timeline; retain death/tabaqah chronology."],
    ["chronologically_impossible_edge", (r) => r.chronologically_impossible_relationship_count > 0, "Exclude the edge from display and send it to review."],
    ["fewer_than_three_facts", (r) => r.fact_count < 3, "Show only the worthwhile facts available; never fill a quota."],
    ["zero_memorable_facts", (r) => r.fact_count === 0, "Omit the facts module pending review or future sources."],
  ];
  return definitions.map(([code, predicate, fallback]) => {
    const affected = rows.filter(predicate);
    return {
      exception_code: code,
      narrator_count: affected.length,
      percentage: percentage(affected.length, rows.length),
      example_profile_ids: affected.slice(0, 8).map((row) => row.profile_id).join(" | "),
      recommended_fallback: fallback,
    };
  }).filter((row) => row.narrator_count > 0);
}

function buildSummary(rows, exceptionRows, examplePayloads) {
  const count = (predicate) => rows.filter(predicate).length;
  const factDistribution = Object.fromEntries([0, 1, 2, 3].map((n) => [String(n), count((row) => row.fact_count === n)]));
  const counts = {
    population: rows.length,
    usable_map: count((r) => r.map_usable),
    direct_dominant_location: count((r) => r.dominant_location_direct),
    geography_review_needed: count((r) => r.geography_review_required),
    safe_overall_grade: count((r) => r.grade_safe_overall),
    material_grade_caveat: count((r) => r.grade_material_caveat),
    grading_review_needed: count((r) => r.grade_review_required),
    verified_teacher: count((r) => r.has_verified_teacher),
    verified_student: count((r) => r.has_verified_student),
    verified_both_sides: count((r) => r.has_verified_both_sides),
    reciprocal_source_teacher_candidate: count((r) => r.has_reciprocal_source_teacher_candidate),
    reciprocal_source_student_candidate: count((r) => r.has_reciprocal_source_student_candidate),
    reciprocal_source_both_sides_candidate: count((r) => r.has_reciprocal_source_teacher_candidate && r.has_reciprocal_source_student_candidate),
    current_chain_relationship_identifiable: count((r) => r.current_chain_relationship_identifiable),
    relationship_timeline_supported: count((r) => r.relationship_timeline_supported),
    relationship_timeline_full: count((r) => r.relationship_timeline_state === "full"),
    relationship_timeline_partial: count((r) => r.relationship_timeline_state === "partial"),
    chronologically_impossible_relationships: rows.reduce((sum, r) => sum + r.chronologically_impossible_relationship_count, 0),
    profiles_with_chronologically_impossible_source_edges: count((r) => r.chronologically_impossible_relationship_count > 0),
    facts_three: factDistribution["3"], facts_two: factDistribution["2"], facts_one: factDistribution["1"], facts_zero: factDistribution["0"],
  };
  return {
    schema_version: 1,
    population: { tier: "A", count: rows.length },
    counts,
    percentages: Object.fromEntries(Object.entries(counts).filter(([key]) => key !== "population" && key !== "chronologically_impossible_relationships").map(([key, value]) => [key, percentage(value, rows.length)])),
    exception_count: exceptionRows.length,
    example_payload_count: examplePayloads.length,
    decisions: {
      identity: "implement_now",
      map: "pilot_with_review",
      timeline: "pilot_relationship_timeline_only_where_supported",
      grading: "implement_raw_now_and_pilot_headline_caveats_with_review",
      relationships: "implement_verified_subset_now",
      memorable_facts: "pilot_with_review",
    },
  };
}

function buildScorecard(rows) {
  const n = rows.length;
  const cells = [
    {
      pillar: "Identity",
      direct: rows.filter((r) => r.identity_complete_core).length,
      derivable: rows.filter((r) => r.identity_complete_core && (!r.kunya_available || !r.useful_descriptor_available)).length,
      review: rows.filter((r) => !r.identity_complete_core).length,
      unsupported: 0,
      recommendation: "Implement now; omit optional missing kunyah/descriptor without placeholders.",
    },
    {
      pillar: "Where",
      direct: rows.filter((r) => r.map_usable && !r.geography_review_required).length,
      derivable: rows.filter((r) => r.map_derivable_from_nisbah).length,
      review: rows.filter((r) => r.geography_review_required).length,
      unsupported: rows.filter((r) => !r.map_usable && !r.map_derivable_from_nisbah).length,
      recommendation: "Pilot role-labelled multi-place maps; use inferred nisbah locations only after review.",
    },
    {
      pillar: "When",
      direct: rows.filter((r) => r.tabaqa_available && r.death_available).length,
      derivable: rows.filter((r) => r.death_candidates.length > 0).length,
      review: rows.filter((r) => r.death_available && !["single_numeric", "multiple_numeric"].includes(r.death_parse_status)).length,
      unsupported: rows.filter((r) => !r.death_available && !r.tabaqa_available).length,
      recommendation: "Implement tabaqah and death now; relationship timelines only for supported records; birth is optional depth.",
    },
    {
      pillar: "How regarded",
      direct: rows.filter((r) => present(r.ibn_hajar_raw)).length,
      derivable: rows.filter((r) => r.grade_safe_overall).length,
      review: rows.filter((r) => r.grade_review_required).length,
      unsupported: rows.filter((r) => !present(r.ibn_hajar_raw)).length,
      recommendation: "Implement full wording now; pilot headline + caveat flags with review; no universal ladder.",
    },
    {
      pillar: "Connections & distinctiveness",
      direct: rows.filter((r) => r.has_verified_teacher || r.has_verified_student).length,
      derivable: rows.filter((r) => r.fact_count > 0).length,
      review: rows.filter((r) => r.fact_count > 0 || r.relationship_review_required).length,
      unsupported: rows.filter((r) => !r.has_verified_teacher && !r.has_verified_student && r.fact_count === 0).length,
      recommendation: "Implement verified relationships; pilot up-to-three extractive facts with review; never fill missing slots.",
    },
  ];
  return cells.map((row) => ({
    pillar: row.pillar,
    directly_supported_count: row.direct,
    directly_supported_pct: percentage(row.direct, n),
    derivable_count: row.derivable,
    derivable_pct: percentage(row.derivable, n),
    review_required_count: row.review,
    review_required_pct: percentage(row.review, n),
    unsupported_count: row.unsupported,
    unsupported_pct: percentage(row.unsupported, n),
    counting_note: "Evidence dimensions are non-exclusive; a narrator can be directly sourced, derivable and review-required for different parts of the same pillar.",
    recommendation: row.recommendation,
  }));
}

function buildEffortEstimate(rows, exceptions) {
  const geographyReviews = rows.filter((r) => r.geography_review_required).length;
  const gradingReviews = rows.filter((r) => r.grade_review_required).length;
  const factReviews = rows.filter((r) => r.fact_count > 0).length;
  const relationshipReviews = rows.filter((r) => r.relationship_review_required).length;
  const model = {
    engineering_fixed_hours: {
      canonical_projection_and_contract: 16,
      date_and_tabaqa_rules: 16,
      geography_authority_and_role_parser: 28,
      grade_headline_and_caveat_parser: 32,
      relationship_ranking_and_timeline: 24,
      fact_candidate_pipeline_and_review_register: 24,
      validation_qa_and_documentation: 24,
    },
    scholarly_minutes_per_record: { geography: 4, grading: 8, memorable_facts: 6, relationships: 10 },
    ongoing_minutes_per_changed_or_new_record: 6,
  };
  const engineeringHours = Object.values(model.engineering_fixed_hours).reduce((sum, value) => sum + value, 0);
  const scholarlyMinutes = geographyReviews * 4 + gradingReviews * 8 + factReviews * 6 + relationshipReviews * 10;
  return {
    model,
    one_off_engineering_hours: engineeringHours,
    one_off_engineering_person_days_at_8h: round(engineeringHours / 8),
    one_off_scholarly_review_records: {
      geography: geographyReviews, grading: gradingReviews, memorable_facts: factReviews, relationships: relationshipReviews,
    },
    one_off_scholarly_review_hours: round(scholarlyMinutes / 60),
    ongoing_maintenance: "6 review minutes per changed/new record plus deterministic rebuild and QA; no per-card runtime maintenance.",
    note: "Effort is a reproducible workload model, not a delivery commitment. Constants are recorded in manifest.json.",
  };
}

function validateAnalysis(rows, scorecard, examplePayloads, summary) {
  assert(rows.length === 167, "Feasibility dataset must contain 167 rows");
  assert(new Set(rows.map((row) => row.profile_id)).size === 167, "Feasibility profile IDs must be unique");
  assert(rows.every((row) => row.evidence_tier.startsWith("A")), "Tier B narrator leaked into feasibility output");
  assert(scorecard.length === 5, "Five-pillar scorecard must contain exactly five rows");
  assert(examplePayloads.length === 15, "Example payload output must contain exactly 15 profiles");
  for (const cohort of ["straightforward", "moderately_complex", "poor_or_incomplete"]) {
    assert(examplePayloads.filter((row) => row.cohort === cohort).length === 5, `${cohort} must contain five examples`);
  }
  assert(summary.counts.facts_three + summary.counts.facts_two + summary.counts.facts_one + summary.counts.facts_zero === 167, "Fact-count distribution must sum to 167");
  for (const row of rows) {
    const source = narratorById.get(row.profile_id);
    for (const fact of row.memorable_facts) {
      assert(clean(source[fact.source_field]).includes(fact.text), `${row.profile_id}: fact is not an exact extract of ${fact.source_field}`);
      assert(fact.review_required, `${row.profile_id}: memorable fact candidate must remain review-required`);
    }
    for (const relation of [...row.relationships.featuredTeachers, ...row.relationships.featuredStudents]) {
      assert(relation.evidence.includes("curriculum_relationship"), `${row.profile_id}: featured relationship lacks curriculum evidence`);
    }
    for (const assertion of row.geography.assertions) {
      assert(Number.isFinite(assertion.latitude) && Number.isFinite(assertion.longitude), `${row.profile_id}: mapped place lacks coordinates`);
    }
  }
}

function executiveBrief(summary, scorecard) {
  const c = summary.counts;
  const pct = (value) => percentage(value, c.population);
  return `# Sprint 3 — Narrator Card Data Feasibility: Executive Decision Brief

## Decision

The five-pillar narrator card can be populated faithfully only as a **progressively disclosed, evidence-state-aware card**. Identity and core chronology have strong coverage and should be implemented now. The map, grading summaries, relationship timeline and memorable facts are feasible only with explicit fallbacks and controlled review. No pillar requires AI generation.

The analysis covers all ${c.population} Tier A narrators. Tier B narrators are excluded and remain review-only.

Scorecard dimensions are intentionally non-exclusive: the same narrator can have direct raw data, a deterministic display derivation and a review-required ambiguity within one pillar.

## What the data supports

- **Who:** Core identity (display/canonical name, exact tabaqah and death information) is complete for ${scorecard[0].directly_supported_count}/${c.population} (${scorecard[0].directly_supported_pct}). Kunyah and descriptors remain optional rather than blocking.
- **Where:** ${c.usable_map}/${c.population} (${pct(c.usable_map)}) have at least one recognized explicit place suitable for a role-labelled map. Only ${c.direct_dominant_location}/${c.population} (${pct(c.direct_dominant_location)}) have a conservatively supported dominant location. ${c.geography_review_needed} (${pct(c.geography_review_needed)}) need geographic review because of multiple, disputed, inferred or unrecognized place semantics.
- **When:** Exact tabaqah and death wording are nearly complete. Relationship comparison timelines are supported for ${c.relationship_timeline_supported}/${c.population} (${pct(c.relationship_timeline_supported)}): ${c.relationship_timeline_full} full two-sided and ${c.relationship_timeline_partial} partial one-sided. Birth is too sparse to be a core requirement.
- **How regarded:** ${c.safe_overall_grade}/${c.population} (${pct(c.safe_overall_grade)}) allow a conservative broad reliability headline. ${c.material_grade_caveat} (${pct(c.material_grade_caveat)}) contain a material caveat detected from exact wording. ${c.grading_review_needed} (${pct(c.grading_review_needed)}) require review because the wording is non-ordinal, missing or contextually complex.
- **Connections:** The strict curriculum-confirmed subset gives ${c.verified_teacher} (${pct(c.verified_teacher)}) narrators a high-confidence teacher, ${c.verified_student} (${pct(c.verified_student)}) a high-confidence student and ${c.verified_both_sides} (${pct(c.verified_both_sides)}) both. The broader reciprocal raw graph supplies candidates for nearly all narrators, but contains ${c.chronologically_impossible_relationships} machine-detected impossible edges across ${c.profiles_with_chronologically_impossible_source_edges} profiles. It is therefore a review pool, not display-ready truth.
- **Distinctiveness:** The strict extractive selector finds three eligible fact candidates for ${c.facts_three} (${pct(c.facts_three)}), two for ${c.facts_two} (${pct(c.facts_two)}), one for ${c.facts_one} (${pct(c.facts_one)}) and none for ${c.facts_zero} (${pct(c.facts_zero)}). These are candidates, not approved prose; facts should be “up to three” and reviewed, never quota-filled.

## Simplest honest treatment

1. Implement identity, exact tabaqah, exact/concise death and full Ibn Hajar wording now.
2. Pilot a **role-labelled multi-place map**. Do not require a main pin; show a dominant pin only when the machine-readable rule marks it directly supported.
3. Show a grading headline only when extraction is safe. Always show a visible caveat indicator when detected and retain full wording on expansion. Non-ordinal values such as \`له رؤية\` remain descriptions, not ladder positions.
4. Show up to three curriculum-verified teachers and students, with current-chain anchors first. Keep reciprocal raw-graph candidates separate for review and automatically exclude impossible chronology.
5. Show relationship timelines only where real verified neighbours and parseable chronology exist. Default chronology remains tabaqah + death.
6. Pilot zero-to-three extractive memorable facts through a small review register.

## Product decisions required

- Approve one-sided relationship modules as a valid final state.
- Approve maps without a compulsory primary pin.
- Approve “up to three” facts rather than exactly three.
- Name the scholarly reviewer/authority for grade decomposition, ambiguous geography and fact selection.
- Decide whether the card is primarily quiz feedback or a directory profile; the recommended answer is compact feedback with deeper profile disclosure.
- Confirm that public redistribution of the pinned source dataset is licensed or permissioned.

## Module recommendations

| Module | Decision | Coverage/risk/fallback |
|---|---|---|
| Identity | **Implement now** | Strong coverage; omit optional missing kunyah/descriptor. |
| Map | **Pilot with review** | ${pct(c.usable_map)} explicit usable coverage; multi-pin roles; omit or review inferred-only cases. |
| Timeline | **Pilot with review** | ${pct(c.relationship_timeline_supported)} full/partial relationship support; otherwise show tabaqah/death only. |
| Grading | **Implement raw now; pilot derived summary** | ${pct(c.safe_overall_grade)} safe headline; full wording is authoritative fallback. |
| Relationships | **Implement verified subset now** | Strict two-sided coverage is low; broader reciprocal graph is candidate-only because ${c.chronologically_impossible_relationships} impossible edges were detected. |
| Memorable facts | **Pilot with review** | Variable coverage; zero-to-three facts, exact source links, no AI. |

## Reproducible effort model

- One-off engineering: ${summary.effort.one_off_engineering_hours} hours (${summary.effort.one_off_engineering_person_days_at_8h} eight-hour person-days) across canonical projection, parsers, ranking, review registers, tests and documentation.
- One-off scholarly review: ${summary.effort.one_off_scholarly_review_hours} hours from record counts and per-record review constants stored in the manifest.
- Ongoing maintenance: ${summary.effort.ongoing_maintenance}

These are workload-model outputs, not delivery commitments; every constant is machine-readable in \`manifest.json\`.

The complete counts, rules, 167-row dataset, 15 payloads and exceptions are adjacent to this brief.
`;
}

function outputReadme(summary) {
  return `# Narrator card feasibility outputs

Generated by:

\`\`\`sh
node scripts/analyze_narrator_card_feasibility.mjs
\`\`\`

Files:

- \`executive_decision_brief.md\` — maximum-two-page decision summary.
- \`five_pillar_scorecard.csv\` — counts and percentages by pillar.
- \`tier_a_feasibility.csv\` — one row for each of ${summary.population.count} Tier A narrators.
- \`fifteen_example_payloads.json\` — five straightforward, five moderate and five poor/incomplete payloads.
- \`exceptions.csv\` — recurring material product exceptions and fallbacks.
- \`summary.json\` — machine-readable coverage and workload results.
- \`manifest.json\` — input/output hashes, source pin and deterministic rule documentation.

The analysis never edits raw sources, never includes Tier B profiles and never generates biographical facts with AI.
Scorecard evidence dimensions are non-exclusive and are labelled accordingly in the CSV.
`;
}

function flattenProfile(row) {
  return {
    profile_id: row.profile_id,
    source_row_number: row.source_row_number,
    evidence_tier: row.evidence_tier,
    display_name: row.display_name,
    canonical_name: row.canonical_name,
    display_name_available: row.display_name_available,
    canonical_name_available: row.canonical_name_available,
    kunya_raw: row.kunya_raw,
    kunya_primary: row.kunya_primary,
    kunya_alternatives: row.kunya_alternatives.join(" | "),
    kunya_available: row.kunya_available,
    nasab_raw: row.nasab_raw,
    useful_descriptor: row.useful_descriptor,
    useful_descriptor_available: row.useful_descriptor_available,
    tabaqa_raw: row.tabaqa_raw,
    tabaqa_available: row.tabaqa_available,
    death_raw: row.death_raw,
    death_display: row.death_display,
    death_parse_status: row.death_parse_status,
    death_candidates: row.death_candidates.join(" | "),
    birth_raw: row.birth_raw,
    birth_display: row.birth_display,
    birth_parse_status: row.birth_parse_status,
    identity_complete_core: row.identity_complete_core,
    identity_display_state: row.identity_display_state,
    location_labels: row.location_labels.join(" | "),
    location_roles: row.location_roles.join(" | "),
    explicit_location_count: row.explicit_location_count,
    inferred_location_count: row.inferred_location_count,
    map_usable: row.map_usable,
    map_derivable_from_nisbah: row.map_derivable_from_nisbah,
    dominant_location_direct: row.dominant_location_direct,
    dominant_location_id: row.dominant_location_id,
    geography_review_required: row.geography_review_required,
    geography_unresolved_fragments: row.geography_unresolved_fragments.join(" | "),
    geography_display_state: row.geography_display_state,
    ibn_hajar_raw: row.ibn_hajar_raw,
    grade_safe_overall: row.grade_safe_overall,
    grade_headline: row.grade_headline,
    grade_non_ordinal: row.grade_non_ordinal,
    grade_material_caveat: row.grade_material_caveat,
    grade_caveat_codes: row.grade_caveat_codes.join(" | "),
    grade_review_required: row.grade_review_required,
    grade_display_state: row.grade_display_state,
    zahabi_available: row.zahabi_available,
    verified_teacher_count: row.verified_teacher_count,
    verified_student_count: row.verified_student_count,
    reciprocal_source_teacher_candidate_count: row.reciprocal_source_teacher_candidate_count,
    reciprocal_source_student_candidate_count: row.reciprocal_source_student_candidate_count,
    curriculum_verified_teacher_count: row.curriculum_verified_teacher_count,
    curriculum_verified_student_count: row.curriculum_verified_student_count,
    has_verified_teacher: row.has_verified_teacher,
    has_verified_student: row.has_verified_student,
    has_verified_both_sides: row.has_verified_both_sides,
    has_reciprocal_source_teacher_candidate: row.has_reciprocal_source_teacher_candidate,
    has_reciprocal_source_student_candidate: row.has_reciprocal_source_student_candidate,
    current_chain_relationship_identifiable: row.current_chain_relationship_identifiable,
    strict_current_relationship_count: row.strict_current_relationship_count,
    relationship_timeline_state: row.relationship_timeline_state,
    relationship_timeline_supported: row.relationship_timeline_supported,
    chronologically_impossible_relationship_count: row.chronologically_impossible_relationship_count,
    relationship_review_required: row.relationship_review_required,
    relationship_display_state: row.relationship_display_state,
    memorable_fact_count: row.fact_count,
    memorable_facts: row.memorable_facts.map((fact) => `${fact.source_field}:${fact.text}`).join(" | "),
    memorable_fact_display_state: row.fact_display_state,
    ppt_occurrence_count: row.ppt_occurrence_count,
    ppt_slides: row.ppt_slides,
    overall_feasibility_score: row.overall_score,
    provenance_dataset: row.provenance_dataset,
    provenance_source_id: row.provenance_source_id,
    provenance_source_row: row.provenance_source_row,
    provenance_commit: row.provenance_commit,
  };
}

function ruleDocumentation() {
  return {
    population: "Rows whose evidence_tier begins with A; expected count 167.",
    map_usable: "At least one recognized explicit place in living_city, death_city or journey_city.",
    dominant_location: "One unique explicit place, or a unique place appearing in at least two explicit roles and more roles than any other place.",
    inferred_geography: "Location-bearing nisbah joined through the embedded controlled place authority; always review-only when no explicit place exists.",
    safe_grade: "Ibn Hajar wording contains a standalone ثقة or صدوق term and is not classified as a non-ordinal companion/vision/status description.",
    grade_caveat: "Controlled exact-phrase patterns for ikhtilat, later-life change, tadlis, irsal, teacher-specific limits, book/memory distinctions, errors and weakness.",
    verified_relationship: "Reciprocal ID edge in the pinned raw graph: narrator.narrated_from/to and the other profile's inverse list both contain one another. Curriculum relationships are separately marked and ranked first.",
    current_chain_relationship: "Relationship is present in the stricter generated site relationship table with independently anchored PowerPoint endpoints.",
    impossible_chronology: "Latest teacher death is earlier than earliest student birth; only evaluated when both numeric assertions exist.",
    fact_selection: "Extractive short candidates from laqab, shuhra, family/association, short affiliation and scholarly-role fields; generic, duplicate and overlong candidates excluded; maximum three.",
  };
}

const PLACE_AUTHORITY = [
  ["medina", "المدينة", 24.4672, 39.6024, ["المدينة", "المدينه"]],
  ["mecca", "مكة", 21.3891, 39.8579, ["مكة", "مكه"]],
  ["kufa", "الكوفة", 32.03, 44.4, ["الكوفة", "بالكوفة", "الكوفه"]],
  ["basra", "البصرة", 30.5085, 47.7804, ["البصرة", "بالبصرة", "ناحية البصرة"]],
  ["baghdad", "بغداد", 33.3152, 44.3661, ["بغداد", "الحربية"]],
  ["damascus", "دمشق", 33.5138, 36.2765, ["دمشق"]],
  ["levant", "الشام", 33.7, 36.3, ["الشام", "ناحية الشام"]],
  ["egypt", "مصر", 30.0444, 31.2357, ["مصر"]],
  ["yemen", "اليمن", 15.5527, 48.5164, ["اليمن"]],
  ["sanaa", "صنعاء", 15.3694, 44.191, ["صنعاء"]],
  ["wasit", "واسط", 32.5, 45.8, ["واسط"]],
  ["khurasan", "خراسان", 35.5, 61.0, ["خراسان"]],
  ["isfahan", "أصبهان", 32.6546, 51.668, ["أصبهان"]],
  ["rayy", "الري", 35.59, 51.44, ["الري"]],
  ["taif", "الطائف", 21.2703, 40.4158, ["الطائف"]],
  ["hira", "الحيرة", 31.883, 44.45, ["الحيرة"]],
  ["karbala", "كربلاء", 32.616, 44.024, ["كربلاء"]],
  ["jordan", "الأردن", 31.24, 36.51, ["الأردن"]],
  ["jerusalem", "بيت المقدس", 31.7683, 35.2137, ["بيت المقدس", "القدس"]],
  ["palestine", "فلسطين", 31.9, 35.2, ["فلسطين"]],
  ["alexandria", "الإسكندرية", 31.2001, 29.9187, ["الإسكندرية"]],
  ["mosul", "الموصل", 36.34, 43.13, ["الموصل"]],
  ["nishapur", "نيسابور", 36.2141, 58.7961, ["نيسابور"]],
  ["merv", "مرو", 37.664, 62.174, ["مرو"]],
  ["balkh", "بلخ", 36.76, 66.9, ["بلخ"]],
  ["samarkand", "سمرقند", 39.6542, 66.9597, ["سمرقند"]],
  ["aden", "عدن", 12.7855, 45.0187, ["عدن"]],
  ["zabid", "زبيد", 14.1951, 43.3152, ["زبيد"]],
  ["abyssinia", "الحبشة", 9.145, 40.4897, ["الحبشة"]],
  ["iraq", "العراق", 33.2232, 43.6793, ["العراق"]],
  ["jazira", "الجزيرة", 36.5, 41.0, ["الجزيرة"]],
  ["armenia", "أرمينية", 40.1, 45.0, ["أرمينية"]],
  ["persia", "فارس", 29.1, 53.1, ["فارس"]],
  ["maghreb", "المغرب", 31.79, -7.09, ["المغرب"]],
  ["ifriqiya", "إفريقية", 35.0, 9.0, ["إفريقية"]],
  ["qayrawan", "القيروان", 35.6781, 10.0963, ["القيروان"]],
  ["kabul", "كابل", 34.5553, 69.2075, ["كابل"]],
  ["india", "الهند", 22.0, 78.0, ["الهند"]],
  ["rum", "الروم", 39.0, 35.0, ["الروم"]],
].map(([id, label, latitude, longitude, aliases]) => ({ id, label, latitude, longitude, aliases }));

const NISBAH_PLACES = [
  ["المدني", "medina"], ["المديني", "medina"], ["المكي", "mecca"], ["الكوفي", "kufa"],
  ["البصري", "basra"], ["البغدادي", "baghdad"], ["الدمشقي", "damascus"], ["الشامي", "levant"],
  ["المصري", "egypt"], ["اليماني", "yemen"], ["اليمني", "yemen"], ["الصنعاني", "sanaa"],
  ["الواسطي", "wasit"], ["الخراساني", "khurasan"], ["الأصبهاني", "isfahan"], ["الرازي", "rayy"],
  ["الطائفي", "taif"], ["النيسابوري", "nishapur"], ["المروزي", "merv"], ["البلخي", "balkh"],
  ["الموصلي", "mosul"], ["الفلسطيني", "palestine"], ["الإسكندراني", "alexandria"],
];

const GENERIC_FACTS = new Set(["الحافظ", "الإمام", "الثقة", "الفقيه", "العابد", "الزاهد"].map(normalizeArabic));

await main();

function publicPlace(place) {
  return { place_id: place.id, label: place.label, latitude: place.latitude, longitude: place.longitude };
}

function normalizeArabic(value) {
  return clean(value)
    .normalize("NFKC")
    .replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي")
    .replace(/ة/g, "ه").replace(/[ـ]/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

function firstExpression(value) { return clean(value).split("|")[0]?.trim() || ""; }
function parseIdList(value) { return [...clean(value).matchAll(/\d+/g)].map((match) => Number(match[0])); }
function clean(value) { return String(value ?? "").replace(/^\uFEFF/, "").replace(/\s+/g, " ").trim(); }
function cleanMissing(value) { return present(value) ? clean(value) : ""; }
function present(value) { const v = clean(value); return Boolean(v && v !== "-"); }
function unique(values) { return [...new Set(values)]; }
function uniqueObjects(values, key) { const seen = new Set(); return values.filter((row) => { const k = key(row); if (seen.has(k)) return false; seen.add(k); return true; }); }
function groupBy(values, key) { const map = new Map(); for (const value of values) { const k = key(value); if (!map.has(k)) map.set(k, []); map.get(k).push(value); } return map; }
function numericId(row) { return Number(row.profile_id || row.source_id || 0); }
function percentage(value, total) { return `${round((value / total) * 100)}%`; }
function round(value) { return Math.round(value * 10) / 10; }
function sha256(bytes) { return crypto.createHash("sha256").update(bytes).digest("hex"); }
function assert(condition, message) { if (!condition) throw new Error(message); }
function stableJson(value) { return `${JSON.stringify(sortObject(value), null, 2)}\n`; }
function sortObject(value) {
  if (Array.isArray(value)) return value.map(sortObject);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.keys(value).sort().map((key) => [key, sortObject(value[key])]));
}

async function writeCsv(file, rows) {
  if (!rows.length) throw new Error(`Refusing to write empty CSV: ${file}`);
  const headers = Object.keys(rows[0]);
  const text = [headers.map(csvCell).join(","), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(","))].join("\n") + "\n";
  await fs.writeFile(file, text, "utf8");
}
function csvCell(value) {
  const text = Array.isArray(value) ? value.join(" | ") : String(value ?? "");
  return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

function parseCsv(text) {
  const rows = [];
  let row = [], field = "", quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    if (quoted) {
      if (char === '"' && text[i + 1] === '"') { field += '"'; i += 1; }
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
