// 지오펜스 이벤트 처리와 지역 재등록. 네이티브 호출은 deps로 받아서 테스트할 수 있게 한다.
import type { CachedPlace, Repo } from '@/db/repo';
import type { LatLng } from '@/lib/geo';
import { bundleNearby, type BundleBrand, composeNotification } from '@/notify/compose';
import type { NearbyResult } from '@/places/api';

import { shouldNotify } from './gate';
import { placeIdFromRegion, REFRESH_ID, type Region, selectRegions } from './select';

export interface NotifyPayload {
  title: string;
  body: string;
  data: { placeId: string; kind: 'arrival' };
  bundle: BundleBrand[];
}

export interface EngineDeps {
  repo: Repo;
  now: () => Date;
}

export interface RefreshDeps extends EngineDeps {
  fetchNearby: (me: LatLng, brands: string[]) => Promise<NearbyResult>;
  startGeofencing: (regions: Region[]) => Promise<void>;
  stopGeofencing: () => Promise<void>;
}

export type RefreshOutcome =
  | { status: 'no_brands' }
  | { status: 'ok'; regions: number; source: 'server' | 'cache'; failedBrands: string[] };

/** 내 위치 기준으로 지점을 다시 받고(실패하면 캐시) 지오펜스를 다시 등록한다. */
export async function refreshRegions(me: LatLng, deps: RefreshDeps): Promise<RefreshOutcome> {
  const { repo } = deps;
  const brands = repo.activeBrands();
  if (!brands.length) {
    await deps.stopGeofencing();
    return { status: 'no_brands' };
  }
  const norms = brands.map((b) => b.normName);
  let source: 'server' | 'cache' = 'cache';
  let failedBrands: string[] = [];
  try {
    const res = await deps.fetchNearby(me, brands.map((b) => b.name));
    failedBrands = res.failed;
    // 서버가 실패한 브랜드는 기존 캐시를 지우지 않는다.
    const okNorms = norms.filter((n) => !res.failed.includes(n));
    repo.replacePlaces(
      okNorms,
      res.places
        .filter((p) => okNorms.includes(p.brand_norm))
        .map((p) => ({
          id: p.id,
          brandNorm: p.brand_norm,
          name: p.name,
          category: p.category,
          phone: p.phone,
          roadAddress: p.road_address,
          lat: p.lat,
          lng: p.lng,
        })),
      deps.now().getTime(),
    );
    source = 'server';
  } catch {
    // 오프라인이면 이미 받아 둔 지점으로 감시한다(spec.md §5-12).
  }
  const settings = repo.getSettings();
  const regions = selectRegions(me, repo.placesForBrands(norms), {
    mutedPlaceIds: new Set(repo.mutedPlaces().map((m) => m.placeId)),
    activeBrandNorms: new Set(norms),
    radiusM: settings.radiusM,
  });
  if (regions.length) await deps.startGeofencing(regions);
  else await deps.stopGeofencing();
  return { status: 'ok', regions: regions.length, source, failedBrands };
}

export type EventOutcome =
  | { kind: 'refresh' }
  | { kind: 'ignored'; reason: string }
  | { kind: 'notify'; payload: NotifyPayload };

/**
 * 지오펜스 이벤트 하나를 처리한다. 알림을 보내기로 하면 기록까지 남기고 payload를 돌려준다.
 * enter=true 는 진입, false 는 이탈.
 */
export function handleRegionEvent(regionId: string | undefined, enter: boolean, deps: EngineDeps): EventOutcome {
  if (regionId === REFRESH_ID) return enter ? { kind: 'ignored', reason: 'refresh_enter' } : { kind: 'refresh' };
  if (!enter) return { kind: 'ignored', reason: 'exit' };
  const placeId = placeIdFromRegion(regionId);
  if (!placeId) return { kind: 'ignored', reason: 'unknown_region' };

  const { repo } = deps;
  const entered = repo.getPlace(placeId);
  if (!entered) return { kind: 'ignored', reason: 'unknown_place' };

  const now = deps.now();
  const settings = repo.getSettings();
  const brands = repo.activeBrands();
  const gate = {
    now,
    settings,
    lastAlerts: repo.lastAlerts(),
    mutedPlaceIds: new Set(repo.mutedPlaces().map((m) => m.placeId)),
    activeBrandNorms: new Set(brands.map((b) => b.normName)),
  };
  const first = shouldNotify(entered.id, entered.brandNorm, gate);
  if (!first.ok) return { kind: 'ignored', reason: first.reason };

  const candidates = repo
    .placesForBrands(brands.map((b) => b.normName))
    .filter((p) => shouldNotify(p.id, p.brandNorm, gate).ok);
  const bundled = bundleNearby<CachedPlace>(entered, candidates, settings.radiusM);
  const byNorm = new Map(brands.map((b) => [b.normName, b]));
  const bundle: BundleBrand[] = bundled
    .map((p) => {
      const b = byNorm.get(p.brandNorm);
      if (!b) return null;
      return {
        brandNorm: b.normName,
        brandName: b.name,
        placeId: p.id,
        placeName: p.name,
        remainingItems: b.items.map((i) => i.name),
      };
    })
    .filter((x): x is BundleBrand => x != null);

  const { title, body } = composeNotification(bundle, settings.radiusM);
  repo.recordAlert(
    {
      placeId: entered.id,
      placeName: entered.name,
      brandNorms: bundle.map((b) => b.brandNorm),
      brands: bundle.map((b) => b.brandName).join('·'),
      itemsSummary: bundle.flatMap((b) => b.remainingItems).join(', '),
    },
    now.getTime(),
  );
  return { kind: 'notify', payload: { title, body, data: { placeId: entered.id, kind: 'arrival' }, bundle } };
}
