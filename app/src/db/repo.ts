import type { Watched } from '@/geofence/arrival';
import { normalizeBrand } from '@/lib/brand';
import { parseSettings, serializeSetting, type Settings } from '@/lib/settings';
import { dayKey, type MetricEvent, ONCE_EVENTS } from '@/metrics/events';
import { EMPTY_REVIEW_STATE, parseReviewState, recordDone, shouldAskReview, type ReviewState } from '@/review/policy';

import type { Db, Param } from './types';

export const RECENT_BRANDS_MAX = 15;
export const ALERT_KEEP_MS = 30 * 24 * 60 * 60 * 1000; // 알림 내역 최근 30일(spec.md §5-13)

export interface Item {
  id: number;
  brandId: number;
  name: string;
  photoUri: string | null;
  checkedAt: number | null;
}

/** 사용자가 검색해서 고른 특정 장소(카카오 장소 한 곳) */
export interface PickedPlace {
  kakaoId: string;
  name: string;
  category: string | null;
  roadAddress: string | null;
  lat: number;
  lng: number;
}

/** 특정 장소 브랜드의 정규화 이름. 근처 브랜드 이름과 겹치지 않는다. */
export const placeNorm = (kakaoId: string) => `place:${kakaoId}`;

export interface Brand {
  id: number;
  name: string;
  normName: string;
  createdAt: number;
  allDoneAt: number | null;
  items: Item[];
  /** 특정 장소 브랜드면 그 장소, 근처 브랜드면 null */
  place: PickedPlace | null;
}

export interface CachedPlace {
  id: string;
  brandNorm: string;
  name: string;
  category: string | null;
  phone: string | null;
  roadAddress: string | null;
  lat: number;
  lng: number;
}

export interface AlertEntry {
  id: number;
  placeId: string;
  placeName: string;
  brands: string;
  itemsSummary: string;
  title: string;
  summary: string;
  firedAt: number;
}

export interface MutedPlace {
  placeId: string;
  placeName: string;
  mutedAt: number;
}

type BrandRow = {
  id: number;
  name: string;
  norm_name: string;
  created_at: number;
  all_done_at: number | null;
  place_id: string | null;
  place_lat: number | null;
  place_lng: number | null;
  place_category: string | null;
  place_road_address: string | null;
};
type ItemRow = { id: number; brand_id: number; name: string; photo_uri: string | null; checked_at: number | null };
type PlaceRow = {
  id: string;
  brand_norm: string;
  name: string;
  category: string | null;
  phone: string | null;
  road_address: string | null;
  lat: number;
  lng: number;
};

const toItem = (r: ItemRow): Item => ({
  id: r.id,
  brandId: r.brand_id,
  name: r.name,
  photoUri: r.photo_uri,
  checkedAt: r.checked_at,
});
const toPlace = (r: PlaceRow): CachedPlace => ({
  id: r.id,
  brandNorm: r.brand_norm,
  name: r.name,
  category: r.category,
  phone: r.phone,
  roadAddress: r.road_address,
  lat: r.lat,
  lng: r.lng,
});
const placeholders = (n: number) => Array(n).fill('?').join(',');

