// 받침에 따라 이/가. 한글이 아니면 받침 없음으로 본다(숫자·영문은 드묾).
export function iGa(word: string): string {
  const last = word.trim().slice(-1);
  const code = last.charCodeAt(0) - 0xac00;
  if (code < 0 || code > 11171) return `${word}가`;
  return code % 28 === 0 ? `${word}가` : `${word}이`;
}
