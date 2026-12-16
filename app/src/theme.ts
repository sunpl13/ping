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

// Android는 lineHeight를 주지 않은 Text·TextInput의 줄 높이에 글꼴의 yMax/yMin을 더한다
// (includeFontPadding 기본값 true). Noto Sans KR은 yMax 1808, yMin -1048(em 1000)이라
// 줄 높이가 글자 크기의 2.86배가 되어 칩·입력창 칸에 들어가지 못하고 글자가 아래위로 밀린다.
// iOS에는 없는 속성이라 iOS 모양은 그대로다.
export const noFontPadding = { includeFontPadding: false } as const;

/** 입력창(TextInput) 글자. 모든 입력창이 이것을 쓴다. */
export const inputText = { color: colors.text, fontFamily: fonts.regular, fontSize: 16, ...noFontPadding } as const;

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
  segment: 200,
  listRemove: 200,
  rowIn: 240,
  toastIn: 260,
  flip: 440,
} as const;
