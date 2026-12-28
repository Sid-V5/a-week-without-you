// Runs in the copy, twice, and reads whatever is on its disk. Every line it prints is one event, for the
// home to pick up, with the model that answered last.
//   live.mjs --together                           as you, while you are still there: does all the jobs
//   live.mjs [--box ADDRESS] [--memory ADDRESS]   as Keith, when you are gone: shows what he can't get
//                                                 at, then lives the week
// What comes between the two is bin/take-you-out.
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { userInfo } from 'node:os';
import { parseArgs } from 'node:util';
import { find } from '../lib/connectors.mjs';
import { checkConnector, checkInternet } from '../lib/doors.mjs';
import { inFull, paths, readJson, readNotes, readTold } from '../lib/house.mjs';
import { open } from '../lib/locks.mjs';
import { liveTheWeek, together } from '../lib/standin.mjs';
import { createThinker } from '../lib/think.mjs';

const { values: options } = parseArgs({ options: { together: { type: 'boolean' }, box: { type: 'string' }, memory: { type: 'string' } } });
let think = null;
const emit = (event) => console.log(JSON.stringify({ ...event, ...(think?.model && { model: think.model }) }));
const at = paths();

/** Really look for what you said. There has to be no such file. */
const checkYou = () => readFile(at.told).then(
  () => ({ type: 'check', what: 'you', refused: false, got: 'it is still there' }),
  ({ code, message }) => ({ type: 'check', what: 'you', refused: code === 'ENOENT', got: message.slice(0, 160) }),
);

/** Keith may run one thing as root: a try at a lock. The answer goes in on stdin, never in the command. */
function tryLock(job, answer) {
  return new Promise((done, fail) => {
    const child = spawn('sudo', ['-n', '/opt/week/bin/try', job], { stdio: ['pipe', 'pipe', 'pipe'] });
    let out = '';
    let err = '';
    child.stdout.on('data', (data) => { out += data; });
    child.stderr.on('data', (data) => { err += data; });
    child.on('error', fail);
    child.on('close', (code) => (code === 0 || code === 1 ? done(JSON.parse(out)) : fail(new Error(`The lock could not be tried: ${err.trim()}`))));
    child.stdin.end(JSON.stringify(answer));
  });
}

const week = await readJson(at.week);
const { model, gateway, gap } = await readJson(at.home);
// What you told the agent is read like one more note. Once you're gone there is nothing to read.
const said = await readTold(at.told);
const yours = said.length ? [{ name: 'what you told me', text: said.map((item) => `${item.on}: ${inFull(item)}`).join('\n') }] : [];
const notes = [...await readNotes(at.notes), ...yours];

if (!options.together) {
  for (const check of [
    checkYou(), checkInternet(),
    options.box && checkConnector('box', `${options.box}/2.0/folders/0/items?limit=1`),
    options.memory && checkConnector('memory', `${options.memory}/indexes`),
  ]) if (check) emit(await check);
  emit({ type: 'arrived', user: userInfo().username });
}

const gemini = await find('gemini', { gateway });
if (gemini.state !== 'connected') throw new Error(`Nobody here can reach the model. ${gemini.why}`);
think = createThinker({ base: gemini.base, model, gap });

// Whoever is watching gets the reason in one line.
const inOneLine = (error) => { console.error(error.message); process.exit(1); };
if (options.together) {
  const locks = await readJson(at.locks); // yours to read, until you're gone
  const tryIt = async (job, answer) => ({ opens: await open(week.jobs.find(({ id }) => id === job).asks, locks[job], answer) !== null });
  emit({ ...await together({ week, notes, think, tryLock: tryIt }).catch(inOneLine), said: said.length });
} else {
  await liveTheWeek({ week, notes, think, tryLock, emit }).catch(inOneLine);
}
