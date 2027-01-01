import { createHash } from 'node:crypto';
import type { RequestHandler } from 'express';

const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/webp', 'image/gif']);

function parseEmbeddedLogo(value: unknown): { mime: string; base64: string } | null {
  if (typeof value !== 'string' || !value.startsWith('data:')) return null;
  const comma = value.indexOf(',');
  if (comma < 0) return null;
  const header = value.slice(5, comma);
  if (!header.endsWith(';base64')) return null;
  const mime = header.slice(0, -7).toLowerCase();
  const base64 = value.slice(comma + 1);
  if (!IMAGE_TYPES.has(mime) || !/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
  return { mime, base64 };
}

/** A content-specific URL lets the browser reuse an unchanged logo. */
export function embeddedLogoUrl(value: unknown): string | null {
  if (!parseEmbeddedLogo(value)) return null;
  const version = createHash('sha256').update(value as string).digest('hex');
  return `/media/brand-logo/${version}`;
}

export function embeddedLogoImage(value: unknown): { mime: string; bytes: Buffer } | null {
  const parsed = parseEmbeddedLogo(value);
  if (!parsed) return null;
  return { mime: parsed.mime, bytes: Buffer.from(parsed.base64, 'base64') };
}

export function createBrandLogoHandler(loadLogo: () => Promise<unknown>): RequestHandler {
  return async (req, res, next) => {
    try {
      const logo = await loadLogo();
      const url = embeddedLogoUrl(logo);
      if (!url || url !== `/media/brand-logo/${req.params['version']}`) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(404).end();
        return;
      }
      const image = embeddedLogoImage(logo);
      if (!image) {
        res.setHeader('Cache-Control', 'no-store');
        res.status(404).end();
        return;
      }
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.type(image.mime).send(image.bytes);
    } catch (err) {
      res.setHeader('Cache-Control', 'no-store');
      next(err);
    }
  };
}
