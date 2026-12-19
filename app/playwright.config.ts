import { defineConfig, devices } from '@playwright/test';

// 앱 E2E: Expo 웹 빌드(dist-e2e)를 띄워 Chromium에서 사용자 흐름을 따라간다.
// 웹에 없는 네이티브 모듈(네이버 지도·광고·지오펜스·알림·사진)은 e2e/web-mocks 가짜로 바꿔 빌드한다(metro.config.js).
// 빌드: npm run e2e:build → 실행: npm run e2e  (자세한 내용은 e2e/README.md)
const PORT = 8790;

export default defineConfig({
  testDir: './e2e/specs',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: process.env.CI ? 2 : undefined,
  timeout: 30_000,
  expect: { timeout: 7_000 },
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'ko-KR',
    timezoneId: 'Asia/Seoul',
    // 애니메이션을 줄여 화면이 빨리 멈추게 한다(앱은 동작 줄이기를 따른다)
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'mobile-chromium',
      // expo-sqlite 웹(SharedArrayBuffer)이 도는 Chromium으로, 휴대폰 크기 화면에서 돌린다.
      use: { ...devices['Pixel 7'], locale: 'ko-KR', timezoneId: 'Asia/Seoul' },
    },
  ],
  webServer: {
    command: `node e2e/support/server.mjs dist-e2e ${PORT}`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
