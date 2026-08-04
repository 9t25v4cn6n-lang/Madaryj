#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const INPUTS = {
  narrators: path.join(ROOT, "generated/v2/run1/structured_context/narrators.csv"),
  rawNarrators: path.join(ROOT, "data/raw/ar_sanad/Narrators data.csv"),
  curriculumRelationships: path.join(ROOT, "generated/v2/run1/structured_context/relationships_confirmed.csv"),
  locations: path.join(ROOT, "generated/v2/run1/narrator_cards/locations.json"),
  reviews: path.join(ROOT, "data/overrides/narrator_card_reviews.json"),
};
const OUTPUT_DIR = path.join(ROOT, "generated/v2/run1/narrator_cards");

const inputBytes = Object.fromEntries(await Promise.all(
  Object.entries(INPUTS).map(async ([key, file]) => [key, await fs.readFile(file)]),
));
const narrators = rowsToObjects(parseCsv(inputBytes.narrators.toString("utf8")))
  .filter((row) => row.evidence_tier.startsWith("A"));
const rawNarrators = rowsToObjects(parseCsv(inputBytes.rawNarrators.toString("utf8")));
const curriculumRelationships = rowsToObjects(parseCsv(inputBytes.curriculumRelationships.toString("utf8")));
const locations = JSON.parse(inputBytes.locations.toString("utf8"));
const reviews = JSON.parse(inputBytes.reviews.toString("utf8"));

assert(narrators.length === 176, `Expected 176 Tier A narrators from the PowerPoint v2.1 rebuild, found ${narrators.length}.`);
assert(locations.contract === "madarij-narrator-locations/v1", "Unsupported narrator-location contract.");
assert(reviews.schemaVersion === 1, "Unsupported narrator-card review schema.");

const narratorById = new Map(narrators.map((row) => [String(row.source_id), row]));
const rawById = new Map(rawNarrators.map((row) => [String(row.id), row]));
const locationByProfile = new Map(locations.tables.profileLocations.map((row) => [String(row.profileId), row]));
const curriculumIncoming = groupBy(curriculumRelationships, (row) => String(row.student_ar_sanad_id));
const curriculumOutgoing = groupBy(curriculumRelationships, (row) => String(row.teacher_ar_sanad_id));
const GENERIC_FACTS = new Set(["الحافظ", "الإمام", "الثقة", "الفقيه", "العابد", "الزاهد"].map(normalizeArabic));

const tables = {
  narratorCards: [],
  dateAssertions: [],
  gradingFlags: [],
  relationshipSelections: [],
  memorableFactCandidates: [],
  fieldProvenance: [],
};

