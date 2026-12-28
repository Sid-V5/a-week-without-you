// One practice week: copy the home, do the jobs in the copy while you're still in it, take you out, let
// Keith live there on your notes, and destroy the copy, whatever happened. Each time he gets stuck, the
// home, which still has you, looks through what you've said.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GATEWAY } from './connectors.mjs';
import { readJson, readNotes, readTold, writeJson } from './house.mjs';
import { lookBack } from './lookback.mjs';
import { AWAY } from './notes.mjs';
import { takeTurn } from './turn.mjs';

const MINUTE = 60_000;
const VOICEMAIL = 15_000; // a slow voicemail is left as text
const TOGETHER = 40_000; // the jobs with you still there. Most of the time is Keith's
const COPY = 'without-you-';

/** How the names of this home's copies begin, so that two homes can't clear away each other's. */
export const copiesOf = (home) => `${COPY}${createHash('sha256').update(home).digest('hex').slice(0, 4)}-`;
const newCopyName = (home) => copiesOf(home) + randomBytes(3).toString('hex');
const newId = () => `w${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${randomBytes(2).toString('hex')}`;

/**
 * paths is the home's own, sprites comes from createSprites, voice from createVoice, box from createBox and
 * memory from createMemory. before(tell) comes first of all, and is where the notes are read. wrote has the
 * missing line for each job that you want in the notes, as { JOB: line }: any that isn't there by then goes in
 * the copy's. What you would rather tell Keith yourself is not for here: he can't know it until you have, so a
 * practice shows how far he gets without it. together says whether to do the jobs with you there first. longest
 * is the time allowed before the copy is destroyed. Gives the recorded week, even for one that failed. Listeners
 * hear a last event, `record`, with what is not in the others.
 */
export async function practise({ turn = takeTurn, ...options }) {
  const end = await turn({ wait: 20_000 }); // a home that has just started may still be clearing up
  if (!end) throw Object.assign(new Error('Another practice is going on.'), { busy: true });
  try {
    return await practiseNow(options);
  } finally {
    await end();
  }
}

