// Daily limits that survive a restart and start again at midnight UTC.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

export const CAPS = { live: 12, note: 150 };

/**
 * file is where the counts are kept. If it can't be read or written, the answer is "none left":
 * on the open internet it is better to refuse than to lose count.
 */
export function createLimits({ file, caps = CAPS, now = Date.now }) {
  const today = () => new Date(now()).toISOString().slice(0, 10);

  function read() {
    try {
      const saved = JSON.parse(readFileSync(file, 'utf8'));
      return saved.day === today() ? saved : { day: today() };
    } catch (error) {
      return error.code === 'ENOENT' ? { day: today() } : { day: today(), ...caps };
    }
  }

  const left = (kind) => Math.max(0, caps[kind] - (read()[kind] ?? 0));

  /** Uses one up and says whether there was one. All in one step, so two callers can't share it. */
  function take(kind) {
    const used = read();
    if ((used[kind] ?? 0) >= caps[kind]) return false;
    used[kind] = (used[kind] ?? 0) + 1;
    try {
      mkdirSync(dirname(file), { recursive: true });
      writeFileSync(`${file}.part`, JSON.stringify(used));
      renameSync(`${file}.part`, file);
      return true;
    } catch {
      return false;
    }
  }

  return { left, take };
}
