#!/usr/bin/env node

import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const ARTIFACT_TOOL_MODULE =
  process.env.ARTIFACT_TOOL_MODULE || "@oai/artifact-tool";

const { FileBlob, SpreadsheetFile } = await importArtifactTool(
  ARTIFACT_TOOL_MODULE,
);

const v4Path = path.join(ROOT, "Most_Famous_Chains_Itqan_Match_v4.xlsx");
const pilotPath = path.join(ROOT, "Rijal_Pilot_135_With_Key_Facts_v1.xlsx");
const extractionPath = path.join(ROOT, "Most_Famous_Chains_Extraction_v2.xlsx");
const inputDir = path.join(ROOT, "data", "input");
const referenceDir = path.join(ROOT, "data", "reference", "historical");

await fs.mkdir(inputDir, { recursive: true });
await fs.mkdir(referenceDir, { recursive: true });

const v4 = await SpreadsheetFile.importXlsx(await FileBlob.load(v4Path));
const pilot = await SpreadsheetFile.importXlsx(await FileBlob.load(pilotPath));
const extraction = await SpreadsheetFile.importXlsx(await FileBlob.load(extractionPath));

const occurrenceColumns = [
  "Occurrence_ID",
  "Occurrence_Key",
  "Source_Type",
  "Slide",
  "Role",
  "Raw_Name",
  "Corrected_Source_Name",
  "Correction_Applied",
  "Path",
  "Node_ID",
];

const relationshipColumns = [
  "Relationship_ID",
  "Slide",
  "Section_Subject",
  "Category",
  "Teacher_Exact",
  "Student_Exact",
  "Evidence",
  "Source_Node_ID",
  "Target_Node_ID",
  "Review_Flag",
];

const correctionColumns = [
  "Raw_PowerPoint_Name",
  "Corrected_Source_Name",
  "Basis",
  "Source_URL",
  "Status",
];

const slideContextColumns = [
  "Slide",
  "Shape_Order",
  "Shape_Name",
  "X_EMU",
  "Y_EMU",
  "Text_Exact",
];

const nodeColumns = [
  "Slide",
  "Diagram",
  "Slide_Title",
  "Node_Order",
  "Node_ID",
  "Text_Exact",
  "Point_Type",
  "Root_Text",
  "Depth",
  "Parent_Node_ID",
  "Parent_Text",
  "Sibling_Order",
  "Child_Count",
  "Is_Root",
  "Is_Leaf",
  "Path",
];

const semanticRelationshipColumns = [
  "Slide",
  "Subject_Exact",
  "Relationship_Label",
  "Relationship_Code",
  "Related_Order",
  "Related_Person_Exact",
  "SmartArt_Node_ID",
  "Diagram_XML",
];

const boxGeometryColumns = [
  "Box_ID",
  "Slide",
  "Target_Type",
  "Target_ID",
  "Target_Name",
  "Text_Exact",
  "X_EMU",
  "Y_EMU",
  "Width_EMU",
  "Height_EMU",
  "X_Pct",
  "Y_Pct",
  "Width_Pct",
  "Height_Pct",
  "Source",
];

const historicalNarratorColumns = [
  "Local_Narrator_ID",
  "AR_Sanad_ID",
  "Source_Name",
  "Canonical_Full_Name",
  "Kunya",
  "Nisbah_Nasab",
  "Death_Year",
  "Tabaqa",
  "Ibn_Hajar_Grade",
  "High_Confidence_Occurrences",
  "Slides",
  "Direct_Match_Methods",
];

const historicalRelationshipColumns = [
  "Teacher_AR_Sanad_ID",
  "Teacher_Name",
  "Student_AR_Sanad_ID",
  "Student_Name",
  "Occurrence_Count",
  "Slides",
  "Evidence",
  "AR_Sanad_Edge_Status",
];

