#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const PIPELINE_VERSION = "1.0.0";
const SOURCE_COMMIT = "ddde1960dd4af1e50ecbe36ff5b92dee0c48bcf4";

const args = parseArgs(process.argv.slice(2));
const outputRoot = path.resolve(ROOT, args.output || "generated/rebuild");

const paths = {
  raw: path.join(ROOT, "data/raw/ar_sanad/Narrators data.csv"),
  rawManifest: path.join(ROOT, "data/raw/ar_sanad/source_manifest.json"),
  occurrences: path.join(ROOT, "data/input/ppt_occurrences.csv"),
  relationships: path.join(ROOT, "data/input/ppt_relationships.csv"),
  freezeManifest: path.join(ROOT, "data/input/freeze_manifest.json"),
  historicalNarrators: path.join(
    ROOT,
    "data/reference/historical/pilot_narrators.csv",
  ),
  historicalRelationships: path.join(
    ROOT,
    "data/reference/historical/pilot_relationships.csv",
  ),
};

const inputBytes = Object.fromEntries(
  await Promise.all(
    Object.entries(paths).map(async ([key, filePath]) => [key, await fs.readFile(filePath)]),
  ),
);

const rawRows = parseCsv(inputBytes.raw.toString("utf8"));
const sourceHeader = rawRows[0];
const sourceRecords = rowsToObjects(rawRows);
const occurrences = rowsToObjects(
  parseCsv(inputBytes.occurrences.toString("utf8")),
);
const relationships = rowsToObjects(
  parseCsv(inputBytes.relationships.toString("utf8")),
);
const historicalNarrators = rowsToObjects(
  parseCsv(inputBytes.historicalNarrators.toString("utf8")),
);
const historicalRelationships = rowsToObjects(
  parseCsv(inputBytes.historicalRelationships.toString("utf8")),
);

assert(sourceRecords.length === 18_298, "Expected 18,298 raw narrator records");
assert(occurrences.length === 544, "Expected 544 verified PPT occurrences");
assert(relationships.length === 537, "Expected 537 verified PPT relationships");

const profiles = sourceRecords.map((record, index) => prepareProfile(record, index + 2));
const policies = [
  {
    name: "strict_direct",
    sourceNameColumn: "Raw_Name",
    normalize: normalizeStrict,
    minTokens: 3,
    excludeBareKunya: true,
    allowTokenSubset: false,
    description:
      "Raw PowerPoint names only; at least three tokens; unique exact match to a repository canonical name or recorded naming after non-lexical cleanup only.",
  },
  {
    name: "historical_conservative_reimplementation",
    sourceNameColumn: "Corrected_Source_Name",
    normalize: normalizeSearch,
    minTokens: 2,
    excludeBareKunya: true,
    allowTokenSubset: true,
    description:
      "Documented corrected source name; unique exact match first, otherwise a unique most-specific contiguous token-subset match; one-word and bare two-word kunyahs excluded.",
  },
];

await fs.mkdir(outputRoot, { recursive: true });
const policyResults = [];
for (const policy of policies) {
  const result = buildPolicy(policy, profiles, occurrences, relationships);
  const policyDir = path.join(outputRoot, policy.name);
  await fs.mkdir(policyDir, { recursive: true });
  const written = await writePolicyFiles(policyDir, result, sourceHeader);
  policyResults.push({ ...result.summary, files: written });
}

const historicalResult = policyResults.find(
  (result) => result.policy === "historical_conservative_reimplementation",
);
const comparison = compareWithHistorical(
  path.join(outputRoot, "historical_conservative_reimplementation"),
  historicalNarrators,
  historicalRelationships,
);
await fs.writeFile(
  path.join(outputRoot, "historical_comparison.json"),
  `${stableJson(await comparison)}\n`,
  "utf8",
);

const scriptBytes = await fs.readFile(fileURLToPath(import.meta.url));
const manifest = {
  schema_version: 1,
  pipeline_version: PIPELINE_VERSION,
  source_repository:
    "https://github.com/somaia02/Narrator-Disambiguation",
  source_commit: SOURCE_COMMIT,
  script: {
    file: path.relative(ROOT, fileURLToPath(import.meta.url)),
    sha256: sha256(scriptBytes),
  },
  inputs: Object.fromEntries(
    Object.entries(paths).map(([key, filePath]) => [
      key,
      {
        file: path.relative(ROOT, filePath),
        bytes: inputBytes[key].length,
        sha256: sha256(inputBytes[key]),
      },
    ]),
  ),
  policies: policyResults,
  historical_comparison_file: "historical_comparison.json",
  domain_generation_statement:
    "No biographical value is generated. Narrator fields in narrators.csv and field_provenance.csv are direct copies from the pinned raw CSV. Matching statuses, counts, hashes, and aggregation columns are deterministic transformation metadata.",
};
await fs.writeFile(
  path.join(outputRoot, "manifest.json"),
  `${stableJson(manifest)}\n`,
  "utf8",
);

