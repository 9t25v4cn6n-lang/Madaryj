#!/usr/bin/env node

import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SpreadsheetFile, Workbook } from "@oai/artifact-tool";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const RUN_DIR = path.join(ROOT, "generated", "v2", "run1");
const OUTPUT_DIR = path.join(ROOT, "outputs", "structured_context_review");
const OUTPUT_PATH = path.join(OUTPUT_DIR, "Structured_Context_Review.xlsx");
await fs.mkdir(OUTPUT_DIR, { recursive: true });

const narrators = rowsToObjects(
  parseCsv(await fs.readFile(path.join(RUN_DIR, "structured_context/narrators.csv"), "utf8")),
);
const occurrences = rowsToObjects(
  parseCsv(
    await fs.readFile(
      path.join(RUN_DIR, "structured_context/occurrence_matches.csv"),
      "utf8",
    ),
  ),
);
const historical = rowsToObjects(
  parseCsv(
    await fs.readFile(
      path.join(ROOT, "data/reference/historical/pilot_narrators.csv"),
      "utf8",
    ),
  ),
);
const summaryJson = JSON.parse(
  await fs.readFile(path.join(RUN_DIR, "structured_context/summary.json"), "utf8"),
);

const narratorById = new Map(narrators.map((row) => [row.ar_sanad_id, row]));
const historicalIds = new Set(historical.map((row) => row.AR_Sanad_ID));
const newNarrators = narrators.filter((row) => !historicalIds.has(row.ar_sanad_id));
const historicalComparison = historical.map((row) => {
  const current = narratorById.get(row.AR_Sanad_ID);
  return {
    ar_sanad_id: row.AR_Sanad_ID,
    historical_source_name: row.Source_Name,
    canonical_full_name: row.Canonical_Full_Name,
    historical_methods: row.Direct_Match_Methods,
    historical_slides: row.Slides,
    current_status: current ? "Recovered" : "Not recovered",
    current_methods: current?.match_methods || "",
    evidence_tier: current?.evidence_tier || "",
  };
});

assert(narrators.length === summaryJson.selected_narrators, "Narrator count mismatch");
assert(occurrences.length === 532, "PowerPoint v2.1 occurrence count mismatch");
assert(historical.length === 135, "Historical count mismatch");

const workbook = Workbook.create();
const summary = workbook.worksheets.add("Summary");
const matched = workbook.worksheets.add("Matched Narrators");
const history = workbook.worksheets.add("Historical 135");
const newSheet = workbook.worksheets.add("New Beyond 135");
const audit = workbook.worksheets.add("Matching Audit");
const methodology = workbook.worksheets.add("Methodology");

buildMatchedSheet(matched, narrators, "MatchedNarratorsTable");
buildHistoricalSheet(history, historicalComparison);
buildMatchedSheet(newSheet, newNarrators, "NewNarratorsTable");
buildAuditSheet(audit, occurrences);
buildSummarySheet(summary, {
  matchedRows: narrators.length,
  historicalRows: historical.length,
  newRows: newNarrators.length,
  occurrenceRows: occurrences.length,
});
buildMethodologySheet(methodology);

for (const sheet of [summary, matched, history, newSheet, audit, methodology]) {
  sheet.showGridLines = false;
}

console.log(
  (
    await workbook.inspect({
      kind: "table",
      sheetId: "Summary",
      range: "A1:D28",
      include: "values,formulas",
      tableMaxRows: 28,
      tableMaxCols: 6,
      maxChars: 10000,
    })
  ).ndjson,
);
console.log(
  (
    await workbook.inspect({
      kind: "match",
      searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
      options: { useRegex: true, maxResults: 100 },
      summary: "formula error scan",
      maxChars: 4000,
    })
  ).ndjson,
);

const renderRanges = {
  Summary: "A1:D24",
  "Matched Narrators": "A1:L30",
  "Historical 135": "A1:H30",
  "New Beyond 135": "A1:L30",
  "Matching Audit": "A1:Q30",
  Methodology: "A1:B14",
};
for (const [sheetName, range] of Object.entries(renderRanges)) {
  const image = await workbook.render({
    sheetName,
    range,
    scale: sheetName === "Summary" ? 1.5 : 1,
    format: "png",
  });
  await fs.writeFile(
    path.join(OUTPUT_DIR, `${sheetName.replaceAll(" ", "_")}.png`),
    new Uint8Array(await image.arrayBuffer()),
  );
}

