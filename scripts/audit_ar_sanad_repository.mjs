#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

const root = process.cwd();
const repo = path.join(root, "sources", "ar_sanad_repository");
const outputDir = path.join(root, "outputs", "source_discovery");
const outputFile = path.join(outputDir, "ar_sanad_repository_audit.json");

const files = {
  narratorCsv: "Narrators data.csv",
  liteNarratorCsv: "Lite Narrators data.csv",
  realSanads: "Large dataset/sanads.test",
  realLabels: "Large dataset/labels.test",
  v1TrainSanads: "Large dataset/sanads.train",
  v1TrainLabels: "Large dataset/labels.train",
  v1ValSanads: "Large dataset/sanads.val",
  v1ValLabels: "Large dataset/labels.val",
  v2TrainSanads: "v2/sanads.train",
  v2TrainLabels: "v2/labels.train",
  v2ValSanads: "v2/sanads.val",
  v2ValLabels: "v2/labels.val",
  liteTrainSanads: "Lite dataset/sanads-lite.train",
  liteTrainLabels: "Lite dataset/labels-lite.train",
  liteValSanads: "Lite dataset/sanads-lite.val",
  liteValLabels: "Lite dataset/labels-lite.val",
  readme: "README.md",
  notebook: "EvaluateOnTest.ipynb",
};

const bytes = Object.fromEntries(await Promise.all(Object.entries(files).map(async ([key, relative]) => {
  const value = await fs.readFile(path.join(repo, relative));
  return [key, value];
})));

const rawNarrators = rowsToObjects(parseCsv(bytes.narratorCsv.toString("utf8")));
const narratorById = new Map(rawNarrators.map((row) => [Number(row.id), row]));
const tierARows = rowsToObjects(parseCsv(await fs.readFile(path.join(root, "generated/v2/run1/structured_context/narrators.csv"), "utf8")))
  .filter((row) => String(row.evidence_tier || "").startsWith("A"));
const tierAIds = new Set(tierARows.map((row) => Number(row.source_id)));
const curriculumRelationships = rowsToObjects(parseCsv(await fs.readFile(
  path.join(root, "generated/v2/run1/structured_context/relationships_confirmed.csv"),
  "utf8",
)));

const datasets = {
  real_test: analyzeAlignedDataset(bytes.realSanads, bytes.realLabels, "real", true),
  v1_artificial_train: analyzeAlignedDataset(bytes.v1TrainSanads, bytes.v1TrainLabels, "artificial"),
  v1_artificial_validation: analyzeAlignedDataset(bytes.v1ValSanads, bytes.v1ValLabels, "artificial"),
  v2_artificial_train: analyzeAlignedDataset(bytes.v2TrainSanads, bytes.v2TrainLabels, "artificial"),
  v2_artificial_validation: analyzeAlignedDataset(bytes.v2ValSanads, bytes.v2ValLabels, "artificial"),
  lite_artificial_train: analyzeAlignedDataset(bytes.liteTrainSanads, bytes.liteTrainLabels, "artificial"),
  lite_artificial_validation: analyzeAlignedDataset(bytes.liteValSanads, bytes.liteValLabels, "artificial"),
};

const real = datasets.real_test;
const realTierA = analyzeTierARealCoverage(real.records);
const realRelationships = analyzeRealRelationships(real.records);
const realPatterns = analyzeRealPatterns(real.records);

const clonedNarratorHash = sha256(bytes.narratorCsv);
const localNarratorBytes = await fs.readFile(path.join(root, "data/raw/ar_sanad/Narrators data.csv"));
const notebook = JSON.parse(bytes.notebook.toString("utf8"));
const notebookCode = notebook.cells
  .filter((cell) => cell.cell_type === "code")
  .flatMap((cell) => cell.source || [])
  .join("");

