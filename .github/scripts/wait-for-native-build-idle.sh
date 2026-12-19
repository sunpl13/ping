#!/usr/bin/env bash
# 이 맥에서 다른 EAS 로컬 빌드가 끝날 때까지 기다린다.
#
# 왜: 이 맥에는 러너가 둘이다(OVRL/overall-fe, sunpl13/ping). 각 러너는 작업을 하나씩만 돌리지만
# 둘이 동시에 네이티브 빌드를 하면 메모리 16GB 맥이 스왑으로 버틴다. 빌드를 시작하기 전에
# 다른 EAS 로컬 빌드(eas-cli-local-build-plugin 프로세스)가 없을 때까지 기다려 한 번에 하나만 돌게 한다.
#
# 한계: 기다린 뒤 시작하는 순간 다른 저장소 빌드가 같이 시작할 수는 있다(드문 경합).
#       overall-fe 쪽 워크플로에도 같은 단계를 넣어야 양쪽 모두 막힌다.
#
# 사용법: wait-for-native-build-idle.sh [최대 대기 분, 기본 60]
set -euo pipefail

MAX_MIN="${1:-60}"
INTERVAL=30
deadline=$(( $(date +%s) + MAX_MIN * 60 ))
waited=0

while pgrep -f "eas-cli-local-build-plugin" >/dev/null 2>&1; do
  if [ "$(date +%s)" -ge "$deadline" ]; then
    echo "::error::다른 EAS 로컬 빌드가 ${MAX_MIN}분 넘게 끝나지 않았습니다. 그 빌드를 확인한 뒤 이 작업을 다시 실행하세요."
    pgrep -fl "eas-cli-local-build-plugin" || true
    exit 1
  fi
  if [ "$waited" -eq 0 ]; then
    echo "::notice::다른 EAS 로컬 빌드가 실행 중이라 끝날 때까지 기다립니다(최대 ${MAX_MIN}분)."
  fi
  sleep "$INTERVAL"
  waited=$(( waited + INTERVAL ))
done

if [ "$waited" -gt 0 ]; then
  echo "다른 빌드가 끝나 ${waited}초 기다린 뒤 시작합니다."
else
  echo "실행 중인 다른 EAS 로컬 빌드 없음"
fi
