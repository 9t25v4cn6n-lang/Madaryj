import { execFile } from "node:child_process";
import { promisify } from "node:util";

const run = promisify(execFile);

export async function extractPowerPointBoxGeometry(pptxPath, slideNumbers) {
  const presentation = await unzipText(pptxPath, "ppt/presentation.xml");
  const slideSize = firstMatch(presentation, /<p:sldSz\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/);
  if (!slideSize) throw new Error("PowerPoint slide dimensions were not found.");
  const [slideWidth, slideHeight] = slideSize.map(Number);
  const boxes = [];

  for (const slideNumber of slideNumbers) {
    const slidePath = `ppt/slides/slide${slideNumber}.xml`;
    const relsPath = `ppt/slides/_rels/slide${slideNumber}.xml.rels`;
    const [slideXml, relsXml] = await Promise.all([
      unzipText(pptxPath, slidePath),
      unzipText(pptxPath, relsPath),
    ]);
    const relationships = parseRelationships(relsXml);

    for (const block of blocks(slideXml, "p:sp")) {
      const geometry = parseTransform(block, "a:xfrm");
      const identity = firstMatch(block, /<p:cNvPr\b[^>]*\bid="(\d+)"[^>]*\bname="([^"]*)"/);
      const text = extractText(block);
      if (!geometry || !identity || !text) continue;
      boxes.push(makeBox({
        slideNumber,
        slideWidth,
        slideHeight,
        targetType: "shape",
        targetId: identity[0],
        targetName: decodeXml(identity[1]),
        textExact: text,
        geometry,
      }));
    }

    for (const frame of blocks(slideXml, "p:graphicFrame")) {
      const dataRelId = firstMatch(frame, /<dgm:relIds\b[^>]*\br:dm="([^"]+)"/)?.[0];
      const frameGeometry = parseTransform(frame, "p:xfrm");
      if (!dataRelId || !frameGeometry) continue;
      const dataTarget = relationships.get(dataRelId)?.target;
      if (!dataTarget) continue;
      const diagramNumber = dataTarget.match(/data(\d+)\.xml$/)?.[1];
      const drawingTarget = [...relationships.values()]
        .find((relation) => relation.type.endsWith("/diagramDrawing") && (!diagramNumber || relation.target.endsWith(`drawing${diagramNumber}.xml`)))?.target;
      if (!drawingTarget) continue;
      const [dataXml, drawingXml] = await Promise.all([
        unzipText(pptxPath, resolvePptTarget("ppt/slides", dataTarget)),
        unzipText(pptxPath, resolvePptTarget("ppt/slides", drawingTarget)),
      ]);
      const presentationIdByNode = parsePresentationAssociations(dataXml);
      const drawingShapeById = parseDrawingShapes(drawingXml);
      for (const [nodeId, presentationIds] of presentationIdByNode) {
        const candidates = presentationIds
          .flatMap((id) => drawingShapeById.get(id) || [])
          .filter((shape) => shape.textExact && shape.geometry);
        if (!candidates.length) continue;
        const shape = candidates.sort((a, b) => (b.geometry.width * b.geometry.height) - (a.geometry.width * a.geometry.height))[0];
        boxes.push(makeBox({
          slideNumber,
          slideWidth,
          slideHeight,
          targetType: "smartart",
          targetId: nodeId,
          targetName: `diagram-${diagramNumber || "unknown"}`,
          textExact: shape.textExact,
          geometry: {
            x: frameGeometry.x + shape.geometry.x,
            y: frameGeometry.y + shape.geometry.y,
            width: shape.geometry.width,
            height: shape.geometry.height,
          },
        }));
      }
    }
  }

  boxes.sort((a, b) => a.slideNumber - b.slideNumber || a.targetType.localeCompare(b.targetType) || a.targetId.localeCompare(b.targetId));
  return { schemaVersion: 1, slideWidthEmu: slideWidth, slideHeightEmu: slideHeight, boxes };
}