const audit = {
  schema_version: 1,
  generated_by: "scripts/audit_ar_sanad_repository.mjs",
  repository: {
    url: "https://github.com/somaia02/Narrator-Disambiguation",
    pinned_commit: "ddde1960dd4af1e50ecbe36ff5b92dee0c48bcf4",
    local_path: "sources/ar_sanad_repository",
    checkout_type: "shallow full working tree",
    licence_file_present: false,
    file_count_excluding_git: Object.keys(files).length,
  },
  narrator_data: {
    full_rows: rawNarrators.length,
    lite_rows: parseCsv(bytes.liteNarratorCsv.toString("utf8")).length - 1,
    cloned_sha256: clonedNarratorHash,
    existing_local_sha256: sha256(localNarratorBytes),
    identical_to_existing_pinned_snapshot: clonedNarratorHash === sha256(localNarratorBytes),
    fields: Object.keys(rawNarrators[0] || {}),
  },
  datasets: Object.fromEntries(Object.entries(datasets).map(([key, value]) => [key, omitRecords(value)])),
  real_test_analysis: {
    provenance_claim: "Repository README describes these as real sanads from six major Hadith books.",
    row_level_book_or_hadith_identifier_present: false,
    tier_a: realTierA,
    relationships: realRelationships,
    patterns_and_curriculum_overlap: realPatterns,
  },
  repository_documentation: {
    readme_claimed_v1_artificial_train_validation_count: 279625,
    observed_v1_artificial_train_validation_count: datasets.v1_artificial_train.rows + datasets.v1_artificial_validation.rows,
    readme_claimed_lite_artificial_train_validation_count: 39147,
    observed_lite_artificial_train_validation_count: datasets.lite_artificial_train.rows + datasets.lite_artificial_validation.rows,
    notebook_code_cell_count: notebook.cells.filter((cell) => cell.cell_type === "code").length,
    notebook_references_test_files: /sanads\.test/.test(notebookCode) && /labels\.test/.test(notebookCode),
    notebook_is_product_source: false,
  },
  requirement_assessment: {
    who: {
      status: "strong_existing_source",
      usable_assets: ["Narrators data.csv", "real test labels plus sanad name forms"],
      expansion: "Real test rows can add observed chain-context name forms and recurrence, but do not add new biography fields.",
      remaining_gap: "No authoritative preferred familiar-name field for every learning context; display-name selection remains curriculum-aware.",
    },
    where: {
      status: "no_material_repository_expansion",
      usable_assets: ["Narrators data.csv location fields and location-bearing nasab"],
      expansion: "No separate gazetteer, coordinates, place-role authority, or travel evidence exists in the repository.",
      remaining_gap: "Principal-place selection, place normalization, coordinates, and ambiguous role review remain project work.",
    },
    when: {
      status: "partial_existing_source",
      usable_assets: ["Narrators data.csv birth_year, death_year, tabaqa", "real sanad adjacency"],
      expansion: "Real chains can provide observed connected narrators for relative chronology.",
      remaining_gap: "Dates remain incomplete/disputed; no event-level dating or authenticated chain occurrence date is supplied.",
    },
    how_regarded: {
      status: "strong_raw_wording_partial_structure",
      usable_assets: ["Narrators data.csv Ibnhajar_rank and zahabi_rank"],
      expansion: "No additional grading corpus or structured caveat taxonomy exists in the repository.",
      remaining_gap: "Headline extraction, caveat modelling, source-edition citation, and scholarly review remain required.",
    },
    connections: {
      status: "material_repository_expansion",
      usable_assets: ["Narrators data.csv narrated_from/narrated_to", "real sanads.test plus labels.test"],
      expansion: "Real identified chains can support observed adjacency, real-corpus recurrence, name-form evidence, and ranking distinct from raw graph degree.",
      remaining_gap: "Rows lack book/hadith IDs in the repository files; source traceability and licensing must be resolved before scholarly or public-product claims.",
    },
    memorable_facts: {
      status: "no_material_repository_expansion",
      usable_assets: ["Narrators data.csv laqab, shuhra, nasab, family, places, madhhab, grading wording"],
      expansion: "The additional sanad corpora add recurrence/network facts, not biographical anecdotes.",
      remaining_gap: "Distinctive fact selection and richer source-backed biography still require other sources and review.",
    },
  },
  opportunity_assessment: [
    {
      opportunity: "Real-chain atlas",
      value: "Let students explore recurring identified chains and move between narrators, pairs, and full chain contexts.",
      supporting_data: "27,056 aligned real sanad rows; 6,378 identified narrators; 25,713 distinct directed adjacent pairs.",
      feasibility: "high_for_private_prototype",
      blocker: "Rows have no book, hadith, chapter, or external source identifier in the repository files.",
    },
    {
      opportunity: "Evidence-based relationship salience",
      value: "Rank teachers and students by observed recurrence in the real test corpus instead of raw graph degree or subjective fame.",
      supporting_data: "123,848 adjacency occurrences; 96.07% are reciprocal in the raw relationship graph.",
      feasibility: "high_with_clear_real_test_corpus_label",
      blocker: "Corpus composition by book is undisclosed at row level, so counts are corpus salience rather than universal Hadith frequency.",
    },
    {
      opportunity: "Recurring chain motifs and signature routes",
      value: "Teach memorable two-, three-, and four-narrator patterns; compare alternative routes around a central narrator.",
      supporting_data: "Aligned ordered narrator IDs allow deterministic n-gram extraction and network path analysis.",
      feasibility: "high",
      blocker: "Do not call a motif famous or canonical without a transparent threshold and source context.",
    },
    {
      opportunity: "Authentic sequence and reconstruction exercises",
      value: "Ask learners to order a known chain fragment, select the missing narrator, or identify who transmitted from whom using real observed sequences.",
      supporting_data: "Real chains have 3–10 narrators; median length 6; all 27,056 sanad/label rows align exactly.",
      feasibility: "high_for_private_learning",
      blocker: "Must not expose or redistribute the corpus publicly until permission/licensing is resolved.",
    },
    {
      opportunity: "Contextual alias and name-form learning",
      value: "Teach that the same narrator appears as a kunyah, short name, patronymic, or contextual reference inside different chains.",
      supporting_data: "The real corpus provides aligned surface form plus canonical narrator ID at every chain position; 164/167 Tier A narrators appear with 1,556 distinct observed forms.",
      feasibility: "very_high",
      blocker: "Some forms such as أبيه are relational/contextual and require the surrounding chain to remain meaningful.",
    },
    {
      opportunity: "Narrator position fingerprints",
      value: "Show where a narrator typically appears within observed chains and which generations commonly surround them.",
      supporting_data: "Ordered IDs permit first/middle/last position distributions and neighbour-generation analysis.",
      feasibility: "moderate",
      blocker: "Position in these extracted chains must not be equated automatically with a formal scholarly role.",
    },
    {
      opportunity: "Curriculum-to-corpus alignment",
      value: "Explain which relationships and chain fragments in the PowerPoint recur frequently in the real corpus and which are curriculum-specific.",
      supporting_data: "Stable curriculum relationship IDs can be joined to real-corpus teacher/student pairs.",
      feasibility: "high",
      blocker: "Absence from the test corpus is not evidence that a relationship is historically absent.",
    },
    {
      opportunity: "Network contrast and retrieval practice",
      value: "Present two similar narrators and ask learners to distinguish them by recurring neighbours, routes, regions, or generations.",
      supporting_data: "Real adjacency, raw graph, biography fields, and curriculum occurrences can be combined without generating facts.",
      feasibility: "high",
      blocker: "Ranking and distractor rules must avoid alternative true relationships.",
    },
    {
      opportunity: "Source-graph quality laboratory",
      value: "Use real observed adjacencies to identify missing, one-sided, or suspicious raw relationship edges and improve review queues.",
      supporting_data: "2,358 unique real-corpus adjacent pairs currently have no raw graph support and 35 have only one-direction support.",
      feasibility: "high_for_audit",
      blocker: "Corpus labels are evidence for investigation, not automatic authority over classical-source relationship data.",
    },
    {
      opportunity: "Identity-disambiguation assistant",
      value: "Use neighbouring narrators and observed surface forms to propose candidates for unresolved curriculum names.",
      supporting_data: "Artificial v1/v2 corpora and the real test corpus are aligned to narrator IDs; an evaluation notebook documents the ML task.",
      feasibility: "moderate_research_project",
      blocker: "Model output must remain candidate evidence and never silently become a canonical identity.",
    },
  ],
  recommendations: [
    "Keep the full repository clone as an ignored external inspection source at the pinned commit.",
    "Do not replace the existing narrator CSV; it is byte-identical to the clone.",
    "Prototype a real-test-corpus adjacency and recurrence layer from sanads.test plus labels.test.",
    "Treat training, validation, v2, and lite sanads as artificial ML data, never as historical frequency evidence.",
    "Do not publish or redistribute repository data until licence or permission is documented.",
    "Do not call the real test corpus source-citable at row level until book/hadith provenance is recovered or documented.",
  ],
  files: Object.fromEntries(Object.entries(files).map(([key, relative]) => [key, {
    path: relative,
    bytes: bytes[key].length,
    sha256: sha256(bytes[key]),
  }])),
};

