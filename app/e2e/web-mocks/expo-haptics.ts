// E2E 웹 빌드 전용 expo-haptics 가짜(진동 없음).
export enum ImpactFeedbackStyle {
  Light = 'light',
  Medium = 'medium',
  Heavy = 'heavy',
}
export enum NotificationFeedbackType {
  Success = 'success',
  Warning = 'warning',
  Error = 'error',
}
export async function impactAsync() {}
export async function notificationAsync() {}
export async function selectionAsync() {}