for (const narrator of narrators) {
  const profileId = String(narrator.source_id);
  const sourceRow = rawById.get(profileId);
  assert(sourceRow, `${profileId}: raw narrator record is missing.`);
  const identity = buildIdentity(narrator);
  const chronology = buildChronology(narrator, tables.dateAssertions);
  const grading = buildGrading(narrator, tables.gradingFlags);
  const relationships = buildRelationships(profileId, tables.relationshipSelections);
  const facts = buildFactCandidates(narrator, identity, grading, tables.memorableFactCandidates);
  const location = locationByProfile.get(profileId) || emptyLocation(Number(profileId));
  const provenanceIds = buildProvenance(narrator, tables.fieldProvenance);
  const approvedFactIds = facts.filter((fact) => fact.approvalStatus === "approved").map((fact) => fact.id).slice(0, 3);
  const displayTeacherIds = relationships.teachers.slice(0, 3).map((row) => row.id);
  const displayStudentIds = relationships.students.slice(0, 3).map((row) => row.id);

  tables.narratorCards.push({
    profileId: Number(profileId),
    contractVersion: 2,
    quick: {
      identity: {
        displayName: identity.displayName,
        primaryKunya: identity.primaryKunya,
        alternativeKunya: identity.alternativeKunyahs[0] || "",
        descriptor: identity.descriptor,
      },
      chronology: {
        tabaqa: chronology.tabaqa,
        deathDisplay: chronology.death.display,
        deathState: chronology.death.status,
        biographicalStatuses: grading.biographicalStatuses,
      },
      grading: {
        headline: grading.headline,
        classification: grading.classification,
        displayBand: grading.displayBand,
        displayBandRule: "ibn-hajar-headline-band/v1",
        conciseQualification: grading.conciseQualification,
        displayMode: grading.displayMode,
        reviewRequired: grading.reviewRequired,
      },
      locationProfileId: Number(profileId),
      featuredTeacherSelectionIds: displayTeacherIds,
      featuredStudentSelectionIds: displayStudentIds,
      memorableFactIds: approvedFactIds,
    },
    detail: {
      identity,
      chronology: {
        tabaqa: chronology.tabaqa,
        deathAssertionId: chronology.death.id,
        birthAssertionId: chronology.birth.id,
        biographicalStatuses: grading.biographicalStatuses,
      },
      grading: {
        ibnHajarRaw: grading.ibnHajarRaw,
        alDhahabiRaw: grading.alDhahabiRaw,
        headline: grading.headline,
        classification: grading.classification,
        flagIds: grading.flagIds,
        displayMode: grading.displayMode,
        reviewRequired: grading.reviewRequired,
      },
      locationProfileId: Number(profileId),
      teacherSelectionIds: relationships.teachers.map((row) => row.id),
      studentSelectionIds: relationships.students.map((row) => row.id),
      allReciprocalTeacherCount: relationships.allTeacherCount,
      allReciprocalStudentCount: relationships.allStudentCount,
      approvedMemorableFactIds: approvedFactIds,
      memorableFactCandidateIds: facts.map((fact) => fact.id),
      provenanceIds,
      pptSlides: splitList(narrator.ppt_slides),
      evidenceTier: narrator.evidence_tier,
    },
    states: {
      identity: identity.displayName ? "ready" : "review",
      chronology: chronology.death.raw || chronology.tabaqa ? "ready" : "missing",
      grading: grading.displayMode === "raw_only" ? "review" : "ready",
      locations: location.detail.assertionIds.length ? location.detail.mapGeometryStatus : "missing",
      relationships: displayTeacherIds.length || displayStudentIds.length ? "source_supported" : "missing",
      memorableFacts: approvedFactIds.length ? "approved" : facts.length ? "candidates_need_review" : "missing",
    },
  });
}

const output = {
  schemaVersion: 2,
  contract: "madarij-narrator-cards/v2",
  principles: {
    frontendProseStoredAsSourceData: false,
    rawValuesPreserved: true,
    derivedValuesCarryRuleIds: true,
    unreviewedFactsDisplayed: false,
    relationshipRankingOrder: ["curriculum_confirmed", "source_graph_reciprocal", "occurrence_count", "stable_source_id"],
    locationContract: locations.contract,
  },
  tables,
  counts: buildCounts(tables),
  inputs: Object.fromEntries(Object.entries(INPUTS).map(([key, file]) => [key, {
    path: path.relative(ROOT, file),
    sha256: sha256(inputBytes[key]),
  }])),
};

validateOutput(output);
await fs.mkdir(OUTPUT_DIR, { recursive: true });
const json = `${JSON.stringify(output, null, 2)}\n`;
const gradeReviewRows = tables.narratorCards.filter((card) => card.quick.grading.reviewRequired).map((card) => ({
  narrator_id: card.profileId,
  display_name: card.quick.identity.displayName,
  raw_ibn_hajar: card.detail.grading.ibnHajarRaw,
  derived_headline: card.detail.grading.headline,
  classification: card.detail.grading.classification,
  derived_flag_ids: card.detail.grading.flagIds.join(" | "),
  reviewer_headline: "",
  reviewer_status: "",
  reviewer_note: "",
}));
const relationshipReviewRows = tables.relationshipSelections.filter((row) => row.displayStatus === "review_candidate" && row.rank <= 3).map((row) => ({
  selection_id: row.id,
  narrator_id: row.profileId,
  direction: row.direction,
  related_narrator_id: row.relatedProfileId,
  related_name: row.relatedName,
  evidence_level: row.evidenceLevel,
  chronology_status: row.chronology.status,
  reviewer_status: "",
  reviewer_note: "",
}));
const factReviewRows = tables.memorableFactCandidates.filter((row) => row.approvalStatus !== "approved").map((row) => ({
  fact_id: row.id,
  narrator_id: row.profileId,
  type: row.type,
  exact_source_text: row.text,
  source_field: row.sourceField,
  selection_score: row.selectionScore,
  reviewer_status: "",
  reviewer_note: "",
}));

