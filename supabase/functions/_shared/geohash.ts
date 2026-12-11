// geohash 디코드·이웃 계산(Deno에서 외부 패키지 없이 쓰려고 직접 구현). 앱은 ngeohash로 같은 값을 만든다.
const BASE32 = '0123456789bcdefghjkmnpqrstuvwxyz';

export const CELL_PRECISION = 6;
export const CELL_RE = /^[0123456789bcdefghjkmnpqrstuvwxyz]{6}$/;

export function encode(lat: number, lng: number, precision = CELL_PRECISION): string {
  let latMin = -90, latMax = 90, lngMin = -180, lngMax = 180;
  let out = '';
  let bits = 0, bit = 0, even = true;
  while (out.length < precision) {
    if (even) {
      const mid = (lngMin + lngMax) / 2;
      if (lng >= mid) { bits = (bits << 1) | 1; lngMin = mid; } else { bits <<= 1; lngMax = mid; }
    } else {
      const mid = (latMin + latMax) / 2;
      if (lat >= mid) { bits = (bits << 1) | 1; latMin = mid; } else { bits <<= 1; latMax = mid; }
    }
    even = !even;
    if (++bit === 5) { out += BASE32[bits]; bits = 0; bit = 0; }
  }
  return out;
}

export function decodeBounds(hash: string) {
  let latMin = -90, latMax = 90, lngMin = -180, lngMax = 180;
  let even = true;
  for (const ch of hash) {
    const idx = BASE32.indexOf(ch);
    if (idx < 0) throw new Error(`invalid geohash: ${hash}`);
    for (let n = 4; n >= 0; n--) {
      const b = (idx >> n) & 1;
      if (even) {
        const mid = (lngMin + lngMax) / 2;
        if (b) lngMin = mid; else lngMax = mid;
      } else {
        const mid = (latMin + latMax) / 2;
        if (b) latMin = mid; else latMax = mid;
      }
      even = !even;
    }
  }
  return { latMin, latMax, lngMin, lngMax };
}

export function decodeCenter(hash: string): { lat: number; lng: number } {
  const b = decodeBounds(hash);
  return { lat: (b.latMin + b.latMax) / 2, lng: (b.lngMin + b.lngMax) / 2 };
}
