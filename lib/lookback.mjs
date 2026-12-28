// A window has just gone dark: did you ever tell me? It looks through everything you've said for three
// things at once: the stand-in's voicemail, what he's facing, and what the form asks for. The agent has no
// list of answers to look at, so it tries what it finds on the job's own lock until something opens it.
import { open, readings, tidy } from './locks.mjs';
import { recall } from './memory.mjs';

const MOST = 120; // tries for one job, at less than a tenth of a second each

/** Every way to fill in the form from one line, likeliest first. No two blanks get the same words. */
function fillings(said, asks) {
  let all = [{ place: 0, answer: {} }];
  for (const { key, kind } of asks) {
    all = all.flatMap(({ place, answer }) => readings(said, kind).slice(0, MOST)
      .filter((value) => !Object.values(answer).includes(value))
      .map((value, i) => ({ place: place + i, answer: { ...answer, [key]: value } })))
      .sort((a, b) => a.place - b.place).slice(0, MOST);
  }
  return all.map(({ answer }) => answer);
}

/** Would this line open a lock with this answer? Soon enough, that is: other lines get their tries too. */
export const findable = (said, asks, answer) => fillings(said, asks).slice(0, MOST / 3)
  .some((filling) => asks.every(({ key, kind }) => tidy(kind, filling[key]) === tidy(kind, answer[key])));

/** The line that would go in your notes: "Safe code: 4471". */
export const lineFor = (asks, answer) => asks.map(({ key, label }) => `${label}: ${answer[key]}`).join(', ');

/** Is this such a line, for one of these jobs, and does what it says open the lock? */
export async function opensALock(line, jobs, locks) {
  for (const { id, asks } of jobs) {
    const parts = line.split(', ');
    if (parts.length !== asks.length || !asks.every(({ label }, i) => parts[i].startsWith(`${label}: `))) continue;
    const answer = Object.fromEntries(asks.map(({ key, label }, i) => [key, parts[i].slice(label.length + 2)]));
    if (await open(asks, locks[id], answer) !== null) return true;
  }
  return false;
}

/** What to try, and from which line: the likeliest thing in every line, then the next two in each, then the rest. */
function inOrder(lines, asks) {
  const all = lines.map(({ said }) => fillings(said, asks));
  return [[0, 1], [1, 3], [3, MOST]].flatMap(([from, to]) => all.flatMap((ways, i) => ways.slice(from, to).map((answer) => [i, answer])))
    .slice(0, MOST);
}

/** What it searches for when he gets stuck: his voicemail, what he's facing, and what the form asks for. */
export const textsFor = ({ title, task, asks }, call) => [...(call ? [`${title}. ${call}`] : []), `${title}. ${task}`, asks.map(({ label }) => label).join(', ')];

/**
 * Tries what these lines say, best line first, until opens(answer) says yes. Gives each line's tries and what
 * opened the lock, if anything did: { tried: [[…], …], at, answer }.
 */
export async function tryLines(lines, asks, opens) {
  const tried = lines.map(() => []);
  for (const [at, answer] of inOrder(lines, asks)) {
    tried[at].push(Object.values(answer).join(', '));
    if (await opens(answer)) return { tried, at, answer };
  }
  return { tried };
}

/**
 * Gives { job, among, pinecone, hits } and, if a lock opened, { on, said, line, inPerson } from the line that
 * did it. pinecone says whether it answered, or this went by the words on this Sprite's own disk. hits are the
 * lines it tried, best first: what you said and when, the best place it got by its words and by its meaning,
 * the parts of it that were `tried`, and the one that `opens`, or null.
 */
export async function lookBack({ job, call, lock, told, memory }) {
  const { id, asks, inPerson } = job;
  const lines = await recall({ memory, told, texts: textsFor(job, call) });
  const { tried, at, answer } = await tryLines(lines, asks, async (way) => await open(asks, lock, way) !== null);
  const hits = lines.map(({ on, said, words, meaning }, i) => ({ on, said, words, meaning, tried: tried[i], opens: i === at ? tried[i].at(-1) : null }))
    .filter((hit) => hit.tried.length);
  return {
    job: id, among: told.length, pinecone: lines.some(({ meaning }) => meaning), hits,
    ...(answer && { on: lines[at].on, said: lines[at].said, line: lineFor(asks, answer), ...(inPerson && { inPerson }) }),
  };
}
