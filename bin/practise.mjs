// Runs one practice week at home, as you: practise.mjs [JOB...]. The jobs named have their missing
// line added to the copy's notes. This is what a schedule runs; the desk and the page call practise() themselves.
import { syncNotes } from '../lib/desk.mjs';
import { homeKit } from '../lib/live.mjs';
import { practise } from '../lib/practice.mjs';

const kit = await homeKit();
const { paths, sprites, speak } = kit;
if (!sprites) throw new Error('This Sprite has no way to copy itself. Connect the Sprites API first.');
await syncNotes(kit).catch(() => console.error("Box didn't answer, so these are the notes read last."));
const week = await practise({
  paths, sprites, voice: speak ?? undefined, wrote: process.argv.slice(2),
  emit: (event) => console.log(JSON.stringify(event)),
});
process.exitCode = week.events.some(({ type }) => type === 'failed') ? 1 : 0;