const files = [
  await exportSheetSubset(
    v4,
    "Occurrence_Match_Audit",
    occurrenceColumns,
    path.join(inputDir, "ppt_occurrences.csv"),
  ),
  await exportSheetSubset(
    v4,
    "Working_Relationships",
    relationshipColumns,
    path.join(inputDir, "ppt_relationships.csv"),
  ),
  await exportSheetSubset(
    v4,
    "Source_Corrections",
    correctionColumns,
    path.join(inputDir, "source_corrections.csv"),
  ),
  await exportSheetSubset(
    extraction,
    "Slide_Context",
    slideContextColumns,
    path.join(inputDir, "ppt_slide_context.csv"),
  ),
  await exportSheetSubset(
    extraction,
    "Nodes",
    nodeColumns,
    path.join(inputDir, "ppt_nodes.csv"),
  ),
  await exportSheetSubset(
    extraction,
    "Semantic_Relationships",
    semanticRelationshipColumns,
    path.join(inputDir, "ppt_semantic_relationships.csv"),
  ),
  await exportSheetSubset(
    extraction,
    "Box_Geometry",
    boxGeometryColumns,
    path.join(inputDir, "ppt_box_geometry.csv"),
  ),
  await exportSheetSubset(
    pilot,
    "Pilot_Narrators",
    historicalNarratorColumns,
    path.join(referenceDir, "pilot_narrators.csv"),
  ),
  await exportSheetSubset(
    pilot,
    "Pilot_Relationships",
    historicalRelationshipColumns,
    path.join(referenceDir, "pilot_relationships.csv"),
  ),
];

const manifest = {
  schema_version: 1,
  purpose:
    "Frozen, non-matching inputs exported from independently audited historical workbooks.",
  source_workbooks: [
    await describeFile(extractionPath),
    await describeFile(v4Path),
    await describeFile(pilotPath),
  ],
  exports: files,
  invariants: {
    ppt_occurrence_rows: 532,
    ppt_relationship_rows: 526,
    ppt_slide_context_rows: 174,
    ppt_node_rows: 587,
    ppt_semantic_relationship_rows: 229,
    ppt_box_geometry_rows: 777,
    historical_pilot_narrators: 135,
    historical_pilot_relationships: 159,
  },
};

assertEqual(files[0].data_rows, 532, "PPT occurrence count");
assertEqual(files[1].data_rows, 526, "PPT relationship count");
assertEqual(files[3].data_rows, 174, "PPT slide context count");
assertEqual(files[4].data_rows, 587, "PPT node count");
assertEqual(files[5].data_rows, 229, "PPT semantic relationship count");
assertEqual(files[6].data_rows, 777, "PPT box geometry count");
assertEqual(files[7].data_rows, 135, "historical narrator count");
assertEqual(files[8].data_rows, 159, "historical relationship count");

await fs.writeFile(
  path.join(inputDir, "freeze_manifest.json"),
  `${stableJson(manifest)}\n`,
  "utf8",
);

console.log(stableJson(manifest));

async function importArtifactTool(specifier) {
  try {
    return await import(specifier);
  } catch (error) {
    if (specifier.startsWith("/") || specifier.startsWith("file:")) throw error;
    throw new Error(
      `Cannot import ${specifier}. Install @oai/artifact-tool or set ARTIFACT_TOOL_MODULE to its artifact_tool.mjs path.`,
      { cause: error },
    );
  }
}

async function exportSheetSubset(workbook, sheetName, columns, outputPath) {
  const sheet = workbook.worksheets.getItem(sheetName);
  const values = sheet.getUsedRange().values;
  const header = values[0].map(cellText);
  const indexes = columns.map((column) => {
    const index = header.indexOf(column);
    if (index === -1) throw new Error(`${sheetName}: missing column ${column}`);
    return index;
  });
  const outputRows = [
    columns,
    ...values.slice(1)
      .map((row) => indexes.map((index) => cellText(row[index])))
      .filter((row) => row.some((value) => value.trim())),
  ];
  const csv = toCsv(outputRows);
  await fs.writeFile(outputPath, csv, "utf8");
  return {
    file: path.relative(ROOT, outputPath),
    source_sheet: sheetName,
    columns,
    data_rows: outputRows.length - 1,
    sha256: sha256(csv),
  };
}

async function describeFile(filePath) {
  const bytes = await fs.readFile(filePath);
  return {
    file: path.relative(ROOT, filePath),
    bytes: bytes.length,
    sha256: sha256(bytes),
  };
}

function cellText(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "boolean") return value ? "true" : "false";
  return String(value);
}

function toCsv(rows) {
  return `${rows
    .map((row) => row.map(csvCell).join(","))
    .join("\n")}\n`;
}

function csvCell(value) {
  const text = cellText(value);
  if (!/[",\r\n]/.test(text)) return text;
  return `"${text.replaceAll('"', '""')}"`;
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

function assertEqual(actual, expected, label) {
  if (actual !== expected) {
    throw new Error(`${label}: expected ${expected}, got ${actual}`);
  }
}
