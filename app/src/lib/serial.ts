/**
 * 넘긴 작업을 들어온 순서대로 하나씩 실행한다. 앞 작업이 실패해도 다음 작업은 돈다.
 * 지오펜스 이벤트가 한꺼번에 여러 개 와도 앞 알림의 기록이 끝난 뒤 다음 이벤트를 검사하게 할 때 쓴다.
 */
export function createSerialQueue() {
  let chain: Promise<unknown> = Promise.resolve();
  return function enqueue<T>(task: () => Promise<T>): Promise<T> {
    const next = chain.then(task, task);
    chain = next.catch(() => {});
    return next;
  };
}
