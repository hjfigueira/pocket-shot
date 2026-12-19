/**
 * Fixed-window counter per key (usually a client IP). Old windows are swept, and the number of keys is
 * capped, so a flood of distinct keys cannot grow memory without bound.
 */
export class RateLimiter {
  private hits = new Map<string, { n: number; start: number }>();
  private sweeper: NodeJS.Timeout;

  constructor(
    private limit: number,
    private windowMs: number,
    private maxKeys = 50_000,
    private now: () => number = Date.now,
  ) {
    this.sweeper = setInterval(() => this.sweep(), windowMs);
    this.sweeper.unref();
  }

  /** Counts one hit; false once the key went over the limit in this window. */
  hit(key: string): boolean {
    const now = this.now();
    let e = this.hits.get(key);
    if (!e || now - e.start >= this.windowMs) {
      if (!e && this.hits.size >= this.maxKeys) this.sweep();
      if (!e && this.hits.size >= this.maxKeys) return false; // still full: refuse rather than grow
      e = { n: 0, start: now };
      this.hits.set(key, e);
    }
    return ++e.n <= this.limit;
  }

  /** True if the key is over the limit, without counting a hit. */
  blocked(key: string): boolean {
    const e = this.hits.get(key);
    return !!e && this.now() - e.start < this.windowMs && e.n >= this.limit;
  }

  private sweep() {
    const now = this.now();
    for (const [k, e] of this.hits) if (now - e.start >= this.windowMs) this.hits.delete(k);
  }

  stop() {
    clearInterval(this.sweeper);
  }
}
