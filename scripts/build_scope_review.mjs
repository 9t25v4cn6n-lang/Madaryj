#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { FileBlob, SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT_DIR = path.join(ROOT, "outputs", "deterministic_scope_review");
const OUTPUT_PATH = path.join(OUTPUT_DIR, "Scope_Review_83_vs_135.xlsx");

await fs.mkdir(OUTPUT_DIR, { recursive: true });

const strictNarrators = rowsToObjects(
  parseCsv(
    await fs.readFile(
      path.join(ROOT, "generated/run1/strict_direct/narrators.csv"),
      "utf8",
    ),
  ),
);
const strictOccurrences = rowsToObjects(
  parseCsv(
    await fs.readFile(
      path.join(ROOT, "generated/run1/strict_direct/occurrence_matches.csv"),
      "utf8",
    ),
  ),
);
const historicalNarrators = rowsToObjects(
  parseCsv(
    await fs.readFile(
      path.join(ROOT, "data/reference/historical/pilot_narrators.csv"),
      "utf8",
    ),
  ),
);

const v4 = await SpreadsheetFile.importXlsx(
  await FileBlob.load(path.join(ROOT, "Most_Famous_Chains_Itqan_Match_v4.xlsx")),
);
const historicalOccurrences = sheetObjects(v4, "Occurrence_Match_Audit");

const strictIds = new Set(strictNarrators.map((row) => row.ar_sanad_id));
const strictOccurrenceById = new Map(
  strictOccurrences.map((row) => [row.occurrence_id, row]),
);
const historicalOccurrencesByNarrator = groupBy(
  historicalOccurrences.filter((row) => row.Selected_AR_Sanad_ID !== ""),
  (row) => row.Selected_AR_Sanad_ID,
);

const retainedRows = historicalNarrators
  .filter((row) => strictIds.has(row.AR_Sanad_ID))
  .map((row) => {
    const strict = strictNarrators.find(
      (candidate) => candidate.ar_sanad_id === row.AR_Sanad_ID,
    );
    return [
      Number(row.AR_Sanad_ID),
      row.Source_Name,
      strict.source_name,
      strict.source_kunia,
      strict.source_death_year,
      strict.source_tabaqa,
      strict.source_Ibnhajar_rank,
      Number(strict.ppt_occurrence_count),
      strict.ppt_slides,
      strict.match_methods,
    ];
  })
  .sort((a, b) => a[0] - b[0]);

const excluded = historicalNarrators
  .filter((row) => !strictIds.has(row.AR_Sanad_ID))
  .map((row) => classifyExcluded(row))
  .sort((a, b) => a.arSanadId - b.arSanadId);

assert(retainedRows.length === 83, `Expected 83 retained rows, got ${retainedRows.length}`);
assert(excluded.length === 52, `Expected 52 excluded rows, got ${excluded.length}`);

const categories = [...new Set(excluded.map((row) => row.category))].sort();
const workbook = Workbook.create();
const summary = workbook.worksheets.add("Summary");
const retained = workbook.worksheets.add("Retained 83");
const excludedSheet = workbook.worksheets.add("Excluded 52");
const method = workbook.worksheets.add("Methodology");

buildSummary(summary, categories);
buildRetained(retained, retainedRows);
buildExcluded(excludedSheet, excluded);
buildMethodology(method);

for (const sheet of [summary, retained, excludedSheet, method]) {
  sheet.showGridLines = false;
}

const inspection = await workbook.inspect({
  kind: "table",
  sheetId: "Summary",
  range: "A1:D20",
  include: "values,formulas",
  tableMaxRows: 20,
  tableMaxCols: 6,
  maxChars: 8000,
});
console.log(inspection.ndjson);

const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 100 },
  summary: "final formula error scan",
  maxChars: 4000,
});
console.log(errors.ndjson);

