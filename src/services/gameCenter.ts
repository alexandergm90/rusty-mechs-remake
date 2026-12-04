import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { useEffect } from 'react';
import { AppState } from 'react-native';

import type { BuildCode } from '@/game/buildCode';
import { eligibleBoards, type BoardId } from '@/game/rankings';

export type GameCenterStatus = 'signedOut' | 'ready' | 'pending' | 'delayed' | 'expired';
export type OpenResult = 'dashboard' | 'signIn' | 'requested' | 'unavailable';

export type LeaderboardRow = {
  rank: number;
  score: number;
  build: BuildCode;
  player: string;
  name: string;
};

export type EntriesResult =
  | { status: 'ok'; total: number; local?: LeaderboardRow; entries: LeaderboardRow[] }
  | { status: 'signedOut' | 'unavailable' | 'friendsDenied' };

declare class RustyGameCenter extends NativeModule<{ changed: () => void }> {
  connect(): Promise<void>;
  open(): Promise<OpenResult>;
  currentPlayer(): Promise<string>;
  record(score: number, build: BuildCode, deadlines: Record<string, number>, player: string): Promise<void>;
  status(): Promise<GameCenterStatus>;
  entries(board: BoardId, scope: 'global' | 'friends', start: number, length: number): Promise<EntriesResult>;
}

/** Null in Expo Go and anywhere the local module is not compiled in. */
export const gameCenter = requireOptionalNativeModule<RustyGameCenter>('RustyGameCenter');

/** Authenticate silently on launch and retry pending scores on foreground. */
export function useGameCenter() {
  useEffect(() => {
    if (!gameCenter) return;
    const connect = () => gameCenter?.connect().catch(() => {});
    connect();
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') connect();
    });
    return () => sub.remove();
  }, []);
}

/**
 * Queue a finished league run. Capture the player now, after the local save
 * is durable, so an offline result is never credited to whoever signs in next.
 */
export function recordLeagueRun(round: number, build: BuildCode, saved: Promise<void>) {
  const api = gameCenter;
  if (!api) return;
  const boards = eligibleBoards(Date.now());
  Promise.all([api.currentPlayer(), saved])
    .then(([player]) => (player ? api.record(round, build, boards, player) : undefined))
    .catch(() => {});
}
