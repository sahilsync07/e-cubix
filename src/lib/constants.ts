import type { CategoryName, Plant } from './types';

export const DEFAULT_PLANTS: Plant[] = [
  { id: 'eurostar', code: 'EUROSTAR', name: 'Eurostar', headName: 'Fawas Sir', isActive: true, sortOrder: 1 },
  { id: 'sunrise', code: 'SUNRISE', name: 'Sunrise', headName: 'Fawas Sir', isActive: true, sortOrder: 2 },
  { id: 'risingstar', code: 'RISINGSTAR', name: 'Risingstar', headName: 'Farooq Sir', isActive: true, sortOrder: 3 },
  { id: 'libra', code: 'LIBRA', name: 'Libra', headName: 'Mohd Sir', isActive: true, sortOrder: 4 },
  { id: 'suntek', code: 'SUNTEK', name: 'Suntek', headName: 'Shamil', isActive: true, sortOrder: 5 },
  { id: 'moonlight', code: 'MOONLIGHT', name: 'Moonlight', headName: 'Sufail Sir', isActive: true, sortOrder: 6 },
  { id: 'cubix-footcare', code: 'CUBIX', name: 'Cubix Footcare', headName: 'Sajeev Sir', isActive: true, sortOrder: 7 },
];

export const CATEGORIES: CategoryName[] = ['All', 'Men', 'Women', 'Girls', 'Boys', 'Men XL', 'Women XL'];

export const IMAGEKIT_BASE = process.env.IMAGEKIT_URL_ENDPOINT || 'https://ik.imagekit.io/sbesfskil';

export const COLOR_HEX: Record<string, string> = {
  black: '#1f2937',
  brown: '#78350f',
  tan: '#c27c44',
  pink: '#ec4899',
  blue: '#2563eb',
  navy: '#1e3a8a',
  grey: '#6b7280',
  green: '#16a34a',
  red: '#dc2626',
  maroon: '#7f1d1d',
  wine: '#6d1d3a',
  beige: '#d6c6a8',
  cream: '#f3ead3',
  white: '#ffffff',
  gold: '#ca8a04',
  silver: '#94a3b8',
  purple: '#7c3aed',
  peach: '#fdba74',
  yellow: '#eab308',
  orange: '#f97316',
  coffee: '#4a2c1d',
  biscuit: '#d8b891',
  pista: '#98c379',
  olive: '#6b7038',
  mehandi: '#73783c',
  chiku: '#af8764',
  cherry: '#961928',
  aqua: '#06b6d4',
  ivory: '#f7f3e3',
  lavender: '#a78bfa',
  copper: '#b87333',
  camel: '#c19a6b',
  mustard: '#d4a017',
  mouse: '#8a8682',
  rose: '#e11d48',
  'sky blue': '#38bdf8',
  grape: '#6d28d9',
  fossil: '#8b857b',
};

/**
 * Normalizes TallyPrime abbreviations & spelling variants into canonical ImageKit colors.
 */
export const COLOR_ALIASES: Record<string, string> = {
  blk: 'black',
  blck: 'black',
  brn: 'brown',
  brwn: 'brown',
  grn: 'green',
  olv: 'olive',
  ppl: 'purple',
  prpl: 'purple',
  crm: 'cream',
  lav: 'lavender',
  lavndr: 'lavender',
  chikku: 'chiku',
  chikkoo: 'chiku',
  grp: 'grape',
  slv: 'silver',
  sil: 'silver',
  gld: 'gold',
  wht: 'white',
  gry: 'grey',
  gray: 'grey',
  mrn: 'maroon',
  maron: 'maroon',
  pnk: 'pink',
  bg: 'beige',
  bge: 'beige',
  nvy: 'navy',
  blu: 'blue',
  coff: 'coffee',
  cofe: 'coffee',
  bsct: 'biscuit',
  mst: 'mustard',
  sky: 'sky blue',
  skyblue: 'sky blue',
  mhd: 'mehandi',
  mehndi: 'mehandi',
  ivr: 'ivory',
  cop: 'copper',
  cpr: 'copper',
  wne: 'wine',
  pch: 'peach',
  org: 'orange',
  ylw: 'yellow',
  pst: 'pista',
  chr: 'cherry',
  cml: 'camel',
  mse: 'mouse',
  rse: 'rose',
};

export function normalizeColor(rawColor: string): string {
  const cleaned = rawColor
    .trim()
    .toLowerCase()
    .replace(/[_-]+/g, ' ')
    .replace(/\s+/g, ' ');
  return COLOR_ALIASES[cleaned] || cleaned;
}

export function normalizeCode(rawCode: string): string {
  return rawCode
    .trim()
    .toUpperCase()
    .replace(/^(CB|E)\s+/i, '')
    .replace(/\s+/g, '');
}

/**
 * Classifies an article into Men / Women / Girls / Boys / Men XL / Women XL
 * combining CONTEXT.md size-set rules with article prefix heuristics.
 */
export function classifyCategory(code: string, sizeRange = ''): Exclude<CategoryName, 'All'> {
  const c = normalizeCode(code);
  const s = sizeRange.trim().toLowerCase().replace(/[x×]/g, '/').replace(/\s+/g, '');

  const isMenPrefix =
    c.startsWith('10') || c.startsWith('35') || c.startsWith('36') || c.startsWith('38') || c.startsWith('55');
  const isWomenPrefix =
    c.startsWith('20') ||
    c.startsWith('21') ||
    c.startsWith('24') ||
    c.startsWith('26') ||
    c.startsWith('29') ||
    c.startsWith('50') ||
    c.startsWith('60') ||
    c.startsWith('69') ||
    c.startsWith('74') ||
    c.startsWith('76') ||
    c.startsWith('77') ||
    c.startsWith('81') ||
    c.startsWith('83');
  const isMenXlPrefix = c.startsWith('86') || c.startsWith('87');
  const isGirlsPrefix = c.startsWith('30') || c.startsWith('40');
  const isBoysPrefix = c.startsWith('15') || c.startsWith('16');

  // Size-based overrides per CONTEXT.md
  const normalizedSize = s.replace(/^0+/, '').replace(/\/0+/g, '/');
  const xlSizes = new Set(['10/12', '10/13', '11/12', '11/13', '11/14', '1/4', '1/5', '10-12', '10-13', '11-12', '11-13', '11-14']);
  const menSizes = new Set(['6/10', '7/10', '7/11', '6/11', '7/12', '6/12', '5/10']);
  const womenSizes = new Set(['4/8', '5/8', '5/9', '6/9', '4/9']);

  if (xlSizes.has(normalizedSize)) {
    if (isMenPrefix || isMenXlPrefix) return 'Men XL';
    if (isWomenPrefix) return 'Women XL';
    if (isBoysPrefix) return 'Boys';
    if (isGirlsPrefix) return 'Girls';
    return 'Women XL';
  }
  if (menSizes.has(normalizedSize)) return isMenXlPrefix ? 'Men XL' : 'Men';
  if (womenSizes.has(normalizedSize)) return isMenPrefix ? 'Men' : 'Women';

  if (isMenXlPrefix) return 'Men XL';
  if (isMenPrefix) return 'Men';
  if (isBoysPrefix) return 'Boys';
  if (isGirlsPrefix) return 'Girls';
  if (c.startsWith('74') || c.startsWith('76')) return 'Women XL';
  return 'Women';
}
