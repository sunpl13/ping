import { createSerialQueue } from '@/lib/serial';

const tick = () => new Promise((r) => setTimeout(r, 0));

describe('createSerialQueue', () => {
  it('runs tasks one at a time in order', async () => {
    const enqueue = createSerialQueue();
    const log: string[] = [];
    let running = 0;
    let maxRunning = 0;
    const task = (name: string) => async () => {
      running += 1;
      maxRunning = Math.max(maxRunning, running);
      log.push(`start ${name}`);
      await tick();
      log.push(`end ${name}`);
      running -= 1;
      return name;
    };
    const results = await Promise.all([enqueue(task('a')), enqueue(task('b')), enqueue(task('c'))]);
    expect(results).toEqual(['a', 'b', 'c']);
    expect(maxRunning).toBe(1);
    expect(log).toEqual(['start a', 'end a', 'start b', 'end b', 'start c', 'end c']);
  });

  it('keeps going after a failed task', async () => {
    const enqueue = createSerialQueue();
    const failed = enqueue(async () => {
      throw new Error('boom');
    });
    const ok = enqueue(async () => 'ok');
    await expect(failed).rejects.toThrow('boom');
    await expect(ok).resolves.toBe('ok');
  });

  it('lets a later event see what an earlier one recorded (duplicate geofence enters)', async () => {
    const enqueue = createSerialQueue();
    let lastAlertAt: number | undefined;
    let shown = 0;
    const onEnter = () =>
      enqueue(async () => {
        if (lastAlertAt != null) return;
        await tick(); // 알림을 띄우는 동안
        shown += 1;
        lastAlertAt = Date.now();
      });
    await Promise.all([onEnter(), onEnter(), onEnter()]);
    expect(shown).toBe(1);
  });
});
