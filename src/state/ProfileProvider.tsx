import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import type { Build } from '@/game/buildCode';
import { DEFAULT_PROFILE, loadProfile, saveProfile, type Profile } from '@/game/profile';

type ProfileContext = {
  profile: Profile;
  ready: boolean;
  setBuild: (update: (b: Build) => Build) => void;
  /** Renames the machine (trimmed, at most 16 characters; blank keeps the old name). */
  setName: (name: string) => void;
};

const Context = createContext<ProfileContext | null>(null);

/** Loads the saved machine once and writes every change back (latest write wins). */
export function ProfileProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState(DEFAULT_PROFILE);
  const [ready, setReady] = useState(false);
  const loaded = useRef(false);

  useEffect(() => {
    let cancelled = false;
    loadProfile().then((p) => {
      if (cancelled) return;
      setProfile(p);
      loaded.current = true;
      setReady(true);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    // Never overwrite the save with defaults before it has loaded.
    if (loaded.current) saveProfile(profile).catch(() => {});
  }, [profile]);

  const setBuild = useCallback((update: (b: Build) => Build) => {
    setProfile((p) => ({ ...p, build: update(p.build) }));
  }, []);

  const setName = useCallback((name: string) => {
    const clean = name.trim().slice(0, 16);
    if (clean) setProfile((p) => ({ ...p, name: clean }));
  }, []);

  const value = useMemo(() => ({ profile, ready, setBuild, setName }), [profile, ready, setBuild, setName]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useProfile(): ProfileContext {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('useProfile must be used inside ProfileProvider');
  return ctx;
}
