/**
 * 최소 분석(docs/home-widget/judgment.md "MVP"). 외부 분석 SDK는 아직 정하지 않았으므로
 * 이벤트를 받는 쪽(sink)을 인터페이스로 두고, 지금은 휴대폰 안 SQLite에만 남긴다.
 * 나중에 외부 SDK를 붙일 때는 AnalyticsSink 하나를 더 만들어 addSink로 넣는다.
 *
 * 개인정보를 넣지 않는다: 이벤트는 이름·출처·시각만 가진다. 품목명·브랜드명·위치·좌표·기기 식별자를
 * 실을 자리가 타입에 없다. 새 이벤트를 더할 때도 이 원칙을 지킨다.
 */

export type RegisterSource = 'quick_action' | 'app';
export type ArrivalSource = 'notification' | 'app';

export type AnalyticsEvent =
  /** 등록 화면에서 저장을 마쳤다. quick_action = 앱 아이콘 빠른 실행으로 연 등록 화면 */
  | { name: 'register_completed'; source: RegisterSource }
  /** 도착 알림을 실제로 띄웠다 */
  | { name: 'notification_received' }
  /** 도착 화면을 열었다. notification = 알림 본문을 눌러서, app = 앱 안(토스트·알림 탭)에서 */
  | { name: 'arrival_opened'; source: ArrivalSource };

export type AnalyticsEventName = AnalyticsEvent['name'];

export interface AnalyticsSink {
  track(event: AnalyticsEvent, at: number): void;
}

export function eventSource(event: AnalyticsEvent): string | null {
  return 'source' in event ? event.source : null;
}

/** 휴대폰 안 SQLite에 남기는 sink. 저장소는 처음 쓸 때 가져온다(백그라운드 작업에서도 쓰므로). */
export function localSink(
  repo: () => { logEvent(name: string, source: string | null, at: number): void },
): AnalyticsSink {
  return { track: (event, at) => repo().logEvent(event.name, eventSource(event), at) };
}

export function createAnalytics(initial: AnalyticsSink[] = []) {
  const sinks = [...initial];
  return {
    /** 이벤트를 남긴다. 분석이 실패해도 앱 동작은 막지 않는다. */
    track(event: AnalyticsEvent, at: number = Date.now()) {
      for (const s of sinks) {
        try {
          s.track(event, at);
        } catch {
          // 분석 실패는 무시한다
        }
      }
    },
    addSink(sink: AnalyticsSink) {
      sinks.push(sink);
    },
  };
}