export function createRepo(db: Db) {
  function loadBrands(where = '', ...params: Param[]): Brand[] {
    const brands = db.all<BrandRow>(`SELECT * FROM brands ${where} ORDER BY created_at DESC, id DESC`, ...params);
    if (!brands.length) return [];
    const items = db.all<ItemRow>(
      `SELECT * FROM items WHERE brand_id IN (${placeholders(brands.length)}) ORDER BY created_at, id`,
      ...brands.map((b) => b.id),
    );
    return brands.map((b) => ({
      id: b.id,
      name: b.name,
      normName: b.norm_name,
      createdAt: b.created_at,
      allDoneAt: b.all_done_at,
      items: items.filter((i) => i.brand_id === b.id).map(toItem),
      place:
        b.place_id != null && b.place_lat != null && b.place_lng != null
          ? {
              kakaoId: b.place_id,
              name: b.name,
              category: b.place_category,
              roadAddress: b.place_road_address,
              lat: b.place_lat,
              lng: b.place_lng,
            }
          : null,
    }));
  }

  function refreshDone(brandId: number, now: number): boolean {
    const r = db.first<{ total: number; open: number }>(
      'SELECT COUNT(*) AS total, SUM(CASE WHEN checked_at IS NULL THEN 1 ELSE 0 END) AS open FROM items WHERE brand_id = ?',
      brandId,
    );
    const done = (r?.total ?? 0) > 0 && (r?.open ?? 0) === 0;
    db.run('UPDATE brands SET all_done_at = ? WHERE id = ?', done ? now : null, brandId);
    return done;
  }

  function touchRecent(name: string, now: number) {
    db.run(
      'INSERT INTO recent_brands (name, used_at) VALUES (?, ?) ON CONFLICT(name) DO UPDATE SET used_at = excluded.used_at',
      name,
      now,
    );
    db.run(
      `DELETE FROM recent_brands WHERE name NOT IN (SELECT name FROM recent_brands ORDER BY used_at DESC, rowid DESC LIMIT ${RECENT_BRANDS_MAX})`,
    );
  }

  function putPlaceCache(p: PickedPlace, now: number) {
    db.run(
      `INSERT OR REPLACE INTO places_cache (id, brand_norm, name, category, phone, road_address, lat, lng, fetched_at)
       VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
      `kakao:${p.kakaoId}`,
      placeNorm(p.kakaoId),
      p.name,
      p.category,
      p.roadAddress,
      p.lat,
      p.lng,
      now,
    );
  }

  /** 브랜드 저장 공통 흐름: 같은 norm이면 합치고, 품목을 넣고, 다 산 여부를 갱신한다. afterSave는 같은 트랜잭션에서 돈다. */
  function saveBrand(
    name: string,
    norm: string,
    place: PickedPlace | null,
    items: { name: string; photoUri?: string | null }[],
    now: number,
    afterSave: () => void,
  ) {
    const clean = items.map((i) => ({ ...i, name: i.name.trim() })).filter((i) => i.name);
    if (!clean.length) throw new Error('item_required');
    let brandId = 0;
    let merged = false;
    db.tx(() => {
      const existing = db.first<{ id: number }>('SELECT id FROM brands WHERE norm_name = ?', norm);
      if (existing) {
        brandId = existing.id;
        merged = true;
      } else {
        brandId = db.run(
          `INSERT INTO brands (name, norm_name, created_at, place_id, place_lat, place_lng, place_category, place_road_address)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          name,
          norm,
          now,
          place?.kakaoId ?? null,
          place?.lat ?? null,
          place?.lng ?? null,
          place?.category ?? null,
          place?.roadAddress ?? null,
        ).lastInsertRowId;
      }
      clean.forEach((i, idx) => {
        db.run(
          'INSERT INTO items (brand_id, name, photo_uri, created_at) VALUES (?, ?, ?, ?)',
          brandId,
          i.name,
          i.photoUri ?? null,
          now + idx,
        );
      });
      refreshDone(brandId, now);
      afterSave();
    });
    return { brandId, merged };
  }

  /** 앱 사용 단계를 보낼 줄에 더한다. 한 번만 보내는 단계는 이미 기록했으면 무시한다 */
  function recordMetric(event: MetricEvent, now: number) {
    if ((ONCE_EVENTS as readonly string[]).includes(event)) {
      if (db.run('INSERT OR IGNORE INTO metric_once (event, at) VALUES (?, ?)', event, now).changes === 0) return;
    }
    db.run(
      'INSERT INTO metric_queue (day, event, count) VALUES (?, ?, 1) ON CONFLICT(day, event) DO UPDATE SET count = count + 1',
      dayKey(now),
      event,
    );
  }

  // 감시 목록을 고쳐 쓰지 못했으면 표에 남은 예전 목록을 쓰지 않는다
  let watchedStale = false;

  function readReviewState(): ReviewState {
    return parseReviewState(
      db.first<{ value: string }>("SELECT value FROM settings WHERE key = 'reviewPrompt'")?.value,
    );
  }
  function putReviewState(v: ReviewState) {
    db.run(
      'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
      'reviewPrompt',
      JSON.stringify(v),
    );
  }

  return {
    // ── 설정 ──
    getSettings(): Settings {
      return parseSettings(db.all<{ key: string; value: string }>('SELECT key, value FROM settings'));
    },
    setSetting<K extends keyof Settings>(key: K, value: Settings[K]) {
      db.run(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        key,
        serializeSetting(key, value),
      );
    },

    // ── 브랜드·품목 ──
    listBrands(): Brand[] {
      return loadBrands();
    },
    getBrand(id: number): Brand | null {
      return loadBrands('WHERE id = ?', id)[0] ?? null;
    },
    /** 아직 살 품목이 남은 브랜드(지오펜스·핀 대상) */
    activeBrands(): Brand[] {
      return loadBrands('WHERE id IN (SELECT brand_id FROM items WHERE checked_at IS NULL)').map((b) => ({
        ...b,
        items: b.items.filter((i) => i.checkedAt == null),
      }));
    },
    /**
     * 브랜드와 품목을 저장한다. 같은 정규화 이름이 있으면 그 브랜드에 품목을 합친다(spec.md §5-2).
     * 다 산 브랜드에 품목을 더하면 다시 알림 대상이 된다.
     */
    addBrandWithItems(rawName: string, items: { name: string; photoUri?: string | null }[], now: number) {
      const name = rawName.trim();
      const norm = normalizeBrand(name);
      if (!norm) throw new Error('brand_required');
      return saveBrand(name, norm, null, items, now, () => touchRecent(name, now));
    },
    /**
     * 특정 장소를 장소 한 곳짜리 브랜드로 저장한다(norm_name = place:<kakaoId>). 같은 장소면 품목을 합친다.
     * 그 한 곳을 places_cache에 직접 넣어 지오펜스·알림·지도가 기존 코드를 그대로 쓴다. 최근 브랜드에는 넣지 않는다.
     */
    addPlaceWithItems(place: PickedPlace, items: { name: string; photoUri?: string | null }[], now: number) {
      // 호출하는 쪽이 distanceM 같은 필드를 더 얹어 보내도 장소 필드만 저장한다.
      const p: PickedPlace = {
        kakaoId: place.kakaoId,
        name: place.name,
        category: place.category,
        roadAddress: place.roadAddress,
        lat: place.lat,
        lng: place.lng,
      };
      return saveBrand(p.name, placeNorm(p.kakaoId), p, items, now, () => putPlaceCache(p, now));
    },
    /** 특정 장소 브랜드의 캐시 행을 다시 채운다(서버 응답으로 캐시가 바뀌거나 지워진 뒤). */
    restoreFixedPlaces(now: number) {
      db.tx(() => {
        for (const b of loadBrands('WHERE place_id IS NOT NULL')) if (b.place) putPlaceCache(b.place, now);
      });
    },
    addItem(brandId: number, name: string, now: number, photoUri: string | null = null) {
      const n = name.trim();
      if (!n) throw new Error('item_required');
      db.tx(() => {
        db.run(
          'INSERT INTO items (brand_id, name, photo_uri, created_at) VALUES (?, ?, ?, ?)',
          brandId,
          n,
          photoUri,
          now,
        );
        refreshDone(brandId, now);
      });
    },
    renameItem(itemId: number, name: string) {
      const n = name.trim();
      if (!n) throw new Error('item_required');
      db.run('UPDATE items SET name = ? WHERE id = ?', n, itemId);
    },
    setItemPhoto(itemId: number, photoUri: string | null) {
      db.run('UPDATE items SET photo_uri = ? WHERE id = ?', photoUri, itemId);
    },
    /** 품목을 지운다. 브랜드의 마지막 품목이면 브랜드도 지운다. */
    removeItem(itemId: number, now: number) {
      db.tx(() => {
        const row = db.first<{ brand_id: number }>('SELECT brand_id FROM items WHERE id = ?', itemId);
        if (!row) return;
        db.run('DELETE FROM items WHERE id = ?', itemId);
        const left = db.first<{ n: number }>('SELECT COUNT(*) AS n FROM items WHERE brand_id = ?', row.brand_id);
        if (!left?.n) db.run('DELETE FROM brands WHERE id = ?', row.brand_id);
        else refreshDone(row.brand_id, now);
      });
    },
    /** 품목 체크. 브랜드 품목을 모두 사면 brandDone = true */
    setItemChecked(itemId: number, checked: boolean, now: number): { brandId: number; brandDone: boolean } | null {
      let out: { brandId: number; brandDone: boolean } | null = null;
      db.tx(() => {
        const row = db.first<{ brand_id: number }>('SELECT brand_id FROM items WHERE id = ?', itemId);
        if (!row) return;
        db.run('UPDATE items SET checked_at = ? WHERE id = ?', checked ? now : null, itemId);
        out = { brandId: row.brand_id, brandDone: refreshDone(row.brand_id, now) };
      });
      return out;
    },
    /**
     * 도착 알림의 "샀어요". 알림에 실린 브랜드 중 id와 이름이 모두 맞는 것(지웠다가 같은 이름으로 다시 만든 브랜드 제외)의,
     * 알림을 띄우기 전부터 있던 남은 품목만 체크한다. 같은 알림(key)은 한 번만 처리한다. 체크한 브랜드 수를 돌려준다.
     */
    // ponytail: 마지막으로 처리한 알림 하나만 기억한다. 두 알림의 응답이 번갈아 겹쳐 오면 다시 처리될 수 있다.
    checkBoughtItems(
      a: { key: string; brandIds: number[]; brandNorms: string[]; firedAt: number },
      now: number,
    ): number {
      let n = 0;
      let bought = false;
      db.tx(() => {
        if (db.first<{ value: string }>("SELECT value FROM settings WHERE key = 'boughtHandled'")?.value === a.key)
          return;
        db.run(
          'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
          'boughtHandled',
          a.key,
        );
        for (const b of loadBrands()) {
          if (!a.brandIds.includes(b.id) || !a.brandNorms.includes(b.normName)) continue;
          n++;
          const r = db.run(
            'UPDATE items SET checked_at = ? WHERE brand_id = ? AND checked_at IS NULL AND created_at <= ?',
            now,
            b.id,
            a.firedAt,
          );
          // 바뀐 품목이 없으면 다 산 시각을 덮어쓰지 않는다.
          if (r.changes > 0) {
            refreshDone(b.id, now);
            bought = true;
          }
        }
        // 알림의 "샀어요"로 실제로 체크된 품목이 있으면 매장 방문 1번
        if (bought) {
          recordMetric('visit', now);
          recordMetric('first_visit', now);
        }
      });
      return n;
    },
    /** 브랜드의 남은 품목을 모두 체크하고, 실제로 체크된 품목 수를 돌려준다(이미 다 샀으면 0) */
    checkAllItems(brandId: number, now: number): number {
      let changed = 0;
      db.tx(() => {
        changed = db.run(
          'UPDATE items SET checked_at = ? WHERE brand_id = ? AND checked_at IS NULL',
          now,
          brandId,
        ).changes;
        refreshDone(brandId, now);
      });
      return changed;
    },
    deleteBrands(ids: number[]) {
      if (!ids.length) return;
      db.tx(() => {
        db.run(`DELETE FROM items WHERE brand_id IN (${placeholders(ids.length)})`, ...ids);
        db.run(`DELETE FROM brands WHERE id IN (${placeholders(ids.length)})`, ...ids);
      });
    },
    recentBrands(): string[] {
      return db
        .all<{ name: string }>(
          `SELECT name FROM recent_brands ORDER BY used_at DESC, rowid DESC LIMIT ${RECENT_BRANDS_MAX}`,
        )
        .map((r) => r.name);
    },

    // ── 지점 캐시 ──
    /** 서버에서 받은 브랜드들의 지점으로 캐시를 바꾼다(받은 브랜드만). */
    replacePlaces(brandNorms: string[], places: CachedPlace[], now: number) {
      db.tx(() => {
        if (brandNorms.length) {
          db.run(`DELETE FROM places_cache WHERE brand_norm IN (${placeholders(brandNorms.length)})`, ...brandNorms);
        }
        for (const p of places) {
          db.run(
            `INSERT OR REPLACE INTO places_cache (id, brand_norm, name, category, phone, road_address, lat, lng, fetched_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            p.id,
            p.brandNorm,
            p.name,
            p.category,
            p.phone,
            p.roadAddress,
            p.lat,
            p.lng,
            now,
          );
        }
      });
    },
    placesForBrands(brandNorms: string[]): CachedPlace[] {
      if (!brandNorms.length) return [];
      return db
        .all<PlaceRow>(
          `SELECT * FROM places_cache WHERE brand_norm IN (${placeholders(brandNorms.length)})`,
          ...brandNorms,
        )
        .map(toPlace);
    },
    /** 같은 지점이 두 브랜드로 저장돼 있으면 하나만 돌려준다(복합 매장은 placesAt 사용) */
    getPlace(id: string): CachedPlace | null {
      const r = db.first<PlaceRow>('SELECT * FROM places_cache WHERE id = ? LIMIT 1', id);
      return r ? toPlace(r) : null;
    },

    // ── 그만 알린 지점 ──
    mutePlace(placeId: string, placeName: string, now: number) {
      db.run(
        'INSERT OR REPLACE INTO muted_places (place_id, place_name, muted_at) VALUES (?, ?, ?)',
        placeId,
        placeName,
        now,
      );
    },
    unmutePlace(placeId: string) {
      db.run('DELETE FROM muted_places WHERE place_id = ?', placeId);
    },
    mutedPlaces(): MutedPlace[] {
      return db
        .all<{ place_id: string; place_name: string; muted_at: number }>(
          'SELECT * FROM muted_places ORDER BY muted_at DESC',
        )
        .map((r) => ({ placeId: r.place_id, placeName: r.place_name, mutedAt: r.muted_at }));
    },

    // ── 알림 기록 ──
    lastAlerts(): Map<string, number> {
      return new Map(
        db
          .all<{ brand_norm: string; fired_at: number }>('SELECT * FROM last_alert')
          .map((r) => [r.brand_norm, r.fired_at]),
      );
    },
    lastPlaceAlerts(): Map<string, number> {
      return new Map(
        db
          .all<{ place_id: string; fired_at: number }>('SELECT * FROM last_place_alert')
          .map((r) => [r.place_id, r.fired_at]),
      );
    },
    /**
     * 알림 한 번을 보낸 것처럼 간격만 시작한다: 그 지점은 재알림 간격, 같은 브랜드의 다른 지점은 BRAND_GAP_MS.
     * 알림 기록(alert_log)은 남기지 않는다. 등록 직후 앱 안 토스트로 알렸을 때 쓴다.
     */
    markAnnounced(placeId: string, brandNorm: string, now: number) {
      db.tx(() => {
        db.run(
          'INSERT INTO last_alert (brand_norm, fired_at) VALUES (?, ?) ON CONFLICT(brand_norm) DO UPDATE SET fired_at = excluded.fired_at',
          brandNorm,
          now,
        );
        db.run(
          'INSERT INTO last_place_alert (place_id, fired_at) VALUES (?, ?) ON CONFLICT(place_id) DO UPDATE SET fired_at = excluded.fired_at',
          placeId,
          now,
        );
      });
    },
    recordAlert(
      e: {
        placeId: string;
        placeName: string;
        /** 이번 알림에 묶여 함께 알린 지점들. 없으면 placeId 하나 */
        placeIds?: string[];
        brandNorms: string[];
        brands: string;
        itemsSummary: string;
        title?: string;
        summary?: string;
      },
      now: number,
    ) {
      db.tx(() => {
        db.run(
          'INSERT INTO alert_log (place_id, place_name, brands, items_summary, title, summary, fired_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
          e.placeId,
          e.placeName,
          e.brands,
          e.itemsSummary,
          e.title ?? '',
          e.summary ?? '',
          now,
        );
        for (const b of e.brandNorms) {
          db.run(
            'INSERT INTO last_alert (brand_norm, fired_at) VALUES (?, ?) ON CONFLICT(brand_norm) DO UPDATE SET fired_at = excluded.fired_at',
            b,
            now,
          );
        }
        recordMetric('alert', now);
        recordMetric('first_alert', now);
        for (const p of e.placeIds ?? [e.placeId]) {
          db.run(
            'INSERT INTO last_place_alert (place_id, fired_at) VALUES (?, ?) ON CONFLICT(place_id) DO UPDATE SET fired_at = excluded.fired_at',
            p,
            now,
          );
        }
      });
    },
    listAlerts(now: number): AlertEntry[] {
      return db
        .all<{
          id: number;
          place_id: string;
          place_name: string;
          brands: string;
          items_summary: string;
          title: string;
          summary: string;
          fired_at: number;
        }>('SELECT * FROM alert_log WHERE fired_at >= ? ORDER BY fired_at DESC, id DESC', now - ALERT_KEEP_MS)
        .map((r) => ({
          id: r.id,
          placeId: r.place_id,
          placeName: r.place_name,
          brands: r.brands,
          itemsSummary: r.items_summary,
          title: r.title,
          summary: r.summary,
          firedAt: r.fired_at,
        }));
    },
    purgeOldAlerts(now: number) {
      db.run('DELETE FROM alert_log WHERE fired_at < ?', now - ALERT_KEEP_MS);
    },

    // ── 등록 직후 진입 무시 ──
    setSuppressedEnters(placeIds: string[], at: number) {
      db.run(
        'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value',
        'suppressedEnters',
        JSON.stringify({ placeIds, at }),
      );
    },
    getSuppressedEnters(): { placeIds: string[]; at: number } {
      const r = db.first<{ value: string }>("SELECT value FROM settings WHERE key = 'suppressedEnters'");
      try {
        const v = r ? (JSON.parse(r.value) as { placeIds?: unknown; at?: unknown }) : null;
        if (v && Array.isArray(v.placeIds) && typeof v.at === 'number') {
          return { placeIds: v.placeIds.filter((x): x is string => typeof x === 'string'), at: v.at };
        }
      } catch {
        // 깨진 값은 무시
      }
      return { placeIds: [], at: 0 };
    },

    /** 이 지점에 들어가서 실제로 띄운 알림들. 묶음으로 함께 알린 지점과 앱 안 토스트는 들어가지 않는다 */
    alertsSince(placeId: string, since: number): number[] {
      return db
        .all<{ at: number }>(
          'SELECT fired_at AS at FROM alert_log WHERE place_id = ? AND fired_at >= ?',
          placeId,
          since,
        )
        .map((r) => r.at);
    },
    /** 알림 성공률 집계용(geofence/arrival.ts). 등록이 안 된 상태면 null. 실패해도 지역 등록을 막지 않는다 */
    setWatched(w: Watched | null) {
      watchedStale = true;
      try {
        if (!w) db.run("DELETE FROM settings WHERE key = 'watched'");
        else
          db.run(
            "INSERT INTO settings (key, value) VALUES ('watched', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value",
            JSON.stringify(w),
          );
        watchedStale = false;
      } catch {
        // 측정은 부가 기능이다
      }
    },
    getWatched(): Watched | null {
      if (watchedStale) return null;
      const r = db.first<{ value: string }>("SELECT value FROM settings WHERE key = 'watched'");
      return r ? (JSON.parse(r.value) as Watched) : null;
    },
    /** 읽고 지운다. 지우지 못하면 던진다(같은 목록으로 두 번 세지 않도록) */
    takeWatched(): Watched | null {
      const w = this.getWatched();
      if (w) db.run("DELETE FROM settings WHERE key = 'watched'");
      return w;
    },

    // ── 앱 안 리뷰 요청(src/review/policy.ts) ──
    // 설정 표에 둬서 "내 데이터 모두 지우기" 뒤에도 남는다(지운 뒤 처음 쓰는 사람처럼 다시 묻지 않도록).
    getReviewState(): ReviewState {
      return readReviewState();
    },
    /** "모두 샀어요" 한 번을 기록하고 바뀐 상태를 돌려준다 */
    recordReviewDone(now: number): ReviewState {
      let next = EMPTY_REVIEW_STATE;
      db.tx(() => {
        next = recordDone(readReviewState(), now);
        putReviewState(next);
      });
      return next;
    },
    /**
     * 지금도 리뷰를 물어도 되는지 다시 보고, 되면 물어본 시각을 기록한 뒤 true를 돌려준다.
     * 읽기와 기록을 한 트랜잭션에서 하므로, 요청이 겹쳐도 한쪽만 true를 받는다.
     */
    claimReviewAsk(now: number): boolean {
      let claimed = false;
      db.tx(() => {
        const s = readReviewState();
        if (!shouldAskReview(s, now)) return;
        putReviewState({ ...s, askedAt: now });
        claimed = true;
      });
      return claimed;
    },

    // ── 앱 사용 단계 익명 집계(src/metrics) ──
    // "내 데이터 모두 지우기"에서 지우지 않는다. 지운 뒤 처음 쓰는 기기로 다시 세지 않기 위해서다.
    recordMetric(event: MetricEvent, now: number) {
      db.tx(() => recordMetric(event, now));
    },
    /** 보낼 줄(오래된 날부터). 서버가 받지 않는 maxAgeDays보다 오래된 줄은 지운다 */
    pendingMetrics(now: number, maxAgeDays: number, limit: number): { day: string; event: string; count: number }[] {
      db.run('DELETE FROM metric_queue WHERE day < ? OR count <= 0', dayKey(now - maxAgeDays * 86_400_000));
      return db.all<{ day: string; event: string; count: number }>(
        'SELECT day, event, count FROM metric_queue ORDER BY day, event LIMIT ?',
        limit,
      );
    },
    /** 서버가 받은 만큼 뺀다. 보내는 동안 새로 쌓인 횟수는 남는다 */
    ackMetrics(rows: { day: string; event: string; count: number }[]) {
      db.tx(() => {
        for (const r of rows) {
          db.run('UPDATE metric_queue SET count = count - ? WHERE day = ? AND event = ?', r.count, r.day, r.event);
        }
        db.run('DELETE FROM metric_queue WHERE count <= 0');
      });
    },

    // ── 브랜드 요청 ──
    wasBrandRequested(norm: string): boolean {
      return db.first('SELECT 1 FROM sent_brand_requests WHERE norm_name = ?', norm) != null;
    },
    markBrandRequested(norm: string, now: number) {
      db.run('INSERT OR IGNORE INTO sent_brand_requests (norm_name, sent_at) VALUES (?, ?)', norm, now);
    },

    /** 내 데이터 모두 지우기. 설정과 온보딩 완료 여부는 남긴다. */
    wipeUserData() {
      db.tx(() => {
        for (const t of [
          'items',
          'brands',
          'recent_brands',
          'places_cache',
          'muted_places',
          'alert_log',
          'last_alert',
          'last_place_alert',
          'sent_brand_requests',
        ]) {
          db.run(`DELETE FROM ${t}`);
        }
        db.run("DELETE FROM settings WHERE key = 'watched'");
      });
    },
  };
}

export type Repo = ReturnType<typeof createRepo>;
