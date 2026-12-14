/**
 * 실제 광고 단위 ID를 쓸지 정한다. 개발 빌드·시험판(EXPO_PUBLIC_TRIAL=1)이거나 ID가 비어 있으면 테스트 광고.
 * 시험판에 실제 광고가 나가면 우리가 보고 누른 것이 무효 트래픽이 되어 AdMob 계정이 정지될 수 있다.
 */
export function chooseAdUnit(real: string | undefined, testId: string, testOnly: boolean): string {
  return (!testOnly && real) || testId;
}
