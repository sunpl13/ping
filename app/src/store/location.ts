import { create } from 'zustand';

import type { LatLng } from '@/lib/geo';

export type PermState = 'unknown' | 'granted' | 'denied';

interface LocationState {
  me: LatLng | null;
  foreground: PermState;
  background: PermState;
  setMe: (me: LatLng) => void;
  setPerms: (p: { foreground?: PermState; background?: PermState }) => void;
}

// 화면에서 쓰는 내 위치. 정확한 좌표는 휴대폰 안에서만 쓰고 서버로는 셀 ID만 간다.
export const useLocationStore = create<LocationState>((set) => ({
  me: null,
  foreground: 'unknown',
  background: 'unknown',
  setMe: (me) => set({ me }),
  setPerms: (p) => set(p),
}));
