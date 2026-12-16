import { normalizeBrand } from '@/lib/brand';
import { parseSettings, serializeSetting, type Settings } from '@/lib/settings';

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

export interface Brand {
  id: number;
  name: string;
  normName: string;
  createdAt: number;
  allDoneAt: number | null;
  items: Item[];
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

type BrandRow = { id: number; name: string; norm_name: string; created_at: number; all_done_at: number | null };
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
      const clean = items.map((i) => ({ ...i, name: i.name.trim() })).filter((i) => i.name);
      if (!norm) throw new Error('brand_required');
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
            'INSERT INTO brands (name, norm_name, created_at) VALUES (?, ?, ?)',
            name,
            norm,
            now,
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
        touchRecent(name, now);
      });
      return { brandId, merged };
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
          if (r.changes > 0) refreshDone(b.id, now);
        }
      });
      return n;
    },
    checkAllItems(brandId: number, now: number) {
      db.tx(() => {
        db.run('UPDATE items SET checked_at = ? WHERE brand_id = ? AND checked_at IS NULL', now, brandId);
        refreshDone(brandId, now);
      });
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
    recordAlert(
      e: {
        placeId: string;
        placeName: string;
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
          'sent_brand_requests',
        ]) {
          db.run(`DELETE FROM ${t}`);
        }
      });
    },
  };
}

export type Repo = ReturnType<typeof createRepo>;
