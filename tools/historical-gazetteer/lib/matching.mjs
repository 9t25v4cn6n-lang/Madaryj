const ARABIC_DIACRITICS = /[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED]/gu;
const PUNCTUATION = /[\u060C\u061B\u061F،؛:,.!?()[\]{}«»"'ـ]/gu;
const GENERIC_PLACE_TERMS = new Set(["قريه", "ناحيه", "درب", "سكه", "دار", "طريق", "مقبره", "موضع", "بلد"]);

export function normalizeArabicStrict(value) {
  return String(value || "")
    .normalize("NFKC")
    .replace(ARABIC_DIACRITICS, "")
    .replace(/ـ/gu, "")
    .replace(/[أإآٱ]/gu, "ا")
    .replace(/ى/gu, "ي")
    .replace(PUNCTUATION, " ")
    .replace(/\s+/gu, " ")
    .trim();
}

export function normalizeArabicLoose(value) {
  return normalizeArabicStrict(value)
    .replace(/ؤ/gu, "و")
    .replace(/ئ/gu, "ي")
    .replace(/ة/gu, "ه")
    .replace(/\s+/gu, " ")
    .trim();
}

export function extractQuerySegments(rawValue) {
  const raw = String(rawValue || "").trim();
  if (!raw) return [];
  const divided = raw
    .replace(/[،,؛;]/gu, "|")
    .replace(/\s+أو\s+/gu, "|")
    .replace(/(?:^|\s)(?:وقيل|ويقال|قيل|والصحيح)\s*:?[\s]*/gu, "|")
    .replace(/(?:^|\s)وقال\s+[^:]{1,40}:\s*/gu, "|");
  const pieces = divided.split("|").map(cleanQuerySegment).filter(Boolean);
  return unique([raw, ...pieces]);
}

function cleanQuerySegment(value) {
  return String(value || "")
    .replace(/^(?:قال\s+[^:]{1,40}:\s*)/gu, "")
    .replace(/^(?:مات|توفي|قتل|استشهد|دفن|سكن|نزل|كان ينزل|رحل|قدم)\s+/gu, "")
    .replace(/^(?:في|إلى|الى|من)\s+/gu, "")
    .trim();
}

export function buildGazetteerIndex(records) {
  return records.map((record) => ({
    ...record,
    _names: unique([
      ...(record.names?.arabic || []),
      ...(record.names?.transliterated || []),
      record.externalId,
    ].filter(Boolean)),
    _arabicStrict: unique((record.names?.arabic || []).map(normalizeArabicStrict).filter(Boolean)),
    _arabicLoose: unique((record.names?.arabic || []).map(normalizeArabicLoose).filter(Boolean)),
  }));
}

export function rankCandidates(rawQuery, index, options = {}) {
  const segments = extractQuerySegments(rawQuery);
  const queryForms = segments.flatMap(queryVariants).filter((item) => item.strict);
  const candidates = [];

  for (const record of index) {
    let best = null;
    for (const query of queryForms) {
      const evaluated = evaluateRecord(query, record);
      if (evaluated && (!best || evaluated.score > best.score)) best = evaluated;
    }
    if (!best || best.score < (options.minimumScore ?? 58)) continue;
    const distanceKm = options.referenceCoordinates && record.geometry?.type === "Point"
      ? haversineKm(options.referenceCoordinates, record.geometry.coordinates)
      : null;
    const distanceBonus = distanceKm == null ? 0 : distanceKm <= 25 ? 8 : distanceKm <= 100 ? 4 : 0;
    candidates.push({
      externalId: record.externalId,
      sourcePath: record.sourcePath,
      names: record.names,
      placeType: record.placeType,
      region: record.region,
      geometry: record.geometry,
      coordinateCertainty: record.coordinateCertainty,
      score: Math.min(100, best.score + distanceBonus),
      matchType: best.matchType,
      matchedQuery: best.matchedQuery,
      matchedName: best.matchedName,
      distanceKm: distanceKm == null ? null : Math.round(distanceKm * 10) / 10,
      reasons: unique([
        best.reason,
        distanceBonus ? `existing-coordinate-within-${distanceKm <= 25 ? 25 : 100}km` : null,
      ].filter(Boolean)),
    });
  }

  return candidates
    .sort((a, b) => b.score - a.score || compareNullable(a.distanceKm, b.distanceKm) || a.externalId.localeCompare(b.externalId))
    .slice(0, options.limit ?? 5);
}

function evaluateRecord(query, record) {
  let best = null;
  for (let index = 0; index < record._arabicStrict.length; index += 1) {
    const strictName = record._arabicStrict[index];
    const looseName = record._arabicLoose[index] || strictName;
    if (GENERIC_PLACE_TERMS.has(normalizeArabicLoose(strictName))) continue;
    const displayName = record.names.arabic[index] || strictName;
    const checks = [];
    if (query.strict === strictName) checks.push(query.contextual
      ? result(88, "contained_context", query.raw, displayName, "exact-arabic-token-extracted-from-source-context")
      : result(100, "exact_arabic", query.raw, displayName, "exact-normalized-arabic"));
    else if (query.loose === looseName) checks.push(query.contextual
      ? result(85, "contained_context", query.raw, displayName, "loose-arabic-token-extracted-from-source-context")
      : result(94, "loose_arabic", query.raw, displayName, "loose-normalized-arabic"));
    if (strictName.length >= 4 && containsWholePhrase(query.strict, strictName)) {
      checks.push(result(87, "contained_context", query.raw, displayName, "gazetteer-name-contained-in-source-phrase"));
    }
    if (query.strict.length >= 4 && containsWholePhrase(strictName, query.strict)) {
      checks.push(result(80, "query_contained", query.raw, displayName, "source-query-contained-in-gazetteer-name"));
    }
    const shortestLength = Math.min(query.loose.length, looseName.length);
    const fuzzyThreshold = shortestLength <= 5 ? 0.86 : shortestLength <= 7 ? 0.76 : 0.68;
    const similarityScore = similarity(query.loose, looseName);
    if (shortestLength >= 4 && similarityScore >= fuzzyThreshold) {
      checks.push(result(Math.round(similarityScore * 78), "fuzzy_candidate", query.raw, displayName, `arabic-edit-similarity-${similarityScore.toFixed(3)}`));
    }
    for (const check of checks) if (!best || check.score > best.score) best = check;
  }
  return best;
}

function queryVariants(segment) {
  const strict = normalizeArabicStrict(segment);
  const variants = [{ raw: segment, strict, loose: normalizeArabicLoose(segment), contextual: false }];
  for (const token of strict.split(" ")) {
    if (token.length < 4) continue;
    let stripped = token;
    if (/^بال/u.test(token)) stripped = `ال${token.slice(3)}`;
    else if (/^ب/u.test(token) && token.length >= 4) stripped = token.slice(1);
    else if (/^[وف]/u.test(token) && token.length >= 5) stripped = token.slice(1);
    if (GENERIC_PLACE_TERMS.has(normalizeArabicLoose(stripped))) continue;
    if (stripped && stripped !== strict) variants.push({
      raw: token,
      strict: stripped,
      loose: normalizeArabicLoose(stripped),
      contextual: true,
    });
  }
  return variants;
}

function result(score, matchType, matchedQuery, matchedName, reason) {
  return { score, matchType, matchedQuery, matchedName, reason };
}

export function classifyCandidateSet(candidates) {
  if (!candidates.length) return "no_candidate";
  const top = candidates[0];
  const tied = candidates.filter((candidate) => candidate.score === top.score);
  if (top.matchType === "exact_arabic" && tied.length === 1) return "exact_unique_candidate";
  if (top.matchType === "exact_arabic") return "exact_ambiguous_candidate";
  if (top.score >= 85) return "contextual_candidate";
  return "fuzzy_candidate";
}

export function similarity(left, right) {
  if (!left && !right) return 1;
  if (!left || !right) return 0;
  const distance = levenshtein(left, right);
  return 1 - distance / Math.max(left.length, right.length);
}

function levenshtein(left, right) {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let leftIndex = 1; leftIndex <= left.length; leftIndex += 1) {
    const current = [leftIndex];
    for (let rightIndex = 1; rightIndex <= right.length; rightIndex += 1) {
      current[rightIndex] = Math.min(
        current[rightIndex - 1] + 1,
        previous[rightIndex] + 1,
        previous[rightIndex - 1] + (left[leftIndex - 1] === right[rightIndex - 1] ? 0 : 1),
      );
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[right.length];
}

function containsWholePhrase(haystack, needle) {
  return (` ${haystack} `).includes(` ${needle} `);
}

function haversineKm([leftLongitude, leftLatitude], [rightLongitude, rightLatitude]) {
  const radians = (degrees) => degrees * Math.PI / 180;
  const latitudeDelta = radians(rightLatitude - leftLatitude);
  const longitudeDelta = radians(rightLongitude - leftLongitude);
  const value = Math.sin(latitudeDelta / 2) ** 2
    + Math.cos(radians(leftLatitude)) * Math.cos(radians(rightLatitude)) * Math.sin(longitudeDelta / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(value), Math.sqrt(1 - value));
}

function compareNullable(left, right) {
  if (left == null && right == null) return 0;
  if (left == null) return 1;
  if (right == null) return -1;
  return left - right;
}

function unique(values) {
  return [...new Set(values)];
}
