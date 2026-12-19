# Ping 앱

Expo SDK 58 (RN 0.88.2). 계획: `../docs/superpowers/plans/2026-12-11-ping-trial-build.md`

## 처음 설정

```bash
cp .env.example .env.local   # 값 채우기 (커밋하지 않음)
npm install
eas build --profile development --platform ios   # 또는 android. 네이버 지도·지오펜스 때문에 Expo Go 불가
npx expo start --dev-client
```

## 확인 명령

```bash
npm run typecheck
npm run lint
npm test
```

## E2E (Playwright)

웹 빌드로 화면 흐름을 확인한다. 자세한 내용은 `e2e/README.md`.

```bash
npx playwright install chromium   # 처음 한 번
npm run e2e:build && npm run e2e
```