async function practiseNow({
  paths, sprites, voice, box, memory, before, wrote = {}, together = true, emit = () => {}, copyName, longest = 4.5 * MINUTE,
}) {
  const home = await readJson(paths.home);
  const week = await readJson(paths.week);
  const locks = await readJson(paths.locks);
  const said = await readTold(paths.told);
  const kept = memory?.keep(said).catch(() => {}); // Pinecone takes a few seconds, and Keith's first call is later than that
  copyName ??= newCopyName(home.name);
  if (!copyName.startsWith(COPY) || copyName === home.name) throw new Error(`${copyName} is not a name for a copy.`);
  if (!existsSync(paths.marker)) throw new Error('This is not marked as the home, so nothing was copied.');
  const jobOf = (id) => week.jobs.find((job) => job.id === id);
  if (Object.keys(wrote).some((id) => !jobOf(id))) throw new Error('There is no such job.');
  if (week.jobs.some(({ id }) => !Object.hasOwn(locks, id))) throw new Error('One of the jobs has no lock.');

  const id = newId();
  const folder = join(paths.weeks, id);
  const started = Date.now();
  const left = () => Math.max(started + longest - Date.now(), 1000);
  const events = [];
  const looking = [];
  let asked = 0;
  const models = new Set();
  let mayExist = false; // the copy

  function tell(event) {
    const stamped = { ...event, at: Date.now() - started };
    events.push(stamped);
    try { emit(stamped); } catch { /* a listener that has gone away must not stop the week */ }
  }

  /** Does one part of the week. Tells how long it took, or remembers which part went wrong. */
  async function step(name, work, event) {
    const began = Date.now();
    try {
      await work();
    } catch (error) {
      error.step ??= name;
      throw error;
    }
    if (event) tell({ ...event, took: Date.now() - began });
  }

  /** Keith's voicemails are made here at home, because the copy can't reach the voice. */
  async function withVoice(event) {
    if (!event.call || !voice) return event;
    const file = `calls/${event.job ?? 'bye'}.mp3`;
    try {
      const { mp3, seconds } = await inTime(voice(event.call), VOICEMAIL);
      await mkdir(join(folder, 'calls'), { recursive: true });
      await writeFile(join(folder, file), mp3);
      return { ...event, audio: file, seconds };
    } catch {
      return event;
    }
  }

  /** Each line of JSON the copy prints is one event. */
  async function hear(line) {
    if (!line.startsWith('{')) return;
    const { asked: count = 0, model, ...event } = JSON.parse(line);
    asked += count;
    if (model) models.add(model);
    tell(await withVoice(event));
    // No answer at all is null: nobody let the copy in, and nobody said no either.
    if (event.type === 'check' && !event.refused && event.refused !== null) throw new Error(`The copy could still reach ${event.what}.`);
    if (event.type === 'dark' && event.why !== 'no answer') looking.push(look(event));
  }

  /** Keith got stuck. This is the home, so you're still here: did you ever say? He carries on meanwhile. */
  async function look({ job, call }) {
    await kept;
    const found = await lookBack({ job: jobOf(job), call, lock: locks[job], told: said, memory })
      .catch(() => ({ job, among: said.length, hits: [], failed: true }));
    tell({ type: 'found', ...found });
  }

  const run = (argv, timeout = left()) => sprites.exec(copyName, argv, { user: 'root', timeout, onLine: hear });
  const asRoot = (...argv) => run(argv);
  const live = (user, argv, timeout) => run(['runuser', '-u', user, '--', '/opt/week/bin/node', '/opt/week/bin/live.mjs', ...argv], timeout);

  await sprites.stayAwake?.(home.name, 2 * longest).catch(() => {}); // a help, not a must
  await clearCopies({ sprites, home: home.name }).catch(() => {}); // it is our turn, so any there are were left behind

  try {
    if (before) await step('notes', () => before(tell));
    const written = new Set((await readNotes(paths.notes)).flatMap(({ text }) => text.split('\n')).map((line) => line.trim()));
    const missing = Object.values(wrote).filter((line) => !written.has(line));

    await step('save', async () => {
      // The name is on the disk only while it is being saved, so only the copy ever has it. Without it
      // the program that deletes you refuses to run.
      await writeFile(paths.copyName, `${copyName}\n`, { flush: true });
      try {
        await sprites.checkpoint(home.name, id);
      } finally {
        await rm(paths.copyName, { force: true });
      }
    }, { type: 'saved', id });
    mayExist = true;
    await step('copy', () => sprites.fork(home.name, id, copyName), { type: 'copied', name: copyName });

    // The copy is still asleep. First it loses its way out, then everything of the home's that could start in it.
    await step('offline', async () => {
      await sprites.offline(copyName);
      await sprites.dropServices(copyName);
      await sprites.dropAutomations(copyName);
    }, { type: 'offline' });
    await step('wake', () => asRoot('true'), { type: 'woke' });

    // If the model is busy this part is left out, which is said, and Keith's week still counts.
    if (together) {
      await live('you', ['--together'], Math.min(TOGETHER, left() / 3)).catch(() => {});
      if (!events.some(({ type }) => type === 'together')) tell({ type: 'together', skipped: true });
    }
    await step('take you out', () => asRoot('/opt/week/bin/take-you-out', copyName));
    if (missing.length) await step('write', () => asRoot(...addToNote(AWAY, missing)));
    await step('week', () => live('keith', [...(box ? ['--box', box.address] : []), ...(memory ? ['--memory', memory.address] : [])]));
  } catch (error) {
    tell({ type: 'failed', step: error.step, error: plainWords(error) });
  } finally {
    if (mayExist) {
      await step('destroy', () => sprites.destroy(copyName), { type: 'destroyed', name: copyName })
        .catch((error) => tell({ type: 'failed', step: 'destroy', error: plainWords(error) }));
    }
  }
  await Promise.all(looking);

  const record = {
    id,
    kind: sprites.pretend || (process.env.WEEK_GATEWAY || home.gateway) !== GATEWAY ? 'rehearsal' : 'real',
    started: new Date(started).toISOString(),
    ended: new Date().toISOString(),
    home: home.name,
    copy: copyName,
    model: [...models].join(' and ') || home.model,
    voice: voice?.voice ?? null,
    asked,
    standin: week.standin,
    jobs: week.jobs,
    wrote: Object.keys(wrote),
    events,
    questions: events.filter(({ type, line }) => type === 'found' && line)
      .map(({ job, on, said: words, line, inPerson }) => ({ job, on, said: words, line, ...(inPerson && { inPerson }) })),
  };
  await writeJson(join(folder, 'week.json'), record, 0o600); // it has what he typed and the lines that were found
  const { kind, started: began, ended, model, wrote: written, questions } = record;
  try { emit({ type: 'record', kind, started: began, ended, model, asked, wrote: written, questions }); } catch { /* as above */ }
  await sprites.dropCheckpoint(home.name, id).catch(() => {}); // Fly.io keeps the last hundred anyway
  return record;
}

/** Destroys every copy of this home. Only for whoever has the turn: nobody else's week is going on then. */
async function clearCopies({ sprites, home }) {
  const names = (await sprites.list(copiesOf(home))).map(({ name }) => name);
  for (const name of names) await sprites.destroy(name);
  return names;
}

/** What a home does when it starts, in case it last stopped half way through a week. */
export async function tidyUp({ turn = takeTurn, ...options }) {
  const end = await turn();
  if (!end) return []; // a week is going on, and it began by doing this
  try {
    return await clearCopies(options);
  } finally {
    await end();
  }
}

/** The command that adds lines to a note in the copy. The notes at home are never touched. */
const addToNote = (name, lines) => [
  '/bin/sh', '-c', 'note=$1; shift; printf "%s\\n" "$@" >> "$note"', 'sh', `/house/notes/${name}`, ...lines,
];

function inTime(promise, ms) {
  let timer;
  const late = new Promise((_, fail) => { timer = setTimeout(() => fail(new Error('Too slow')), ms); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
}

const plainWords = (error) => String(error.message).replace(/\s+/g, ' ').slice(0, 200);
