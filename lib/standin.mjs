// Keith's week. He gets the notes and the jobs, and he tries. The model only ever proposes: a job is
// done when its lock opens and the lines he copied really are in the notes and back the answer up.
// The same goes for the agent itself, when it does the jobs with you still there.
import { flat, reallySays } from './house.mjs';
import {
  CALL_SHAPE, everyJob, goodbye, him, instructions, question, remarks, replyShape, ringing, TOGETHER, TOGETHER_SHAPE, voicemail,
} from './keith.mjs';
import { holds, tidy } from './locks.mjs';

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

const plain = (text) => flat(text).replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Does a voicemail only put words in a note that are there? If no line let him down, no note says anything. */
export function honest(text, notes, stuck) {
  const quoted = [...text.matchAll(/(?<![\p{L}\p{N}])["'“‘](?=\S)([^"“”]+?)["'”’](?![\p{L}\p{N}])/gu)].map(([, inside]) => plain(inside));
  if (quoted.length) return quoted.every((piece) => notes.some((note) => ` ${plain(note.text)} `.includes(` ${piece} `)));
  return !!stuck || text.split(/(?<=[.?!])\s+/).every((sentence) => !/\bnotes? (just |only )?(says?|said)\b|\bsays? the notes?\b|\bit says\b/i.test(sentence)
    || /\b(no|not|nothing|never|nobody|nowhere)\b|n['’]t\b/i.test(sentence));
}

/**
 * The voicemail he picked, or one of the others he wrote if it makes up what a note says, ends on a joke he has
 * made before, or says the notes don't mention what the line that let him down is about. "" if they all make something up.
 */
export function bestCall({ call, drafts }, { earlier = [], notes, stuck }) {
  const ending = (text) => plain(text.split(/(?<=[.?!])\s+/).at(-1).replace(/n['’]t\b/g, ' not'));
  const made = new Set(earlier.map((one) => one.call).filter(Boolean).map(ending));
  const usable = [call, ...(Array.isArray(drafts) ? drafts : [])].map(words).filter((text) => text && honest(text, notes, stuck));
  const fresh = usable.filter((text) => !made.has(ending(text)));
  return fresh.find((text) => !stuck || !/\bmention/i.test(text)) ?? fresh[0] ?? usable[0] ?? '';
}

/** What he says when every voicemail he wrote makes something up. */
export const plainCall = ({ name }) => `It's ${name}. I've been through the notes, and I still can't tell.`;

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
    let rang = false;
    let call = '';
    await ask({
      system: ringing(week.standin), prompt: voicemail({ standin: week.standin, job, stuck, tried, earlier }), schema: CALL_SHAPE,
    }, (reply) => {
      if (!words(reply?.call)) return false;
      rang = true;
      call = bestCall(reply, { earlier, notes, stuck });
      return call !== '';
    });
    if (!rang) return noAnswer(job);
    return { type: 'dark', job: job.id, why, call: call || plainCall(week.standin), ...(stuck && { stuck }) };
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
      // The same thing again means he has nothing else to try.
      if (tried.some((old) => job.asks.every(({ key, kind }) => tidy(kind, old[key]) === tidy(kind, answer[key])))) return ring(job, 'called', from, tried);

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
    earlier.push({ title: job.title, lit: end.type === 'lit', call: end.call, unanswered: end.why === 'no answer' });
  }

  const dark = earlier.filter(({ lit }) => !lit).length;
  const last = dark ? null : await ask({ system: him(week.standin), prompt: goodbye(week), schema: CALL_SHAPE }, (r) => words(r?.call) !== '');
  const unanswered = earlier.filter((one) => one.unanswered).length; // dark as well, but that's no fault of the notes
  emit({ type: 'over', lit: earlier.length - dark, dark, ...(unanswered && { unanswered }), asked });
  if (last) emit({ type: 'bye', call: words(last.call) });
}
