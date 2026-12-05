import type { LowHpAction, Range, Stance } from './fightPlan';

/** Garage explanations for each Fight Plan option. Keep in step with src/sim/simulate.ts. */
export const STANCE_INFO: Record<Stance, { label: string; text: string }> = {
  aggressive: { label: 'Aggressive', text: '+15% damage, −20% armor. The only stance that attacks even when it will overheat.' },
  balanced: { label: 'Balanced', text: 'No bonuses or penalties. Never attacks into an overheat.' },
  defensive: { label: 'Defensive', text: '−5% damage, +40% armor, and abilities make 20% less heat.' },
  counter: { label: 'Counter', text: '−10% damage, but the next 1.5 s after taking a hit deal +18%.' },
};

export const RANGE_INFO: Record<Range, { label: string; text: string }> = {
  close: { label: 'Close', text: 'Fight face to face.' },
  mid: { label: 'Mid', text: 'Keep a few steps of distance.' },
  far: { label: 'Far', text: 'Hang back across the arena.' },
};

export const VENT_INFO = 'Stop to vent when heat reaches this level. Venting cools 3× faster but leaves you standing still. At 100% the machine never vents early and risks a 3 s overheat stall.';

export const LOW_HP_INFO: Record<LowHpAction, { label: string; text: string }> = {
  hold: { label: 'Hold', text: 'Keep the plan as it is.' },
  retreat: { label: 'Retreat', text: 'Back off to far range in a defensive stance.' },
  closeIn: { label: 'Close in', text: 'Rush to close range, aggressive.' },
  allIn: { label: 'All in', text: 'Aggressive and never vents early. Win or melt.' },
  shieldUp: { label: 'Shield up', text: 'Use the back ability first, defensive stance.' },
  coreFirst: { label: 'Core first', text: 'Use the core ability first (repair, flush, overclock).' },
  safeVent: { label: 'Safe vent', text: 'Vent at 50% heat from now on.' },
  kite: { label: 'Kite', text: 'Move to far range, keep the stance.' },
};
