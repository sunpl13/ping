import { create } from 'zustand';

export interface ToastMsg {
  id: number;
  text: string;
  actionLabel?: string;
  /** 누르면 이동할 경로 */
  href?: string;
  kind?: 'success' | 'info';
}

interface UiState {
  toast: ToastMsg | null;
  showToast: (t: Omit<ToastMsg, 'id'>) => void;
  hideToast: (id: number) => void;
  /** 저장소가 바뀌면 올려서 화면이 다시 읽게 한다 */
  dataVersion: number;
  bumpData: () => void;
  /** 마지막 지점 불러오기 결과 */
  placesStatus: 'idle' | 'ok' | 'partial' | 'error' | 'no_location';
  setPlacesStatus: (s: UiState['placesStatus']) => void;
}

let seq = 0;

export const useUi = create<UiState>((set) => ({
  toast: null,
  showToast: (t) => set({ toast: { ...t, id: ++seq } }),
  hideToast: (id) => set((s) => (s.toast?.id === id ? { toast: null } : s)),
  dataVersion: 0,
  bumpData: () => set((s) => ({ dataVersion: s.dataVersion + 1 })),
  placesStatus: 'idle',
  setPlacesStatus: (placesStatus) => set({ placesStatus }),
}));
