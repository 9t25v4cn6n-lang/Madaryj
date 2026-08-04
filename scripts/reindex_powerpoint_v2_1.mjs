#!/usr/bin/env node

import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { execFile } from "node:child_process";
import { fileURLToPath } from "node:url";
import { promisify } from "node:util";
import { extractPowerPointBoxGeometry } from "./extract_powerpoint_box_geometry.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const run = promisify(execFile);
const { FileBlob, SpreadsheetFile } = await import(process.env.ARTIFACT_TOOL_MODULE || "@oai/artifact-tool");
const pptxPath = path.join(ROOT, "Most Famous Chains v2.1.pptx");
const matchWorkbookPath = path.join(ROOT, "Most_Famous_Chains_Itqan_Match_v4.xlsx");
const extractionWorkbookPath = path.join(ROOT, "Most_Famous_Chains_Extraction_v2.xlsx");
const frozenInputDir = path.join(ROOT, "data/input");
const previewDir = "/private/tmp/madarij-v2-1-reindex-preview";

await fs.mkdir(previewDir, { recursive: true });
const geometry = await extractPowerPointBoxGeometry(pptxPath, Array.from({ length: 74 }, (_, index) => index + 1));
const smartArtBoxes = new Map(geometry.boxes.filter((box) => box.targetType === "smartart").map((box) => [`${box.slideNumber}::${box.targetId}`, box]));

const matchWorkbook = await SpreadsheetFile.importXlsx(await FileBlob.load(matchWorkbookPath));
const occurrenceSheet = matchWorkbook.worksheets.getItem("Occurrence_Match_Audit");
const relationshipSheet = matchWorkbook.worksheets.getItem("Working_Relationships");
const occurrenceRows = await csvObjects(path.join(frozenInputDir, "ppt_occurrences.csv"));
const relationshipRows = await csvObjects(path.join(frozenInputDir, "ppt_relationships.csv"));
const sourceSlideContext = await csvObjects(path.join(frozenInputDir, "ppt_slide_context.csv"));
const sourceIsLegacy = Math.max(...sourceSlideContext.map((row) => Number(row.Slide) || 0)) <= 72;
const mapSlide = (slide) => sourceIsLegacy && slide >= 37 ? slide + 2 : slide;
const removedOccurrences = [];
const removedRelationships = [];

const migratedOccurrences = occurrenceRows.flatMap((row) => {
  const mappedSlides = splitSlides(row.Slide).map(mapSlide);
  if (row.Source_Type !== "SmartArt node") return [{ ...row, Slide: mappedSlides.join(", ") }];
  const slide = mappedSlides[0];
  const box = smartArtBoxes.get(`${slide}::${row.Node_ID}`);
  if (!box) { removedOccurrences.push({ occurrenceId: row.Occurrence_ID, oldSlide: row.Slide, mappedSlide: slide, rawName: row.Raw_Name, nodeId: row.Node_ID }); return []; }
  const rawName = box.textExact;
  const correctionStillNeeded = normalizeArabic(rawName) !== normalizeArabic(row.Corrected_Source_Name);
  return [{ ...row, Slide: String(slide), Raw_Name: rawName, Corrected_Source_Name: correctionStillNeeded ? row.Corrected_Source_Name : rawName, Correction_Applied: correctionStillNeeded ? row.Correction_Applied : "No" }];
});

