import AsyncStorage from '@react-native-async-storage/async-storage';

import { decodeBuild, encodeBuild, type Build } from './buildCode';
import { PRESETS } from './presets';
import { CATALOG } from './parts';

/**
 * The player's saved machine. The build is stored as its 16-hex-digit build
 * code, the same format the leaderboards use, so loading validates it too.
 */
export type Profile = { name: string; build: Build };

const KEY = 'rusty.profile.v1';
export const DEFAULT_PROFILE: Profile = { name: PRESETS[0].name, build: PRESETS[0].build };

const playable = (b: Build) =>
  b.hull < CATALOG.hull.length && b.arms < CATALOG.arms.length && b.core < CATALOG.core.length &&
  b.legs < CATALOG.legs.length && b.back < CATALOG.back.length;

export async function loadProfile(): Promise<Profile> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return DEFAULT_PROFILE;
    const saved = JSON.parse(raw) as { name?: unknown; build?: unknown };
    const build = typeof saved.build === 'string' ? decodeBuild(saved.build) : null;
    const name = typeof saved.name === 'string' && saved.name.trim() ? saved.name.trim().slice(0, 16) : DEFAULT_PROFILE.name;
    return build && playable(build) ? { name, build } : { ...DEFAULT_PROFILE, name };
  } catch {
    return DEFAULT_PROFILE;
  }
}

export async function saveProfile(profile: Profile): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify({ name: profile.name, build: encodeBuild(profile.build) }));
}
