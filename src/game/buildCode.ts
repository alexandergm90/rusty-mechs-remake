/**
 * A machine's parts and Fight Plan packed into 64 bits. The code rides along
 * with every Game Center score as the leaderboard entry's `context`, so rivals
 * can load and fight a player's machine with no server. Battles must be
 * deterministic from (build A, build B, seed) for this to be fair.
 *
 * Layout v1, least significant bits first (53 of 64 bits used):
 *   version 4 | hull 6 | arms 6 | core 6 | legs 6 | back 6 | paint 4 |
 *   stance 2 | range 2 | vent 3 | priority 3 | lowHp 2 | lowHpAction 3 | reserved 11
 *
 * Never reorder or resize existing fields: old scores stay on the boards.
 * Add a new version instead and keep decoding the old ones.
 */

export const BUILD_VERSION = 1;

const FIELDS = [
  ['version', 4],
  ['hull', 6],
  ['arms', 6],
  ['core', 6],
  ['legs', 6],
  ['back', 6],
  ['paint', 4],
  ['stance', 2],
  ['range', 2],
  ['vent', 3],
  ['priority', 3],
  ['lowHp', 2],
  ['lowHpAction', 3],
] as const;

type Field = (typeof FIELDS)[number][0];
export type Build = Record<Exclude<Field, 'version'>, number>;

/** 16 lowercase hex digits, as the native module sends and receives it. */
export type BuildCode = string;

export function encodeBuild(build: Build): BuildCode {
  let bits = BigInt(0);
  let shift = BigInt(0);
  for (const [name, width] of FIELDS) {
    const value = name === 'version' ? BUILD_VERSION : build[name];
    const max = (1 << width) - 1;
    if (!Number.isInteger(value) || value < 0 || value > max) {
      throw new RangeError(`${name} must be an integer from 0 to ${max}`);
    }
    bits |= BigInt(value) << shift;
    shift += BigInt(width);
  }
  return bits.toString(16).padStart(16, '0');
}

/** Returns null for malformed codes and versions this app cannot read. */
export function decodeBuild(code: BuildCode): Build | null {
  if (!/^[0-9a-f]{1,16}$/i.test(code)) return null;
  let bits = BigInt('0x' + code);
  const out: Partial<Record<Field, number>> = {};
  for (const [name, width] of FIELDS) {
    const mask = BigInt((1 << width) - 1);
    out[name] = Number(bits & mask);
    bits >>= BigInt(width);
  }
  if (out.version !== BUILD_VERSION) return null;
  const { version: _version, ...build } = out;
  return build as Build;
}
