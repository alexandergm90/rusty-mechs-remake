import { mix } from './painter';

export const INK = '#16110d';
export const UI = {
  panel: '#1f2a2e',
  panelDark: '#141c1f',
  panelEdge: '#3a4a4f',
  gold: '#f2b632',
  goldDark: '#a8761a',
  text: '#f4ead2',
  textDim: '#9aa3a6',
  hpGood: '#4fbf4a',
  hpBad: '#d8402f',
  hpBack: '#2b1714',
};

export type Paint = { base: string; light: string; dark: string; trim: string };

const make = (base: string, trim: string): Paint => ({ base, light: mix(base, '#fff4dc', 0.32), dark: mix(base, INK, 0.45), trim });

/** Paint schemes, indexed by the build code's 4-bit paint field. Append only. */
export const PAINTS: readonly Paint[] = [
  make('#c8562a', '#e8c070'), // rust orange
  make('#5f9a84', '#d9b25a'), // verdigris
  make('#4f78a8', '#d9d2b4'), // steel blue
  make('#c79a3e', '#5a3a1e'), // brass
  make('#a8322e', '#e8c070'), // crimson
  make('#7d8288', '#d8402f'), // ash grey
  make('#b8693a', '#3a2a1e'), // copper
  make('#6e7a3a', '#e8c070'), // olive
  make('#2f4468', '#e8a83a'), // navy
  make('#d8ccae', '#7a3a2a'), // bone
  make('#6a4a88', '#e8c070'), // plum
  make('#3a3a40', '#d8402f'), // black iron
  make('#3a8a8a', '#f2e0b0'), // teal
  make('#c8a832', '#2a2a2a'), // mustard
  make('#e8e2d4', '#c8562a'), // white enamel
  make('#e8b82a', '#16110d'), // hazard yellow
];

export const METAL = { base: '#8a8f94', light: '#c4c8cc', dark: '#4a4e52', brass: '#c79a3e', brassDark: '#7a5a22' };

/** Core window color from heat ratio 0..1. */
export function heatColor(ratio: number): string {
  if (ratio < 0.5) return mix('#5fd8ff', '#ffd25f', ratio * 2);
  return mix('#ffd25f', '#ff3a1e', (ratio - 0.5) * 2);
}
