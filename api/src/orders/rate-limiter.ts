/**
 * Simple in-memory fixed-window rate limiter for the customer status lookup endpoint.
 *
 * Known limits (intentional for this small take-home):
 * - State lives in process memory, so it resets on server restart.
 * - Not shared across multiple server instances (production would use Redis or an API gateway).
 * - Uses req.ip directly, which can be spoofed or collapsed behind a proxy unless trust proxy is configured.
 * - No automatic eviction of stale keys over very long uptimes (minimal prune on check).
 */
export class InMemoryRateLimiter {
  private readonly hits = new Map<string, { count: number; resetAt: number }>();

  constructor(
    private readonly maxRequests: number,
    private readonly windowMs: number,
  ) {}

  allow(key: string, now: number = Date.now()): boolean {
    const existing = this.hits.get(key);

    if (!existing || now >= existing.resetAt) {
      if (this.hits.size > 10_000) {
        for (const [k, v] of this.hits.entries()) {
          if (now >= v.resetAt) {
            this.hits.delete(k);
          }
        }
      }
      this.hits.set(key, { count: 1, resetAt: now + this.windowMs });
      return true;
    }

    if (existing.count >= this.maxRequests) {
      return false;
    }

    existing.count += 1;
    return true;
  }

  reset(): void {
    this.hits.clear();
  }
}