await Promise.all([
  fs.writeFile(path.join(OUTPUT_DIR, "cards.json"), json, "utf8"),
  writeCsv(path.join(OUTPUT_DIR, "grading_review_queue.csv"), gradeReviewRows, ["narrator_id"]),
  writeCsv(path.join(OUTPUT_DIR, "relationship_review_queue.csv"), relationshipReviewRows, ["selection_id"]),
  writeCsv(path.join(OUTPUT_DIR, "memorable_fact_review_queue.csv"), factReviewRows, ["fact_id"]),
  fs.writeFile(path.join(OUTPUT_DIR, "cards.manifest.json"), `${JSON.stringify({
    schemaVersion: 2,
    rulesVersion: "build-narrator-cards/v2",
    inputs: output.inputs,
    output: { path: "cards.json", sha256: sha256(json) },
    counts: output.counts,
  }, null, 2)}\n`, "utf8"),
]);

console.log(JSON.stringify({ outputDirectory: path.relative(ROOT, OUTPUT_DIR), counts: output.counts }, null, 2));

function buildIdentity(row) {
  const displayName = selectDisplayName(row);
  const kunyahs = splitKunya(row.source_kunia);
  const descriptor = selectDescriptor(row.source_nasab, displayName);
  return {
    displayName,
    canonicalName: cleanMissing(row.source_name),
    primaryKunya: kunyahs[0] || "",
    alternativeKunyahs: kunyahs.slice(1),
    descriptor,
    nasabRaw: cleanMissing(row.source_nasab),
    sourceAlternativeNames: parseQuotedList(row.source_namings),
  };
}

function buildChronology(row, dateTable) {
  const death = parseDateAssertion(Number(row.source_id), "death", row.source_death_year, row);
  const birth = parseDateAssertion(Number(row.source_id), "birth", row.source_birth_year, row);
  dateTable.push(death, birth);
  return { tabaqa: cleanMissing(row.source_tabaqa), death, birth };
}

function parseDateAssertion(profileId, type, rawValue, row) {
  const raw = cleanMissing(rawValue);
  const candidates = raw ? unique([...raw.matchAll(/(?<!\d)(\d{1,3})(?!\d)/g)].map((match) => Number(match[1])))
    .filter((year) => year >= 1 && year <= 400).sort((a, b) => a - b) : [];
  const narrative = /(خلافة|عهد|حدود|بعد|قبل|بضع|أيام|سنة من الهجرة|ولد على|أول سنة)/.test(raw);
  let status = "missing", display = "";
  if (raw && !candidates.length) { status = "narrative"; display = raw; }
  else if (raw && narrative) { status = "narrative_with_candidates"; display = raw; }
  else if (candidates.length === 1) { status = "single_numeric"; display = `${candidates[0]} هـ`; }
  else if (candidates.length > 1) {
    status = "multiple_numeric";
    const min = candidates[0], max = candidates.at(-1);
    display = max - min <= 5 ? `${min}–${max} هـ` : `أقوال بين ${min} و${max} هـ`;
  }
  return {
    id: `date-${profileId}-${type}`,
    profileId,
    type,
    raw,
    candidatesAh: candidates,
    status,
    display,
    selectionRule: "date-display/v1",
    provenance: sourcePointer(row, type === "death" ? "death_year" : "birth_year", raw),
  };
}

