// One practice week: copy the home, take you out of the copy, let Keith live there on your notes,
// and destroy the copy, whatever happened.
import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { GATEWAY } from './connectors.mjs';
import { readJson, readNotes, readTold, writeJson } from './house.mjs';
import { lockUp } from './locks.mjs';
import { AWAY, TOLD } from './notes.mjs';
import { takeTurn } from './turn.mjs';

const MINUTE = 60_000;
const VOICEMAIL = 15_000; // a slow voicemail is left as text
const COPY = 'without-you-';

/** How the names of this home's copies begin, so that two homes can't clear away each other's. */
export const copiesOf = (home) => `${COPY}${createHash('sha256').update(home).digest('hex').slice(0, 4)}-`;
const newCopyName = (home) => copiesOf(home) + randomBytes(3).toString('hex');
const newId = () => `w${new Date().toISOString().replace(/\D/g, '').slice(0, 14)}-${randomBytes(2).toString('hex')}`;

/**
 * paths is the home's own, sprites comes from createSprites, voice from createVoice and box from createBox.
 * before(tell) comes first of all, and is where the notes are read. wrote names the jobs whose missing line
 * should be in the notes: any that isn't by then goes in the copy's. told names the ones you'll tell Keith
 * in person: he hears those in the copy, and nowhere else. longest is the time allowed before the copy is
 * destroyed. Gives the recorded week, even for one that failed. Listeners hear a last event,
 * `record`, with what is not in the others.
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
  paths, sprites, voice, box, before, wrote = [], told = [], emit = () => {}, copyName, longest = 4.5 * MINUTE,
}) {
  const home = await readJson(paths.home);
  const week = await readJson(paths.week);
  const answers = await readJson(paths.answers);
  copyName ??= newCopyName(home.name);
  if (!copyName.startsWith(COPY) || copyName === home.name) throw new Error(`${copyName} is not a name for a copy.`);
  if (!existsSync(paths.marker)) throw new Error('This is not marked as the home, so nothing was copied.');
  const [lines, spoken] = [wrote, told].map((jobs) => jobs.map((job) => answers[job]?.line));
  if ([...lines, ...spoken].includes(undefined)) throw new Error('There is no line to write for one of those jobs.');

  const id = newId();
  const folder = join(paths.weeks, id);
  const started = Date.now();
  const left = () => Math.max(started + longest - Date.now(), 1000);
  const events = [];
  let asked = 0;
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
    const { asked: count, ...event } = JSON.parse(line);
    asked = count ?? asked;
    tell(await withVoice(event));
    if (event.type === 'check' && !event.refused) throw new Error(`The copy could still reach ${event.what}.`);
  }

  const asRoot = (...argv) => sprites.exec(copyName, argv, { user: 'root', timeout: left(), onLine: hear });
  const asKeith = (...argv) => asRoot('runuser', '-u', 'keith', '--', ...argv);

  await sprites.stayAwake?.(home.name, 2 * longest).catch(() => {}); // a help, not a must
  await clearCopies({ sprites, home: home.name }).catch(() => {}); // it is our turn, so any there are were left behind

  try {
    if (before) await step('notes', () => before(tell));
    const written = new Set((await readNotes(paths.notes)).flatMap(({ text }) => text.split('\n')).map((line) => line.trim()));
    const missing = lines.filter((line) => !written.has(line));

    await step('lock', () => writeJson(paths.locks, lockUp(week, answers), 0o600));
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

    await step('take you out', () => asRoot('/opt/week/bin/take-you-out', copyName));
    if (missing.length) await step('write', () => asRoot(...addToNote(AWAY, missing)));
    if (spoken.length) await step('tell him', () => asRoot(...addToNote(TOLD, spoken)));
    await step('week', () => asKeith('/opt/week/bin/node', '/opt/week/bin/live.mjs', ...(box ? [box.address] : [])));
  } catch (error) {
    tell({ type: 'failed', step: error.step, error: plainWords(error) });
  } finally {
    if (mayExist) {
      await step('destroy', () => sprites.destroy(copyName), { type: 'destroyed', name: copyName })
        .catch((error) => tell({ type: 'failed', step: 'destroy', error: plainWords(error) }));
    }
  }

  const record = {
    id,
    kind: sprites.pretend || (process.env.WEEK_GATEWAY || home.gateway) !== GATEWAY ? 'rehearsal' : 'real',
    started: new Date(started).toISOString(),
    ended: new Date().toISOString(),
    home: home.name,
    copy: copyName,
    model: home.model,
    voice: voice?.voice ?? null,
    asked,
    standin: week.standin,
    jobs: week.jobs,
    wrote,
    told,
    events,
    questions: questionsFor(events, answers, await readTold(paths.told)),
  };
  await writeJson(join(folder, 'week.json'), record);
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

/** For every window that went dark: did you ever tell me? Then you are asked whether to write it down. */
function questionsFor(events, answers, told) {
  return events.filter(({ type }) => type === 'dark').flatMap(({ job }) => {
    const { told: id, line, inPerson } = answers[job];
    const memory = told.find((one) => one.id === id);
    return memory && line ? [{ job, on: memory.on, said: memory.said, line, ...(inPerson && { inPerson }) }] : [];
  });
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