console.log(
  stableJson({
    output: path.relative(ROOT, outputRoot),
    policies: policyResults.map(({ files, ...summary }) => summary),
    historical_comparison: await comparison,
  }),
);

function buildPolicy(policy, allProfiles, allOccurrences, allRelationships) {
  const exactIndex = buildExactIndex(allProfiles, policy.normalize);
  const matchRows = allOccurrences.map((occurrence) =>
    matchOccurrence(occurrence, policy, allProfiles, exactIndex),
  );
  const selected = matchRows.filter((row) => row.selected_ar_sanad_id !== "");
  const selectedIds = new Set(selected.map((row) => row.selected_ar_sanad_id));
  const selectedProfiles = allProfiles.filter((profile) => selectedIds.has(profile.id));
  const occurrenceByNode = new Map();
  for (const row of matchRows) {
    occurrenceByNode.set(`${row.slide}::${row.node_id}`, row);
  }
  const relationshipResult = mapRelationships(
    allRelationships,
    occurrenceByNode,
    allProfiles,
  );
  const summary = {
    policy: policy.name,
    description: policy.description,
    source_name_column: policy.sourceNameColumn,
    occurrence_count: matchRows.length,
    selected_occurrences: selected.length,
    selected_narrators: selectedProfiles.length,
    selected_relationship_pairs: relationshipResult.grouped.length,
    source_confirmed_relationship_pairs: relationshipResult.confirmed.length,
    status_counts: countBy(matchRows, "match_status"),
  };
  return {
    policy,
    summary,
    matchRows,
    selectedProfiles,
    selectedOccurrences: selected,
    relationshipRows: relationshipResult.grouped,
    confirmedRelationshipRows: relationshipResult.confirmed,
  };
}

function matchOccurrence(occurrence, policy, allProfiles, exactIndex) {
  const sourceName = occurrence[policy.sourceNameColumn] || "";
  const normalized = policy.normalize(sourceName);
  const tokens = tokenizeNormalized(normalized);
  const base = {
    occurrence_id: occurrence.Occurrence_ID,
    occurrence_key: occurrence.Occurrence_Key,
    source_type: occurrence.Source_Type,
    slide: occurrence.Slide,
    role: occurrence.Role,
    raw_name: occurrence.Raw_Name,
    corrected_source_name: occurrence.Corrected_Source_Name,
    correction_applied: occurrence.Correction_Applied,
    policy_source_name: sourceName,
    normalized_match_key: normalized,
    path: occurrence.Path,
    node_id: occurrence.Node_ID,
  };

  if (!isEligible(tokens, policy)) {
    return finishMatch(base, "ineligible_not_full_name", "", [], "");
  }

  const exactCandidates = exactIndex.get(normalized) || [];
  if (exactCandidates.length === 1) {
    return finishMatch(
      base,
      "exact_unique",
      "exact",
      exactCandidates,
      normalized,
    );
  }
  if (exactCandidates.length > 1) {
    return finishMatch(
      base,
      "exact_ambiguous",
      "exact",
      exactCandidates,
      normalized,
    );
  }

  if (!policy.allowTokenSubset) {
    return finishMatch(base, "no_exact_match", "", [], "");
  }

  const subsetCandidates = findMostSpecificSubsetCandidates(
    normalized,
    allProfiles,
    policy.normalize,
  );
  if (subsetCandidates.length === 1) {
    return finishMatch(
      base,
      "token_subset_unique",
      "token_subset",
      subsetCandidates.map((candidate) => candidate.profile),
      subsetCandidates[0].variant,
    );
  }
  if (subsetCandidates.length > 1) {
    return finishMatch(
      base,
      "token_subset_ambiguous",
      "token_subset",
      subsetCandidates.map((candidate) => candidate.profile),
      subsetCandidates.map((candidate) => candidate.variant).join(" | "),
    );
  }
  return finishMatch(base, "no_match", "", [], "");
}

