export type WriteLock = <T>(task: () => Promise<T>) => Promise<T>;

/**
 * Serialize repository writes without holding a database transaction across
 * unrelated awaits. The tail is reset on failure so one rejected write cannot
 * wedge every later save.
 */
export function createWriteLock(): WriteLock {
  let tail: Promise<void> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task, task);
    tail = run.then(
      () => undefined,
      () => undefined,
    );
    return run;
  };
}
