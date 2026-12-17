# Ping 스토어 이미지

[전체 모아보기](contact-sheet.png)에서 iPhone, Google Play 휴대전화, 그래픽 이미지, 아이콘을 한 장으로 볼 수 있습니다.

각 스토어에서 1번과 2번을 순서대로 올리면 두 이미지 사이로 배경과 라임색 선이 이어집니다.

| 순서 | 화면 | App Store · 1320×2868 | Google Play · 1080×1920 |
| --- | --- | --- | --- |
| 1 | 매장 알림을 누른 뒤 나오는 체크리스트 | [01-nearby-alert.png](ios/01-nearby-alert.png) | [01-nearby-alert.png](android/01-nearby-alert.png) |
| 2 | 매장별 장보기 메모 | [02-shopping-list.png](ios/02-shopping-list.png) | [02-shopping-list.png](android/02-shopping-list.png) |
| 3 | 지도와 가까운 지점 | [03-nearby-stores.png](ios/03-nearby-stores.png) | [03-nearby-stores.png](android/03-nearby-stores.png) |
| 4 | 알림 반경과 시간대 | [04-alert-hours.png](ios/04-alert-hours.png) | [04-alert-hours.png](android/04-alert-hours.png) |
| 5 | 첫 실행의 위치 안내 | [05-privacy.png](ios/05-privacy.png) | [05-privacy.png](android/05-privacy.png) |

- [Google Play 그래픽 이미지 · 1024×500](android/feature-graphic.png)
- [Google Play 앱 아이콘 · 512×512](android/app-icon.png)

## App Store 제품 페이지 헤더 및 검색 결과

장보기 메모가 흐려졌다가 매장 근처 알림과 함께 다시 선명해집니다. 영상은 각각 10초, 30 fps이며 오디오 트랙 없이 반복 재생됩니다. 정지 이미지는 알림과 메모가 함께 보이는 장면입니다.

| 게재 위치 | 크기 | 영상 | 정지 이미지 |
| --- | --- | --- | --- |
| 제품 페이지 헤더 | 3840×1646 | [MP4 · 2.46 MB](ios/creative-header.mp4) | [PNG](ios/creative-header.png) |
| 검색 결과 | 3840×2560 | [MP4 · 3.71 MB](ios/creative-search.mp4) | [PNG](ios/creative-search.png) |
| 공용 이미지 | 5244×2950 | — | [PNG](ios/creative-universal.png) |

[안전 영역 모아보기 · 1600×1040](ios/creative-safe-area-preview.png)에서 정지 이미지 3종과 헤더의 주요 장면 6개를 확인할 수 있습니다.

## 다시 만들기

Node.js 22 이상과 npm이 필요합니다. 저장소 루트에서 실행하세요.

```sh
npm --prefix store/source ci
cd store/source
npx playwright install chromium
npm run render
```

이미 설치한 Chrome을 쓰려면 `CHROME_PATH`에 Chrome 실행 파일 경로를 지정하고 렌더링을 실행하세요. 위 명령의 PNG 출력 위치는 현재 디렉터리와 관계없이 `store/` 아래입니다. 아이콘과 지도 핀은 `app/assets/images/`에서 읽습니다.

`store/source`에서 `npm run render:video`를 실행하면 영상 2개와 정지 이미지, 안전 영역 모아보기를 다시 만듭니다. libx264가 포함된 FFmpeg가 필요합니다. 실행 파일이 PATH에 없으면 `FFMPEG_PATH`로 지정하세요. 정지 이미지와 모아보기만 다시 만들려면 `npm run render:video -- --stills`를 실행하세요.

- [screens.mjs](source/screens.mjs)에서 문구, 예시 품목과 앱 화면을 편집합니다.
- [layout.css](source/layout.css)에서 두 플랫폼의 배치와 스타일을 편집합니다.
- [maps.js](source/maps.js)에서 예시 지도를 편집합니다.
- [render.mjs](source/render.mjs)에서 PNG와 모아보기를 출력하고 크기를 검사합니다.
- [story.js](source/story.js)에서 영상의 동작과 타이밍을 편집합니다.
- [render-video.mjs](source/render-video.mjs)에서 장면을 프레임 단위로 렌더링하고 MP4로 인코딩합니다.

## 화면 제작 기준

[앱 코드](../app/src/app/)와 [디자인 문서](../docs/ping-mvp/design.md)에 있는 화면을 HTML로 재현했습니다. 지도 지형, 지점명, 주소는 가상입니다. 첫 장은 알림을 누른 뒤의 도착 화면이고, 마지막 장은 첫 실행의 위치 권한 안내입니다. 출시 빌드에서의 화면 일치 여부와 스토어 심사 통과 여부는 확인 전입니다.

[App Store 스크린샷 규격](https://developer.apple.com/help/app-store-connect/reference/app-information/screenshot-specifications) · [App Store 심사 지침](https://developer.apple.com/app-store/review/guidelines/) · [Google Play 그래픽 에셋 규격](https://support.google.com/googleplay/android-developer/answer/9866151)
