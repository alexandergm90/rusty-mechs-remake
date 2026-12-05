import { requireOptionalNativeModule, type NativeModule } from 'expo';
import { useEffect } from 'react';
import { Alert, AppState } from 'react-native';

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
 * Queue a league score (rounds cleared). Capture the player now, after the
 * local save is durable, so an offline result is never credited to whoever
 * signs in next. `weekOf` is any time inside the run's league week, so a fight
 * that ends after the Monday reset never lands on the new week's board.
 */
export function recordLeagueRun(round: number, build: BuildCode, saved: Promise<void>, weekOf: number = Date.now()) {
  const api = gameCenter;
  if (!api) return;
  const boards = eligibleBoards(weekOf);
  Promise.all([api.currentPlayer(), saved])
    .then(([player]) => (player ? api.record(round, build, boards, player) : undefined))
    .catch(() => {});
}

/** Open the Game Center leaderboards, explaining when they can't open. */
export async function openBoards() {
  const result = await gameCenter?.open().catch(() => 'unavailable' as const);
  if (result === 'dashboard' || result === 'signIn') return;
  if (result === 'requested') {
    Alert.alert('Connecting to Game Center', 'The sign-in sheet will appear in a moment.');
    return;
  }
  Alert.alert('Game Center unavailable', 'Check your connection and sign in to Game Center in Settings. You can keep building and fighting offline.');
}
