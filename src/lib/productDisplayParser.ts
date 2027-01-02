export interface ProductSizeChartRow {
  size: string;
  values: Record<string, string>;
}

export interface ProductSizeChart {
  unit?: string;
  columns: string[];
  rows: ProductSizeChartRow[];
}

export interface ProductFormattedSections {
  overview?: string;
  highlights?: string[];
  detailedDescription?: string;
  fabricAndMaterial?: string;
  colorInfo?: string;
  sizeInfo?: string;
  packageContents?: string;
  washCare?: string;
  additionalInfo?: string;
}

export interface AiOrganizedProduct {
  name: string;
  brand: string;
  gender: 'men' | 'women' | 'unisex';
  suggestedCategoryId: string;
  suggestedCategoryName: string;
  suggestedSubcategory: string;
  productType: string;
  mrp: number | null;
  price: number | null;
  shortDescription: string;
  purchasableColors: string[];
  designColors: string[];
  sizes: string[];
  sizeChart: ProductSizeChart | null;
  fabric: string;
  material: string;
  pattern: string;
  fitType: string;
  sleeveType: string;
  neckType: string;
  occasion: string;
  style: string;
  design: string;
  highlights: string[];
  keyFeatures: string[];
  specs: { label: string; value: string }[];
  packageContents: string;
  washCare: string;
  countryOfOrigin: string;
  manufacturer: string;
  manufacturerAddress: string;
  weight: string;
  formattedSections: ProductFormattedSections;
  tags: string[];
  keywords: string[];
  reviewNotes: string[];
}

const KNOWN_COLOR_HEX: Record<string, string> = {
  black: '#111827',
  white: '#F8FAFC',
  'off white': '#F5F5F0',
  'off-white': '#F5F5F0',
  ivory: '#FFFFF0',
  cream: '#F5EBD6',
  beige: '#D6C7B2',
  sand: '#D2B48C',
  camel: '#C19A6B',
  tan: '#B88A61',
  brown: '#6B4423',
  chocolate: '#4A2C2A',
  coffee: '#5C4033',
  khaki: '#BDB76B',
  grey: '#6B7280',
  gray: '#6B7280',
  charcoal: '#374151',
  silver: '#CBD5E1',
  gold: '#D4AF37',
  golden: '#D4AF37',
  red: '#DC2626',
  maroon: '#7F1D1D',
  burgundy: '#6D1A36',
  wine: '#722F37',
  pink: '#EC4899',
  'baby pink': '#FBCFE8',
  'dusty rose': '#C08081',
  rose: '#E11D48',
  peach: '#FDBA74',
  coral: '#FB7185',
  orange: '#EA580C',
  rust: '#B7410E',
  yellow: '#EAB308',
  mustard: '#CA8A04',
  blue: '#2563EB',
  'sky blue': '#7DD3FC',
  'aqua blue': '#38BDF8',
  aqua: '#06B6D4',
  teal: '#0D9488',
  turquoise: '#14B8A6',
  'royal blue': '#1D4ED8',
  'navy blue': '#1E3A5F',
  navy: '#1E3A5F',
  indigo: '#3730A3',
  denim: '#3B5998',
  green: '#16A34A',
  'sage green': '#9CAF88',
  sage: '#9CAF88',
  olive: '#556B2F',
  mint: '#86EFAC',
  emerald: '#059669',
  'bottle green': '#064E3B',
  'dark green': '#14532D',
  purple: '#7C3AED',
  lavender: '#C4B5FD',
  lilac: '#D8B4FE',
  violet: '#6D28D9',
  plum: '#581C87',
  magenta: '#C026D3',
  multicolor: '#6366F1',
  'multi color': '#6366F1',
};

export function resolveColorHex(colorName: string): string | null {
  const key = colorName.trim().toLowerCase().replace(/\s+/g, ' ');
  if (!key) return null;
  if (KNOWN_COLOR_HEX[key]) return KNOWN_COLOR_HEX[key];
  for (const [k, hex] of Object.entries(KNOWN_COLOR_HEX)) {
    if (key.includes(k)) return hex;
  }
  return null;
}