const output = await SpreadsheetFile.exportXlsx(workbook);
await output.save(OUTPUT_PATH);
console.log(
  JSON.stringify(
    {
      output: OUTPUT_PATH,
      matched_narrators: narrators.length,
      independently_resolved: summaryJson.independently_resolved_narrators,
      neighbour_only_review: summaryJson.neighbour_only_narrators,
      historical_recovered: historicalComparison.filter(
        (row) => row.current_status === "Recovered",
      ).length,
      historical_missing: historicalComparison
        .filter((row) => row.current_status === "Not recovered")
        .map((row) => ({ id: row.ar_sanad_id, name: row.historical_source_name })),
      new_beyond_historical: newNarrators.length,
    },
    null,
    2,
  ),
);

function buildSummarySheet(sheet, counts) {
  sheet.getRange("A1:D1").merge();
  sheet.getRange("A1").values = [["Structured-context narrator rebuild"]];
  sheet.getRange("A2:D2").merge();
  sheet.getRange("A2").values = [[
    "Fresh pipeline output using name variants, nasab, kunia, and a non-circular one-pass teacher/student tie-breaker. No token-count exclusion is applied.",
  ]];

  sheet.getRange("A4:A12").values = [
    ["PowerPoint occurrences"],
    ["Matched occurrences"],
    ["Unresolved occurrences"],
    ["Matched narrator profiles"],
    ["Tier A — independently resolved"],
    ["Tier B — neighbour-only review"],
    ["Historical 135 recovered"],
    ["Historical 135 not recovered"],
    ["New beyond historical 135"],
  ];
  sheet.getRange("B4").formulas = [[`=COUNTA('Matching Audit'!A2:A${counts.occurrenceRows + 1})`]];
  sheet.getRange("B5").formulas = [[`=COUNTA('Matching Audit'!J2:J${counts.occurrenceRows + 1})`]];
  sheet.getRange("B6").formulas = [["=B4-B5"]];
  sheet.getRange("B7").formulas = [[`=COUNTA('Matched Narrators'!A2:A${counts.matchedRows + 1})`]];
  sheet.getRange("B8").formulas = [[`=COUNTIF('Matched Narrators'!L2:L${counts.matchedRows + 1},"A — independently resolved")`]];
  sheet.getRange("B9").formulas = [[`=COUNTIF('Matched Narrators'!L2:L${counts.matchedRows + 1},"B — neighbour-only review")`]];
  sheet.getRange("B10").formulas = [[`=COUNTIF('Historical 135'!F2:F${counts.historicalRows + 1},"Recovered")`]];
  sheet.getRange("B11").formulas = [[`=COUNTIF('Historical 135'!F2:F${counts.historicalRows + 1},"Not recovered")`]];
  sheet.getRange("B12").formulas = [[`=COUNTA('New Beyond 135'!A2:A${counts.newRows + 1})`]];

  sheet.getRange("A14:D14").merge();
  sheet.getRange("A14").values = [["Matched occurrence methods"]];
  sheet.getRange("A15:A17").values = [["Exact"], ["Nasab/kunia structured fields"], ["Teacher/student tie-breaker"]];
  sheet.getRange("B15").formulas = [[`=COUNTIF('Matching Audit'!F2:F${counts.occurrenceRows + 1},"exact_unique")`]];
  sheet.getRange("B16").formulas = [[`=COUNTIF('Matching Audit'!F2:F${counts.occurrenceRows + 1},"structured_fields_unique")+COUNTIF('Matching Audit'!F2:F${counts.occurrenceRows + 1},"exact_plus_structured_fields_unique")`]];
  sheet.getRange("B17").formulas = [[`=COUNTIF('Matching Audit'!F2:F${counts.occurrenceRows + 1},"neighbour_resolved")`]];

  sheet.getRange("A19:D19").merge();
  sheet.getRange("A19").values = [["Critical interpretation"]];
  sheet.getRange("A20:D22").merge();
  sheet.getRange("A20").values = [[
    "Tier A is suitable as the default regenerated data layer. Tier B is deliberately separated: teacher/student evidence is useful, but it should remain reviewable because source aliases and graph links can contain noise. The pipeline never uses a neighbour that was itself resolved by another neighbour.",
  ]];

  styleTitle(sheet, "A1:D1", "A2:D2");
  sheet.getRange("A4:A12").format = { font: { bold: true, color: "#334E68" } };
  sheet.getRange("B4:B12").format = {
    fill: "#DCEFE3",
    font: { bold: true, color: "#195C37" },
    horizontalAlignment: "center",
  };
  sheet.getRange("A14:D14").format = sectionStyle();
  sheet.getRange("A19:D19").format = sectionStyle();
  sheet.getRange("A20:D22").format = {
    fill: "#FFF2CC",
    font: { bold: true, color: "#7A4E00" },
    wrapText: true,
    verticalAlignment: "center",
  };
  sheet.getRange("A1:D24").format.borders = {
    insideHorizontal: { style: "thin", color: "#D9E2EC" },
  };
  sheet.getRange("A1:A24").format.columnWidth = 39;
  sheet.getRange("B1:B24").format.columnWidth = 18;
  sheet.getRange("C1:D24").format.columnWidth = 20;
  sheet.freezePanes.freezeRows(2);
}

