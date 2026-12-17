import { latestOnly } from '@/lib/latestOnly';

describe('latestOnly', () => {
  it('늦게 끝난 옛 호출은 stale', async () => {
    let resolveA!: (v: string) => void;
    const fn = latestOnly((x: string) => (x === 'a' ? new Promise<string>((r) => (resolveA = r)) : Promise.resolve(x)));
    const a = fn('a');
    const b = await fn('b');
    resolveA('a');
    expect(b).toEqual({ stale: false, value: 'b' });
    expect(await a).toEqual({ stale: true, value: 'a' });
  });
});

describe('latestOnly 실패', () => {
  it('옛 호출의 실패는 던지지 않고 stale로 끝난다', async () => {
    let rejectA!: (e: Error) => void;
    const fn = latestOnly((x: string) =>
      x === 'a' ? new Promise<string>((_, j) => (rejectA = j)) : Promise.resolve(x),
    );
    const a = fn('a');
    await fn('b');
    rejectA(new Error('late'));
    await expect(a).resolves.toMatchObject({ stale: true });
  });

  it('최신 호출의 실패는 그대로 던진다', async () => {
    const fn = latestOnly(() => Promise.reject(new Error('down')));
    await expect(fn()).rejects.toThrow('down');
  });
});
