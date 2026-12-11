import { getRepo } from '@/db';
import { normalizeBrand } from '@/lib/brand';

import { sendBrandRequest } from './api';

/** "이 브랜드도 추가해 주세요". 같은 이름은 한 번만 보낸다(spec.md §5-9). */
export async function requestBrand(name: string): Promise<'sent' | 'already' | 'failed'> {
  const repo = getRepo();
  const norm = normalizeBrand(name);
  if (!norm) return 'failed';
  if (repo.wasBrandRequested(norm)) return 'already';
  try {
    await sendBrandRequest(name.trim());
    repo.markBrandRequested(norm, Date.now());
    return 'sent';
  } catch {
    return 'failed';
  }
}
