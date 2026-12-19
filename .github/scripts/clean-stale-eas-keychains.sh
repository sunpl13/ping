#!/usr/bin/env bash
# 중단된 EAS 로컬 빌드가 남긴 임시 키체인(eas-build-*.keychain)을 사용자 키체인 검색 목록에서 빼고 지운다.
#
# 왜: EAS 로컬 빌드는 빌드마다 임시 키체인을 만들어 검색 목록에 넣고 끝나면 치운다. 빌드가 중간에 죽으면
# 그 키체인이 목록에 남는다. CocoaPods 의 [CP] Embed Pods Frameworks 는 codesign 을 --keychain 없이
# 부르므로 검색 목록에서 같은 배포 인증서를 찾다가 잠긴 옛 키체인을 집고 errSecInternalComponent 로
# 실패한다(2026-11-29~30 CI iOS 빌드 연속 실패의 원인).
#
# 다른 EAS 로컬 빌드가 돌고 있으면 그 빌드의 키체인일 수 있으니 아무것도 하지 않는다.
# 이 스크립트는 iOS 빌드 단계 **전에** 돌므로, 이 시점에 도는 빌드는 모두 다른 작업의 것이다.
set -euo pipefail

if pgrep -f "eas-cli-local-build-plugin" >/dev/null 2>&1; then
  echo "::warning::다른 EAS 로컬 빌드가 실행 중이라 임시 키체인 정리를 건너뜁니다."
  exit 0
fi

keep=()
stale=()
while IFS= read -r line; do
  kc="$(echo "$line" | sed -E 's/^[[:space:]]*"(.*)"[[:space:]]*$/\1/')"
  [ -z "$kc" ] && continue
  case "$(basename "$kc")" in
    eas-build-*.keychain|eas-build-*.keychain-db) stale+=("$kc") ;;
    *) keep+=("$kc") ;;
  esac
done < <(security list-keychains -d user)

if [ "${#stale[@]}" -eq 0 ]; then
  echo "남은 EAS 임시 키체인 없음"
  exit 0
fi

# macOS 기본 bash 3.2 는 set -u 에서 빈 배열 전개를 오류로 본다 — 로그인 키체인을 기본값으로 둔다
[ "${#keep[@]}" -eq 0 ] && keep=("$HOME/Library/Keychains/login.keychain-db")

echo "남은 EAS 임시 키체인 ${#stale[@]}개를 정리합니다:"
printf '  %s\n' "${stale[@]}"
security list-keychains -d user -s "${keep[@]}"
for kc in "${stale[@]}"; do
  security delete-keychain "$kc" 2>/dev/null || rm -f "$kc"
done
echo "정리 후 검색 목록:"
security list-keychains -d user
