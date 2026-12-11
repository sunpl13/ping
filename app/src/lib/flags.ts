// 시험판 확인용 화면(지오펜스 확인)을 보일지. 개발 빌드이거나 EXPO_PUBLIC_TRIAL=1 일 때만.
export const SHOW_TRIAL_TOOLS = __DEV__ || process.env.EXPO_PUBLIC_TRIAL === '1';
