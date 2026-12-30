import { getRepo } from '@/db';
import { normalizeBrand } from '@/lib/brand';

import { sendBrandRequest } from './api';

/** "이 브랜드도 추가해 주세요". 같은 이름은 한 번만 보낸다(spec.md §5-9). */
export async function requestBrand(name: string): Promise<'sent' | 'already' | 'failed'> {
  const repo = getRepo();
  const norm = normalizeBrand(name);
  if (!norm) return 'failed';
  if (repo.wasBrandRequested(norm)) return 'already';
  const wipes = repo.wipeGeneration();
  try {
    await sendBrandRequest(name.trim());
    // 응답을 기다리는 사이 "내 데이터 모두 지우기"를 했으면 가게 이름을 되살리지 않는다.
    if (wipes === repo.wipeGeneration()) repo.markBrandRequested(norm, Date.now());
    return 'sent';
  } catch {
    return 'failed';
  }
}