function buildGrading(row, flagTable) {
  const profileId = Number(row.source_id);
  const raw = cleanMissing(row.source_Ibnhajar_rank);
  const alDhahabiRaw = cleanMissing(row.source_zahabi_rank);
  const biographicalStatuses = extractBiographicalStatuses(raw);
  const reliabilityMatch = raw.match(/(?:^|[،؛. ]|مخضرم\s*،\s*)(ثقة|ثقه|صدوق)(?=$|[ ،؛.])/);
  const reliabilityHeadline = reliabilityMatch?.[1]?.replace(/^ثقه$/, "ثقة") || "";
  const hasReliabilityTerm = Boolean(reliabilityHeadline);
  const hasBiographicalStatus = biographicalStatuses.length > 0;
  const headline = reliabilityHeadline || (!hasReliabilityTerm && hasBiographicalStatus ? biographicalStatuses.join("، ") : "");
  const flags = detectGradeFlags(profileId, raw, row);
  flagTable.push(...flags);
  const override = reviews.grading[String(profileId)] || {};
  const finalHeadline = cleanMissing(override.headline) || headline;
  const reviewRequired = Boolean(!raw || (!hasReliabilityTerm && !hasBiographicalStatus) || flags.some((flag) => flag.reviewRequired));
  const classification = hasReliabilityTerm ? "reliability_judgement" : hasBiographicalStatus ? "biographical_status" : "unclassified";
  return {
    ibnHajarRaw: raw,
    alDhahabiRaw,
    headline: finalHeadline,
    classification,
    biographicalStatuses,
    displayBand: gradingDisplayBand(finalHeadline, classification),
    conciseQualification: flags.slice(0, 2).map((flag) => flag.evidenceText).join("؛ "),
    flagIds: flags.map((flag) => flag.id),
    reviewRequired: override.status === "approved" ? false : reviewRequired,
    displayMode: finalHeadline ? (flags.length ? "headline_with_exact_qualification" : "headline") : "raw_only",
  };
}

function extractBiographicalStatuses(raw) {
  const patterns = [
    /مخضرم/g,
    /له رؤية/g,
    /صحابي/g,
    /له صحبة/g,
    /سبط رسول الله/g,
    /أحد العشرة/g,
    /أحد السابقين/g,
    /تابعي كبير/g,
  ];
  return unique(patterns.flatMap((pattern) => [...raw.matchAll(pattern)].map((match) => match[0])));
}

function gradingDisplayBand(headline, classification) {
  if (classification !== "reliability_judgement") return null;
  const value = normalizeArabic(headline);
  if (/ثقه ثبت|ثقه حجه|ثقه حافظ|ثقه متقن/.test(value)) return "thiqah_thabt";
  if (/ثقه/.test(value)) return "thiqah";
  if (/صدوق/.test(value)) return "saduq";
  return null;
}

function detectGradeFlags(profileId, raw, row) {
  if (!raw) return [];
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
      const evidenceText = clean(match[1]);
      if (!evidenceText || /لم يثبت|لا يدلس/.test(evidenceText)) continue;
      flags.push({
        id: `grade-flag-${profileId}-${code}-${flags.length + 1}`,
        profileId,
        code,
        evidenceText,
        reviewRequired,
        provenance: sourcePointer(row, "Ibnhajar_rank", raw),
      });
    }
  }
  return uniqueObjects(flags, (flag) => `${flag.code}:${normalizeArabic(flag.evidenceText)}`);
}

function buildRelationships(profileId, selectionTable) {
  const teacherPool = rankRelationshipPeople(profileId, "teacher");
  const studentPool = rankRelationshipPeople(profileId, "student");
  const teachers = teacherPool.rows;
  const students = studentPool.rows;
  selectionTable.push(...teachers, ...students);
  return { teachers, students, allTeacherCount: teacherPool.totalCount, allStudentCount: studentPool.totalCount };
}