for (const sheetName of ["Summary", "Retained 83", "Excluded 52", "Methodology"]) {
  const preview = await workbook.render({
    sheetName,
    autoCrop: "all",
    scale: sheetName === "Summary" ? 1.5 : 1,
    format: "png",
  });
  await fs.writeFile(
    path.join(OUTPUT_DIR, `${sheetName.replaceAll(" ", "_")}.png`),
    new Uint8Array(await preview.arrayBuffer()),
  );
}

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(OUTPUT_PATH);

console.log(
  JSON.stringify(
    {
      output: OUTPUT_PATH,
      retained: retainedRows.length,
      excluded: excluded.length,
      exclusion_categories: Object.fromEntries(
        categories.map((category) => [
          category,
          excluded.filter((row) => row.category === category).length,
        ]),
      ),
    },
    null,
    2,
  ),
);

function classifyExcluded(historical) {
  const history = historicalOccurrencesByNarrator.get(historical.AR_Sanad_ID) || [];
  const strict = history
    .map((row) => strictOccurrenceById.get(row.Occurrence_ID))
    .filter(Boolean);
  const statuses = unique(strict.map((row) => row.match_status));
  const rawNames = unique(history.map((row) => row.Raw_Name));
  const correctedNames = unique(history.map((row) => row.Corrected_Source_Name));
  const methods = unique(history.map((row) => row.Match_Status));
  const candidateIds = unique(
    strict.flatMap((row) =>
      row.candidate_ar_sanad_ids
        ? row.candidate_ar_sanad_ids.split(" | ")
        : [],
    ),
  );
  const hasCorrection = history.some((row) => row.Correction_Applied === "Yes");
  const hasConflictingExact = strict.some(
    (row) =>
      row.match_status === "exact_unique" &&
      row.selected_ar_sanad_id !== historical.AR_Sanad_ID,
  );
  let category;
  let why;
  let recommendation;

  if (hasConflictingExact) {
    category = "Conflicting direct identity";
    why =
      "The strict raw-name matcher resolves at least one occurrence to a different AR-Sanad ID.";
    recommendation = "Investigate before use; do not approve automatically.";
  } else if (strict.length && strict.every((row) => row.match_status === "ineligible_not_full_name")) {
    category = "Under three-token rule";
    why =
      "Every relevant PowerPoint expression has fewer than three normalized tokens, so strict matching intentionally does not attempt an identity selection.";
    recommendation = "Keep excluded unless you deliberately approve a documented short-name override.";
  } else if (strict.some((row) => row.match_status === "exact_ambiguous")) {
    category = "Exact name is ambiguous";
    why = "The same normalized PowerPoint name occurs for more than one repository profile.";
    recommendation = "Keep excluded unless external evidence uniquely identifies the narrator.";
  } else if (hasCorrection) {
    category = "Source correction required";
    why =
      "The historical selection depends on changing the PowerPoint text before matching; the strict policy uses the uncorrected text only.";
    recommendation = "Review the correction register and its cited source before approving an override.";
  } else if (historical.Direct_Match_Methods.includes("token_subset_unique")) {
    category = "Token-subset inference required";
    why =
      "The historical identity was selected by matching only part of a longer name expression; no unique raw exact match survives the strict rule.";
    recommendation = "Keep excluded unless the narrator is essential and separately source-evidenced.";
  } else {
    category = "No raw exact match";
    why = "No unique exact repository naming matches the raw PowerPoint expression under the strict normalization.";
    recommendation = "Keep excluded pending source-backed identity evidence.";
  }

  return {
    arSanadId: Number(historical.AR_Sanad_ID),
    sourceName: historical.Source_Name,
    canonicalName: historical.Canonical_Full_Name,
    kunya: historical.Kunya,
    deathYear: historical.Death_Year,
    tabaqa: historical.Tabaqa,
    grade: historical.Ibn_Hajar_Grade,
    historicalMethods: historical.Direct_Match_Methods,
    slides: historical.Slides,
    historicalOccurrenceStatuses: methods.join(" | "),
    strictStatuses: statuses.join(" | ") || "No linked occurrence found",
    rawNames: rawNames.join(" | "),
    correctedNames: correctedNames.join(" | "),
    correctionApplied: hasCorrection ? "Yes" : "No",
    candidateIds: candidateIds.join(" | "),
    category,
    why,
    recommendation,
  };
}