const migratedRelationships = relationshipRows.flatMap((row) => {
  const slide = mapSlide(Number(row.Slide));
  const sourceBox = smartArtBoxes.get(`${slide}::${row.Source_Node_ID}`);
  const targetBox = smartArtBoxes.get(`${slide}::${row.Target_Node_ID}`);
  const isTeacherSection = String(row.Category).startsWith("teacher_");
  const isStudentSection = row.Category === "student";
  const requiredBoxMissing = row.Category === "chain_edge"
    ? (!sourceBox || !targetBox)
    : isTeacherSection
      ? !sourceBox
      : isStudentSection
        ? !targetBox
        : true;
  if (requiredBoxMissing) {
    removedRelationships.push({ relationshipId: row.Relationship_ID, category: row.Category, oldSlide: row.Slide, mappedSlide: slide, teacher: row.Teacher_Exact, student: row.Student_Exact, missingSource: !sourceBox, missingTarget: !targetBox });
    return [];
  }
  return [{
    ...row,
    Slide: String(slide),
    Teacher_Exact: sourceBox ? sourceBox.textExact : row.Teacher_Exact,
    Student_Exact: targetBox ? targetBox.textExact : row.Student_Exact,
  }];
});

rewriteSheet(occurrenceSheet, Object.keys(occurrenceRows[0]), migratedOccurrences);
rewriteSheet(relationshipSheet, Object.keys(relationshipRows[0]), migratedRelationships);
await saveCanonical(matchWorkbook, matchWorkbookPath);

const extractionWorkbook = await SpreadsheetFile.importXlsx(await FileBlob.load(extractionWorkbookPath));
for (const spec of [
  { sheet: "Slide_Context", csv: "ppt_slide_context.csv", slide: "Slide" },
  { sheet: "Nodes", csv: "ppt_nodes.csv", slide: "Slide", node: "Node_ID", text: "Text_Exact" },
  { sheet: "Semantic_Relationships", csv: "ppt_semantic_relationships.csv", slide: "Slide", node: "SmartArt_Node_ID", text: "Related_Person_Exact" },
]) {
  const sheet = extractionWorkbook.worksheets.getItem(spec.sheet);
  const rows = await csvObjects(path.join(frozenInputDir, spec.csv));
  const migrated = rows.flatMap((row) => {
    const slide = mapSlide(Number(row[spec.slide]));
    if (!spec.node) return [{ ...row, [spec.slide]: String(slide) }];
    const box = smartArtBoxes.get(`${slide}::${row[spec.node]}`);
    if (!box) return [];
    return [{ ...row, [spec.slide]: String(slide), [spec.text]: box.textExact }];
  });
  rewriteSheet(sheet, Object.keys(rows[0]), migrated);
}
await saveCanonical(extractionWorkbook, extractionWorkbookPath);