await fs.mkdir(outputDir, { recursive: true });
await fs.writeFile(outputFile, `${JSON.stringify(audit, null, 2)}\n`, "utf8");
console.log(JSON.stringify({ output: path.relative(root, outputFile), real_test: omitRecords(real), tier_a: realTierA, relationships: realRelationships, patterns: realPatterns }, null, 2));

function analyzeAlignedDataset(sanadBytes, labelBytes, nature, retainRecords = false) {
  const sanads = lines(sanadBytes);
  const labels = lines(labelBytes);
  const rowCount = Math.max(sanads.length, labels.length);
  const records = [];
  let alignmentMismatchRows = 0;
  let invalidLabelRows = 0;
  let unknownIdCount = 0;
  const lengths = [];
  const ids = new Set();
  const pairs = new Set();
  const seenSanads = new Set();
  let duplicateSanadRows = 0;
  for (let index = 0; index < rowCount; index += 1) {
    const names = (sanads[index] || "").split(/\s*\[فاصل\]\s*/).map((value) => value.trim()).filter(Boolean);
    const labelValues = (labels[index] || "").split(",").map((value) => value.trim()).filter(Boolean);
    const parsedLabels = labelValues.map(Number);
    const invalid = parsedLabels.some((value) => !Number.isInteger(value));
    if (names.length !== parsedLabels.length) alignmentMismatchRows += 1;
    if (invalid) invalidLabelRows += 1;
    for (const id of parsedLabels) {
      ids.add(id);
      if (!narratorById.has(id)) unknownIdCount += 1;
    }
    for (let offset = 0; offset < parsedLabels.length - 1; offset += 1) pairs.add(`${parsedLabels[offset]}:${parsedLabels[offset + 1]}`);
    lengths.push(parsedLabels.length);
    if (seenSanads.has(sanads[index])) duplicateSanadRows += 1;
    seenSanads.add(sanads[index]);
    if (retainRecords) records.push({ row: index + 1, names, labels: parsedLabels });
  }
  lengths.sort((a, b) => a - b);
  return {
    nature,
    rows: rowCount,
    sanad_rows: sanads.length,
    label_rows: labels.length,
    alignment_mismatch_rows: alignmentMismatchRows,
    invalid_label_rows: invalidLabelRows,
    unknown_id_occurrences: unknownIdCount,
    unique_narrator_ids: ids.size,
    unique_directed_adjacencies: pairs.size,
    duplicate_sanad_rows: duplicateSanadRows,
    chain_length: {
      min: lengths[0] || 0,
      median: percentile(lengths, 0.5),
      p95: percentile(lengths, 0.95),
      max: lengths.at(-1) || 0,
      mean: round(lengths.reduce((sum, value) => sum + value, 0) / Math.max(1, lengths.length), 2),
    },
    records,
  };
}

