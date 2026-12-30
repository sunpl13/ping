// 지오펜스 이벤트 처리와 지역 재등록. 네이티브 호출은 deps로 받아서 테스트할 수 있게 한다.
import type { CachedPlace, Repo } from '@/db/repo';
import type { LatLng } from '@/lib/geo';
import { bundleNearby, type BundleBrand, composeNotification } from '@/notify/compose';
import type { NearbyResult } from '@/places/api';

import { distanceM } from '@/lib/geo';

import { type GateInput, shouldNotify } from './gate';
import { nearestInside, placeIdFromRegion, REFRESH_ID, type Region, selectRegions } from './select';

// 등록 직후 OS가 "이미 안에 있음"으로 보내는 진입 이벤트를 무시하는 시간
export const INITIAL_ENTER_GRACE_MS = 3 * 60 * 1000;

export interface NotifyPayload {
  title: string;
  body: string;
  data: { placeId: string; kind: 'arrival'; brandIds: number[] };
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
  { status: 'no_brands' } | { status: 'ok'; regions: number; source: 'server' | 'cache'; failedBrands: string[] };

export interface CacheDeps extends EngineDeps {
  fetchNearby: (me: LatLng, brands: string[]) => Promise<NearbyResult>;
}

/** 내 위치 기준으로 살 브랜드의 지점을 서버에서 받아 캐시에 넣는다. 실패하면 캐시를 그대로 둔다. */
export async function updatePlaceCache(
  me: LatLng,
  deps: CacheDeps,
): Promise<{ source: 'server' | 'cache'; failedBrands: string[]; norms: string[] }> {
  const { repo } = deps;
  // 특정 장소는 서버가 모른다. 캐시 행을 로컬에서 다시 채운다.
  repo.restoreFixedPlaces(deps.now().getTime());
  const brands = repo.activeBrands();
  const norms = brands.map((b) => b.normName);
  const asked = brands.filter((b) => !b.place);
  // 서버에 물을 브랜드가 없으면 캐시로 대신한 것이 없다. 'cache'로 돌려주면 오프라인으로 오해한다.
  if (!asked.length) return { source: 'server', failedBrands: [], norms };
  const askedNorms = asked.map((b) => b.normName);
  try {
    const res = await deps.fetchNearby(
      me,
      asked.map((b) => b.name),
    );
    // 기다리는 사이 지운 브랜드("내 데이터 모두 지우기" 포함)의 매장을 다시 저장하지 않는다.
    const left = new Set(repo.activeBrands().map((b) => b.normName));
    // 서버가 실패한 브랜드는 기존 캐시를 지우지 않는다.
    const okNorms = askedNorms.filter((n) => left.has(n) && !res.failed.includes(n));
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
    return { source: 'server', failedBrands: res.failed, norms };
  } catch {
    // 오프라인이면 이미 받아 둔 지점으로 감시한다(spec.md §5-12).
    return { source: 'cache', failedBrands: [], norms };
  }
}

/** 내 위치 기준으로 지점을 다시 받고(실패하면 캐시) 지오펜스를 다시 등록한다. */
export async function refreshRegions(me: LatLng, deps: RefreshDeps): Promise<RefreshOutcome> {
  const { repo } = deps;
  if (!repo.activeBrands().length) {
    await deps.stopGeofencing();
    return { status: 'no_brands' };
  }
  const { source, failedBrands, norms } = await updatePlaceCache(me, deps);
  const settings = repo.getSettings();
  const regions = selectRegions(me, repo.placesForBrands(norms), {
    mutedPlaceIds: new Set(repo.mutedPlaces().map((m) => m.placeId)),
    activeBrandNorms: new Set(norms),
    radiusM: settings.radiusM,
  });
  if (regions.length) {
    // iOS·Android 모두 등록할 때 이미 반경 안이면 진입 이벤트를 보낸다. 그 지점은 잠시 무시한다.
    const inside = regions
      .filter((r) => r.identifier !== REFRESH_ID && distanceM(me, r) <= r.radius)
      .map((r) => placeIdFromRegion(r.identifier))
      .filter((id): id is string => id != null);
    repo.setSuppressedEnters(inside, deps.now().getTime());
    await deps.startGeofencing(regions);
  } else {
    await deps.stopGeofencing();
  }
  return { status: 'ok', regions: regions.filter((r) => r.identifier !== REFRESH_ID).length, source, failedBrands };
}

export type EventOutcome =
  | { kind: 'refresh' }
  | { kind: 'ignored'; reason: string }
  | { kind: 'notify'; payload: NotifyPayload; commit: () => void };

/**
 * 지오펜스 이벤트 하나를 처리한다. 알림을 보내기로 하면 payload와 commit을 돌려준다.
 * 알림을 실제로 띄운 뒤에 commit()을 불러야 재알림 간격·알림 내역이 남는다.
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
  const suppressed = repo.getSuppressedEnters();
  if (suppressed.placeIds.includes(placeId) && now.getTime() - suppressed.at < INITIAL_ENTER_GRACE_MS) {
    return { kind: 'ignored', reason: 'initial_inside' };
  }
  const settings = repo.getSettings();
  const brands = repo.activeBrands();
  const gate = gateInput(repo, now);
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

  const { title, body, headline, summary } = composeNotification(bundle, settings.radiusM);
  // "샀어요"는 브랜드 id로 찾는다. 알림 뒤에 지우고 같은 이름으로 다시 만든 브랜드를 건드리지 않기 위해서다.
  const brandIds = bundle.map((x) => byNorm.get(x.brandNorm)?.id).filter((id): id is number => id != null);
  const commit = () => {
    // 알림을 띄우는 사이 브랜드를 모두 지웠으면("내 데이터 모두 지우기" 포함) 매장 이름을 내역에 되살리지 않는다.
    if (!brandIds.some((id) => repo.getBrand(id))) return;
    repo.recordAlert(
      {
        placeId: entered.id,
        placeName: entered.name,
        placeIds: bundle.map((b) => b.placeId),
        brandNorms: bundle.map((b) => b.brandNorm),
        brands: bundle.map((b) => b.brandName).join('·'),
        itemsSummary: bundle.flatMap((b) => b.remainingItems).join(', '),
        title: headline,
        summary,
      },
      now.getTime(),
    );
  };
  return {
    kind: 'notify',
    payload: { title, body, data: { placeId: entered.id, kind: 'arrival', brandIds }, bundle },
    commit,
  };
}

function gateInput(repo: Repo, now: Date): GateInput {
  return {
    now,
    settings: repo.getSettings(),
    lastAlerts: repo.lastAlerts(),
    lastPlaceAlerts: repo.lastPlaceAlerts(),
    mutedPlaceIds: new Set(repo.mutedPlaces().map((m) => m.placeId)),
    activeBrandNorms: new Set(repo.activeBrands().map((b) => b.normName)),
  };
}

/**
 * 등록 직후 앱 안 토스트로 알릴 지점. 이미 반경 안이면 OS 진입 이벤트를 무시하므로(INITIAL_ENTER_GRACE_MS) 대신 쓴다.
 * OS 알림과 같은 조건(일시 중지·시간대·재알림 간격·그만 알리기)을 거친다.
 * 알리면 OS 알림 한 번과 같게 간격을 시작한다(spec.md "재알림 간격"): 그 지점은 재알림 간격, 같은 브랜드의 다른 지점은 30분.
 * 그래야 곧 다른 지점에 들어갈 때 같은 브랜드를 다시 알리지 않는다. 알림 기록(alert_log)에는 남기지 않는다.
 */
export function nearbyOnRegister(
  me: LatLng,
  brandNorm: string,
  deps: EngineDeps,
): { place: CachedPlace; distanceM: number } | null {
  const { repo } = deps;
  const now = deps.now();
  const gate = gateInput(repo, now);
  const passing = repo.placesForBrands([brandNorm]).filter((p) => shouldNotify(p.id, p.brandNorm, gate).ok);
  const hit = nearestInside(me, passing, { mutedPlaceIds: gate.mutedPlaceIds, radiusM: repo.getSettings().radiusM });
  if (hit) repo.markAnnounced(hit.place.id, hit.place.brandNorm, now.getTime());
  return hit;
}
