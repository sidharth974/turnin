/** Bounded FIFO with a concurrency cap. `run` rejects with `queue_full` when too many requests are waiting. */
export class RunQueue {
  private running = 0;
  private waiting: Array<() => void> = [];
  constructor(
    private concurrency: number,
    private maxQueue: number,
  ) {}

  get stats() {
    return { running: this.running, queued: this.waiting.length, concurrency: this.concurrency, max_queue: this.maxQueue };
  }

  async run<T>(job: () => Promise<T>): Promise<T> {
    if (this.running >= this.concurrency) {
      if (this.waiting.length >= this.maxQueue) throw new Error('queue_full');
      await new Promise<void>((resolve) => this.waiting.push(resolve));
    } else {
      this.running++;
    }
    try {
      return await job();
    } finally {
      const next = this.waiting.shift();
      if (next) next(); // slot is handed over directly, `running` unchanged
      else this.running--;
    }
  }
}
