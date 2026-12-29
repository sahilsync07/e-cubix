import { classifyCategory, normalizeCode, normalizeColor } from '../constants';
import type { CategoryName, ParsedStockItem } from '../types';

export interface ParseTallyResult {
  sourceFormat: 'tally_stkgrpsum' | 'flat_json';
  totalRows: number;
  items: ParsedStockItem[];
  rejectedRows: { index: number; raw: string; reason: string }[];
}

const KNOWN_CATEGORY_SET = new Set<Exclude<CategoryName, 'All'>>([
  'Men',
  'Women',
  'Girls',
  'Boys',
  'Men XL',
  'Women XL',
]);

/**
 * Parses a Tally display string like:
 *   "CB 21521 MAROON 05/09 MRP318/-"
 *   "CB 74020 GOLD 01/04 MRP329/-"
 *   "CB 24078 BLK 04/08 MRP367/-"
 *   "CB 10276 SKY BLUE 06/10"
 */
export function parseTallyDisplayName(rawName: string): {
  code: string;
  rawColor: string;
  color: string;
  sizeRange: string;
  mrp: number | null;
} | null {
  let text = rawName.trim().replace(/\s+/g, ' ');
  if (!text) return null;

  // Strip optional brand prefix (e.g. "CB ", "CUBIX ", "E ")
  text = text.replace(/^(?:CB|CUBIX|E)\s+/i, '');

  // Extract trailing MRP like "MRP559/-" or "MRP 559"
  let mrp: number | null = null;
  const mrpMatch = text.match(/\bMRP\s*[:\-]?\s*(\d+(?:\.\d+)?)\s*(?:\/-)?$/i);
  if (mrpMatch) {
    mrp = Number(mrpMatch[1]);
    text = text.slice(0, mrpMatch.index).trim();
  }

  // Extract size range like "05/09", "01/04", "10/13", "6x10", "04-08"
  let sizeRange = '';
  const sizeMatch = text.match(/\b(\d{1,2}\s*[\/x×-]\s*\d{1,2})\b(?!.*\b\d{1,2}\s*[\/x×-]\s*\d{1,2}\b)/i);
  if (sizeMatch) {
    sizeRange = sizeMatch[1].replace(/\s+/g, '').replace(/[x×-]/gi, '/');
    const before = text.slice(0, sizeMatch.index).trim();
    const after = text.slice((sizeMatch.index ?? 0) + sizeMatch[0].length).trim();
    text = [before, after].filter(Boolean).join(' ').trim();
  }

  const tokens = text.split(' ').filter(Boolean);
  if (tokens.length < 1) return null;

  const code = normalizeCode(tokens[0]);
  if (!code || !/[0-9]/.test(code)) return null;

  const rawColor = tokens.slice(1).join(' ').trim() || 'standard';
  const color = normalizeColor(rawColor);

  return { code, rawColor, color, sizeRange, mrp };
}

function parseNumericQty(val: unknown): { qty: number; unit: string } | null {
  if (typeof val === 'number' && Number.isFinite(val)) {
    return { qty: Math.max(0, Math.round(val)), unit: 'PAIRS' };
  }
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const m = trimmed.match(/^(-?\d+(?:,\d+)*(?:\.\d+)?)\s*([A-Za-z./-]+)?/);
    if (!m) return null;
    const num = Number(m[1].replace(/,/g, ''));
    if (!Number.isFinite(num)) return null;
    const unit = (m[2] || 'PAIRS').toUpperCase();
    return { qty: Math.max(0, Math.round(num)), unit };
  }
  if (val && typeof val === 'object' && '#text' in (val as Record<string, unknown>)) {
    return parseNumericQty((val as Record<string, unknown>)['#text']);
  }
  return null;
}

/**
 * Extracts closing stock quantity from TallyPrime dspstkinfo/dspstkcl structures.
 */
export function extractTallyQty(line: Record<string, unknown>): {
  qty: number;
  unit: string;
  hadQtyField: boolean;
} {
  const infoList = Array.isArray(line.dspstkinfo)
    ? line.dspstkinfo
    : line.dspstkinfo
      ? [line.dspstkinfo]
      : [];

  const preferredKeys = [
    'dspclqty',
    'dspstkclq',
    'clqty',
    'closingqty',
    'closing_qty',
    'qty',
    'quantity',
    'stock',
    'balance',
  ];

  for (const info of infoList) {
    if (!info || typeof info !== 'object') continue;
    const rec = info as Record<string, unknown>;
    const cl = rec.dspstkcl ?? rec;

    if (typeof cl === 'number' || typeof cl === 'string') {
      const parsed = parseNumericQty(cl);
      if (parsed) return { ...parsed, hadQtyField: true };
    }

    if (cl && typeof cl === 'object') {
      const clObj = cl as Record<string, unknown>;
      for (const k of preferredKeys) {
        const matchKey = Object.keys(clObj).find((ck) => ck.toLowerCase() === k);
        if (matchKey) {
          const parsed = parseNumericQty(clObj[matchKey]);
          if (parsed) return { ...parsed, hadQtyField: true };
        }
      }
      // Fallback: inspect any key whose name hints at qty (avoid rate/amount/val)
      for (const [ck, cv] of Object.entries(clObj)) {
        const lk = ck.toLowerCase();
        if (lk.includes('rate') || lk.includes('amt') || lk.includes('val')) continue;
        if (lk.includes('qty') || lk.includes('q')) {
          const parsed = parseNumericQty(cv);
          if (parsed) return { ...parsed, hadQtyField: true };
        }
      }
    }
  }

  return { qty: 0, unit: 'PAIRS', hadQtyField: false };
}

