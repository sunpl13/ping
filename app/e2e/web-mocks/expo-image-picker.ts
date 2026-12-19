// E2E 웹 빌드 전용 expo-image-picker 가짜. 결과는 window.__PING_E2E__.photo 로 정한다(기본: 고르지 않음).
import { e2e } from './state';

export type ImagePickerOptions = Record<string, unknown>;

// 1x1 라임색 PNG
const PIXEL =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mPomPHrPwAGIQKhgYHn9wAAAABJRU5ErkJggg==';

const perm = () => {
  const granted = e2e.config().photo !== 'denied';
  return { status: granted ? 'granted' : 'denied', granted, canAskAgain: true };
};
export async function requestCameraPermissionsAsync() {
  return perm();
}
export async function requestMediaLibraryPermissionsAsync() {
  return perm();
}
const launch = async () =>
  e2e.config().photo === 'ok' ? { canceled: false, assets: [{ uri: PIXEL }] } : { canceled: true, assets: [] };
export const launchCameraAsync = launch;
export const launchImageLibraryAsync = launch;
