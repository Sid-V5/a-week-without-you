// Runs one practice week at home, as you: practise.mjs [JOB...] [--told JOB]... The jobs named have their
// missing line in the notes; the ones after --told are the ones you'd tell Keith yourself. For trying
// things out: the desk and the page call practise() themselves.
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { bringMadeUpHouse, homeKit, isMadeUpHouse } from '../lib/live.mjs';
import { readAgain } from '../lib/notes.mjs';
import { practise } from '../lib/practice.mjs';

const kit = await homeKit();
const { paths, sprites, speak, box } = kit;
if (!sprites) throw new Error('This Sprite has no way to copy itself. Connect the Sprites API first.');
const { positionals: wrote, values: { told } } = parseArgs({ allowPositionals: true, options: { told: { type: 'string', multiple: true } } });
const demo = fileURLToPath(new URL('../demo', import.meta.url));
const madeUp = await isMadeUpHouse(paths, demo);
const week = await practise({
  paths, sprites, voice: speak ?? undefined, box, wrote, told,
  before: (tell) => (madeUp ? bringMadeUpHouse(kit, demo, wrote, tell) : readAgain(kit, tell)),
  emit: (event) => console.log(JSON.stringify(event)),
});
process.exitCode = week.events.some(({ type }) => type === 'failed') ? 1 : 0;
