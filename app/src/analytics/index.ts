import { getRepo } from '@/db';

import { createAnalytics, localSink } from './core';

export type { AnalyticsEvent, AnalyticsSink, ArrivalSource, RegisterSource } from './core';

// 지금은 휴대폰 안 SQLite에만 남긴다. "내 데이터 모두 지우기"(repo.wipeUserData)가 이 기록도 지운다.
const analytics = createAnalytics([localSink(getRepo)]);

export const track = analytics.track;
export const addAnalyticsSink = analytics.addSink;