function analyzeTierARealCoverage(records) {
  const appearances = new Map([...tierAIds].map((id) => [id, { rows: 0, forms: new Set(), incoming: new Set(), outgoing: new Set() }]));
  let rowsContainingTierA = 0;
  for (const record of records) {
    let contains = false;
    for (let i = 0; i < record.labels.length; i += 1) {
      const id = record.labels[i];
      if (!appearances.has(id)) continue;
      contains = true;
      const item = appearances.get(id);
      item.rows += 1;
      if (record.names[i]) item.forms.add(record.names[i]);
      if (i > 0) item.incoming.add(record.labels[i - 1]);
      if (i + 1 < record.labels.length) item.outgoing.add(record.labels[i + 1]);
    }
    if (contains) rowsContainingTierA += 1;
  }
  const covered = [...appearances.entries()].filter(([, item]) => item.rows > 0);
  const absent = [...appearances.entries()]
    .filter(([, item]) => item.rows === 0)
    .map(([id]) => ({ id, name: narratorById.get(id)?.name || "" }));
  const withBothAdjacencySides = covered.filter(([, item]) => item.incoming.size > 0 && item.outgoing.size > 0).length;
  return {
    population: tierAIds.size,
    narrators_present: covered.length,
    narrators_absent: tierAIds.size - covered.length,
    absent_narrators: absent,
    rows_containing_tier_a: rowsContainingTierA,
    narrators_with_both_observed_adjacency_sides: withBothAdjacencySides,
    total_distinct_observed_name_forms: covered.reduce((sum, [, item]) => sum + item.forms.size, 0),
    top_by_real_test_rows: covered
      .map(([id, item]) => ({ id, name: narratorById.get(id)?.name || "", rows: item.rows, distinct_forms: item.forms.size }))
      .sort((a, b) => b.rows - a.rows || a.id - b.id)
      .slice(0, 20),
  };
}