function buildSummary(sheet, exclusionCategories) {
  sheet.getRange("A1:D1").merge();
  sheet.getRange("A1").values = [["Narrator scope review — strict 83 versus historical 135"]];
  sheet.getRange("A2:D2").merge();
  sheet.getRange("A2").values = [[
    "PowerPoint defines the learning scope. This workbook shows which historical narrators survive raw-name-only, unique exact matching against the pinned AR-Sanad source.",
  ]];
  sheet.getRange("A4:A7").values = [
    ["Historical pilot"],
    ["Retained by strict policy"],
    ["Excluded from historical pilot"],
    ["Strict retention rate"],
  ];
  sheet.getRange("B4").formulas = [["=B5+B6"]];
  sheet.getRange("B5").formulas = [["=COUNTA('Retained 83'!A2:A84)"]];
  sheet.getRange("B6").formulas = [["=COUNTA('Excluded 52'!A2:A53)"]];
  sheet.getRange("B7").formulas = [["=B5/B4"]];
  sheet.getRange("A9:D9").merge();
  sheet.getRange("A9").values = [["Exclusion reasons"]];
  sheet.getRange("A10:B10").values = [["Reason", "Narrators"]];
  const categoryRows = exclusionCategories.map((category) => [category, null]);
  sheet.getRangeByIndexes(10, 0, categoryRows.length, 2).values = categoryRows;
  for (let index = 0; index < categoryRows.length; index += 1) {
    const row = 11 + index;
    sheet.getRange(`B${row}`).formulas = [[`=COUNTIF('Excluded 52'!P$2:P$53,A${row})`]];
  }
  const noteRow = 12 + categoryRows.length;
  sheet.getRange(`A${noteRow}:D${noteRow}`).merge();
  sheet.getRange(`A${noteRow}`).values = [[
    "Recommendation: retain the 83 as the clean default. Review excluded narrators only for explicit, source-evidenced overrides; do not restore all 52 automatically.",
  ]];

  sheet.getRange("A1:D1").format = {
    fill: "#17324D",
    font: { bold: true, color: "#FFFFFF" },
    rowHeight: 30,
    verticalAlignment: "center",
  };
  sheet.getRange("A2:D2").format = {
    fill: "#E8F0F7",
    font: { color: "#334E68", italic: true },
    wrapText: true,
    rowHeight: 42,
  };
  sheet.getRange("A4:A7").format = { font: { bold: true, color: "#334E68" } };
  sheet.getRange("B4:B6").format = {
    fill: "#DCEFE3",
    font: { bold: true, color: "#195C37" },
    horizontalAlignment: "center",
  };
  sheet.getRange("B7").format = {
    fill: "#FFF2CC",
    font: { bold: true, color: "#7A4E00" },
    numberFormat: "0.0%",
    horizontalAlignment: "center",
  };
  sheet.getRange("A9:D9").format = {
    fill: "#D9E2F3",
    font: { bold: true, color: "#17324D" },
  };
  sheet.getRange("A10:B10").format = {
    fill: "#4F6D8A",
    font: { bold: true, color: "#FFFFFF" },
  };
  sheet.getRange(`A${noteRow}:D${noteRow}`).format = {
    fill: "#FFF2CC",
    font: { bold: true, color: "#7A4E00" },
    wrapText: true,
    rowHeight: 45,
  };
  sheet.getRange("A1:D20").format.verticalAlignment = "center";
  sheet.getRange("A1:D20").format.borders = {
    insideHorizontal: { style: "thin", color: "#D9E2EC" },
  };
  sheet.getRange("A1:A20").format.columnWidth = 38;
  sheet.getRange("B1:B20").format.columnWidth = 18;
  sheet.getRange("C1:D20").format.columnWidth = 18;
  sheet.freezePanes.freezeRows(2);
}

