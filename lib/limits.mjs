// Daily limits, for everyone together and for each visitor. They start again when Google's free calls do, at
// midnight in California. A live week takes about 17 calls and a note two or three, out of 500 a day.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const CAPS = { live: 20, note: 120 };
export const EACH = { live: 6, note: 25 };

/** One visitor: an address or, for IPv6, the network it is in, which is usually one household. */
export function visitorOf(address) {
  if (!address?.includes(':')) return address || undefined;
  const groups = address.toLowerCase().split('::')[0].split(':');
  return [...groups, '0', '0', '0', '0'].slice(0, 4).join(':');
}

/**
 * file is where the day's counts are kept, so that they survive a restart. If it can't be read or
 * written, the answer is "none left": on the open internet it is better to refuse than to lose count.
 * What each visitor used is only ever in memory, and a visitor we can't tell apart has no limit of their own.
 */
export function createLimits({ file, caps = CAPS, each = EACH, now = Date.now }) {
  const today = () => new Date(now()).toLocaleDateString('en-CA', { timeZone: 'America/Los_Angeles' });
  let visitors = { day: today(), used: new Map() };

  function read() {
    try {
      const saved = JSON.parse(readFileSync(file, 'utf8'));
      return saved.day === today() ? saved : { day: today() };
    } catch (error) {
      return error.code === 'ENOENT' ? { day: today() } : { day: today(), ...caps };
    }
  }

  function usedBy(visitor, kind) {
    if (visitors.day !== today()) visitors = { day: today(), used: new Map() };
    return visitors.used.get(`${kind} ${visitor}`) ?? 0;
  }

  /** How many are left today: of everyone's, and of this visitor's own. */
  function left(kind, visitor) {
    const all = caps[kind] - (read()[kind] ?? 0);
    const own = visitor ? each[kind] - usedBy(visitor, kind) : all;
    return Math.max(0, Math.min(all, own));
  }

  /** Uses one up and says whether there was one. All in one step, so two callers can't share it. */
  function take(kind, visitor) {
    if (!left(kind, visitor)) return false;
    const used = read();
    used[kind] = (used[kind] ?? 0) + 1;
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(`${file}.part`, JSON.stringify(used));
      renameSync(`${file}.part`, file);
    } catch {
      return false;
    }
    if (visitor) visitors.used.set(`${kind} ${visitor}`, usedBy(visitor, kind) + 1);
    return true;
  }

  return { left, take };
}
