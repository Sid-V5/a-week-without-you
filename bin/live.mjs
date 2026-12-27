// Runs in the copy, as Keith: live.mjs [BOX_ADDRESS]. Shows that he is cut off, then lives the week.
// Every line printed is one event, for the home to pick up.
import { spawn } from 'node:child_process';
import { userInfo } from 'node:os';
import { find } from '../lib/connectors.mjs';
import { paths, readJson, readNotes } from '../lib/house.mjs';
import { liveTheWeek } from '../lib/standin.mjs';
import { createThinker } from '../lib/think.mjs';

const emit = (event) => console.log(JSON.stringify(event));

/** Really try the internet, and pass on whatever comes back. */
async function checkInternet() {
  const says = (refused, got) => ({ type: 'check', what: 'internet', refused, got });
  try {
    const reply = await fetch('http://fly.io', { redirect: 'manual', signal: AbortSignal.timeout(8000) });
    const denied = reply.headers.get('x-sprite-egress-error'); // Fly.io's own refusal
    return denied ? says(true, denied) : says(false, `answered ${reply.status}`);
  } catch (error) {
    return says(true, String(error.cause?.code ?? error.message).slice(0, 120));
  }
}

/** Really ask Box for its folders, at the very address the home uses, and pass on whatever comes back. */
async function checkBox(address) {
  const says = (refused, got) => ({ type: 'check', what: 'box', refused, got: got.replace(/\s+/g, ' ').trim().slice(0, 160) });
  try {
    const reply = await fetch(`${address}/2.0/folders/0/items?limit=1`, { signal: AbortSignal.timeout(8000) });
    const text = await reply.text();
    if (reply.ok) return says(false, `answered ${reply.status}`);
    let why = '';
    try {
      const { error, message } = JSON.parse(text);
      why = error?.message ?? message ?? error ?? '';
    } catch { /* not every refusal is JSON */ }
    return says(true, `${reply.status} ${typeof why === 'string' ? why : ''}`);
  } catch (error) {
    return says(true, String(error.cause?.code ?? error.message));
  }
}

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

const at = paths();
const { model, gateway, gap } = await readJson(at.home);
const box = process.argv[2]; // only if the home has Box

emit(await checkInternet());
if (box) emit(await checkBox(box));
emit({ type: 'arrived', user: userInfo().username });

const gemini = await find('gemini', { gateway });
if (gemini.state !== 'connected') throw new Error(`Keith can't reach the model. ${gemini.why}`);

await liveTheWeek({
  week: await readJson(at.week),
  notes: await readNotes(at.notes),
  think: createThinker({ base: gemini.base, model, gap }),
  tryLock,
  emit,
});