const KNOWN_SIZE_ORDER = ['XXS', 'XS', 'S', 'M', 'L', 'XL', 'XXL', '2XL', '3XL', 'XXXL', '4XL', '5XL', 'FREE SIZE', 'FREE'];

export function sortSizes(sizes: string[]): string[] {
  const unique = Array.from(new Set(sizes.map((s) => s.trim()).filter(Boolean)));
  return unique.sort((a, b) => {
    const ia = KNOWN_SIZE_ORDER.indexOf(a.toUpperCase());
    const ib = KNOWN_SIZE_ORDER.indexOf(b.toUpperCase());
    if (ia !== -1 && ib !== -1) return ia - ib;
    if (ia !== -1) return -1;
    if (ib !== -1) return 1;
    return a.localeCompare(b);
  });
}

export interface ParsedLegacyProductDisplay {
  isLegacyStructuredDump: boolean;
  overview: string;
  detailedDescription: string;
  fabricAndMaterial: string;
  colorInfo: string;
  sizeInfo: string;
  packageContents: string;
  washCare: string;
  countryOfOrigin: string;
  specs: { label: string; value: string }[];
  sizes: string[];
  colors: string[];
  sizeChart: ProductSizeChart | null;
}

const SPEC_LABELS = [
  'Kurta Fabric',
  'Bottomwear Fabric',
  'Top Fabric',
  'Bottom Fabric',
  'Dupatta Fabric',
  'Fabric',
  'Material',
  'Kurta Color',
  'Bottomwear Color',
  'Bottom Color',
  'Dupatta Color',
  'Color',
  'Colour',
  'Sleeve Length',
  'Sleeve Styling',
  'Sleeve Type',
  'Sleeves',
  'Sleeve',
  'Set Type',
  'Neck',
  'Neck Type',
  'Fit/ Shape',
  'Fit/Shape',
  'Fit Type',
  'Fit',
  'Shape',
  'Kurta Length',
  'Top Length',
  'Bottom Length',
  'Dupatta Length',
  'Length',
  'Print or Pattern Type',
  'Kurta Pattern',
  'Bottomwear Pattern',
  'Pattern Type',
  'Pattern',
  'Bottom Type',
  'Top Type',
  'Ornamentation',
  'Stitch Type',
  'Style',
  'Design',
  'Combo of',
  'Net Quantity (N)',
  'Net Quantity',
  'Occasion',
  'Generic Name',
  'Brand',
  'Manufacturer',
  'Country of Origin',
  'Wash Care',
  'Care Instructions',
];

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Pure non-destructive display helper for EXISTING products whose raw Meesho text
 * was pasted directly into `product.description` before AI Organization existed.
 * Does NOT modify the database record — only formats the storefront display cleanly.
 */