function parseFlatItem(raw: Record<string, unknown>): ParsedStockItem | null {
  const codeRaw = String(raw.code ?? raw.article ?? raw.article_code ?? raw.item ?? '').trim();
  const colorRaw = String(raw.color ?? raw.colour ?? '').trim();
  if (!codeRaw) return null;

  const parsedFromName = !colorRaw ? parseTallyDisplayName(codeRaw) : null;
  const code = parsedFromName ? parsedFromName.code : normalizeCode(codeRaw);
  const rawColor = parsedFromName ? parsedFromName.rawColor : colorRaw;
  const color = parsedFromName ? parsedFromName.color : normalizeColor(colorRaw);
  const sizeRange = String(raw.sizeRange ?? raw.size_range ?? raw.size ?? parsedFromName?.sizeRange ?? '')
    .trim()
    .replace(/[x×-]/gi, '/');
  const mrpVal = raw.mrp ?? raw.price ?? parsedFromName?.mrp;
  const mrp = mrpVal !== undefined && mrpVal !== null && mrpVal !== '' ? Number(mrpVal) : null;

  const qtyParsed = parseNumericQty(raw.qty ?? raw.quantity ?? raw.stock ?? raw.closing_qty ?? 0) ?? {
    qty: 0,
    unit: 'PAIRS',
  };
  const unit = String(raw.unit || qtyParsed.unit || 'PAIRS').toUpperCase();

  const catRaw = String(raw.category ?? raw.cat ?? '').trim() as Exclude<CategoryName, 'All'>;
  const category = KNOWN_CATEGORY_SET.has(catRaw) ? catRaw : classifyCategory(code, sizeRange);

  return {
    rawName: String(raw.rawName ?? raw.name ?? `${code} ${rawColor} ${sizeRange}`).trim(),
    code,
    rawColor,
    color,
    sizeRange,
    mrp: mrp !== null && Number.isFinite(mrp) ? mrp : null,
    category,
    qty: qtyParsed.qty,
    unit,
    warnings: [],
  };
}

/**
 * Parses either TallyPrime StkGrpSum.json exports OR flat JSON arrays into normalized stock items.
 */
export function parseStockJson(payload: unknown): ParseTallyResult {
  if (!payload || typeof payload !== 'object') {
    throw new Error('Invalid JSON root: expected Tally StkGrpSum object or array of items.');
  }

  // Case 1: TallyPrime StkGrpSum.json -> { dspaccbody: { dspaccline: [...] } }
  const rootObj = payload as Record<string, unknown>;
  const body = rootObj.dspaccbody as Record<string, unknown> | undefined;
  const rawLines = body?.dspaccline ?? rootObj.dspaccline;

  if (rawLines !== undefined) {
    const lines = Array.isArray(rawLines) ? rawLines : [rawLines];
    const items: ParsedStockItem[] = [];
    const rejectedRows: { index: number; raw: string; reason: string }[] = [];

    lines.forEach((lineUnknown, index) => {
      if (!lineUnknown || typeof lineUnknown !== 'object') {
        rejectedRows.push({ index, raw: String(lineUnknown), reason: 'Line is not an object' });
        return;
      }
      const line = lineUnknown as Record<string, unknown>;
      const accName = line.dspaccname as Record<string, unknown> | undefined;
      const dispName = String(accName?.dspdispname ?? line.dspdispname ?? '').trim();

      if (!dispName) {
        rejectedRows.push({ index, raw: JSON.stringify(line).slice(0, 120), reason: 'Missing dspdispname' });
        return;
      }

      const parsed = parseTallyDisplayName(dispName);
      if (!parsed) {
        rejectedRows.push({ index, raw: dispName, reason: 'Could not extract article code & color' });
        return;
      }

      const { qty, unit, hadQtyField } = extractTallyQty(line);
      const warnings: string[] = [];
      if (!hadQtyField) {
        warnings.push('Closing qty missing (treated as 0)');
      }

      items.push({
        rawName: dispName,
        code: parsed.code,
        rawColor: parsed.rawColor,
        color: parsed.color,
        sizeRange: parsed.sizeRange,
        mrp: parsed.mrp,
        category: classifyCategory(parsed.code, parsed.sizeRange),
        qty,
        unit,
        warnings,
      });
    });

    return {
      sourceFormat: 'tally_stkgrpsum',
      totalRows: lines.length,
      items,
      rejectedRows,
    };
  }

  // Case 2: Flat array or { items: [...] }
  const arr = Array.isArray(payload)
    ? payload
    : Array.isArray(rootObj.items)
      ? rootObj.items
      : null;

  if (!arr) {
    throw new Error('Unrecognized JSON format. Expected TallyPrime dspaccbody.dspaccline or an items array.');
  }

  const items: ParsedStockItem[] = [];
  const rejectedRows: { index: number; raw: string; reason: string }[] = [];

  arr.forEach((row, index) => {
    if (!row || typeof row !== 'object') {
      rejectedRows.push({ index, raw: String(row), reason: 'Item is not an object' });
      return;
    }
    const parsed = parseFlatItem(row as Record<string, unknown>);
    if (!parsed) {
      rejectedRows.push({ index, raw: JSON.stringify(row).slice(0, 120), reason: 'Missing code/article' });
      return;
    }
    items.push(parsed);
  });

  return {
    sourceFormat: 'flat_json',
    totalRows: arr.length,
    items,
    rejectedRows,
  };
}
