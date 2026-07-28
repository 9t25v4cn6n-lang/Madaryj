import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const ROOT = process.cwd();
const DATA_DIR = path.join(ROOT, "generated/v2/run1/structured_context");
const INPUT_DIR = path.join(ROOT, "data/input");
const TEMPLATE_PATH = path.join(ROOT, "templates/quiz-site.html");
const OUTPUT_DIR = path.join(ROOT, "site");

const [
  narratorText,
  relationshipText,
  occurrenceText,
  pptRelationshipText,
  pipelineManifestText,
  reproducibilityText,
  template,
] = await Promise.all([
  fs.readFile(path.join(DATA_DIR, "narrators.csv"), "utf8"),
  fs.readFile(path.join(DATA_DIR, "relationships_confirmed.csv"), "utf8"),
  fs.readFile(path.join(DATA_DIR, "occurrence_matches.csv"), "utf8"),
  fs.readFile(path.join(INPUT_DIR, "ppt_relationships.csv"), "utf8"),
  fs.readFile(path.join(ROOT, "generated/v2/run1/manifest.json"), "utf8"),
  fs.readFile(path.join(ROOT, "generated/v2/reproducibility_report.json"), "utf8"),
  fs.readFile(TEMPLATE_PATH, "utf8"),
]);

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

const profiles = trusted.map((row) => ({
  id: Number(row.ar_sanad_id),
  name: clean(row.source_name),
  pptName: independentNamesById.get(row.ar_sanad_id) || firstExpression(row.ppt_raw_names),
  pptRawName: independentRawNamesById.get(row.ar_sanad_id) || firstExpression(row.ppt_raw_names),
  kunya: clean(row.source_kunia),
  nasab: clean(row.source_nasab),
  death: clean(row.source_death_year),
  tabaqa: clean(row.source_tabaqa),
  grade: clean(row.source_Ibnhajar_rank),
  zahabi: clean(row.source_zahabi_rank),
  city: clean(row.source_living_city),
  birth: clean(row.source_birth_year),
  slides: clean(row.ppt_slides),
  methods: clean(row.match_methods),
}));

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

const occurrenceByNodeId = new Map(
  occurrenceRows.filter((row) => row.node_id).map((row) => [row.node_id, row]),
);
const pptRelationshipById = new Map(
  pptRelationshipRows.map((row) => [row.Relationship_ID, row]),
);
const relationData = allRelationData.filter((relation) =>
  relation.relationshipIds.some((id) => {
    const source = pptRelationshipById.get(id);
    if (!source) return false;
    return (
      independentlyResolves(occurrenceByNodeId.get(source.Source_Node_ID), relation.teacherId) &&
      independentlyResolves(occurrenceByNodeId.get(source.Target_Node_ID), relation.studentId)
    );
  }),
);

const questions = buildQuestions(profiles, relationData, allRelationData);
validateQuestionBank(questions, profiles, relationData, allRelationData);
const categoryCounts = Object.fromEntries(
  [...questions.reduce((map, question) => {
    map.set(question.category, (map.get(question.category) || 0) + 1);
    return map;
  }, new Map())].sort(),
);

const database = buildPortableDatabase({
  profiles,
  relationships: relationData,
  questions,
  categoryCounts,
  tierAConfirmedRelationshipCount: allRelationData.length,
});
validatePortableDatabase(database);
const databaseJson = JSON.stringify(database);
const embeddedDatabaseJson = databaseJson.replaceAll("<", "\\u003c");
const output = template.replace("__QUIZ_DATABASE__", embeddedDatabaseJson);
if (output === template) throw new Error("Template data marker was not found.");