function rankRelationshipPeople(profileId, direction) {
  const source = rawById.get(profileId);
  const field = direction === "teacher" ? "narrated_from" : "narrated_to";
  const inverse = direction === "teacher" ? "narrated_to" : "narrated_from";
  const curriculumRows = direction === "teacher" ? (curriculumIncoming.get(profileId) || []) : (curriculumOutgoing.get(profileId) || []);
  const curriculumByPerson = new Map(curriculumRows.map((row) => [String(direction === "teacher" ? row.teacher_ar_sanad_id : row.student_ar_sanad_id), row]));
  const people = [];
  for (const relatedId of parseIdList(source?.[field])) {
    const related = rawById.get(String(relatedId));
    if (!related || !parseIdList(related[inverse]).includes(Number(profileId))) continue;
    const curriculum = curriculumByPerson.get(String(relatedId));
    const chronology = relationshipChronology(profileId, String(relatedId), direction);
    if (chronology.status === "impossible") continue;
    const overrideKey = `${profileId}:${direction}:${relatedId}`;
    const override = reviews.relationships[overrideKey] || {};
    const curriculumSupported = Boolean(curriculum);
    people.push({
      id: `relationship-selection-${profileId}-${direction}-${relatedId}`,
      profileId: Number(profileId),
      direction,
      relatedProfileId: Number(relatedId),
      relatedName: narratorById.get(String(relatedId)) ? firstExpression(narratorById.get(String(relatedId)).ppt_corrected_names) || clean(related.name) : clean(related.name),
      evidenceLevel: curriculumSupported ? "curriculum_confirmed_and_source_reciprocal" : "source_graph_reciprocal",
      curriculumRelationshipIds: curriculum ? splitRelationshipIds(curriculum.relationship_ids) : [],
      curriculumSlides: curriculum ? splitList(curriculum.slides) : [],
      occurrenceCount: Number(curriculum?.occurrence_count || 0),
      chronology,
      selectionScore: (curriculumSupported ? 5000 : 0) + Number(curriculum?.occurrence_count || 0) * 100 + (narratorById.has(String(relatedId)) ? 50 : 0),
      displayStatus: override.status === "approved" || curriculumSupported ? "display" : "review_candidate",
      provenance: {
        dataset: "data/raw/ar_sanad/Narrators data.csv",
        subjectSourceId: Number(profileId),
        relatedSourceId: Number(relatedId),
        reciprocal: true,
      },
    });
  }
  people.sort((a, b) => b.selectionScore - a.selectionScore || a.relatedProfileId - b.relatedProfileId);
  return {
    totalCount: people.length,
    rows: people.slice(0, 12).map((person, index) => ({ ...person, rank: index + 1 })),
  };
}

function relationshipChronology(profileId, relatedId, direction) {
  const subject = rawById.get(profileId), related = rawById.get(relatedId);
  const teacher = direction === "teacher" ? related : subject;
  const student = direction === "teacher" ? subject : related;
  const teacherDeath = dateCandidates(teacher?.death_year);
  const studentBirth = dateCandidates(student?.birth_year);
  if (teacherDeath.length && studentBirth.length && Math.max(...teacherDeath) < Math.min(...studentBirth)) {
    return { status: "impossible", reason: "teacher_latest_death_before_student_earliest_birth" };
  }
  const subjectDeath = dateCandidates(subject?.death_year), relatedDeath = dateCandidates(related?.death_year);
  return subjectDeath.length && relatedDeath.length
    ? { status: "supported", reason: "both_death_assertions_parseable" }
    : { status: "insufficient_dates", reason: "birth_or_death_assertion_missing" };
}

function buildFactCandidates(row, identity, grading, factTable) {
  const profileId = Number(row.source_id);
  const candidates = [];
  addFactPhrases(candidates, row, "source_laqab", "laqab", 100, (value) => !GENERIC_FACTS.has(normalizeArabic(value)) && value.length <= 50);
  addFactPhrases(candidates, row, "source_shuhra", "shuhra", 95, (value) => value.length <= 50 && !identityDuplicate(value, identity));
  addFactPhrases(candidates, row, "source_selat_karaba", "family_or_association", 80, (value) => value.length >= 8 && value.length <= 105 && /(أبوه|أمه|أخو|أخوه|أخته|ابنه|بنو|جده|سبط|حفيد|خاله|عمه|زوج|صاحب|ختن|مولى|قاضي)/.test(value));
  addFactPhrases(candidates, row, "source_selat_karaba", "role_or_event", 96, (value) => value.length >= 8 && value.length <= 120 && /(كان على خاتم|من أثبت أصحاب|استعمله|كان يؤدب|كاتب|قاضي)/.test(value));
  if (/الصحيح أن اسمه كنيته/.test(row.source_name)) candidates.push(makeFact(row, "source_name", "identity_distinction", "الصحيح أن اسمه كنيته", 90));
  if (present(row.source_mazhab) && clean(row.source_mazhab).length <= 55 && !/(قال |وقيل|لم يثبت|رده)/.test(row.source_mazhab)) candidates.push(makeFact(row, "source_mazhab", "reported_affiliation", clean(row.source_mazhab), 55));
  if (present(row.source_zahabi_rank) && clean(row.source_zahabi_rank).length <= 80 && /(سيد الفقهاء|إمام|القارئ|مقرئ|فقيه|عالم|قاضي)/.test(row.source_zahabi_rank)) candidates.push(makeFact(row, "source_zahabi_rank", "scholarly_role", clean(row.source_zahabi_rank), 60));
  const selected = [];
  for (const candidate of candidates.sort((a, b) => b.selectionScore - a.selectionScore || a.text.localeCompare(b.text, "ar"))) {
    if (identityDuplicate(candidate.text, identity)) continue;
    if (grading.conciseQualification && normalizeArabic(grading.conciseQualification).includes(normalizeArabic(candidate.text))) continue;
    if (selected.some((existing) => factOverlap(existing.text, candidate.text) >= 0.7)) continue;
    const review = reviews.memorableFacts[candidate.id] || {};
    selected.push({ ...candidate, approvalStatus: review.status === "approved" ? "approved" : review.status === "rejected" ? "rejected" : "needs_review" });
    if (selected.length === 3) break;
  }
  factTable.push(...selected);
  return selected;

  function makeFact(sourceRow, sourceField, type, text, selectionScore) {
    return {
      id: `fact-${profileId}-${sourceField.replace("source_", "")}-${hash(normalizeArabic(text)).slice(0, 10)}`,
      profileId,
      type,
      text,
      sourceField: sourceField.replace("source_", ""),
      selectionScore,
      provenance: sourcePointer(sourceRow, sourceField.replace("source_", ""), sourceRow[sourceField]),
    };
  }

  function addFactPhrases(target, sourceRow, sourceField, type, score, predicate) {
    if (!present(sourceRow[sourceField])) return;
    for (const value of splitPhrases(sourceRow[sourceField])) if (predicate(value)) target.push(makeFact(sourceRow, sourceField, type, value, score));
  }
}