export function parseLegacyMeeshoDescription(rawInput: string): ParsedLegacyProductDisplay {
  const empty: ParsedLegacyProductDisplay = {
    isLegacyStructuredDump: false,
    overview: rawInput.trim(),
    detailedDescription: '',
    fabricAndMaterial: '',
    colorInfo: '',
    sizeInfo: '',
    packageContents: '',
    washCare: '',
    countryOfOrigin: '',
    specs: [],
    sizes: [],
    colors: [],
    sizeChart: null,
  };

  const text = (rawInput || '').replace(/\r/g, ' ').replace(/\s+/g, ' ').trim();
  if (!text) return empty;

  const hasMeeshoMarkers =
    /\b(?:Name\s*:|Kurta Fabric\s*:|Bottomwear Fabric\s*:|Net Quantity\s*\(N\)\s*:|Sizes?\s*:\s*(?:XXS|XS|S|M|L|XL|XXL|XXXL|Free)\b|Bust Size\s*:)/i.test(
      text
    );

  if (!hasMeeshoMarkers) {
    // Still split clean short overview vs full description for long paragraphs
    if (text.length > 260) {
      const sentenceCut = text.slice(0, 260).lastIndexOf('. ');
      const overview = sentenceCut > 80 ? text.slice(0, sentenceCut + 1).trim() : `${text.slice(0, 240).trim()}…`;
      return {
        ...empty,
        overview,
        detailedDescription: text,
      };
    }
    return empty;
  }

  // Extract inline size chart entries like: S (Bust Size: 36 in, Shoulder Size: 13 in, Kurta Length Size: 32 in)
  const sizeChartRegex = /\b(XXS|XS|S|M|L|XL|XXL|2XL|3XL|XXXL|4XL|5XL|Free\s*Size)\s*\(([^()]*?\d+\s*(?:in|inch|inches|cm)[^()]*)\)/gi;
  const rows: ProductSizeChartRow[] = [];
  const colOrder: string[] = [];
  let unit = 'in';
  let textWithoutSizes = text;

  let m: RegExpExecArray | null;
  while ((m = sizeChartRegex.exec(text)) !== null) {
    const sizeLabel = m[1].trim().toUpperCase();
    const inner = m[2].trim();
    const values: Record<string, string> = {};
    const parts = inner.split(/[,;]+/);
    for (const rawPart of parts) {
      const part = rawPart.trim();
      const kv = part.match(/^([A-Za-z][A-Za-z\s/]{1,36}?)\s*:\s*([0-9.]+\s*(?:in|inch|inches|cm)?)/i);
      if (!kv) continue;
      const col = kv[1].replace(/\bSize\b/gi, '').replace(/\s+/g, ' ').trim();
      if (!col) continue;
      const rawVal = kv[2].trim();
      if (/cm/i.test(rawVal)) unit = 'cm';
      const cleanVal = rawVal.replace(/\s*(?:in|inch|inches|cm)\s*$/i, '').trim();
      values[col] = cleanVal;
      if (!colOrder.includes(col)) colOrder.push(col);
    }
    if (Object.keys(values).length > 0 && !rows.some((r) => r.size === sizeLabel)) {
      rows.push({ size: sizeLabel, values });
    }
  }

  if (rows.length > 0) {
    textWithoutSizes = textWithoutSizes.replace(sizeChartRegex, ' ').replace(/\bSizes?\s*:\s*/gi, ' ');
  }

  // Span-based key-value extractor so adjacent labels never consume each other's spaces or leak into overview
  const allLabels = ['Name', ...SPEC_LABELS].sort((a, b) => b.length - a.length);
  const labelRegex = new RegExp(`\\b(${allLabels.map(escapeRegex).join('|')})\\s*:`, 'gi');
  const markers: { start: number; valueStart: number; label: string }[] = [];
  let lm: RegExpExecArray | null;
  while ((lm = labelRegex.exec(textWithoutSizes)) !== null) {
    const labelStart = lm.index;
    // Prevent overlapping matches (e.g., "Fabric" inside "Kurta Fabric")
    if (markers.length > 0 && labelStart < markers[markers.length - 1].valueStart) continue;
    markers.push({
      start: labelStart,
      valueStart: lm.index + lm[0].length,
      label: lm[1].trim().replace(/\s+/g, ' '),
    });
  }

  const specs: { label: string; value: string }[] = [];
  const seenLabels = new Set<string>();
  const colors: string[] = [];
  const fabricParts: string[] = [];
  const narrativeChunks: string[] = [];
  let packageContents = '';
  let washCare = '';
  let countryOfOrigin = '';

  if (markers.length > 0 && markers[0].start > 0) {
    const lead = textWithoutSizes.slice(0, markers[0].start).trim();
    if (lead) narrativeChunks.push(lead);
  }

  for (let i = 0; i < markers.length; i++) {
    const curr = markers[i];
    const nextStart = i + 1 < markers.length ? markers[i + 1].start : textWithoutSizes.length;
    let rawValue = textWithoutSizes.slice(curr.valueStart, nextStart).trim();

    // Peel off trailing narrative sentence if embedded after a spec value
    const narrativeCut = rawValue.search(
      /\b(?:Elevate your|Crafted from|Designed with|Easy to maintain|Paired with|Pair this|Perfect for|Step into|Stay comfortable|This outfit|Ideal for|Featuring)\b/i
    );
    if (narrativeCut > 2) {
      narrativeChunks.push(rawValue.slice(narrativeCut).trim());
      rawValue = rawValue.slice(0, narrativeCut).trim();
    } else if (curr.label.toLowerCase() !== 'name' && rawValue.length > 90) {
      const sentenceEnd = rawValue.indexOf('. ');
      if (sentenceEnd > 2 && sentenceEnd < 80) {
        narrativeChunks.push(rawValue.slice(sentenceEnd + 1).trim());
        rawValue = rawValue.slice(0, sentenceEnd).trim();
      }
    }

    const value = rawValue.replace(/\s+/g, ' ').replace(/[.,;]+$/, '').trim();
    const norm = curr.label.toLowerCase();
    if (norm === 'name' || !value || value.length > 100) continue;

    if (norm === 'country of origin') {
      if (!countryOfOrigin) countryOfOrigin = value;
      continue;
    }

    if (!seenLabels.has(norm)) {
      seenLabels.add(norm);
      specs.push({ label: curr.label, value });
    }
    if (/fabric|material/i.test(curr.label) && !fabricParts.includes(`${curr.label}: ${value}`)) {
      fabricParts.push(`${curr.label}: ${value}`);
    }
    if (/^colou?r$/i.test(curr.label) || /kurta color/i.test(curr.label)) {
      value
        .split(/[,/|]+/)
        .map((c) => c.trim())
        .filter((c) => c && c.length <= 28)
        .forEach((c) => {
          if (!colors.some((ex) => ex.toLowerCase() === c.toLowerCase())) colors.push(c);
        });
    }
    if (/net quantity|combo of/i.test(curr.label) && !packageContents) {
      packageContents = `${curr.label}: ${value}`;
    }
    if (/wash care|care instructions/i.test(curr.label) && !washCare) {
      washCare = value;
    }
  }

  if (countryOfOrigin && !seenLabels.has('country of origin')) {
    specs.push({ label: 'Country of Origin', value: countryOfOrigin });
  }

  const cleanedNarrative = narrativeChunks
    .join(' ')
    .replace(/\bEasy to maintain and sizes?\s*:\s*/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Extract a crisp overview sentence from the narrative (not the spec dump!)
  let overview = '';
  let detailedDescription = '';
  if (cleanedNarrative.length > 18) {
    const firstEnd = cleanedNarrative.indexOf('. ');
    if (firstEnd > 40 && firstEnd <= 260) {
      overview = cleanedNarrative.slice(0, firstEnd + 1).trim();
    } else if (cleanedNarrative.length > 220) {
      overview = `${cleanedNarrative.slice(0, 215).trim()}…`;
    } else {
      overview = cleanedNarrative;
    }
    detailedDescription = cleanedNarrative;
  }

  const sizeChart: ProductSizeChart | null =
    rows.length > 0 && colOrder.length > 0
      ? {
          unit,
          columns: colOrder,
          rows: rows.sort((a, b) => {
            const ia = KNOWN_SIZE_ORDER.indexOf(a.size);
            const ib = KNOWN_SIZE_ORDER.indexOf(b.size);
            return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
          }),
        }
      : null;

  return {
    isLegacyStructuredDump: specs.length >= 2 || rows.length > 0,
    overview,
    detailedDescription,
    fabricAndMaterial: fabricParts.join(' · '),
    colorInfo: colors.length > 0 ? `Available / primary colour: ${colors.join(', ')}` : '',
    sizeInfo: sizeChart ? `Available in ${sizeChart.rows.map((r) => r.size).join(', ')} (measurements in ${unit}).` : '',
    packageContents,
    washCare,
    countryOfOrigin,
    specs,
    sizes: sizeChart ? sizeChart.rows.map((r) => r.size) : [],
    colors,
    sizeChart,
  };
}