function buildMatchedSheet(sheet, rows, tableName) {
  const headers = [
    "AR-Sanad ID",
    "PowerPoint expressions",
    "Canonical full name",
    "Kunya",
    "Nasab",
    "Death year",
    "Tabaqa",
    "Ibn Hajar grade",
    "Occurrences",
    "Slides",
    "Match methods",
    "Evidence tier",
  ];
  const values = rows.map((row) => [
    Number(row.ar_sanad_id),
    row.ppt_raw_names,
    row.source_name,
    row.source_kunia,
    row.source_nasab,
    row.source_death_year,
    row.source_tabaqa,
    row.source_Ibnhajar_rank,
    Number(row.ppt_occurrence_count),
    row.ppt_slides,
    row.match_methods,
    row.evidence_tier,
  ]);
  sheet.getRangeByIndexes(0, 0, 1, headers.length).values = [headers];
  if (values.length) {
    sheet.getRangeByIndexes(1, 0, values.length, headers.length).values = values;
  }
  const table = sheet.tables.add(`A1:L${values.length + 1}`, true, tableName);
  table.style = "TableStyleMedium2";
  sheet.freezePanes.freezeRows(1);
  sheet.freezePanes.freezeColumns(1);
  const last = values.length + 1;
  sheet.getRange(`B2:L${last}`).format.wrapText = true;
  sheet.getRange(`B2:H${last}`).format.horizontalAlignment = "right";
  setWidths(sheet, last, [12, 36, 38, 20, 28, 20, 18, 38, 12, 16, 22, 24]);
  if (values.length) {
    sheet.getRange(`L2:L${last}`).conditionalFormats.add("containsText", {
      text: "B —",
      format: { fill: "#FFF2CC", font: { color: "#7A4E00", bold: true } },
    });
  }
}

function buildHistoricalSheet(sheet, rows) {
  const headers = [
    "AR-Sanad ID",
    "Historical source name",
    "Canonical full name",
    "Historical methods",
    "Historical slides",
    "Current status",
    "Current methods",
    "Evidence tier",
  ];
  const values = rows.map((row) => [
    Number(row.ar_sanad_id),
    row.historical_source_name,
    row.canonical_full_name,
    row.historical_methods,
    row.historical_slides,
    row.current_status,
    row.current_methods,
    row.evidence_tier,
  ]);
  sheet.getRangeByIndexes(0, 0, 1, headers.length).values = [headers];
  sheet.getRangeByIndexes(1, 0, values.length, headers.length).values = values;
  const table = sheet.tables.add(`A1:H${values.length + 1}`, true, "HistoricalComparisonTable");
  table.style = "TableStyleMedium4";
  sheet.freezePanes.freezeRows(1);
  sheet.freezePanes.freezeColumns(1);
  sheet.getRange(`B2:H${values.length + 1}`).format.wrapText = true;
  setWidths(sheet, values.length + 1, [12, 36, 38, 22, 16, 18, 22, 24]);
  sheet.getRange(`F2:F${values.length + 1}`).conditionalFormats.add("containsText", {
    text: "Not recovered",
    format: { fill: "#FCE8E6", font: { color: "#A61B1B", bold: true } },
  });
}

function buildAuditSheet(sheet, rows) {
  const headers = [
    "Occurrence ID",
    "Slide",
    "Raw PowerPoint name",
    "Name used for matching",
    "Correction used",
    "Status",
    "Method",
    "Candidate count",
    "Candidate IDs",
    "Selected AR-Sanad ID",
    "Canonical full name",
    "Name evidence",
    "Nasab evidence",
    "Kunya evidence",
    "Neighbour evidence",
    "Path",
    "Correction source URL",
  ];
  const values = rows.map((row) => [
    row.occurrence_id,
    Number(row.slide),
    row.raw_name,
    row.policy_source_name,
    row.correction_used,
    row.match_status,
    row.match_method,
    Number(row.candidate_count || 0),
    row.candidate_ar_sanad_ids,
    row.selected_ar_sanad_id ? Number(row.selected_ar_sanad_id) : null,
    row.canonical_full_name,
    row.matched_name_evidence,
    row.matched_nasab_evidence,
    row.matched_kunia_evidence,
    row.neighbour_evidence,
    row.path,
    row.correction_evidence_url,
  ]);
  sheet.getRangeByIndexes(0, 0, 1, headers.length).values = [headers];
  sheet.getRangeByIndexes(1, 0, values.length, headers.length).values = values;
  const table = sheet.tables.add(`A1:Q${values.length + 1}`, true, "MatchingAuditTable");
  table.style = "TableStyleMedium2";
  sheet.freezePanes.freezeRows(1);
  sheet.freezePanes.freezeColumns(2);
  sheet.getRange(`C2:Q${values.length + 1}`).format.wrapText = true;
  setWidths(sheet, values.length + 1, [14, 9, 34, 34, 14, 24, 22, 13, 26, 16, 38, 30, 24, 24, 36, 42, 34]);
  sheet.getRange(`F2:F${values.length + 1}`).conditionalFormats.add("containsText", {
    text: "ambiguous",
    format: { fill: "#FCE8E6", font: { color: "#A61B1B" } },
  });
  sheet.getRange(`G2:G${values.length + 1}`).conditionalFormats.add("containsText", {
    text: "neighbour_tiebreak",
    format: { fill: "#FFF2CC", font: { color: "#7A4E00", bold: true } },
  });
}

