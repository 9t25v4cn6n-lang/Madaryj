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
const ARTIFACT_TOOL_MODULE = process.env.ARTIFACT_TOOL_MODULE || "@oai/artifact-tool";
const { FileBlob, SpreadsheetFile } = await import(ARTIFACT_TOOL_MODULE);
const workbookPath = path.join(ROOT, "Most_Famous_Chains_Extraction_v2.xlsx");
const previewDir = "/private/tmp/madarij-geometry-workbook-preview";
await fs.mkdir(previewDir, { recursive: true });

const workbook = await SpreadsheetFile.importXlsx(await FileBlob.load(workbookPath));
const beforePreview = await workbook.render({ sheetName: "Slide_Context", autoCrop: "all", scale: 1, format: "png" });
await fs.writeFile(path.join(previewDir, "before-slide-context.png"), new Uint8Array(await beforePreview.arrayBuffer()));

const geometry = await extractPowerPointBoxGeometry(
  path.join(ROOT, "Most Famous Chains v2.1.pptx"),
  Array.from({ length: 74 }, (_, index) => index + 1),
);
const headers = [
  "Box_ID", "Slide", "Target_Type", "Target_ID", "Target_Name", "Text_Exact",
  "X_EMU", "Y_EMU", "Width_EMU", "Height_EMU", "X_Pct", "Y_Pct", "Width_Pct", "Height_Pct", "Source",
];
const rows = geometry.boxes.map((box) => [
  box.id, box.slideNumber, box.targetType, box.targetId, box.targetName, box.textExact,
  box.x, box.y, box.width, box.height, box.xPct / 100, box.yPct / 100, box.widthPct / 100, box.heightPct / 100,
  box.targetType === "smartart" ? "PowerPoint diagram drawing XML via stable SmartArt node ID" : "PowerPoint slide shape XML via stable shape ID",
]);

let sheet;
let unchanged = false;
try {
  sheet = workbook.worksheets.getItem("Box_Geometry");
  unchanged = JSON.stringify(sheet.getUsedRange().values) === JSON.stringify([headers, ...rows]);
  if (!unchanged) sheet.getUsedRange().clear({ applyTo: "all" });
} catch {
  sheet = workbook.worksheets.add("Box_Geometry");
}
if (!unchanged) {
  sheet.showGridLines = false;
  sheet.getRangeByIndexes(0, 0, rows.length + 1, headers.length).values = [headers, ...rows];
  sheet.freezePanes.freezeRows(1);
  sheet.getRange(`A1:O1`).format = {
  fill: "#1F4E78",
  font: { bold: true, color: "#FFFFFF" },
  rowHeight: 28,
  verticalAlignment: "center",
  };
  sheet.getRange(`A2:O${rows.length + 1}`).format = {
  font: { color: "#243832" },
  fill: "#EAF5FA",
  rowHeight: 20,
  verticalAlignment: "center",
  };
  sheet.getRange(`B2:B${rows.length + 1}`).format.numberFormat = "0";
  sheet.getRange(`G2:J${rows.length + 1}`).format.numberFormat = "0";
  sheet.getRange(`K2:N${rows.length + 1}`).format.numberFormat = "0.000%";
  sheet.getRange(`A1:O${rows.length + 1}`).format.borders = {
  insideHorizontal: { style: "thin", color: "#DDE7E2" },
  bottom: { style: "thin", color: "#BACAC3" },
  };
  const widths = [235, 55, 85, 265, 120, 260, 90, 90, 90, 90, 78, 78, 78, 78, 330];
  widths.forEach((width, index) => {
    sheet.getRangeByIndexes(0, index, rows.length + 1, 1).format.columnWidthPx = width;
  });
  sheet.getRange(`F2:F${rows.length + 1}`).format.wrapText = true;
  sheet.getRange(`O2:O${rows.length + 1}`).format.wrapText = true;
}

const inspection = await workbook.inspect({
  kind: "table",
  range: `Box_Geometry!A1:O8`,
  include: "values,formulas",
  tableMaxRows: 8,
  tableMaxCols: 15,
  maxChars: 8000,
});
const errors = await workbook.inspect({
  kind: "match",
  searchTerm: "#REF!|#DIV/0!|#VALUE!|#NAME\\?|#N/A",
  options: { useRegex: true, maxResults: 100 },
  summary: "Box geometry formula error scan",
});
const afterPreview = await workbook.render({ sheetName: "Box_Geometry", range: "A1:O18", scale: 1, format: "png" });
await fs.writeFile(path.join(previewDir, "after-box-geometry.png"), new Uint8Array(await afterPreview.arrayBuffer()));

if (!unchanged) {
  const output = await SpreadsheetFile.exportXlsx(workbook);
  const canonicalWorkspace = await fs.mkdtemp(path.join(os.tmpdir(), "madarij-xlsx-"));
  const exportedPath = path.join(canonicalWorkspace, "exported.xlsx");
  await output.save(exportedPath);
  await canonicalizeXlsx(exportedPath, workbookPath, canonicalWorkspace);
  await fs.rm(canonicalWorkspace, { recursive: true, force: true });
}
await fs.rm(`${workbookPath}.inspect.ndjson`, { force: true });
console.log(JSON.stringify({
  workbook: workbookPath,
  sheet: "Box_Geometry",
  rowCount: rows.length,
  slideCount: 74,
  unchanged,
  beforePreview: path.join(previewDir, "before-slide-context.png"),
  afterPreview: path.join(previewDir, "after-box-geometry.png"),
  inspection: inspection.ndjson,
  errors: errors.ndjson,
}, null, 2));

async function canonicalizeXlsx(inputPath, outputPath, workspace) {
  const unpacked = path.join(workspace, "unpacked");
  const canonical = path.join(workspace, "canonical.xlsx");
  await fs.mkdir(unpacked);
  await run("unzip", ["-qq", inputPath, "-d", unpacked]);
  const files = await listFiles(unpacked);
  const fixedTime = new Date("1980-01-01T00:00:00.000Z");
  await Promise.all(files.map((file) => fs.utimes(path.join(unpacked, file), fixedTime, fixedTime)));
  await run("zip", ["-X", "-q", canonical, ...files], { cwd: unpacked, maxBuffer: 10_000_000 });
  await fs.copyFile(canonical, outputPath);
}

async function listFiles(directory, prefix = "") {
  const names = (await fs.readdir(path.join(directory, prefix), { withFileTypes: true }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"));
  const files = [];
  for (const entry of names) {
    const relative = path.join(prefix, entry.name);
    if (entry.isDirectory()) files.push(...await listFiles(directory, relative));
    else files.push(relative);
  }
  return files;
}