function buildProvenance(row, table) {
  const fields = ["name", "namings", "kunia", "nasab", "tabaqa", "death_year", "birth_year", "Ibnhajar_rank", "zahabi_rank", "laqab", "shuhra", "selat_karaba", "mazhab", "living_city", "death_city", "journey_city"];
  const ids = [];
  for (const field of fields) {
    const value = cleanMissing(row[`source_${field}`]);
    if (!value) continue;
    const id = `provenance-${row.source_id}-${field}`;
    ids.push(id);
    table.push({ id, profileId: Number(row.source_id), sourceField: field, rawValue: value, ...sourcePointer(row, field, value) });
  }
  return ids;
}

function sourcePointer(row, sourceField, rawValue) {
  return {
    dataset: "data/raw/ar_sanad/Narrators data.csv",
    sourceId: Number(row.source_id),
    sourceRow: Number(row.source_row_number),
    sourceCommit: row.source_repository_commit,
    sourceField,
    rawValue: cleanMissing(rawValue),
  };
}

function buildCounts(value) {
  const cards = value.narratorCards;
  return {
    profiles: cards.length,
    quickIdentityReady: cards.filter((card) => card.states.identity === "ready").length,
    quickChronologyReady: cards.filter((card) => card.states.chronology === "ready").length,
    gradingHeadlineReady: cards.filter((card) => card.quick.grading.headline).length,
    gradingReviewRequired: cards.filter((card) => card.quick.grading.reviewRequired).length,
    gradingFlags: value.gradingFlags.length,
    relationshipSelections: value.relationshipSelections.length,
    profilesWithDisplayedTeacher: cards.filter((card) => card.quick.featuredTeacherSelectionIds.length).length,
    profilesWithDisplayedStudent: cards.filter((card) => card.quick.featuredStudentSelectionIds.length).length,
    relationshipReviewCandidates: value.relationshipSelections.filter((row) => row.displayStatus === "review_candidate" && row.rank <= 3).length,
    memorableFactCandidates: value.memorableFactCandidates.length,
    approvedMemorableFacts: value.memorableFactCandidates.filter((row) => row.approvalStatus === "approved").length,
    fieldProvenanceRows: value.fieldProvenance.length,
  };
}