function buildMethodologySheet(sheet) {
  const rows = [
    ["Rule", "Implementation"],
    ["Curriculum scope", "The verified PowerPoint extraction supplies narrator occurrences and relationships. No narrator-importance ranking is generated."],
    ["Token count", "No minimum token count. Short and one-word names are evaluated; unresolved ambiguity is retained rather than forced."],
    ["Name evidence", "Candidate names come only from raw AR-Sanad canonical names and recorded namings."],
    ["Ancestry boundary", "A contained candidate beginning after an earlier بن، ابن or بنت is rejected so a father or ancestor is not selected as the narrator."],
    ["Nasab and kunia", "Qualifiers in the PowerPoint expression are matched against the raw nasab and kunia fields. A candidate is selected only when the structured evidence produces a unique best result."],
    ["Corrections", "Only correction-register rows with a URL and status Confirmed against source page may replace the raw PowerPoint spelling. The URL is retained per occurrence."],
    ["Teacher/student evidence", "One pass only. Neighbours must already be independently resolved by exact or structured-field evidence. Neighbour-resolved results never become anchors."],
    ["One-word contextual names", "A one-word ambiguous name requires at least two independently resolved confirmed neighbour edges; one edge is insufficient."],
    ["Tier A", "At least one occurrence independently resolves the profile through exact name or structured nasab/kunia evidence."],
    ["Tier B", "The profile is supported only by the teacher/student tie-breaker and remains explicitly reviewable."],
    ["Domain data", "All narrator fields are direct copies from the pinned raw CSV. The pipeline generates only matching and provenance metadata."],
    ["Raw repository", "https://github.com/somaia02/Narrator-Disambiguation"],
    ["Pinned commit", "ddde1960dd4af1e50ecbe36ff5b92dee0c48bcf4"],
  ];
  sheet.getRangeByIndexes(0, 0, rows.length, 2).values = rows;
  const table = sheet.tables.add(`A1:B${rows.length}`, true, "StructuredMethodologyTable");
  table.style = "TableStyleMedium2";
  sheet.getRange(`A1:B${rows.length}`).format.wrapText = true;
  sheet.getRange(`A2:A${rows.length}`).format.font = { bold: true, color: "#334E68" };
  sheet.getRange(`A1:A${rows.length}`).format.columnWidth = 28;
  sheet.getRange(`B1:B${rows.length}`).format.columnWidth = 96;
  sheet.freezePanes.freezeRows(1);
}

function styleTitle(sheet, titleRange, subtitleRange) {
  sheet.getRange(titleRange).format = {
    fill: "#17324D",
    font: { bold: true, color: "#FFFFFF" },
    rowHeight: 30,
    verticalAlignment: "center",
  };
  sheet.getRange(subtitleRange).format = {
    fill: "#E8F0F7",
    font: { italic: true, color: "#334E68" },
    wrapText: true,
    rowHeight: 42,
  };
}

function sectionStyle() {
  return { fill: "#D9E2F3", font: { bold: true, color: "#17324D" } };
}

function setWidths(sheet, lastRow, widths) {
  widths.forEach((width, index) => {
    const column = columnName(index + 1);
    sheet.getRange(`${column}1:${column}${lastRow}`).format.columnWidth = width;
  });
}

function columnName(number) {
  let result = "";
  let value = number;
  while (value > 0) {
    value -= 1;
    result = String.fromCharCode(65 + (value % 26)) + result;
    value = Math.floor(value / 26);
  }
  return result;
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

function assert(condition, message) {
  if (!condition) throw new Error(message);
}
