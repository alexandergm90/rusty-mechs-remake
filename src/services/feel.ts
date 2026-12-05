/**
 * The player's sound, haptics and motion settings as plain module state, so
 * non-React code (haptic helpers, the sound player, render loops) can read the
 * current values without re-rendering. SettingsProvider keeps it in sync.
 */
export type Feel = { sound: boolean; haptics: boolean; reduceMotion: boolean };

export const feel: Feel = { sound: true, haptics: true, reduceMotion: false };
