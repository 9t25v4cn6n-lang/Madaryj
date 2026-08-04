import fs from "node:fs/promises";
import crypto from "node:crypto";

export function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export async function writeJson(path, value) {
  const content = `${JSON.stringify(value, null, 2)}\n`;
  await fs.writeFile(path, content, "utf8");
  return { content, sha256: sha256(content) };
}

export async function writeCsv(path, rows, columns) {
  const header = columns || [...new Set(rows.flatMap((row) => Object.keys(row)))];
  const lines = [header.map(csvCell).join(",")];
  for (const row of rows) lines.push(header.map((column) => csvCell(row[column] ?? "")).join(","));
  const content = `${lines.join("\n")}\n`;
  await fs.writeFile(path, content, "utf8");
  return { content, sha256: sha256(content) };
}

function csvCell(value) {
  const rendered = Array.isArray(value) || (value && typeof value === "object") ? JSON.stringify(value) : String(value);
  return `"${rendered.replace(/"/g, '""')}"`;
}