function finishMatch(base, status, method, candidates, matchedVariant) {
  const selected = candidates.length === 1 ? candidates[0] : null;
  return {
    ...base,
    match_status: status,
    match_method: method,
    candidate_count: String(candidates.length),
    candidate_ar_sanad_ids: candidates.map((candidate) => candidate.id).join(" | "),
    selected_ar_sanad_id: selected?.id || "",
    canonical_full_name: selected?.record.name || "",
    matched_variant: matchedVariant,
    source_row_number: selected ? String(selected.rowNumber) : "",
  };
}

function buildExactIndex(allProfiles, normalize) {
  const index = new Map();
  for (const profile of allProfiles) {
    const keys = new Set(profile.variants.map(normalize).filter(Boolean));
    for (const key of keys) {
      if (!index.has(key)) index.set(key, []);
      index.get(key).push(profile);
    }
  }
  return index;
}

function findMostSpecificSubsetCandidates(query, allProfiles, normalize) {
  const queryTokens = tokenizeNormalized(query);
  const candidates = [];
  let bestTokenCount = 0;
  for (const profile of allProfiles) {
    let profileBest = null;
    for (const rawVariant of profile.variants) {
      const variant = normalize(rawVariant);
      const variantTokens = tokenizeNormalized(variant);
      if (variantTokens.length < 2) continue;
      const isSubset =
        containsSequence(queryTokens, variantTokens) ||
        containsSequence(variantTokens, queryTokens);
      if (!isSubset) continue;
      const tokenCount = Math.min(queryTokens.length, variantTokens.length);
      const characterCount = Math.min(query.length, variant.length);
      if (
        !profileBest ||
        tokenCount > profileBest.tokenCount ||
        (tokenCount === profileBest.tokenCount &&
          characterCount > profileBest.characterCount)
      ) {
        profileBest = { profile, variant, tokenCount, characterCount };
      }
    }
    if (!profileBest) continue;
    if (profileBest.tokenCount > bestTokenCount) {
      candidates.length = 0;
      candidates.push(profileBest);
      bestTokenCount = profileBest.tokenCount;
    } else if (profileBest.tokenCount === bestTokenCount) {
      candidates.push(profileBest);
    }
  }
  return candidates.sort(
    (a, b) =>
      b.tokenCount - a.tokenCount ||
      b.characterCount - a.characterCount ||
      Number(a.profile.id) - Number(b.profile.id),
  );
}

function mapRelationships(sourceRelationships, occurrenceByNode, allProfiles) {
  const profileById = new Map(allProfiles.map((profile) => [profile.id, profile]));
  const grouped = new Map();
  for (const relationship of sourceRelationships) {
    const teacher = occurrenceByNode.get(
      `${relationship.Slide}::${relationship.Source_Node_ID}`,
    );
    const student = occurrenceByNode.get(
      `${relationship.Slide}::${relationship.Target_Node_ID}`,
    );
    if (!teacher?.selected_ar_sanad_id || !student?.selected_ar_sanad_id) continue;
    const key = `${teacher.selected_ar_sanad_id}::${student.selected_ar_sanad_id}`;
    if (!grouped.has(key)) {
      const teacherProfile = profileById.get(teacher.selected_ar_sanad_id);
      const studentProfile = profileById.get(student.selected_ar_sanad_id);
      grouped.set(key, {
        teacher_ar_sanad_id: teacher.selected_ar_sanad_id,
        teacher_name: teacherProfile.record.name,
        student_ar_sanad_id: student.selected_ar_sanad_id,
        student_name: studentProfile.record.name,
        relationship_ids: new Set(),
        slides: new Set(),
        categories: new Set(),
        evidence: new Set(),
        occurrence_count: 0,
        ar_sanad_edge_status: edgeStatus(teacherProfile, studentProfile),
      });
    }
    const row = grouped.get(key);
    row.relationship_ids.add(relationship.Relationship_ID);
    row.slides.add(relationship.Slide);
    row.categories.add(relationship.Category);
    row.evidence.add(relationship.Evidence);
    row.occurrence_count += 1;
  }
  const rows = [...grouped.values()]
    .map((row) => ({
      teacher_ar_sanad_id: row.teacher_ar_sanad_id,
      teacher_name: row.teacher_name,
      student_ar_sanad_id: row.student_ar_sanad_id,
      student_name: row.student_name,
      occurrence_count: String(row.occurrence_count),
      slides: sortNumericStrings(row.slides).join(", "),
      relationship_ids: [...row.relationship_ids].sort().join(", "),
      categories: [...row.categories].sort().join(", "),
      evidence: [...row.evidence].sort().join(" | "),
      ar_sanad_edge_status: row.ar_sanad_edge_status,
    }))
    .sort(compareRelationshipRows);
  return {
    grouped: rows,
    confirmed: rows.filter(
      (row) => row.ar_sanad_edge_status === "confirmed_both_directions",
    ),
  };
}

