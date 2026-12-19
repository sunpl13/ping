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

## CI·릴리스

PR 마다 GitHub Actions 가 타입·린트·jest·E2E 를 돌린다. 스토어 빌드는 `main` 커밋에 `app-v<버전>` 태그를 달면
맥 셀프호스티드 러너가 로컬로 빌드해 TestFlight·Play 내부 테스트에 올린다(EAS 클라우드 빌드를 쓰지 않음).
절차와 처음 준비는 [`../.github/RELEASE.md`](../.github/RELEASE.md).