const preview = await matchWorkbook.render({ sheetName: "Occurrence_Match_Audit", range: "A1:J18", scale: 1, format: "png" });
await fs.writeFile(path.join(previewDir, "occurrences-after.png"), new Uint8Array(await preview.arrayBuffer()));
const inspection = await matchWorkbook.inspect({ kind: "table", range: "Occurrence_Match_Audit!A1:J8", include: "values,formulas", tableMaxRows: 8, tableMaxCols: 10, maxChars: 8000 });
const errors = await matchWorkbook.inspect({ kind: "match", searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A", options: { useRegex: true, maxResults: 100 }, summary: "v2.1 re-index formula error scan" });

const audit = {
  schemaVersion: 1,
  sourceDeck: "Most Famous Chains v2.1.pptx",
  sourceIndexBasis: sourceIsLegacy ? "legacy 72-slide frozen index" : "already migrated v2.1 frozen index",
  slideRule: sourceIsLegacy ? "legacy slides 1–36 unchanged; legacy slides 37–72 map to v2.1 slides 39–74" : "identity mapping; frozen indexes already use v2.1 slide numbers",
  occurrenceRowsBefore: occurrenceRows.length,
  occurrenceRowsAfter: migratedOccurrences.length,
  relationshipRowsBefore: relationshipRows.length,
  relationshipRowsAfter: migratedRelationships.length,
  removedOccurrences,
  removedRelationships,
};
await fs.writeFile(path.join(ROOT, "outputs", "powerpoint-v2-1-reindex-audit.json"), `${JSON.stringify(audit, null, 2)}\n`, "utf8");
await fs.rm(`${matchWorkbookPath}.inspect.ndjson`, { force: true });
await fs.rm(`${extractionWorkbookPath}.inspect.ndjson`, { force: true });
console.log(JSON.stringify({ ...audit, inspection: inspection.ndjson, errors: errors.ndjson, preview: path.join(previewDir, "occurrences-after.png") }, null, 2));

function splitSlides(value) { return String(value || "").split(/\s*,\s*/).map(Number).filter((number) => Number.isInteger(number) && number > 0); }
function normalizeArabic(value) { return String(value || "").normalize("NFKC").replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, "").replace(/[أإآٱ]/g, "ا").replace(/ى/g, "ي").replace(/ؤ/g, "و").replace(/ئ/g, "ي").replace(/ة/g, "ه").replace(/ـ/g, "").replace(/[^\p{L}\p{N}]+/gu, " ").trim(); }
async function csvObjects(filePath) { const text = await fs.readFile(filePath, "utf8"); const rows = parseCsv(text.replace(/^\uFEFF/, "")); const [headers, ...data] = rows; return data.filter((row) => row.some((value) => String(value ?? "").trim())).map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] ?? ""]))); }
function parseCsv(text) { const rows = []; let row = []; let cell = ""; let quoted = false; for (let index = 0; index < text.length; index += 1) { const char = text[index]; if (quoted) { if (char === '"' && text[index + 1] === '"') { cell += '"'; index += 1; } else if (char === '"') quoted = false; else cell += char; } else if (char === '"') quoted = true; else if (char === ",") { row.push(cell); cell = ""; } else if (char === "\n") { row.push(cell); rows.push(row); row = []; cell = ""; } else if (char !== "\r") cell += char; } if (cell || row.length) { row.push(cell); rows.push(row); } return rows; }
function sheetObjects(sheet) { const values = sheet.getUsedRange().values; const [headers, ...rows] = values; return rows.filter((row) => row.some((value) => String(value ?? "").trim())).map((row) => Object.fromEntries(headers.map((header, index) => [String(header), row[index] ?? ""]))); }
function rewriteSheet(sheet, headers, rows) { const used = sheet.getUsedRange(); used.clear({ applyTo: "contents" }); sheet.getRangeByIndexes(0, 0, rows.length + 1, headers.length).values = [headers, ...rows.map((row) => headers.map((header) => row[header] ?? ""))]; sheet.freezePanes.freezeRows(1); }
async function saveCanonical(workbook, outputPath) { const output = await SpreadsheetFile.exportXlsx(workbook); const workspace = await fs.mkdtemp(path.join(os.tmpdir(), "madarij-reindex-xlsx-")); const exported = path.join(workspace, "exported.xlsx"); await output.save(exported); await canonicalizeXlsx(exported, outputPath, workspace); await fs.rm(workspace, { recursive: true, force: true }); }
async function canonicalizeXlsx(inputPath, outputPath, workspace) { const unpacked = path.join(workspace, "unpacked"); const canonical = path.join(workspace, "canonical.xlsx"); await fs.mkdir(unpacked); await run("unzip", ["-qq", inputPath, "-d", unpacked]); const files = await listFiles(unpacked); const fixedTime = new Date("1980-01-01T00:00:00.000Z"); await Promise.all(files.map((file) => fs.utimes(path.join(unpacked, file), fixedTime, fixedTime))); await run("zip", ["-X", "-q", canonical, ...files], { cwd: unpacked, maxBuffer: 10_000_000 }); await fs.copyFile(canonical, outputPath); }
async function listFiles(directory, prefix = "") { const entries = (await fs.readdir(path.join(directory, prefix), { withFileTypes: true })).sort((a, b) => a.name.localeCompare(b.name, "en")); const files = []; for (const entry of entries) { const relative = path.join(prefix, entry.name); if (entry.isDirectory()) files.push(...await listFiles(directory, relative)); else files.push(relative); } return files; }