function buildRetained(sheet, rows) {
  const headers = [
    "AR-Sanad ID",
    "PowerPoint source name",
    "Canonical full name (direct copy)",
    "Kunya",
    "Death year",
    "Tabaqa",
    "Ibn Hajar grade",
    "Strict occurrences",
    "Slides",
    "Match method",
  ];
  sheet.getRangeByIndexes(0, 0, 1, headers.length).values = [headers];
  sheet.getRangeByIndexes(1, 0, rows.length, headers.length).values = rows;
  const table = sheet.tables.add(`A1:J${rows.length + 1}`, true, "RetainedNarratorsTable");
  table.style = "TableStyleMedium2";
  sheet.freezePanes.freezeRows(1);
  sheet.freezePanes.freezeColumns(1);
  sheet.getRange(`A1:J${rows.length + 1}`).format.verticalAlignment = "center";
  sheet.getRange(`B2:J${rows.length + 1}`).format.wrapText = true;
  sheet.getRange(`A1:A${rows.length + 1}`).format.columnWidth = 12;
  sheet.getRange(`B1:C${rows.length + 1}`).format.columnWidth = 34;
  sheet.getRange(`D1:F${rows.length + 1}`).format.columnWidth = 20;
  sheet.getRange(`G1:G${rows.length + 1}`).format.columnWidth = 36;
  sheet.getRange(`H1:J${rows.length + 1}`).format.columnWidth = 16;
  sheet.getRange(`B2:G${rows.length + 1}`).format.horizontalAlignment = "right";
}

function buildExcluded(sheet, rows) {
  const headers = [
    "AR-Sanad ID",
    "Historical source name",
    "Canonical full name",
    "Kunya",
    "Death year",
    "Tabaqa",
    "Ibn Hajar grade",
    "Historical method",
    "Slides",
    "Historical occurrence status",
    "Strict occurrence status",
    "Raw PowerPoint expressions",
    "Corrected expressions",
    "Correction applied",
    "Strict candidate IDs",
    "Exclusion category",
    "Why excluded",
    "Recommended handling",
    "Decision",
  ];
  const values = rows.map((row) => [
    row.arSanadId,
    row.sourceName,
    row.canonicalName,
    row.kunya,
    row.deathYear,
    row.tabaqa,
    row.grade,
    row.historicalMethods,
    row.slides,
    row.historicalOccurrenceStatuses,
    row.strictStatuses,
    row.rawNames,
    row.correctedNames,
    row.correctionApplied,
    row.candidateIds,
    row.category,
    row.why,
    row.recommendation,
    "Pending review",
  ]);
  sheet.getRangeByIndexes(0, 0, 1, headers.length).values = [headers];
  sheet.getRangeByIndexes(1, 0, values.length, headers.length).values = values;
  const table = sheet.tables.add(`A1:S${values.length + 1}`, true, "ExcludedNarratorsTable");
  table.style = "TableStyleMedium4";
  sheet.freezePanes.freezeRows(1);
  sheet.freezePanes.freezeColumns(2);
  sheet.getRange(`B2:S${values.length + 1}`).format.wrapText = true;
  sheet.getRange(`B2:G${values.length + 1}`).format.horizontalAlignment = "right";
  sheet.getRange(`S2:S${values.length + 1}`).dataValidation = {
    rule: {
      type: "list",
      values: ["Pending review", "Keep excluded", "Propose override", "Approved override"],
    },
  };
  sheet.getRange(`P2:P${values.length + 1}`).conditionalFormats.add("containsText", {
    text: "ambiguous",
    format: { fill: "#FCE8E6", font: { color: "#A61B1B" } },
  });
  sheet.getRange(`S2:S${values.length + 1}`).conditionalFormats.add("containsText", {
    text: "Approved override",
    format: { fill: "#DCEFE3", font: { color: "#195C37", bold: true } },
  });
  sheet.getRange(`A1:A${values.length + 1}`).format.columnWidth = 12;
  sheet.getRange(`B1:C${values.length + 1}`).format.columnWidth = 34;
  sheet.getRange(`D1:F${values.length + 1}`).format.columnWidth = 18;
  sheet.getRange(`G1:G${values.length + 1}`).format.columnWidth = 34;
  sheet.getRange(`H1:K${values.length + 1}`).format.columnWidth = 22;
  sheet.getRange(`L1:M${values.length + 1}`).format.columnWidth = 36;
  sheet.getRange(`N1:O${values.length + 1}`).format.columnWidth = 18;
  sheet.getRange(`P1:P${values.length + 1}`).format.columnWidth = 28;
  sheet.getRange(`Q1:R${values.length + 1}`).format.columnWidth = 46;
  sheet.getRange(`S1:S${values.length + 1}`).format.columnWidth = 20;
}

