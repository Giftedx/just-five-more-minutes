/** Long jobs, done a bit at a time. Between two bits the page may draw, and listen. */

/** A timer would keep a tab that nobody is looking at waiting for a whole second. */
export const breather = (): Promise<void> => new Promise((go) => {
  const { port1, port2 } = new MessageChannel();
  port1.onmessage = () => {
    port1.close();
    go();
  };
  port2.postMessage(0);
});

export async function inTurns<T>(job: Generator<void, T>): Promise<T> {
  for (;;) {
    const bit = job.next();
    if (bit.done) return bit.value;
    await breather();
  }
}