function validateOutput(value) {
  const { narratorCards: cards, dateAssertions, gradingFlags, relationshipSelections, memorableFactCandidates, fieldProvenance } = value.tables;
  assert(cards.length === 176 && new Set(cards.map((row) => row.profileId)).size === 176, "Narrator-card table must contain 176 unique Tier A rows.");
  assert(dateAssertions.length === 352, "Each card must have birth and death assertion rows.");
  const rawFieldsByProfile = new Map(narrators.map((row) => [Number(row.source_id), row]));
  for (const card of cards) {
    assert(card.contractVersion === 2, `${card.profileId}: narrator-card contract version is invalid.`);
    assert(card.quick.featuredTeacherSelectionIds.length <= 3 && card.quick.featuredStudentSelectionIds.length <= 3, `${card.profileId}: quick relationships exceed three per direction.`);
    assert(card.quick.memorableFactIds.length <= 3, `${card.profileId}: quick facts exceed three.`);
    const sourceGrade = clean(rawFieldsByProfile.get(card.profileId).source_Ibnhajar_rank);
    for (const status of card.quick.chronology.biographicalStatuses) {
      assert(sourceGrade.includes(status), `${card.profileId}: biographical status is not an exact source extract.`);
    }
    if (card.quick.grading.classification === "reliability_judgement") {
      assert(!card.quick.grading.headline.includes("مخضرم"), `${card.profileId}: biographical status leaked into the reliability headline.`);
    }
  }
  for (const flag of gradingFlags) {
    const row = rawFieldsByProfile.get(flag.profileId);
    assert(clean(row.source_Ibnhajar_rank).includes(flag.evidenceText), `${flag.id}: grade evidence is not an exact source extract.`);
  }
  for (const relation of relationshipSelections) {
    const subject = rawById.get(String(relation.profileId));
    const related = rawById.get(String(relation.relatedProfileId));
    const field = relation.direction === "teacher" ? "narrated_from" : "narrated_to";
    const inverse = relation.direction === "teacher" ? "narrated_to" : "narrated_from";
    assert(parseIdList(subject[field]).includes(relation.relatedProfileId) && parseIdList(related[inverse]).includes(relation.profileId), `${relation.id}: relationship is not reciprocal.`);
    assert(relation.chronology.status !== "impossible", `${relation.id}: impossible chronology leaked into selections.`);
  }
  for (const fact of memorableFactCandidates) {
    const row = rawFieldsByProfile.get(fact.profileId);
    assert(clean(row[`source_${fact.sourceField}`]).includes(fact.text), `${fact.id}: fact is not an exact source extract.`);
    if (fact.approvalStatus !== "approved") assert(!cards.find((card) => card.profileId === fact.profileId).quick.memorableFactIds.includes(fact.id), `${fact.id}: unapproved fact leaked into quick card.`);
  }
  for (const provenance of fieldProvenance) assert(provenance.rawValue === clean(rawFieldsByProfile.get(provenance.profileId)[`source_${provenance.sourceField}`]), `${provenance.id}: provenance value differs from source.`);
}

