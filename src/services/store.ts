import { requireOptionalNativeModule, type NativeModule } from 'expo';

export type Receipt = {
  /** Non-consumable products with a current, unrevoked entitlement. */
  owned: string[];
  /** Verified transactions not yet finished. */
  transactions: { id: string; product: string; quantity: number; revoked: boolean }[];
  /** True if any entitlement or transaction failed verification. */
  unverified: boolean;
};

/** buy() results: `verified/<transaction id>`, or one of these. */
export type BuyOutcome = 'cancelled' | 'pending' | 'restricted' | 'unavailable' | 'unverified';

declare class RustyStore extends NativeModule<{ transactionsChanged: () => void }> {
  observe(): Promise<void>;
  prices(ids: string[]): Promise<Record<string, string>>;
  buy(id: string, consumable: boolean, price: string): Promise<string>;
  restore(): Promise<void>;
  receipt(): Promise<Receipt>;
  finish(ids: string[]): Promise<void>;
}

/** StoreKit 2 bridge (modules/rusty-game-center). Null in Expo Go. */
export const store = requireOptionalNativeModule<RustyStore>('RustyStore');
