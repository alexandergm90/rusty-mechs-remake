import AsyncStorage from '@react-native-async-storage/async-storage';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';

import { PRODUCT_IDS, unlocksOf, type Unlocks } from '@/game/shop';
import { store, type BuyOutcome } from '@/services/store';
import { useProfile } from '@/state/ProfileProvider';

const KEY = 'rusty.owned.v1';

const OUTCOMES: Record<BuyOutcome, string> = {
  cancelled: 'Purchase cancelled.',
  pending: 'Waiting for approval. Your purchase unlocks as soon as it is approved.',
  restricted: 'Purchases are turned off on this device.',
  unavailable: 'This item is unavailable right now.',
  unverified: "Apple couldn't verify this purchase. Try restoring purchases.",
};

type ShopContext = {
  ready: boolean;
  /** True when StoreKit is available (signed builds). */
  available: boolean;
  owned: readonly string[];
  unlocks: Unlocks;
  prices: Record<string, string>;
  message: string;
  busy: boolean;
  buy: (id: string) => void;
  restore: () => void;
  /** Development builds without StoreKit: preview everything unlocked. */
  devUnlockAll?: () => void;
};

const Context = createContext<ShopContext | null>(null);

/**
 * Owns purchase state. Ownership is cached on the device so unlocks work
 * offline, and reconciled with StoreKit's verified entitlements at launch, on
 * foreground and on transaction updates. A verified receipt can also revoke
 * (refunds); an unverified one only adds.
 */
export function ShopProvider({ children }: { children: ReactNode }) {
  const { profile, setBuild } = useProfile();
  const [owned, setOwned] = useState<string[]>([]);
  const [ready, setReady] = useState(false);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const current = useRef<string[]>([]);
  const tail = useRef(Promise.resolve());
  const locked = useRef(false);

  useEffect(() => {
    let cancelled = false;
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        const list = raw ? (JSON.parse(raw) as unknown) : [];
        return Array.isArray(list) ? list.filter((id): id is string => typeof id === 'string' && PRODUCT_IDS.includes(id)) : [];
      })
      .catch(() => [] as string[])
      .then((list) => {
        if (cancelled) return;
        current.current = list;
        setOwned(list);
        setReady(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  /** Reconciles with StoreKit. Serialized: checkout, foreground and updates can all report the same transaction. */
  const sync = useCallback((reason?: 'restore' | string) => {
    const work = tail.current.then(async () => {
      if (!store) return;
      const receipt = await store.receipt();
      const verified = receipt.owned.filter((id) => PRODUCT_IDS.includes(id));
      const next = receipt.unverified ? [...new Set([...current.current, ...verified])] : verified;
      const before = current.current;
      // Save the unlocks before acknowledging any transaction.
      await AsyncStorage.setItem(KEY, JSON.stringify(next));
      current.current = next;
      setOwned(next);
      const ids = receipt.transactions.map((t) => t.id);
      if (ids.length) await store.finish(ids);
      if (receipt.unverified) setMessage(OUTCOMES.unverified);
      else if (reason === 'restore') setMessage(next.length ? 'Purchases restored.' : 'No purchases found for this Apple Account.');
      else if (reason && next.includes(reason)) setMessage('Unlocked. Thank you!');
      else if (reason) setMessage('Your purchase will unlock as soon as Apple confirms it.');
      else if (next.length !== before.length) setMessage('Purchases updated.');
    });
    tail.current = work.catch(() => {});
    return work;
  }, []);

  const refresh = useCallback(() => {
    if (!store) return;
    store.prices(PRODUCT_IDS).then(setPrices).catch(() => setPrices({}));
    sync().catch(() => {});
  }, [sync]);

  useEffect(() => {
    if (!ready || !store) return;
    const updates = store.addListener('transactionsChanged', () => {
      sync().catch(() => {});
    });
    const active = AppState.addEventListener('change', (state) => {
      if (state === 'active') refresh();
    });
    store.observe().then(refresh).catch(() => {});
    return () => {
      updates.remove();
      active.remove();
    };
  }, [ready, refresh, sync]);

  const unlocks = useMemo(() => unlocksOf(owned), [owned]);

  // A refunded paint goes back to the default scheme.
  const paint = profile.build.paint;
  useEffect(() => {
    if (ready && !unlocks.paints(paint)) setBuild((b) => ({ ...b, paint: 0 }));
  }, [ready, unlocks, paint, setBuild]);

  const run = useCallback(async (work: () => Promise<void>) => {
    if (locked.current) return;
    locked.current = true;
    setBusy(true);
    setMessage('');
    try {
      await work();
    } catch {
      setMessage("Couldn't reach the App Store. Check your connection and try again.");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }, []);

  const buy = useCallback((id: string) => {
    const api = store;
    if (!api || !PRODUCT_IDS.includes(id)) return;
    run(async () => {
      const price = prices[id];
      if (!price) {
        setMessage(OUTCOMES.unavailable);
        return;
      }
      const status = await api.buy(id, false, price);
      if (status.startsWith('verified/')) await sync(id);
      else setMessage(OUTCOMES[status as BuyOutcome] ?? OUTCOMES.unavailable);
    });
  }, [prices, run, sync]);

  const restore = useCallback(() => {
    const api = store;
    if (!api) return;
    run(async () => {
      await api.restore();
      await sync('restore');
    });
  }, [run, sync]);

  const devUnlockAll = useCallback(() => {
    const all = [...PRODUCT_IDS];
    current.current = all;
    setOwned(all);
    AsyncStorage.setItem(KEY, JSON.stringify(all)).catch(() => {});
    setMessage('Development preview: everything unlocked on this device.');
  }, []);

  const value = useMemo(
    () => ({
      ready, available: !!store, owned, unlocks, prices, message, busy, buy, restore,
      ...(__DEV__ && !store ? { devUnlockAll } : {}),
    }),
    [ready, owned, unlocks, prices, message, busy, buy, restore, devUnlockAll],
  );
  return <Context.Provider value={value}>{children}</Context.Provider>;
}

export function useShop(): ShopContext {
  const ctx = useContext(Context);
  if (!ctx) throw new Error('useShop must be used inside ShopProvider');
  return ctx;
}
