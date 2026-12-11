// design.md §3 디자인 값. 화면에서 색·글꼴·모서리는 여기서만 가져온다.
export const colors = {
  bg: '#111418',
  card: '#1E232A',
  line: '#2C333C',
  text: '#F2F4F6',
  sub: '#A3ABB5',
  dim: '#8A929C',
  lime: '#C8F25A',
  onLime: '#111418',
  danger: '#FF7A6B',
} as const;

export const fonts = {
  regular: 'NotoSansKR_400Regular',
  medium: 'NotoSansKR_500Medium',
  bold: 'NotoSansKR_700Bold',
  number: 'SpaceGrotesk_700Bold',
} as const;

export const radius = {
  card: 18,
  input: 14,
  checkbox: 6,
} as const;

export const touch = { min: 44 } as const;

// spec.md §10: 곡선 Easing.bezier(0.23, 1, 0.32, 1)
export const easeOut = [0.23, 1, 0.32, 1] as const;

export const duration = {
  press: 120,
  pin: 150,
  toastOut: 160,
  check: 200,
  listRemove: 200,
  rowIn: 240,
  toastIn: 260,
  flip: 440,
} as const;
