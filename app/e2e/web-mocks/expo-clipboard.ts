// E2E 웹 빌드 전용 expo-clipboard 가짜. 복사한 값은 window.__ping.clipboard 로 본다.
import { e2e } from './state';

export async function setStringAsync(text: string) {
  e2e.clipboard = text;
  return true;
}
export async function getStringAsync() {
  return e2e.clipboard;
}
