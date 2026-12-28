// Keith's week. He gets the notes and the jobs, and he tries. The model only ever proposes: a job is
// done when its lock opens and the lines he copied really are in the notes and back the answer up.
// The same goes for the agent itself, when it does the jobs with you still there.
import { flat, reallySays } from './house.mjs';
import {
  CALL_SHAPE, everyJob, GOODBYE_SHAPE, goodbye, him, instructions, question, remarks, replyShape, ringing, TOGETHER, TOGETHER_SHAPE, voicemail,
} from './keith.mjs';
import { holds } from './locks.mjs';

const TRIES = 3;

/** For a question that may go wrong: null, so that he's asked again. But if the day's calls are gone, the week is over. */
export const orNull = (error) => {
  if (error?.why === 'used up') throw error;
  return null;
};

const words = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

/** Is this a reply we can use? Either he can't, or every blank is filled in. */
const makesSense = (reply, job) => reply?.can === false
  || (reply?.can === true && job.asks.every(({ key }) => words(reply.answer?.[key])));

export const inNotes = (notes, claimed) => [claimed].flat().filter((line) => line && reallySays(notes, line))
  .map(({ note, quote }) => ({ note, quote }));

/** The voicemail he picked, or one of the others he wrote if it ends on a joke he has made before. */
export function freshCall({ call, drafts }, earlier) {
  const ending = (text) => flat(text.split(/(?<=[.?!])\s+/).at(-1)).replaceAll("n't", ' not').replace(/\W+/g, ' ');
  const made = new Set(earlier.map((one) => one.call).filter(Boolean).map(ending));
  return [call, ...(Array.isArray(drafts) ? drafts : [])].map(words).find((text) => text && !made.has(ending(text))) ?? words(call);
}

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
    const reply = await think({ system: TOGETHER, prompt: everyJob({ notes, jobs: left() }), schema: TOGETHER_SHAPE, max: 8000 }).catch(orNull);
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
  const earlier = [];
  let asked = 0;

  /** Ask the model, and once more if it fails or answers rubbish. null means it had its chance. */
  async function ask(request, usable) {
    for (let go = 0; go < 2; go++) {
      asked++;
      const reply = await think(request).catch(orNull);
      if (usable(reply)) return reply;
    }
    return null;
  }

  const noAnswer = (job) => ({ type: 'dark', job: job.id, why: 'no answer', call: null });

  /** He can't do it, so he rings. The line that let him down is only shown if it is really there. */
  async function ring(job, why, claimed, tried) {
    const [stuck] = inNotes(notes, claimed);
    const reply = await ask({
      system: ringing(week.standin), prompt: voicemail({ standin: week.standin, job, stuck, tried, earlier }), schema: CALL_SHAPE,
    }, (r) => words(r?.call) !== '');
    return reply ? { type: 'dark', job: job.id, why, call: freshCall(reply, earlier), ...(stuck && { stuck }) } : noAnswer(job);
  }

  async function live(job) {
    const tried = [];
    let remark = '';
    let again = false;

    for (let unproven = 0; ;) {
      const reply = await ask(
        { system: instructions(week.standin), prompt: question({ notes, job, remark }), schema: replyShape(job) },
        (r) => makesSense(r, job),
      );
      if (!reply) return noAnswer(job);
      if (!reply.can) {
        // He reads the notes twice before he rings, so that a dark window is the notes' fault and not his.
        if (again || tried.length) return ring(job, 'called', reply.stuck, tried);
        again = true;
        remark = remarks.lookAgain;
        continue;
      }

      // Without lines that back it up he gets no go at the lock.
      const answer = Object.fromEntries(job.asks.map(({ key }) => [key, words(reply.answer[key])]));
      const from = proof(notes, job, answer, reply.from);
      if (!from) {
        if (++unproven === 2) return ring(job, 'called', [reply.stuck, reply.from].flat(), tried);
        remark = remarks.notBackedUp(answer);
        continue;
      }

      const result = await tryLock(job.id, answer);
      tried.push(answer);
      const left = result.left ?? TRIES - tried.length;
      emit({ type: 'try', job: job.id, from, answer, opens: result.opens, left });
      if (result.opens) return { type: 'lit', job: job.id, says: result.says, from };
      if (left === 0) return ring(job, 'locked out', from, tried);
      remark = remarks.wrong(answer, left);
    }
  }

  for (const job of week.jobs) {
    emit({ type: 'start', job: job.id });
    const end = await live(job);
    emit(end);
    earlier.push({ title: job.title, lit: end.type === 'lit', call: end.call });
  }

  const dark = earlier.filter(({ lit }) => !lit).length;
  const last = dark ? null : await ask({ system: him(week.standin), prompt: goodbye(week), schema: GOODBYE_SHAPE }, (r) => words(r?.call) !== '');
  emit({ type: 'over', lit: earlier.length - dark, dark, asked });
  if (last) emit({ type: 'bye', call: words(last.call) });
}