function edgeStatus(teacher, student) {
  const teacherToStudent = teacher.narratedTo.has(Number(student.id));
  const studentFromTeacher = student.narratedFrom.has(Number(teacher.id));
  if (teacherToStudent && studentFromTeacher) return "confirmed_both_directions";
  if (teacherToStudent) return "teacher_to_student_only";
  if (studentFromTeacher) return "student_from_teacher_only";
  return "not_present_in_ar_sanad_edges";
}

async function writePolicyFiles(policyDir, result, sourceColumns) {
  const occurrenceColumns = Object.keys(result.matchRows[0]);
  const occurrenceCsv = objectsToCsv(result.matchRows, occurrenceColumns);
  const narratorRows = buildNarratorRows(
    result.selectedProfiles,
    result.selectedOccurrences,
    sourceColumns,
  );
  const narratorColumns = narratorRows.length
    ? Object.keys(narratorRows[0])
    : ["ar_sanad_id"];
  const narratorCsv = objectsToCsv(narratorRows, narratorColumns);
  const provenanceRows = buildFieldProvenance(
    result.selectedProfiles,
    sourceColumns,
  );
  const relationshipColumns = [
    "teacher_ar_sanad_id",
    "teacher_name",
    "student_ar_sanad_id",
    "student_name",
    "occurrence_count",
    "slides",
    "relationship_ids",
    "categories",
    "evidence",
    "ar_sanad_edge_status",
  ];
  const files = {
    "occurrence_matches.csv": occurrenceCsv,
    "narrators.csv": narratorCsv,
    "field_provenance.csv": objectsToCsv(provenanceRows, [
      "ar_sanad_id",
      "output_field",
      "exact_source_value",
      "source_file",
      "source_commit",
      "source_row_number",
      "source_column",
      "transformation",
    ]),
    "relationships.csv": objectsToCsv(
      result.relationshipRows,
      relationshipColumns,
    ),
    "relationships_confirmed.csv": objectsToCsv(
      result.confirmedRelationshipRows,
      relationshipColumns,
    ),
    "summary.json": `${stableJson(result.summary)}\n`,
  };
  const descriptions = [];
  for (const [name, contents] of Object.entries(files)) {
    await fs.writeFile(path.join(policyDir, name), contents, "utf8");
    descriptions.push({ file: name, bytes: Buffer.byteLength(contents), sha256: sha256(contents) });
  }
  return descriptions.sort((a, b) => a.file.localeCompare(b.file));
}

function buildNarratorRows(selectedProfiles, selectedOccurrences, sourceColumns) {
  const occurrenceMap = new Map();
  for (const occurrence of selectedOccurrences) {
    if (!occurrenceMap.has(occurrence.selected_ar_sanad_id)) {
      occurrenceMap.set(occurrence.selected_ar_sanad_id, []);
    }
    occurrenceMap.get(occurrence.selected_ar_sanad_id).push(occurrence);
  }
  return selectedProfiles
    .map((profile) => {
      const matched = occurrenceMap.get(profile.id) || [];
      const metadata = {
        ar_sanad_id: profile.id,
        source_row_number: String(profile.rowNumber),
        source_repository_commit: SOURCE_COMMIT,
        ppt_raw_names: uniqueSorted(matched.map((row) => row.raw_name)).join(" | "),
        ppt_corrected_names: uniqueSorted(
          matched.map((row) => row.corrected_source_name),
        ).join(" | "),
        ppt_occurrence_ids: uniqueSorted(
          matched.map((row) => row.occurrence_id),
        ).join(", "),
        ppt_occurrence_count: String(matched.length),
        ppt_slides: sortNumericStrings(matched.map((row) => row.slide)).join(", "),
        match_methods: uniqueSorted(matched.map((row) => row.match_method)).join(", "),
      };
      const directFields = Object.fromEntries(
        sourceColumns.map((column) => [`source_${column}`, profile.record[column]]),
      );
      return { ...metadata, ...directFields };
    })
    .sort((a, b) => Number(a.ar_sanad_id) - Number(b.ar_sanad_id));
}