function analyzeRealRelationships(records) {
  const unique = new Map();
  let adjacencyOccurrences = 0;
  let reciprocalOccurrences = 0;
  let oneDirectionOccurrences = 0;
  let unsupportedOccurrences = 0;
  for (const record of records) {
    for (let i = 0; i < record.labels.length - 1; i += 1) {
      const studentId = record.labels[i];
      const teacherId = record.labels[i + 1];
      const student = narratorById.get(studentId);
      const teacher = narratorById.get(teacherId);
      const studentFrom = new Set(parseIdList(student?.narrated_from));
      const teacherTo = new Set(parseIdList(teacher?.narrated_to));
      const forward = studentFrom.has(teacherId);
      const inverse = teacherTo.has(studentId);
      const status = forward && inverse ? "reciprocal" : forward || inverse ? "one_direction" : "unsupported";
      adjacencyOccurrences += 1;
      if (status === "reciprocal") reciprocalOccurrences += 1;
      else if (status === "one_direction") oneDirectionOccurrences += 1;
      else unsupportedOccurrences += 1;
      const key = `${teacherId}:${studentId}`;
      const item = unique.get(key) || { teacher_id: teacherId, student_id: studentId, occurrences: 0, statuses: new Set() };
      item.occurrences += 1;
      item.statuses.add(status);
      unique.set(key, item);
    }
  }
  const pairs = [...unique.values()];
  return {
    orientation_interpreted_as: "sanad order student/transmitter to teacher; canonical edge stored Teacher -> Student",
    adjacency_occurrences: adjacencyOccurrences,
    unique_teacher_student_pairs: pairs.length,
    reciprocal_source_occurrences: reciprocalOccurrences,
    one_direction_source_occurrences: oneDirectionOccurrences,
    unsupported_source_occurrences: unsupportedOccurrences,
    reciprocal_source_occurrence_rate: percentage(reciprocalOccurrences, adjacencyOccurrences),
    unique_pairs_with_reciprocal_support: pairs.filter((item) => item.statuses.has("reciprocal")).length,
    unique_pairs_with_only_one_direction_support: pairs.filter((item) => !item.statuses.has("reciprocal") && item.statuses.has("one_direction")).length,
    unique_pairs_with_no_source_graph_support: pairs.filter((item) => item.statuses.size === 1 && item.statuses.has("unsupported")).length,
    top_pairs: pairs.sort((a, b) => b.occurrences - a.occurrences || a.teacher_id - b.teacher_id).slice(0, 25).map((item) => ({
      teacher_id: item.teacher_id,
      teacher_name: narratorById.get(item.teacher_id)?.name || "",
      student_id: item.student_id,
      student_name: narratorById.get(item.student_id)?.name || "",
      occurrences: item.occurrences,
      support: [...item.statuses].sort(),
    })),
  };
}

