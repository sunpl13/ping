# 앱 CI와 릴리스

| 워크플로 | 언제 | 어디서 | 하는 일 |
| --- | --- | --- | --- |
| `workflows/app-ci.yml` | `app/` 를 바꾼 PR, `main` push, 수동, 릴리스 직전 | GitHub 호스티드(ubuntu) | 타입 검사·린트·jest·Playwright E2E |
| `workflows/app-release.yml` | `app-v*` 태그 push, 수동(태그 ref) | 맥 셀프호스티드 러너 | 검사 → `eas build --local`(production) → `eas submit` |

EAS 클라우드 빌드는 쓰지 않는다(플랜 한도 30회). 빌드는 맥에서 하고, EAS 에서는 환경변수·서명 자격증명·빌드 번호만 받아 온다.
방식은 OVRL/overall-fe 의 `eas-store-submit.yml` 과 같다.

## 릴리스하는 법

1. `app/app.config.ts` 의 `version` 을 올린 PR 을 `main` 에 머지한다(예: `1.0.1`).
2. 그 `main` 커밋에 annotated 태그를 달고 민다.
   ```bash
   git switch main && git pull
   git tag -a app-v1.0.1 -m "Ping 1.0.1"
   git push origin app-v1.0.1
   ```
3. Actions 의 **App Release** 가 돈다.
   - `릴리스 태그 확인`: 태그 형식, 태그 버전 = `app.config.ts` version, 태그 커밋이 `main` 에 있는지. 하나라도 틀리면 멈춘다.
   - `검사`: `app-ci.yml` 전체. 실패하면 빌드하지 않는다.
   - `iOS 빌드 → TestFlight`, `Android 빌드 → Google Play 내부 테스트`(초안): 맥 러너 하나라 차례로 돈다.
4. 업로드 뒤 App Store Connect(TestFlight)와 Play Console(내부 테스트 초안)에서 확인하고 출시한다.

- 한 플랫폼만 다시 하려면 Actions → App Release → Run workflow 에서 **ref 를 태그로** 고르고 플랫폼을 고른다. 브랜치로 고르면 가드가 막는다.
- 태그는 옮기거나 지우지 않는다. 잘못 달았으면 버전을 올려 새 태그를 단다.
- 빌드 번호는 EAS 원격 값이 자동으로 올린다(`eas.json` `appVersionSource: remote`, `autoIncrement`).
- 만든 IPA·AAB 는 러너의 `_work/ping/ping-builds/<태그>/` 에 남는다. 제출만 실패했을 때 손으로 올릴 수 있다.

## 처음 한 번 준비

### 1. 맥 셀프호스티드 러너 등록

지금 맥의 `~/actions-runner` 는 `OVRL/overall-fe` 전용이라 이 저장소 작업을 받지 않는다. 같은 맥에 **두 번째 러너**를 따로 둔다.

1. GitHub → sunpl13/ping → Settings → Actions → Runners → **New self-hosted runner** → macOS / ARM64.
2. 화면의 명령을 따르되 폴더만 `~/actions-runner-ping` 으로 한다. 설정할 때 이름은 `ping-mac` 처럼 구분되게 준다.
   ```bash
   mkdir ~/actions-runner-ping && cd ~/actions-runner-ping
   # (화면의 curl·tar 명령)
   ./config.sh --url https://github.com/sunpl13/ping --token <화면의 토큰> --name ping-mac
   ./svc.sh install && ./svc.sh start   # 로그인할 때 자동으로 켜지게
   ```
3. 러너 라벨에 `self-hosted`, `macOS` 가 있으면 된다(기본값).

빌드 도구는 overall 빌드에 쓰는 것을 그대로 쓴다: JDK 17(`/opt/homebrew/opt/openjdk@17`), Android SDK(`/opt/homebrew/share/android-commandlinetools`), Xcode, CocoaPods, fastlane. 없으면 `actions/mac-build-env` 가 무엇이 없는지 알려 주고 멈춘다.

> 이 맥은 메모리 16GB 라 네이티브 빌드를 한 번에 하나만 돌린다. Ping 빌드는 시작 전에 다른 EAS 로컬 빌드
> (`eas-cli-local-build-plugin`, overall-fe 포함)가 끝날 때까지 최대 60분 기다린다(`scripts/wait-for-native-build-idle.sh`).
> 양쪽을 모두 막으려면 overall-fe 의 빌드 워크플로에도 같은 단계를 넣어야 한다.
> Android 빌드는 Gradle 데몬을 띄우지 않는다(`GRADLE_OPTS=-Dorg.gradle.daemon=false`) — 빌드 뒤 메모리를 잡고 남지 않게.
> 빌드하지 않을 때 Docker Desktop 은 꺼 두는 편이 낫다(VM 에 8GB 가 배정돼 있다).

### 2. 저장소 시크릿

| 이름 | 값 |
| --- | --- |
| `EXPO_TOKEN` | expo.dev → (`overall` 계정) Account settings → Access tokens 에서 만든 토큰 |

```bash
gh secret set EXPO_TOKEN -R sunpl13/ping   # 붙여 넣으라는 프롬프트에 토큰 입력
```

앱 환경변수(네이버 지도, Supabase, AdMob, 문의 메일)는 GitHub 시크릿이 아니라 EAS `production` 환경에서 받는다.

### 3. 제출 자격증명(EAS)

- iOS: `eas submit` 이 App Store Connect API 키를 쓴다. 2026-12-17 에 이 맥에서 `eas submit -p ios` 로 올린 적이 있다(handoff.md §3-3).
- Android: EAS 에 **Google 서비스 계정 키**가 있어야 한다(`eas credentials -p android` → Google Service Account). 없으면 Android 제출 단계만 실패하고 AAB 는 남는다.

### 4. 공개 저장소 주의

이 저장소는 공개다. 맥 러너는 태그 push 와 수동 실행(쓰기 권한이 있는 사람만 가능)에만 쓰고 PR 에서는 쓰지 않는다.
다만 포크 PR 이 워크플로 파일을 고쳐 맥 러너를 부르는 것을 막으려면 Settings → Actions → General →
"Approval for running fork pull request workflows from contributors" 를 **Require approval for all external contributors** 로 둔다.

## 알려진 위험

- 회사 네트워크에서는 TLS 검사 때문에 로컬 Gradle 릴리스 빌드가 PKIX 오류로 실패한 적이 있다(handoff.md §2). Android 빌드가 그 오류로 죽으면 회사 인증서를 JDK 17 신뢰 저장소에 넣거나 다른 네트워크에서 돌린다.
- iOS `pod install` 이 스펙을 못 찾으면 낡은 스펙 목록 때문이다. 워크플로가 빌드 전에 `pod repo update` 를 돌린다.
