// Keith's week. He gets the notes and the jobs, and he tries. The model only ever proposes: a job is
// done when its lock opens and the lines he copied really are in the notes and back the answer up.
// The same goes for the agent itself, when it does the jobs with you still there.
import { flat, reallySays } from './house.mjs';
import { everyJob, GOODBYE_SHAPE, goodbye, instructions, question, remarks, replyShape, TOGETHER, TOGETHER_SHAPE } from './keith.mjs';
import { holds } from './locks.mjs';

const TRIES = 3;

const words = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

/** Is this a reply we can use? Either every blank is filled in, or there is a voicemail. */
function makesSense(reply, job, mustRing) {
  if (!reply || typeof reply !== 'object') return false;
  if (reply.can === true && !mustRing) return job.asks.every(({ key }) => words(reply.answer?.[key]));
  return reply.can === false && words(reply.call) !== '';
}

const inNotes = (notes, claimed) => [claimed].flat().filter((line) => line && reallySays(notes, line))
  .map(({ note, quote }) => ({ note, quote }));

/** Of the lines he says he used, the ones that really are in the notes: whole ones, or at least three words. */
export const realLines = (notes, claimed) => inNotes(notes, claimed).filter(({ quote }) => flat(quote).split(' ').length > 2
  || notes.some(({ text }) => text.split('\n').some((line) => flat(line) === flat(quote))));

/**
 * The lines that back up an answer, or null if they don't. If the answer is written somewhere in the
 * notes, one of them has to be where. If it isn't, he worked it out, and that takes two at least.
 */
export function proof(notes, { asks }, answer, claimed) {
  const lines = inNotes(notes, claimed);
  const backedUp = asks.every(({ key, kind }) => {
    const says = (text) => holds(text, kind, answer[key]);
    if (notes.some(({ text }) => says(text))) return lines.some(({ quote }) => says(quote));
    return new Set(realLines(notes, claimed).map(({ quote }) => flat(quote))).size > 1;
  });
  return backedUp ? lines : null;
}

/**
 * The jobs while you are still there, all in one go, with a second go at any that didn't open. Gives the
 * windows it lit, each with the note its answer was in, and the ones that stayed dark.
 */
export async function together({ week, notes, think, tryLock }) {
  const lit = [];
  const left = () => week.jobs.filter(({ id }) => !lit.some(({ job }) => job === id));
  let asked = 0;
  for (let go = 0; go < 2 && left().length; go++) {
    asked++;
    const reply = await think({ system: TOGETHER, prompt: everyJob({ notes, jobs: left() }), schema: TOGETHER_SHAPE, max: 8000 }).catch(() => null);
    for (const { job: id, from, form } of (Array.isArray(reply?.jobs) ? reply.jobs : []).filter(Boolean)) {
      const job = left().find((one) => one.id === id);
      const filled = new Map((Array.isArray(form) ? form : []).map((blank) => [blank?.key, words(blank?.value)]));
      if (!job?.asks.every(({ key }) => filled.get(key))) continue;
      const answer = Object.fromEntries(job.asks.map(({ key }) => [key, filled.get(key)]));
      const lines = proof(notes, job, answer, from);
      if (!lines || !(await tryLock(id, answer)).opens) continue;
      const [{ key, kind }] = job.asks;
      lit.push({ job: id, note: (lines.find(({ quote }) => holds(quote, kind, answer[key])) ?? lines[0]).note });
    }
  }
  return { type: 'together', lit, dark: left().map(({ id }) => id), asked };
}

export async function liveTheWeek({ week, notes, think, tryLock, emit }) {
  const system = instructions(week.standin);
  const earlier = [];
  let asked = 0;

  /** Ask the model, and once more if it fails or answers rubbish. null means it had its chance. */
  async function ask(request, usable) {
    for (let go = 0; go < 2; go++) {
      asked++;
      const reply = await think({ system, ...request }).catch(() => null);
      if (usable(reply)) return reply;
    }
    return null;
  }

  async function live(job) {
    const dark = (why, reply) => {
      const stuck = reply?.stuck;
      return {
        type: 'dark', job: job.id, why, call: reply ? words(reply.call) : null,
        ...(stuck && reallySays(notes, stuck) && { stuck: { note: stuck.note, quote: stuck.quote } }),
      };
    };
    let tries = 0;
    let unproven = 0;
    let remark = '';
    let mustRing = false;

    for (;;) {
      const reply = await ask(
        { prompt: question({ notes, job, earlier, remark }), schema: replyShape(job) },
        (r) => makesSense(r, job, mustRing),
      );
      if (!reply) return dark('no answer');
      if (!reply.can) return dark(tries === TRIES ? 'locked out' : 'called', reply);

      // Without lines that back it up he gets no go at the lock.
      const answer = Object.fromEntries(job.asks.map(({ key }) => [key, words(reply.answer[key])]));
      const from = proof(notes, job, answer, reply.from);
      if (!from) {
        mustRing = ++unproven === 2;
        remark = mustRing ? remarks.giveUp : remarks.notBackedUp(answer);
        continue;
      }

      const result = await tryLock(job.id, answer);
      tries++;
      const left = result.left ?? TRIES - tries;
      emit({ type: 'try', job: job.id, from, answer, opens: result.opens, left });
      if (result.opens) return { type: 'lit', job: job.id, says: result.says, from };
      mustRing = left === 0;
      if (mustRing) tries = TRIES;
      remark = mustRing ? remarks.lockedOut(answer) : remarks.wrong(answer, left);
    }
  }

  for (const job of week.jobs) {
    emit({ type: 'start', job: job.id });
    const end = await live(job);
    emit(end);
    earlier.push({ title: job.title, lit: end.type === 'lit', call: end.call });
  }

  const dark = earlier.filter(({ lit }) => !lit).length;
  const last = dark ? null : await ask({ prompt: goodbye(week), schema: GOODBYE_SHAPE }, (r) => words(r?.call) !== '');
  emit({ type: 'over', lit: earlier.length - dark, dark, asked });
  if (last) emit({ type: 'bye', call: words(last.call) });
}
