// Runs one practice week at home, as you: practise.mjs [JOB...] [--told JOB]... The jobs named have their
// missing line in the notes; the ones after --told are the ones you'd tell Keith yourself. The lines are
// the ones an earlier week found. For trying things out: the desk and the page call practise() themselves.
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { linesFound } from '../lib/house.mjs';
import { bringMadeUpHouse, homeKit, isMadeUpHouse } from '../lib/live.mjs';
import { readAgain } from '../lib/notes.mjs';
import { practise } from '../lib/practice.mjs';

const kit = await homeKit();
const { paths, sprites, speak, box, memory } = kit;
if (!sprites) throw new Error('This Sprite has no way to copy itself. Connect the Sprites API first.');
const { positionals, values } = parseArgs({ allowPositionals: true, options: { told: { type: 'string', multiple: true, default: [] } } });
const lines = await linesFound(paths);
const [wrote, told] = [positionals, values.told].map((jobs) => Object.fromEntries(jobs.map((job) => {
  if (!lines[job]) throw new Error(`No week has found a line for "${job}" yet.`);
  return [job, lines[job]];
})));
const demo = fileURLToPath(new URL('../demo', import.meta.url));
const madeUp = await isMadeUpHouse(paths, demo);
const week = await practise({
  paths, sprites, voice: speak ?? undefined, box, memory, wrote, told, together: !positionals.length && !values.told.length,
  before: (tell) => (madeUp ? bringMadeUpHouse(kit, demo, wrote, tell) : readAgain(kit, tell)),
  emit: (event) => console.log(JSON.stringify(event)),
});
process.exitCode = week.events.some(({ type }) => type === 'failed') ? 1 : 0;
