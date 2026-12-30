import express from 'express';
import { GoogleGenAI } from '@google/genai';
import { desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { brands, categories, products } from '../db/schema.ts';

export const aiShopperRouter = express.Router();

const shopperBuckets = new Map<string, { count: number; resetAt: number }>();

function checkShopperRateLimit(key: string, maxRequests = 20, windowMs = 60_000): boolean {
  const now = Date.now();
  const entry = shopperBuckets.get(key);
  if (!entry || entry.resetAt <= now) {
    if (shopperBuckets.size > 2000) shopperBuckets.clear();
    shopperBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (entry.count >= maxRequests) return false;
  entry.count += 1;
  return true;
}

const shopperRequestSchema = z.object({
  query: z.string().trim().min(2, 'Please describe what you are looking for.').max(500),
  history: z
    .array(
      z.object({
        role: z.enum(['user', 'assistant']),
        text: z.string().max(400),
      })
    )
    .max(6)
    .optional()
    .default([]),
});

interface CatalogSnapshotItem {
  id: string;
  slug: string;
  name: string;
  description: string;
  category: string;
  subcategory: string;
  brand: string;
  price: number;
  mrp: number;
  stock: number;
  rating: number;
  colors: string[];
  sizes: string[];
  tags: string[];
  image: string;
  artworkKey: string;
  bestSeller: boolean;
  trending: boolean;
  newArrival: boolean;
}

aiShopperRouter.post('/shopper', async (req, res) => {
  const ip = String(req.ip || req.socket.remoteAddress || 'anon');
  if (!checkShopperRateLimit(ip, 20, 60_000)) {
    res.status(429).json({ error: 'Too many requests. Please wait a moment and try again.' });
    return;
  }

  const parsed = shopperRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message || 'Invalid search request.' });
    return;
  }

  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey) {
    res.status(503).json({
      error:
        'VYRAAN AI Personal Shopper requires GEMINI_API_KEY to be attached in Settings → Secrets.',
    });
    return;
  }

  try {
    // Load real Published catalog & live inventory directly from PostgreSQL
    const [prodRows, catRows, brandRows] = await Promise.all([
      db
        .select()
        .from(products)
        .where(eq(products.status, 'Published'))
        .orderBy(desc(products.bestSeller), desc(products.trending), desc(products.createdAt))
        .limit(80),
      db.select().from(categories),
      db.select().from(brands),
    ]);

    const catMap = new Map(catRows.map((c) => [c.id, c.name]));
    const brandMap = new Map(brandRows.map((b) => [b.id, b.name]));

    const catalog: CatalogSnapshotItem[] = prodRows.map((p) => ({
      id: p.id,
      slug: p.slug,
      name: p.name,
      description: (p.shortDescription || p.description || '').slice(0, 180),
      category: catMap.get(p.categoryId) || 'Catalog',
      subcategory: p.subcategory || '',
      brand: (p.brandId ? brandMap.get(p.brandId) : '') || 'VYRAAN',
      price: p.price,
      mrp: p.mrp,
      stock: p.stock,
      rating: Number(p.rating || 0),
      colors: Array.isArray(p.colors) ? p.colors : [],
      sizes: Array.isArray(p.sizes) ? p.sizes : [],
      tags: Array.isArray(p.tags) ? p.tags.slice(0, 8) : [],
      image: p.image || '',
      artworkKey: p.artworkKey || '',
      bestSeller: Boolean(p.bestSeller),
      trending: Boolean(p.trending),
      newArrival: Boolean(p.newArrival),
    }));

    if (catalog.length === 0) {
      res.json({
        reply:
          'There are currently no published products in the VYRAAN catalog. Please check back once products are published.',
        products: [],
        followUpSuggestions: ['Show all products'],
        filterHint: null,
        totalCatalogChecked: 0,
      });
      return;
    }

    const ai = new GoogleGenAI({
      apiKey,
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    });

    const compactCatalog = catalog.map((item) => ({
      id: item.id,
      name: item.name,
      category: item.category,
      subcategory: item.subcategory,
      brand: item.brand,
      price: item.price,
      mrp: item.mrp,
      stock: item.stock,
      colors: item.colors,
      sizes: item.sizes,
      tags: item.tags,
      summary: item.description,
    }));

    const historyText =
      parsed.data.history.length > 0
        ? `\nRecent conversation:\n${parsed.data.history
            .map((h) => `${h.role === 'user' ? 'Customer' : 'Assistant'}: ${h.text}`)
            .join('\n')}`
        : '';

    const interaction = await ai.interactions.create({
      model: 'gemini-helium',
      system_instruction:
        'You are the VYRAAN Personal Shopper. Help customers find matching products strictly from the provided live VYRAAN catalog JSON. ' +
        'Rules: (1) ONLY recommend product IDs that exist verbatim in the provided catalog JSON. (2) NEVER invent products, prices, discounts, stock counts, sizes, or colors. ' +
        '(3) Respect the customer budget, style, color, and live stock availability. Note clearly if an exact match is unavailable or out of stock, and suggest the closest real in-stock items from the catalog. ' +
        '(4) Keep `reply` friendly, concise (2–4 sentences), and plain-language in Indian Rupees (₹). (5) Return up to 4 follow-up suggestions tailored to the live catalog.',
      input: `Live VYRAAN Catalog (${compactCatalog.length} published products):\n${JSON.stringify(
        compactCatalog
      )}${historyText}\n\nCustomer request: ${parsed.data.query}`,
      generation_config: { thinking_level: 'low' },
      store: false,
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            reply: { type: 'string' },
            recommendedProductIds: { type: 'array', items: { type: 'string' } },
            followUpSuggestions: { type: 'array', items: { type: 'string' } },
            suggestedSearchQuery: { type: 'string' },
          },
          required: ['reply', 'recommendedProductIds', 'followUpSuggestions'],
        },
      },
    });

    const rawText = (interaction.output_text || '').trim();
    if (!rawText) {
      res.status(502).json({ error: 'The AI Personal Shopper returned an empty response. Please try again.' });
      return;
    }

    let structured: {
      reply?: string;
      recommendedProductIds?: string[];
      followUpSuggestions?: string[];
      suggestedSearchQuery?: string;
    };
    try {
      structured = JSON.parse(rawText);
    } catch {
      res.status(502).json({ error: 'Could not parse AI shopper response. Please rephrase and try again.' });
      return;
    }

    // Strict ground-truth filter: drop any ID not present in the real PostgreSQL catalog
    const catalogById = new Map(catalog.map((c) => [c.id, c]));
    const seen = new Set<string>();
    const matchedProducts: CatalogSnapshotItem[] = [];
    for (const id of Array.isArray(structured.recommendedProductIds)
      ? structured.recommendedProductIds
      : []) {
      const cleanId = String(id || '').trim();
      const found = catalogById.get(cleanId);
      if (found && !seen.has(found.id)) {
        seen.add(found.id);
        matchedProducts.push(found);
      }
      if (matchedProducts.length >= 6) break;
    }

    res.json({
      reply:
        typeof structured.reply === 'string' && structured.reply.trim()
          ? structured.reply.trim()
          : 'Here are the closest matches from our live VYRAAN catalog.',
      products: matchedProducts.map((p) => ({
        id: p.id,
        slug: p.slug,
        name: p.name,
        categoryName: p.category,
        brandName: p.brand,
        price: p.price,
        mrp: p.mrp,
        stock: p.stock,
        rating: p.rating,
        image: p.image,
        artworkKey: p.artworkKey,
        colors: p.colors,
        sizes: p.sizes,
      })),
      followUpSuggestions: (Array.isArray(structured.followUpSuggestions)
        ? structured.followUpSuggestions
        : []
      )
        .map((s) => String(s || '').trim())
        .filter(Boolean)
        .slice(0, 4),
      filterHint:
        typeof structured.suggestedSearchQuery === 'string' && structured.suggestedSearchQuery.trim()
          ? structured.suggestedSearchQuery.trim()
          : null,
      totalCatalogChecked: catalog.length,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error('[AI Shopper] Gemini error:', msg);
    if (msg.includes('429') || msg.toLowerCase().includes('resource_exhausted')) {
      res.status(429).json({
        error: 'AI Personal Shopper quota reached right now. Please try again shortly.',
      });
      return;
    }
    if (msg.includes('403') || msg.toLowerCase().includes('api_key_invalid') || msg.includes('PERMISSION_DENIED')) {
      res.status(503).json({
        error: 'Please check your GEMINI_API_KEY configuration in Settings → Secrets.',
      });
      return;
    }
    res.status(502).json({
      error: 'VYRAAN AI Personal Shopper is temporarily unavailable. Please try again.',
    });
  }
});
