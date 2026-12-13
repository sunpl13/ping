// 네이버 지도 커스텀 뷰 마커는 width/height를 꼭 넘겨야 한다.
// 넘기지 않으면 (특히 개발 빌드에서) 뷰가 화면 폭만큼 늘어나고 글자가 사라진다.
// 글자 폭을 잴 수 없으므로 13px 글꼴 기준으로 넉넉하게 어림한다.

export const PIN_HEIGHT = 30;
const FONT = 13;
const PADDING_X = 10;
const BORDER = 1;
const SLACK = 6;

const charWidth = (ch: string): number => {
  const code = ch.codePointAt(0) ?? 0;
  if (ch === ' ') return FONT * 0.3;
  // 한글·한자·전각 문자는 글꼴 크기만큼 차지한다.
  if (code >= 0x1100) return FONT;
  // 숫자·영문
  return FONT * 0.62;
};

export const pinWidth = (label: string, count: number): number => {
  const text = `${label} ${count}`;
  let w = 0;
  for (const ch of text) w += charWidth(ch);
  return Math.ceil(w + PADDING_X * 2 + BORDER * 2 + SLACK);
};