function buildFieldProvenance(selectedProfiles, sourceColumns) {
  return selectedProfiles
    .sort((a, b) => Number(a.id) - Number(b.id))
    .flatMap((profile) =>
      sourceColumns.map((column) => ({
        ar_sanad_id: profile.id,
        output_field: `source_${column}`,
        exact_source_value: profile.record[column],
        source_file: "data/raw/ar_sanad/Narrators data.csv",
        source_commit: SOURCE_COMMIT,
        source_row_number: String(profile.rowNumber),
        source_column: column,
        transformation: "direct_copy",
      })),
    );
}

async function compareWithHistorical(
  historicalPolicyDir,
  oldNarrators,
  oldRelationships,
) {
  const newNarrators = rowsToObjects(
    parseCsv(await fs.readFile(path.join(historicalPolicyDir, "narrators.csv"), "utf8")),
  );
  const newRelationships = rowsToObjects(
    parseCsv(
      await fs.readFile(
        path.join(historicalPolicyDir, "relationships_confirmed.csv"),
        "utf8",
      ),
    ),
  );
  const oldIds = new Set(oldNarrators.map((row) => row.AR_Sanad_ID));
  const newIds = new Set(newNarrators.map((row) => row.ar_sanad_id));
  const oldPairs = new Set(
    oldRelationships.map(
      (row) => `${row.Teacher_AR_Sanad_ID}::${row.Student_AR_Sanad_ID}`,
    ),
  );
  const newPairs = new Set(
    newRelationships.map(
      (row) => `${row.teacher_ar_sanad_id}::${row.student_ar_sanad_id}`,
    ),
  );
  const fieldMappings = {
    Canonical_Full_Name: "source_name",
    Kunya: "source_kunia",
    Nisbah_Nasab: "source_nasab",
    Death_Year: "source_death_year",
    Tabaqa: "source_tabaqa",
    Ibn_Hajar_Grade: "source_Ibnhajar_rank",
  };
  const newById = new Map(newNarrators.map((row) => [row.ar_sanad_id, row]));
  const fieldDifferences = [];
  for (const oldRow of oldNarrators) {
    const newRow = newById.get(oldRow.AR_Sanad_ID);
    if (!newRow) continue;
    for (const [oldField, newField] of Object.entries(fieldMappings)) {
      if (oldRow[oldField] !== newRow[newField]) {
        fieldDifferences.push({
          ar_sanad_id: oldRow.AR_Sanad_ID,
          historical_field: oldField,
          raw_source_field: newField,
          historical_value: oldRow[oldField],
          current_raw_value: newRow[newField],
        });
      }
    }
  }
  return {
    historical_narrator_count: oldIds.size,
    rebuilt_narrator_count: newIds.size,
    narrator_ids_in_both: intersection(oldIds, newIds).length,
    narrator_ids_missing_from_rebuild: difference(oldIds, newIds),
    narrator_ids_new_in_rebuild: difference(newIds, oldIds),
    historical_relationship_count: oldPairs.size,
    rebuilt_confirmed_relationship_count: newPairs.size,
    relationship_pairs_in_both: intersection(oldPairs, newPairs).length,
    relationship_pairs_missing_from_rebuild: difference(oldPairs, newPairs),
    relationship_pairs_new_in_rebuild: difference(newPairs, oldPairs),
    direct_field_difference_count_for_shared_ids: fieldDifferences.length,
    direct_field_differences_for_shared_ids: fieldDifferences,
    interpretation:
      "Differences identify matching-policy or pinned-source drift. Historical IDs are comparison evidence only and never feed the rebuild matcher.",
  };
}

function prepareProfile(record, rowNumber) {
  const id = String(record.id);
  const variants = uniqueSorted([record.name, ...parsePythonStringList(record.namings)]).filter(
    (value) => value && value !== "-",
  );
  return {
    id,
    rowNumber,
    record,
    variants,
    narratedFrom: parseIntegerSet(record.narrated_from),
    narratedTo: parseIntegerSet(record.narrated_to),
  };
}

