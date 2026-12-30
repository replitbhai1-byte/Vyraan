import { GoogleGenAI } from '@google/genai';
import type { ExtractedProductPayload } from './types.ts';

interface CategoryRef {
  id: string;
  name: string;
  slug: string;
  subcategories: string[];
}

export interface EnrichmentResult {
  shortDescription: string;
  fullDescription: string;
  highlights: string[];
  keyFeatures: string[];
  suggestedCategoryId: string;
  suggestedCategoryName: string;
  suggestedSubcategory: string;
  tags: string[];
  keywords: string[];
  aiFormatted: boolean;
}

export function deterministicCategorize(
  extracted: ExtractedProductPayload,
  categories: CategoryRef[]
): EnrichmentResult {
  const hay = `${extracted.title} ${extracted.categoryHint} ${extracted.brand} ${extracted.tags.join(' ')} ${extracted.shortDescription} ${extracted.fullDescription}`.toLowerCase();

  let bestCat = categories[0] || { id: 'cat-home', name: 'Home & Kitchen', slug: 'home-kitchen', subcategories: ['General'] };
  let bestScore = -1;

  const keywordMap: Record<string, string[]> = {
    fashion: ['shirt', 't-shirt', 'dress', 'kurta', 'saree', 'jeans', 'trouser', 'jacket', 'sweater', 'knit', 'shoe', 'sneaker', 'bag', 'tote', 'belt', 'wallet', 'cotton', 'linen', 'apparel', 'clothing', 'wear', 'fashion', 'watch', 'sunglass', 'denim', 'hoodie', 'overshirt'],
    mobile: ['phone', 'mobile', 'case', 'cover', 'charger', 'cable', 'usb', 'type-c', 'magsafe', 'earbud', 'headphone', 'audio', 'speaker', 'bluetooth', 'powerbank', 'adapter', 'gan', 'wireless', 'iphone', 'android', 'samsung', 'screen guard', 'electronics', 'gadget'],
    home: ['kitchen', 'home', 'lamp', 'light', 'carafe', 'mug', 'bottle', 'jar', 'canister', 'pan', 'cookware', 'brass', 'ladle', 'kettle', 'pillow', 'bedsheet', 'towel', 'decor', 'chair', 'table', 'ceramic', 'stoneware', 'glass', 'organizer', 'storage', 'appliance'],
  };

  for (const cat of categories) {
    const slugKey = cat.slug.includes('fashion')
      ? 'fashion'
      : cat.slug.includes('mobile') || cat.slug.includes('tech') || cat.slug.includes('accessor')
        ? 'mobile'
        : 'home';
    const kws = keywordMap[slugKey] || [];
    let score = 0;
    for (const kw of kws) {
      if (hay.includes(kw)) score += 2;
    }
    if (extracted.categoryHint.toLowerCase().includes(cat.name.toLowerCase())) score += 5;
    if (score > bestScore) {
      bestScore = score;
      bestCat = cat;
    }
  }

  let suggestedSub = bestCat.subcategories[0] || 'General';
  for (const sub of bestCat.subcategories) {
    if (hay.includes(sub.toLowerCase())) {
      suggestedSub = sub;
      break;
    }
  }

  const cleanFull = extracted.fullDescription.trim();
  const cleanShort =
    extracted.shortDescription.trim() ||
    (cleanFull.length > 220 ? `${cleanFull.slice(0, 217).trim()}...` : cleanFull);

  const autoTags = new Set<string>(extracted.tags.filter(Boolean).map((t) => t.trim()));
  if (extracted.brand) autoTags.add(extracted.brand);
  if (extracted.material) autoTags.add(extracted.material);
  if (suggestedSub && suggestedSub !== 'General') autoTags.add(suggestedSub);

  const kwSet = new Set<string>(extracted.keywords.filter(Boolean));
  extracted.title
    .split(/[^a-zA-Z0-9]+/)
    .map((w) => w.toLowerCase())
    .filter((w) => w.length >= 3)
    .slice(0, 10)
    .forEach((w) => kwSet.add(w));

  return {
    shortDescription: cleanShort,
    fullDescription: cleanFull,
    highlights: extracted.highlights.slice(0, 10),
    keyFeatures: extracted.keyFeatures.slice(0, 10),
    suggestedCategoryId: bestCat.id,
    suggestedCategoryName: bestCat.name,
    suggestedSubcategory: suggestedSub,
    tags: Array.from(autoTags).slice(0, 15),
    keywords: Array.from(kwSet).slice(0, 20),
    aiFormatted: false,
  };
}