function emptyLocation(profileId) { return { profileId, quick: { principalAssociation: null, associationPlaces: [], deathPlace: null, journeyPlaces: [] }, detail: { assertionIds: [], mapGeometryStatus: "unavailable" } }; }
function selectDisplayName(row) {
  const canonical = cleanMissing(row.source_name);
  if (canonical && canonical.length <= 90 && !/(?:وقيل|ويقال)/.test(canonical)) return canonical;
  const curriculum = clean(row.ppt_corrected_names).split(/\s*\|\s*/).map(clean).filter(Boolean);
  const firstCanonicalClause = canonical.split(/[،؛;]/)[0]?.trim();
  const identifying = [...curriculum, firstCanonicalClause].filter((value) => value && value.split(/\s+/).length >= 2 && value.length <= 100);
  return identifying.sort((a, b) => a.length - b.length || a.localeCompare(b, "ar"))[0] || curriculum[0] || canonical;
}
function selectDescriptor(raw, displayName) {
  if (!present(raw)) return "";
  const excluded = /^(?:الحافظ|الإمام|الثقة|الفقيه|العابد|الزاهد|مولاهم|مولى)$/;
  const display = normalizeArabic(displayName);
  return splitPhrases(raw).map((value) => value.replace(/\s+مولاهم.*$/, "").trim()).find((value) => value.length >= 3 && value.length <= 34 && !excluded.test(value) && !/(قال|وقيل|ويقال|كان)/.test(value) && !display.includes(normalizeArabic(value))) || "";
}
function splitKunya(raw) { return present(raw) ? unique(clean(raw).split(/(?:،|,|؛|;|\s+ويقال\s*:|\s+وقيل\s*:|\s+ويقال:|\s+وقيل:)/).map((value) => value.trim().replace(/^(?:ويقال|وقيل)\s*:?\s*/, "").trim()).filter(Boolean)) : []; }
function parseQuotedList(value) { return [...clean(value).matchAll(/'([^']+)'/g)].map((match) => match[1]); }
function dateCandidates(raw) { return clean(raw) ? unique([...clean(raw).matchAll(/(?<!\d)(\d{1,3})(?!\d)/g)].map((match) => Number(match[1]))).filter((year) => year >= 1 && year <= 400) : []; }
function parseIdList(value) { return [...clean(value).matchAll(/\d+/g)].map((match) => Number(match[0])); }
function splitRelationshipIds(value) { return clean(value).split(/\s*\|\s*|\s*,\s*/).filter(Boolean); }
function splitList(value) { return clean(value).split(/\s*,\s*/).filter(Boolean); }
function splitPhrases(value) { return clean(value).split(/[،؛;]/).map((part) => part.trim().replace(/[.]$/, "")).filter(Boolean); }
function firstExpression(value) { return clean(value).split(/\s*\|\s*/)[0] || ""; }
function identityDuplicate(value, identity) { const normalized = normalizeArabic(value); return [identity.displayName, identity.canonicalName, identity.primaryKunya, identity.descriptor].filter(Boolean).some((item) => normalizeArabic(item).includes(normalized) || normalized.includes(normalizeArabic(item))); }
function factOverlap(a, b) { const left = new Set(normalizeArabic(a).split(/\s+/).filter((word) => word.length > 2)), right = new Set(normalizeArabic(b).split(/\s+/).filter((word) => word.length > 2)); if (!left.size || !right.size) return 0; return [...left].filter((value) => right.has(value)).length / Math.min(left.size, right.size); }
function normalizeArabic(value) { return clean(value).normalize("NFKC").replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ة/g, "ه").replace(/ـ/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim(); }
function groupBy(values, key) { const map = new Map(); for (const value of values) { const token = key(value); if (!map.has(token)) map.set(token, []); map.get(token).push(value); } return map; }
function clean(value) { return String(value ?? "").replace(/^\uFEFF/, "").replace(/\s+/g, " ").trim(); }
function cleanMissing(value) { const result = clean(value); return result && result !== "-" ? result : ""; }
function present(value) { return Boolean(cleanMissing(value)); }
function unique(values) { return [...new Set(values)]; }
function uniqueObjects(values, key) { const seen = new Set(); return values.filter((value) => { const token = key(value); if (seen.has(token)) return false; seen.add(token); return true; }); }
function hash(value) { return crypto.createHash("sha256").update(String(value)).digest("hex"); }
function sha256(value) { return crypto.createHash("sha256").update(value).digest("hex"); }
function assert(condition, message) { if (!condition) throw new Error(message); }
function csvCell(value) { const text = String(value ?? ""); return /[",\n\r]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text; }
async function writeCsv(file, rows, fallbackHeaders) { const headers = rows.length ? Object.keys(rows[0]) : fallbackHeaders; const body = [headers.join(","), ...rows.map((row) => headers.map((header) => csvCell(row[header])).join(","))].join("\n"); await fs.writeFile(file, `${body}\n`, "utf8"); }
function parseCsv(text) { const rows = []; let row = [], field = "", quoted = false; for (let index = 0; index < text.length; index += 1) { const char = text[index]; if (quoted) { if (char === '"' && text[index + 1] === '"') { field += '"'; index += 1; } else if (char === '"') quoted = false; else field += char; } else if (char === '"') quoted = true; else if (char === ",") { row.push(field); field = ""; } else if (char === "\n") { row.push(field); rows.push(row); row = []; field = ""; } else if (char !== "\r") field += char; } if (field.length || row.length) { row.push(field); rows.push(row); } if (rows[0]?.[0]) rows[0][0] = rows[0][0].replace(/^\uFEFF/, ""); return rows.filter((current) => current.some((value) => value !== "")); }
function rowsToObjects(rows) { const [headers, ...values] = rows; return values.map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]))); }