function normalizeStrict(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/g, "")
    .replace(/\u0640/g, "")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/g, "")
    .replace(/[،,:؛;.!?؟()[\]{}"'«»/\\|ـ_-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeSearch(value) {
  return normalizeStrict(value)
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي");
}

function isEligible(tokens, policy) {
  if (tokens.length < policy.minTokens) return false;
  if (
    policy.excludeBareKunya &&
    tokens.length === 2 &&
    ["أبو", "أبي", "ابو", "ابي", "أم", "ام"].includes(tokens[0])
  ) {
    return false;
  }
  return true;
}

function tokenizeNormalized(value) {
  return value ? value.split(" ").filter(Boolean) : [];
}

function containsSequence(haystack, needle) {
  if (!needle.length || needle.length > haystack.length) return false;
  outer: for (let start = 0; start <= haystack.length - needle.length; start += 1) {
    for (let offset = 0; offset < needle.length; offset += 1) {
      if (haystack[start + offset] !== needle[offset]) continue outer;
    }
    return true;
  }
  return false;
}

function parsePythonStringList(value) {
  const text = String(value || "").trim();
  if (!text.startsWith("[") || !text.endsWith("]")) return [];
  const values = [];
  const pattern = /'((?:\\.|[^'\\])*)'/g;
  for (const match of text.matchAll(pattern)) {
    values.push(match[1].replace(/\\'/g, "'").replace(/\\\\/g, "\\"));
  }
  return values;
}

function parseIntegerSet(value) {
  return new Set((String(value || "").match(/\d+/g) || []).map(Number));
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
      } else if (char === '"') {
        inQuotes = false;
      } else {
        field += char;
      }
    } else if (char === '"') {
      inQuotes = true;
    } else if (char === ",") {
      row.push(field);
      field = "";
    } else if (char === "\n" || char === "\r") {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }
  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((candidate) => candidate.some((value) => value !== ""));
}

function rowsToObjects(rows) {
  const header = rows[0];
  return rows.slice(1).map((row) =>
    Object.fromEntries(header.map((column, index) => [column, row[index] ?? ""])),
  );
}

function objectsToCsv(rows, columns) {
  return toCsv([
    columns,
    ...rows.map((row) => columns.map((column) => row[column] ?? "")),
  ]);
}

function toCsv(rows) {
  return `${rows.map((row) => row.map(csvCell).join(",")).join("\n")}\n`;
}

function csvCell(value) {
  const text = String(value ?? "");
  if (!/[",\r\n]/.test(text)) return text;
  return `"${text.replaceAll('"', '""')}"`;
}

function parseArgs(argv) {
  const result = {};
  for (let index = 0; index < argv.length; index += 1) {
    if (argv[index] === "--output") {
      result.output = argv[index + 1];
      index += 1;
    } else {
      throw new Error(`Unknown argument: ${argv[index]}`);
    }
  }
  return result;
}

function compareRelationshipRows(a, b) {
  return (
    Number(a.teacher_ar_sanad_id) - Number(b.teacher_ar_sanad_id) ||
    Number(a.student_ar_sanad_id) - Number(b.student_ar_sanad_id)
  );
}

function countBy(rows, key) {
  return Object.fromEntries(
    [...rows.reduce((map, row) => {
      map.set(row[key], (map.get(row[key]) || 0) + 1);
      return map;
    }, new Map())].sort(([a], [b]) => a.localeCompare(b)),
  );
}

function uniqueSorted(values) {
  return [...new Set(values.filter((value) => value !== ""))].sort((a, b) =>
    String(a).localeCompare(String(b), "ar"),
  );
}

function sortNumericStrings(values) {
  return [...new Set(values)].sort((a, b) => Number(a) - Number(b));
}

function intersection(a, b) {
  return [...a].filter((value) => b.has(value)).sort(numericStringCompare);
}

function difference(a, b) {
  return [...a].filter((value) => !b.has(value)).sort(numericStringCompare);
}

function numericStringCompare(a, b) {
  const aFirst = Number(String(a).split("::")[0]);
  const bFirst = Number(String(b).split("::")[0]);
  return aFirst - bFirst || String(a).localeCompare(String(b));
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function stableJson(value) {
  return JSON.stringify(sortObject(value), null, 2);
}

function sortObject(value) {
  if (Array.isArray(value)) return value.map(sortObject);
  if (value && typeof value === "object" && value.constructor === Object) {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((key) => [key, sortObject(value[key])]),
    );
  }
  return value;
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
