/**
 * 마지막으로 시작한 호출만 살린다. 나중 호출이 시작되면 먼저 호출의 결과는 stale: true로 끝난다.
 * 검색어를 빠르게 바꿀 때 늦게 온 옛 결과가 새 결과를 덮지 않게 할 때 쓴다.
 * 옛 호출이 실패하면 던지지 않고 stale로 끝낸다(지금 검색의 실패로 보이면 안 되므로).
 */
export function latestOnly<A extends unknown[], R>(
  fn: (...a: A) => Promise<R>,
): (...a: A) => Promise<{ stale: true; value?: R } | { stale: false; value: R }> {
  let latest = 0;
  return async (...a) => {
    const id = ++latest;
    try {
      const value = await fn(...a);
      return id === latest ? { stale: false, value } : { stale: true, value };
    } catch (e) {
      if (id !== latest) return { stale: true };
      throw e;
    }
  };
}