export async function enrichExtractedProduct(
  extracted: ExtractedProductPayload,
  categories: CategoryRef[]
): Promise<EnrichmentResult> {
  const baseline = deterministicCategorize(extracted, categories);
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || !extracted.title) {
    return baseline;
  }

  try {
    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const sourcePayload = {
      title: extracted.title,
      brand: extracted.brand,
      categoryHint: extracted.categoryHint,
      shortDescription: extracted.shortDescription.slice(0, 600),
      fullDescription: extracted.fullDescription.slice(0, 3000),
      highlights: extracted.highlights.slice(0, 15),
      specifications: extracted.specifications.slice(0, 25),
      material: extracted.material,
      warrantyInfo: extracted.warrantyInfo,
      tags: extracted.tags.slice(0, 15),
    };

    const allowedCats = categories.map((c) => ({
      id: c.id,
      name: c.name,
      subcategories: c.subcategories,
    }));

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are a strict e-commerce catalog editor for VYRAAN. Organize and format ONLY the provided source facts into clean customer-facing copy and match the best VYRAAN category/subcategory. NEVER invent materials, certifications, warranty terms, dimensions, country of origin, prices, or product features that are not explicitly present in the input JSON. If a field has no source facts, return an empty string or empty array.',
      input: `VYRAAN Categories:\n${JSON.stringify(allowedCats)}\n\nExtracted Source Data:\n${JSON.stringify(sourcePayload)}`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            shortDescription: { type: 'string' },
            fullDescription: { type: 'string' },
            highlights: { type: 'array', items: { type: 'string' } },
            keyFeatures: { type: 'array', items: { type: 'string' } },
            suggestedCategoryId: { type: 'string' },
            suggestedSubcategory: { type: 'string' },
            tags: { type: 'array', items: { type: 'string' } },
            keywords: { type: 'array', items: { type: 'string' } },
          },
          required: [
            'shortDescription',
            'fullDescription',
            'highlights',
            'keyFeatures',
            'suggestedCategoryId',
            'suggestedSubcategory',
            'tags',
            'keywords',
          ],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) return baseline;
    const parsed = JSON.parse(rawText) as Partial<EnrichmentResult>;
    const matchedCat = categories.find((c) => c.id === parsed.suggestedCategoryId) || categories.find((c) => c.id === baseline.suggestedCategoryId);

    return {
      shortDescription: String(parsed.shortDescription || baseline.shortDescription).slice(0, 600),
      fullDescription: String(parsed.fullDescription || baseline.fullDescription).slice(0, 5000),
      highlights: Array.isArray(parsed.highlights) && parsed.highlights.length > 0
        ? parsed.highlights.map((x) => String(x).trim()).filter(Boolean).slice(0, 10)
        : baseline.highlights,
      keyFeatures: Array.isArray(parsed.keyFeatures) && parsed.keyFeatures.length > 0
        ? parsed.keyFeatures.map((x) => String(x).trim()).filter(Boolean).slice(0, 10)
        : baseline.keyFeatures,
      suggestedCategoryId: matchedCat?.id || baseline.suggestedCategoryId,
      suggestedCategoryName: matchedCat?.name || baseline.suggestedCategoryName,
      suggestedSubcategory: String(parsed.suggestedSubcategory || baseline.suggestedSubcategory).slice(0, 80),
      tags: Array.isArray(parsed.tags)
        ? parsed.tags.map((x) => String(x).trim()).filter(Boolean).slice(0, 15)
        : baseline.tags,
      keywords: Array.isArray(parsed.keywords)
        ? parsed.keywords.map((x) => String(x).trim()).filter(Boolean).slice(0, 20)
        : baseline.keywords,
      aiFormatted: true,
    };
  } catch (err) {
    console.warn('Optional Gemini formatting skipped:', err instanceof Error ? err.message : err);
    return baseline;
  }
}
