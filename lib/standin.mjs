// Keith's week. He gets the notes and the jobs, and he tries. The model only ever proposes: a job is
// done when its lock opens and the line he quoted is really in the notes.
import { reallySays } from './house.mjs';
import { GOODBYE_SHAPE, goodbye, instructions, question, remarks, replyShape } from './keith.mjs';

const TRIES = 3;

const words = (value) => (typeof value === 'string' || typeof value === 'number' ? String(value).trim() : '');

/** Is this a reply we can use? Either every blank is filled in, or there is a voicemail. */
function makesSense(reply, job, mustRing) {
  if (!reply || typeof reply !== 'object') return false;
  if (reply.can === true && !mustRing) return job.asks.every(({ key }) => words(reply.answer?.[key]));
  return reply.can === false && words(reply.call) !== '';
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

      // No line from the notes, no go at the lock: a lucky guess must not count.
      const from = [reply.from].flat().filter((line) => line && reallySays(notes, line)).map(({ note, quote }) => ({ note, quote }));
      if (!from.length) {
        mustRing = ++unproven === 2;
        remark = mustRing ? remarks.giveUp : remarks.notInNotes;
        continue;
      }

      const answer = Object.fromEntries(job.asks.map(({ key }) => [key, words(reply.answer[key])]));
      const result = await tryLock(job.id, answer);
      tries++;
      const left = result.left ?? TRIES - tries;
      emit({ type: 'try', job: job.id, answer, opens: result.opens, left });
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
