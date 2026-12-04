/**
 * mulberry32: a tiny seeded PRNG built only from 32-bit integer operations,
 * so it produces identical sequences on every JS engine (Hermes, V8, JSC).
 */
export type Rng = {
  /** Integer in [0, n). */
  int(n: number): number;
};

export function createRng(seed: number): Rng {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  return {
    // Modulo bias is irrelevant for game rolls of n <= 1000.
    int: (n) => next() % n,
  };
}
