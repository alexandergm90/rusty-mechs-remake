/**
 * Game Center leaderboard IDs. They must match App Store Connect exactly
 * (see docs/GAME_CENTER.md). Both boards are Best Score, High to Low, Integer:
 * the score is the number of league rounds the machine cleared in one run.
 */
export const BOARDS = {
  /** Classic, all time. */
  bestRound: 'com.rustymechs.game.bestround',
  /** Recurring: first start Monday 00:00 UTC, duration and restart 7 days. */
  weeklyLeague: 'com.rustymechs.game.weekly',
} as const;

export type BoardId = (typeof BOARDS)[keyof typeof BOARDS];

const DAY = 86_400_000;

/** Start of the next UTC day, in milliseconds. */
export const nextMidnight = (now: number) => (Math.floor(now / DAY) + 1) * DAY;

/** Next Monday 00:00 UTC strictly after `now`, in milliseconds. */
export function nextMonday(now: number): number {
  const tomorrow = nextMidnight(now);
  const weekday = new Date(tomorrow).getUTCDay(); // 0 = Sunday
  return tomorrow + ((8 - weekday) % 7) * DAY;
}

/**
 * Boards a finished league run counts for, mapped to exclusive deadlines in
 * Unix seconds. Zero means the score never expires. The native module only
 * posts a recurring score if Apple's current occurrence ends at this deadline.
 */
export function eligibleBoards(finished: number): Record<BoardId, number> {
  return {
    [BOARDS.bestRound]: 0,
    [BOARDS.weeklyLeague]: nextMonday(finished) / 1000,
  };
}
