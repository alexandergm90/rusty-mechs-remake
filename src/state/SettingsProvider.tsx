import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo } from 'react-native';

import { feel } from '@/services/feel';

export type MotionSetting = 'system' | 'reduce' | 'full';
export type Settings = {
  sound: boolean;
  haptics: boolean;
  /** `system` follows iOS Reduce Motion. */
  motion: MotionSetting;
  /** The welcome and first fight have been seen. */
  onboarded: boolean;
};

const KEY = 'rusty.settings.v1';
const DEFAULTS: Settings = { sound: true, haptics: true, motion: 'system', onboarded: false };

type SettingsContext = {
  settings: Settings;
  ready: boolean;
  /** Effective reduce-motion: the setting, or iOS's when it follows the system. */
  reduceMotion: boolean;
  update: (patch: Partial<Settings>) => void;
};

const Context = createContext<SettingsContext | null>(null);

async function load(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return DEFAULTS;
    const s = JSON.parse(raw) as Partial<Settings>;
    return {
      sound: typeof s.sound === 'boolean' ? s.sound : DEFAULTS.sound,
      haptics: typeof s.haptics === 'boolean' ? s.haptics : DEFAULTS.haptics,
      motion: s.motion === 'reduce' || s.motion === 'full' ? s.motion : 'system',
      onboarded: s.onboarded === true,
    };
  } catch {
    return DEFAULTS;
  }
}

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState(DEFAULTS);
  const [ready, setReady] = useState(false);
  const [systemReduce, setSystemReduce] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    let cancelled = false;
    load().then((s) => {
      if (cancelled) return;
      loaded.current = true;
      setSettings(s);
      setReady(true);
    });
    AccessibilityInfo.isReduceMotionEnabled().then((on) => !cancelled && setSystemReduce(on)).catch(() => {});
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setSystemReduce);
    return () => {
      cancelled = true;
      sub.remove();
    };
  }, []);

  const reduceMotion = settings.motion === 'system' ? systemReduce : settings.motion === 'reduce';

  useEffect(() => {
    // Module state for non-React readers (haptic helpers, sound, render loops).
    feel.sound = settings.sound;
    feel.haptics = settings.haptics;
    feel.reduceMotion = reduceMotion;
    if (loaded.current) AsyncStorage.setItem(KEY, JSON.stringify(settings)).catch(() => {});
  }, [settings, reduceMotion]);

  const update = useCallback((patch: Partial<Settings>) => setSettings((s) => ({ ...s, ...patch })), []);
  const value = useMemo(() => ({ settings, ready, reduceMotion, update }), [settings, ready, reduceMotion, update]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useSettings(): SettingsContext {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider');
  return ctx;
}
