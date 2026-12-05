import AsyncStorage from '@react-native-async-storage/async-storage';

import { decodeBuild, type BuildCode } from './buildCode';

/** The player's league progress, saved locally. Game Center only ever gets copies of the scores. */
export type LeagueRun = {
  week: number;
  /** The machine locked in when the run started. */
  build: BuildCode;
  /** Rounds won so far: the run's score. */
  cleared: number;
  over: boolean;
  /** Who ended the run. */
  lostTo?: string;
};

export type LeagueSave = {
  run: LeagueRun | null;
  /** Best rounds cleared in `week`. */
  best: { week: number; cleared: number };
  bestEver: number;
  runs: number;
  /** Rival challenges by rival build code: true once you've beaten that machine. Newest last. */
  challenges: Record<string, boolean>;
};

/** Oldest challenge results are dropped beyond this. */
export const MAX_CHALLENGES = 200;

const KEY = 'rusty.league.v1';
export const EMPTY_LEAGUE: LeagueSave = { run: null, best: { week: -1, cleared: 0 }, bestEver: 0, runs: 0, challenges: {} };

const int = (v: unknown, min: number) => (typeof v === 'number' && Number.isInteger(v) && v >= min ? v : null);

export const weekBest = (save: LeagueSave, week: number) => (save.best.week === week ? save.best.cleared : 0);

export async function loadLeague(): Promise<LeagueSave> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return EMPTY_LEAGUE;
    const s = JSON.parse(raw) as Partial<LeagueSave>;
    const r = s.run;
    const run: LeagueRun | null =
      r && int(r.week, 0) !== null && typeof r.build === 'string' && decodeBuild(r.build) && int(r.cleared, 0) !== null
        ? { week: r.week, build: r.build, cleared: r.cleared, over: !!r.over, ...(typeof r.lostTo === 'string' ? { lostTo: r.lostTo } : {}) }
        : null;
    const bestWeek = int(s.best?.week, -1);
    const bestCleared = int(s.best?.cleared, 0);
    return {
      run,
      best: bestWeek !== null && bestCleared !== null ? { week: bestWeek, cleared: bestCleared } : EMPTY_LEAGUE.best,
      bestEver: int(s.bestEver, 0) ?? 0,
      runs: int(s.runs, 0) ?? 0,
      challenges: Object.fromEntries(
        Object.entries(s.challenges && typeof s.challenges === 'object' ? s.challenges : {})
          .filter(([code, won]) => /^[0-9a-f]{16}$/.test(code) && typeof won === 'boolean'),
      ),
    };
  } catch {
    return EMPTY_LEAGUE;
  }
}

export async function saveLeague(save: LeagueSave): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(save));
}
