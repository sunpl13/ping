import { MAX_BRAND_LEN } from './nearby.ts';
import { normalizeBrand } from './normalize.ts';

export function parseBrandRequest(body: unknown): { norm: string; raw: string } | null {
  if (typeof body !== 'object' || body == null) return null;
  const name = (body as { name?: unknown }).name;
  if (typeof name !== 'string') return null;
  const raw = name.trim();
  const norm = normalizeBrand(raw);
  if (!norm || raw.length > MAX_BRAND_LEN) return null;
  return { norm, raw };
}