await fs.mkdir(OUTPUT_DIR, { recursive: true });
await Promise.all([
  fs.writeFile(path.join(OUTPUT_DIR, "index.html"), output),
  fs.writeFile(path.join(OUTPUT_DIR, "quiz-database.json"), `${JSON.stringify(database, null, 2)}\n`),
  fs.writeFile(
    path.join(OUTPUT_DIR, "data-manifest.json"),
    `${JSON.stringify({
      schemaVersion: 2,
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
        pipelineManifest: fileDigest(pipelineManifestText),
        reproducibilityReport: fileDigest(reproducibilityText),
        template: fileDigest(template),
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
        categories: categoryCounts,
      },
      outputSha256: fileDigest(output),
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

function buildQuestions(allProfiles, eligibleRelationships, allRelationships) {
  const questions = [];
  const usable = allProfiles.filter((profile) => profile.name);
  const fields = ["kunya", "nasab", "death", "tabaqa", "grade"];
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
      });
    }
  }

  const identityProfiles = usable.filter(
    (profile) => profile.name.length <= 100 && (profile.pptRawName || profile.name).length <= 100,
  );
  const identityPool = identityProfiles.map((profile) => profile.name);
  for (const profile of identityProfiles) {
    const options = makeOptions(profile.name, identityPool, `identity:${profile.id}`);
    if (options.length !== 4) continue;
    questions.push({
      id: `identity-${profile.id}`,
      category: "identity",
      templateId: "identity_match",
      options,
      answer: options.indexOf(profile.name),
      profileId: profile.id,
    });
  }

  const names = uniqueByOptionKey(usable.map((profile) => profile.pptName || profile.name));
  const teachersByStudent = groupRelationLabels(allRelationships, "studentId", "teacher");
  const studentsByTeacher = groupRelationLabels(allRelationships, "teacherId", "student");
  for (const relation of eligibleRelationships) {
    let options = makeOptions(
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
      });
    }
    options = makeOptions(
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
      });
    }
  }
  return questions.sort((a, b) => a.id.localeCompare(b.id, "en"));
}

function buildPortableDatabase({
  profiles,
  relationships,
  questions,
  categoryCounts,
  tierAConfirmedRelationshipCount,
}) {
  const valueTextById = new Map();
  const questionOptions = [];
  const questionRows = questions.map((question) => {
    question.options.forEach((text, position) => {
      const valueId = `value-${hash(text).slice(0, 20)}`;
      const existing = valueTextById.get(valueId);
      if (existing && existing !== text) throw new Error(`${question.id}: value ID collision.`);
      valueTextById.set(valueId, text);
      questionOptions.push({ questionId: question.id, position, valueId });
    });
    return {
      id: question.id,
      templateId: question.templateId,
      category: question.category,
      ...(question.field ? { field: question.field } : {}),
      profileId: question.profileId,
      ...(question.relationId ? { relationId: question.relationId } : {}),
      answerPosition: question.answer,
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
    for (const field of ["name", "pptName", "pptRawName", "kunya", "nasab", "death", "tabaqa", "grade"]) {
      addValueSource(profile[field], "profile", profile.id, field);
    }
  }
  for (const relation of relationships) {
    const id = relationshipId(relation);
    addValueSource(relation.teacher, "relationship", id, "teacher");
    addValueSource(relation.student, "relationship", id, "student");
  }
  valueSources.sort((a, b) =>
    a.valueId.localeCompare(b.valueId, "en") ||
    String(a.entityId).localeCompare(String(b.entityId), "en") ||
    a.field.localeCompare(b.field, "en"),
  );
  return {
    schemaVersion: 2,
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
    },
    tables: {
      profiles,
      relationships: relationships.map((relation) => ({
        id: relationshipId(relation),
        ...relation,
      })),
      values,
      valueSources,
      questions: questionRows,
      questionOptions,
    },
  };
}

function validatePortableDatabase(database) {
  const { metadata, tables } = database;
  if (database.schemaVersion !== 2 || database.format !== "madarij-portable-relational-json") {
    throw new Error("Portable database schema metadata is invalid.");
  }
  const profileById = new Map(tables.profiles.map((profile) => [profile.id, profile]));
  const relationById = new Map(tables.relationships.map((relation) => [relation.id, relation]));
  const valueById = new Map(tables.values.map((value) => [value.id, value.text]));
  if (profileById.size !== tables.profiles.length) throw new Error("Duplicate profile primary key.");
  if (relationById.size !== tables.relationships.length) throw new Error("Duplicate relationship primary key.");
  if (valueById.size !== tables.values.length) throw new Error("Duplicate value primary key.");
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
  }
  if (sourcedValueIds.size !== valueById.size) throw new Error("One or more assessed values lack provenance links.");
  const optionsByQuestion = new Map();
  for (const link of tables.questionOptions) {
    if (!valueById.has(link.valueId)) throw new Error(`${link.questionId}: unknown option value.`);
    const links = optionsByQuestion.get(link.questionId) || [];
    links.push(link);
    optionsByQuestion.set(link.questionId, links);
  }
  const questionIds = new Set();
  const allowedTemplates = new Set([
    "source_field_match",
    "identity_match",
    "teacher_match",
    "student_match",
  ]);
  const forbiddenQuestionKeys = ["prompt", "evidence", "categoryLabel", "options", "answer"];
  for (const question of tables.questions) {
    if (questionIds.has(question.id)) throw new Error(`${question.id}: duplicate question primary key.`);
    questionIds.add(question.id);
    if (forbiddenQuestionKeys.some((key) => Object.hasOwn(question, key))) {
      throw new Error(`${question.id}: contains precomposed or denormalized assessment content.`);
    }
    if (!allowedTemplates.has(question.templateId)) throw new Error(`${question.id}: unknown template ID.`);
    const profile = profileById.get(question.profileId);
    if (!profile) throw new Error(`${question.id}: unknown profile foreign key.`);
    const links = (optionsByQuestion.get(question.id) || []).sort((a, b) => a.position - b.position);
    if (links.length !== 4 || links.some((link, index) => link.position !== index)) {
      throw new Error(`${question.id}: option links must contain positions 0 through 3.`);
    }
    if (question.answerPosition < 0 || question.answerPosition > 3) {
      throw new Error(`${question.id}: invalid answer position.`);
    }
    const answerText = valueById.get(links[question.answerPosition].valueId);
    if (question.templateId === "source_field_match") {
      if (!question.field || quizFieldValue(question.field, profile[question.field]) !== answerText) {
        throw new Error(`${question.id}: source-field answer does not resolve to its profile value.`);
      }
    } else if (question.templateId === "identity_match") {
      if (profile.name !== answerText) throw new Error(`${question.id}: identity answer mismatch.`);
    } else {
      const relation = relationById.get(question.relationId);
      if (!relation) throw new Error(`${question.id}: unknown relationship foreign key.`);
      const expected = question.templateId === "teacher_match" ? relation.teacher : relation.student;
      if (expected !== answerText) throw new Error(`${question.id}: relationship answer mismatch.`);
    }
  }
  const categoryTotal = Object.values(metadata.categoryCounts).reduce((sum, count) => sum + count, 0);
  if (questionIds.size !== categoryTotal) {
    throw new Error("Question total does not match category metadata.");
  }
  if ([...optionsByQuestion].some(([questionId]) => !questionIds.has(questionId))) {
    throw new Error("Question-option link references an unknown question.");
  }
}

function relationshipId(relation) {
  return `relationship-${relation.teacherId}-${relation.studentId}`;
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

function validateQuestionBank(questions, allProfiles, eligibleRelationships, allRelationships) {
  const profileIds = new Set(allProfiles.map((profile) => profile.id));
  const eligiblePairs = new Set(
    eligibleRelationships.map((relation) => `${relation.teacherId}:${relation.studentId}`),
  );
  const allPairs = new Set(
    allRelationships.map((relation) => `${relation.teacherId}:${relation.studentId}`),
  );
  for (const question of questions) {
    if (!profileIds.has(question.profileId)) throw new Error(`${question.id}: unknown profile.`);
    if (question.options.length !== 4) throw new Error(`${question.id}: must have four options.`);
    if (question.answer < 0 || question.answer > 3) throw new Error(`${question.id}: invalid answer.`);
    if (new Set(question.options.map(optionKey)).size !== 4) {
      throw new Error(`${question.id}: normalized duplicate options.`);
    }
    if (question.options.some((option) => option.length > 100)) {
      throw new Error(`${question.id}: option exceeds the 100-character assessment limit.`);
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
    question.options.forEach((option, index) => {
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
