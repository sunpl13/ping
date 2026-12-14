import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2';

import type { PlaceRow } from './kakao.ts';
import type { NearbyPlace, PlaceStore } from './nearby.ts';

export function supabaseStore(db: SupabaseClient): PlaceStore {
  return {
    async cellFetchedAt(cell, brandNorms) {
      const { data, error } = await db
        .from('cells')
        .select('brand_norm, fetched_at')
        .eq('cell', cell)
        .in('brand_norm', brandNorms);
      if (error) throw error;
      return new Map((data ?? []).map((r) => [r.brand_norm as string, new Date(r.fetched_at as string)]));
    },
    async upsertPlaces(rows: PlaceRow[]) {
      const payload = rows.map(({ lat, lng, ...rest }) => ({
        ...rest,
        geom: `SRID=4326;POINT(${lng} ${lat})`,
        fetched_at: new Date().toISOString(),
      }));
      const { error } = await db
        .from('places')
        .upsert(payload, { onConflict: 'source,source_place_id,brand_norm' });
      if (error) throw error;
    },
    async markCell(cell, brandNorm, at) {
      const { error } = await db
        .from('cells')
        .upsert({ cell, brand_norm: brandNorm, fetched_at: at.toISOString() });
      if (error) throw error;
    },
    async placesNear(center, radiusM, brandNorms) {
      const { data, error } = await db.rpc('places_near', {
        center_lat: center.lat,
        center_lng: center.lng,
        radius_m: radiusM,
        brands: brandNorms,
      });
      if (error) throw error;
      return (data ?? []) as NearbyPlace[];
    },
  };
}