function analyzeRealPatterns(records) {
  const chains = new Set();
  const pairCounts = new Map();
  const triadCounts = new Map();
  const tierAPosition = new Map([...tierAIds].map((id) => [id, { first: 0, middle: 0, last: 0 }]));
  for (const record of records) {
    chains.add(record.labels.join(","));
    for (let index = 0; index < record.labels.length; index += 1) {
      const id = record.labels[index];
      if (tierAPosition.has(id)) {
        const position = index === 0 ? "first" : index === record.labels.length - 1 ? "last" : "middle";
        tierAPosition.get(id)[position] += 1;
      }
      if (index + 1 < record.labels.length) {
        const key = `${record.labels[index]}:${record.labels[index + 1]}`;
        pairCounts.set(key, (pairCounts.get(key) || 0) + 1);
      }
      if (index + 2 < record.labels.length) {
        const key = `${record.labels[index]}:${record.labels[index + 1]}:${record.labels[index + 2]}`;
        triadCounts.set(key, (triadCounts.get(key) || 0) + 1);
      }
    }
  }
  const curriculum = curriculumRelationships.map((row) => {
    const teacherId = Number(row.teacher_ar_sanad_id);
    const studentId = Number(row.student_ar_sanad_id);
    const occurrences = pairCounts.get(`${studentId}:${teacherId}`) || 0;
    return {
      relationship_ids: row.relationship_ids,
      teacher_id: teacherId,
      teacher_name: row.teacher_name,
      student_id: studentId,
      student_name: row.student_name,
      real_test_occurrences: occurrences,
    };
  });
  const positionCovered = [...tierAPosition.entries()].filter(([, counts]) => counts.first + counts.middle + counts.last > 0);
  return {
    unique_complete_id_sequences: chains.size,
    duplicate_sequence_rows: records.length - chains.size,
    unique_directed_triads: triadCounts.size,
    curriculum_relationship_count: curriculum.length,
    curriculum_relationships_observed_in_real_test: curriculum.filter((row) => row.real_test_occurrences > 0).length,
    curriculum_relationships_not_observed_in_real_test: curriculum.filter((row) => row.real_test_occurrences === 0).length,
    curriculum_relationships_by_real_test_recurrence: curriculum.sort((a, b) => b.real_test_occurrences - a.real_test_occurrences || a.teacher_id - b.teacher_id),
    tier_a_position_coverage: {
      narrators_present: positionCovered.length,
      narrators_observed_first: positionCovered.filter(([, counts]) => counts.first > 0).length,
      narrators_observed_middle: positionCovered.filter(([, counts]) => counts.middle > 0).length,
      narrators_observed_last: positionCovered.filter(([, counts]) => counts.last > 0).length,
    },
    top_directed_triads_student_to_teacher: [...triadCounts.entries()]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .slice(0, 25)
      .map(([key, occurrences]) => {
        const ids = key.split(":").map(Number);
        return {
          ids,
          names: ids.map((id) => narratorById.get(id)?.name || ""),
          occurrences,
        };
      }),
  };
}

function omitRecords(value) {
  const { records, ...rest } = value;
  return rest;
}

function lines(value) {
  return value.toString("utf8").replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.length > 0);
}

function parseIdList(value) {
  return [...String(value || "").matchAll(/\d+/g)].map((match) => Number(match[0]));
}

function percentile(sorted, fraction) {
  if (!sorted.length) return 0;
  return sorted[Math.min(sorted.length - 1, Math.floor((sorted.length - 1) * fraction))];
}

function percentage(value, total) {
  return `${round((value / Math.max(1, total)) * 100, 2)}%`;
}

function round(value, places) {
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function rowsToObjects(rows) {
  const headers = rows[0] || [];
  return rows.slice(1).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""])));
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  const value = text.replace(/^\uFEFF/, "");
  for (let index = 0; index < value.length; index += 1) {
    const char = value[index];
    if (quoted) {
      if (char === '"' && value[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
    else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n") {
      row.push(field.replace(/\r$/, ""));
      rows.push(row);
      row = [];
      field = "";
    } else field += char;
  }
  if (field.length || row.length) {
    row.push(field.replace(/\r$/, ""));
    rows.push(row);
  }
  return rows;
}
