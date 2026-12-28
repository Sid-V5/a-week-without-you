// Records the weeks that the public page plays back: the first, and one for every set of lines a visitor can
// save in Box, so that no week on the page is made up. As you, at home, with the made-up house in it:
//
//   record.mjs --out DIR
//
// Each is a practice week like any other. One that is already in DIR is left as it is, so if the model's
// free calls run out for the day, run this again and it goes on from there.
import { mkdir, rename, rm } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { readJson } from '../lib/house.mjs';
import { bringMadeUpHouse, homeKit, isMadeUpHouse } from '../lib/live.mjs';
import { practise } from '../lib/practice.mjs';

const { values } = parseArgs({ options: { out: { type: 'string' } } });
if (!values.out) throw new Error('Where to? record.mjs --out DIR');
const out = resolve(values.out);
const demo = fileURLToPath(new URL('../demo', import.meta.url));
const kit = await homeKit();
const { paths, sprites, speak, box, memory } = kit;
if (!sprites) throw new Error('This Sprite has no way to copy itself. Connect the Sprites API first.');
if (!await isMadeUpHouse(paths, demo)) throw new Error('This is not the made-up house, so nothing here is for the public page.');

/** What is wrong with this week for the page, if anything. */
function trouble({ events }, first) {
  const failed = events.find(({ type }) => type === 'failed');
  if (failed) return `it stopped at "${failed.step}": ${failed.error}`;
  if (events.some(({ type, why }) => type === 'dark' && why === 'no answer')) return 'the model did not answer';
  if (events.some(({ type, file }) => type === 'written' && !file)) return 'Box did not save the new lines';
  if (events.some(({ type, refused }) => type === 'check' && refused === null)) return 'one of the checks had no answer';
  if (events.some(({ type, failed: lost }) => type === 'found' && lost)) return 'a search did not work';
  if (memory && events.some(({ type, pinecone }) => type === 'found' && !pinecone)) return 'Pinecone did not answer';
  if (speak && events.some(({ call, audio }) => call && !audio)) return 'a voicemail has no voice';
  if (first && !events.some(({ type, skipped }) => type === 'together' && !skipped)) return 'the part with you there is missing';
  return null;
}

async function record(name, { wrote = {}, first = false }) {
  const to = join(out, name);
  const done = await readJson(join(to, 'week.json'), null);
  if (done) return done;
  const weeks = join(out, '.new');
  for (let go = 1; ; go++) {
    const week = await practise({
      paths: { ...paths, weeks }, sprites, voice: speak ?? undefined, box, memory, wrote, together: first,
      before: (tell) => bringMadeUpHouse(kit, demo, wrote, tell),
    });
    const wrong = trouble(week, first);
    if (!wrong) {
      await mkdir(dirname(to), { recursive: true });
      await rename(join(weeks, week.id), to);
      await rm(weeks, { recursive: true, force: true });
      const { lit, dark } = week.events.find(({ type }) => type === 'over');
      console.log(`${name}: ${lit} lit, ${dark} dark, in ${((new Date(week.ended) - new Date(week.started)) / 1000).toFixed(1)}s`);
      return week;
    }
    console.log(`${name}: ${wrong}`);
    if (go === 3) throw new Error(`Three goes at ${name}, and none of them was any good.`);
  }
}

const { questions } = await record('first', { first: true });
if (questions.length > 5) throw new Error(`${questions.length} questions make too many ways to answer.`);
for (let way = 1; way < 2 ** questions.length; way++) { // with nothing saved it would be the first week again
  const saved = questions.filter((_, i) => (way >> i) & 1);
  const name = saved.map(({ job }) => job).sort().join('_'); // what the page asks for
  await record(join('second', name), { wrote: Object.fromEntries(saved.map(({ job, line }) => [job, line])) });
}