function buildMethodology(sheet) {
  const rows = [
    ["Item", "Definition"],
    ["Learning scope", "The PowerPoint/source page determines which narrators are relevant. This review does not rerank narrator importance."],
    ["Strict inclusion", "Raw PowerPoint name; at least three normalized tokens; exactly one repository canonical name or recorded naming matches."],
    ["Excluded operations", "No source corrections, token-subset inference, network resolution, fuzzy matching, AI selection, or inherited historical ID."],
    ["Raw source", "https://github.com/somaia02/Narrator-Disambiguation"],
    ["Pinned commit", "ddde1960dd4af1e50ecbe36ff5b92dee0c48bcf4"],
    ["Raw file SHA-256", "d66fa14aa1bba9500f914d20899de197391f6cb5fc16e86c63c856128f0e3545"],
    ["Historical role", "The 135-person workbook is comparison evidence only. Its selected IDs never feed the strict matcher."],
    ["Decision rule", "An override should identify the PowerPoint occurrence, selected AR-Sanad ID, supporting source, reason, and approval status."],
    ["Important caution", "Excluded does not mean the historical identity is wrong. It means the identity is not established by the deliberately narrow raw-exact policy."],
  ];
  sheet.getRangeByIndexes(0, 0, rows.length, 2).values = rows;
  const table = sheet.tables.add(`A1:B${rows.length}`, true, "MethodologyTable");
  table.style = "TableStyleMedium2";
  sheet.getRange(`A1:B${rows.length}`).format.wrapText = true;
  sheet.getRange(`A1:A${rows.length}`).format.columnWidth = 24;
  sheet.getRange(`B1:B${rows.length}`).format.columnWidth = 90;
  sheet.getRange(`A2:A${rows.length}`).format.font = { bold: true, color: "#334E68" };
  sheet.freezePanes.freezeRows(1);
}

function sheetObjects(workbook, sheetName) {
  const values = workbook.worksheets.getItem(sheetName).getUsedRange().values;
  const header = values[0].map(cellText);
  return values.slice(1).map((row) =>
    Object.fromEntries(header.map((column, index) => [column, cellText(row[index])])),
  );
}

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (quoted) {
      if (char === '"' && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else if (char === '"') quoted = false;
      else field += char;
    } else if (char === '"') quoted = true;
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
  return rows.filter((candidate) => candidate.some((value) => value !== ""));
}

function rowsToObjects(rows) {
  const header = rows[0];
  return rows.slice(1).map((row) =>
    Object.fromEntries(header.map((column, index) => [column, row[index] ?? ""])),
  );
}

function groupBy(rows, key) {
  const result = new Map();
  for (const row of rows) {
    const value = key(row);
    if (!result.has(value)) result.set(value, []);
    result.get(value).push(row);
  }
  return result;
}

function unique(values) {
  return [...new Set(values.filter(Boolean))].sort((a, b) =>
    String(a).localeCompare(String(b), "ar"),
  );
}

function cellText(value) {
  return value === null || value === undefined ? "" : String(value);
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