function parseRelationships(xml) {
  const result = new Map();
  for (const match of xml.matchAll(/<Relationship\b([^>]*)\/?\s*>/g)) {
    const id = attr(match[1], "Id");
    if (id) result.set(id, { type: attr(match[1], "Type"), target: attr(match[1], "Target") });
  }
  return result;
}

function parsePresentationAssociations(xml) {
  const result = new Map();
  for (const point of blocks(xml, "dgm:pt")) {
    const presentationId = firstMatch(point, /<dgm:pt\b[^>]*\bmodelId="([^"]+)"/)?.[0];
    const nodeId = firstMatch(point, /<dgm:prSet\b[^>]*\bpresAssocID="([^"]+)"/)?.[0];
    if (!presentationId || !nodeId) continue;
    const values = result.get(nodeId) || [];
    values.push(presentationId);
    result.set(nodeId, values);
  }
  return result;
}

function parseDrawingShapes(xml) {
  const result = new Map();
  for (const shape of blocks(xml, "dsp:sp")) {
    const id = firstMatch(shape, /<dsp:sp\b[^>]*\bmodelId="([^"]+)"/)?.[0];
    if (!id) continue;
    const values = result.get(id) || [];
    values.push({ geometry: parseTransform(shape, "a:xfrm"), textExact: extractText(shape) });
    result.set(id, values);
  }
  return result;
}

function parseTransform(xml, tagName) {
  const escaped = tagName.replace(":", "\\:");
  const transform = xml.match(new RegExp(`<${escaped}\\b[^>]*>([\\s\\S]*?)<\\/${escaped}>`))?.[1];
  if (!transform) return null;
  const values = firstMatch(transform, /<a:off\b[^>]*\bx="(-?\d+)"[^>]*\by="(-?\d+)"[^>]*\/>[\s\S]*?<a:ext\b[^>]*\bcx="(\d+)"[^>]*\bcy="(\d+)"/);
  if (!values) return null;
  const [x, y, width, height] = values.map(Number);
  return { x, y, width, height };
}

function makeBox({ slideNumber, slideWidth, slideHeight, targetType, targetId, targetName, textExact, geometry }) {
  const round = (value) => Number(value.toFixed(6));
  return {
    id: `box-${slideNumber}-${targetType}-${String(targetId).replace(/[{}]/g, "")}`,
    slideNumber,
    targetType,
    targetId,
    targetName,
    textExact,
    x: geometry.x,
    y: geometry.y,
    width: geometry.width,
    height: geometry.height,
    xPct: round(geometry.x / slideWidth * 100),
    yPct: round(geometry.y / slideHeight * 100),
    widthPct: round(geometry.width / slideWidth * 100),
    heightPct: round(geometry.height / slideHeight * 100),
  };
}

function blocks(xml, tagName) {
  const escaped = tagName.replace(":", "\\:");
  return [...xml.matchAll(new RegExp(`<${escaped}\\b[\\s\\S]*?<\\/${escaped}>`, "g"))].map((match) => match[0]);
}

function extractText(xml) {
  return [...xml.matchAll(/<a:t>([\s\S]*?)<\/a:t>/g)].map((match) => decodeXml(match[1])).join("").trim();
}

function attr(xml, name) {
  return decodeXml(xml.match(new RegExp(`\\b${name}="([^"]*)"`))?.[1] || "");
}

function firstMatch(value, expression) {
  const match = value.match(expression);
  return match ? match.slice(1) : null;
}

function decodeXml(value) {
  return String(value || "")
    .replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'").replace(/&amp;/g, "&");
}

function resolvePptTarget(base, target) {
  const parts = `${base}/${target}`.split("/");
  const resolved = [];
  for (const part of parts) {
    if (part === "..") resolved.pop();
    else if (part !== "." && part) resolved.push(part);
  }
  return resolved.join("/");
}

async function unzipText(pptxPath, entry) {
  const { stdout } = await run("unzip", ["-p", pptxPath, entry], { encoding: "utf8", maxBuffer: 20_000_000 });
  return stdout;
}
