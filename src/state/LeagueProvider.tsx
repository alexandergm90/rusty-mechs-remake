import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import { encodeBuild, type Build } from '@/game/buildCode';
import { weekOf, weekStart } from '@/game/league';
import { EMPTY_LEAGUE, MAX_CHALLENGES, loadLeague, saveLeague, weekBest, type LeagueSave } from '@/game/leagueSave';
import { recordLeagueRun } from '@/services/gameCenter';

type LeagueContext = {
  league: LeagueSave;
  ready: boolean;
  /** Lock in a machine and start a fresh run in the current week. */
  startRun: (build: Build) => void;
  /**
   * Record a finished round. Ignored unless it is the active run's next round,
   * so replays and repeated calls never count twice.
   */
  recordRound: (round: number, won: boolean, opponentName: string) => void;
  abandonRun: () => void;
  /** Remember a rival challenge. A win sticks: losing a later rematch doesn't undo it. */
  recordChallenge: (code: string, won: boolean) => void;
};

const Context = createContext<LeagueContext | null>(null);

export function LeagueProvider({ children }: { children: ReactNode }) {
  const [league, setLeague] = useState(EMPTY_LEAGUE);
  const [ready, setReady] = useState(false);
  // Mirrors the latest state so actions can save and submit synchronously.
  const current = useRef(EMPTY_LEAGUE);

  useEffect(() => {
    let cancelled = false;
    loadLeague().then((s) => {
      if (cancelled) return;
      current.current = s;
      setLeague(s);
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const commit = useCallback((next: LeagueSave) => {
    current.current = next;
    setLeague(next);
    return saveLeague(next).catch(() => {});
  }, []);

  const startRun = useCallback((build: Build) => {
    const s = current.current;
    commit({ ...s, run: { week: weekOf(Date.now()), build: encodeBuild(build), cleared: 0, over: false }, runs: s.runs + 1 });
  }, [commit]);

  const recordRound = useCallback((round: number, won: boolean, opponentName: string) => {
    const s = current.current;
    const run = s.run;
    if (!run || run.over || round !== run.cleared + 1) return;
    if (!won) {
      commit({ ...s, run: { ...run, over: true, lostTo: opponentName } });
      return;
    }
    const cleared = run.cleared + 1;
    const improvesWeek = cleared > weekBest(s, run.week);
    const improvesEver = cleared > s.bestEver;
    const saved = commit({
      ...s,
      run: { ...run, cleared },
      best: improvesWeek ? { week: run.week, cleared } : s.best,
      bestEver: Math.max(s.bestEver, cleared),
    });
    // Write first, then queue Game Center. Scores count for the run's own week.
    if (improvesWeek || improvesEver) recordLeagueRun(cleared, run.build, saved, weekStart(run.week));
  }, [commit]);

  const abandonRun = useCallback(() => {
    commit({ ...current.current, run: null });
  }, [commit]);

  const recordChallenge = useCallback((code: string, won: boolean) => {
    const s = current.current;
    const beaten = s.challenges[code] === true || won;
    if (s.challenges[code] === beaten) return;
    const { [code]: _old, ...rest } = s.challenges;
    // Object keys keep insertion order, so the oldest entries come first.
    const entries = Object.entries(rest).slice(-(MAX_CHALLENGES - 1));
    commit({ ...s, challenges: { ...Object.fromEntries(entries), [code]: beaten } });
  }, [commit]);

  const value = useMemo(
    () => ({ league, ready, startRun, recordRound, abandonRun, recordChallenge }),
    [league, ready, startRun, recordRound, abandonRun, recordChallenge],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useLeague(): LeagueContext {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('useLeague must be used inside LeagueProvider');
  return ctx;
}
