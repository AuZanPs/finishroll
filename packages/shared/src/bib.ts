/**
 * Bib numbers are matched as plain uppercase strings with no spaces or
 * leading zeros: a runner who types `0042` finds the photo the model read
 * as `42`. Letters stay (some races print `F1024` or `HM-207`), punctuation
 * goes.
 */
export function normalizeBib(raw: string): string | null {
  const cleaned = raw
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, '')
    .replace(/^0+(?=\d)/, '');
  if (cleaned.length < 1 || cleaned.length > 8) return null;
  if (!/\d/.test(cleaned)) return null;
  return cleaned;
}

/** Parse a comma, space or newline separated list into unique bibs. */
export function parseBibList(raw: string): string[] {
  const out = new Set<string>();
  for (const part of raw.split(/[\s,;]+/)) {
    const bib = normalizeBib(part);
    if (bib) out.add(bib);
  }
  return [...out];
}

/**
 * Pull bibs out of a vision model's answer. The prompt asks for JSON, but
 * models wrap it in prose or a code fence often enough that the parser takes
 * the first JSON array or object it finds, and falls back to bare numbers.
 */
export function extractBibsFromModel(text: string): string[] {
  const out = new Set<string>();
  const json = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
  if (json) {
    try {
      const parsed: unknown = JSON.parse(json[0]);
      const list = Array.isArray(parsed)
        ? parsed
        : parsed && typeof parsed === 'object' && 'bibs' in parsed
          ? (parsed as { bibs: unknown }).bibs
          : [];
      if (Array.isArray(list)) {
        for (const item of list) {
          const bib = normalizeBib(String(item));
          if (bib) out.add(bib);
        }
        return [...out];
      }
    } catch {
      /* fall through to the loose scan */
    }
  }
  for (const m of text.matchAll(/\b[A-Z]{0,2}-?\d{2,6}\b/gi)) {
    const bib = normalizeBib(m[0]);
    if (bib) out.add(bib);
  }
  return [...out];
}
