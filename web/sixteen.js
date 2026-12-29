// Summarises the 16 recorded weeks (one for every mix of the four missing lines) straight from week.json.
// Shared by the public page and by test/web-sixteen.test.mjs so the page cannot disagree with the recordings.
import { backBy, dayAndTime } from './words.js';

export const FOUR = ['wifi', 'engineer', 'school', 'safe'];

export const LADDER_STEPS = [
  { label: 'Nothing more', wrote: [] },
  { label: 'The wifi', wrote: ['wifi'] },
  { label: 'And the engineer', wrote: ['wifi', 'engineer'] },
  { label: 'And the school', wrote: ['wifi', 'engineer', 'school'] },
  { label: 'And the safe', wrote: ['wifi', 'engineer', 'school', 'safe'] },
];

/** Storage key for any subset of the four missing lines: "first" or "second/a_b". */
export function runKey(wrote = []) {
  const sorted = [...new Set(wrote)].sort();
  return sorted.length ? `second/${sorted.join('_')}` : 'first';
}

/** All 16 subsets of FOUR, in natural order (0 lines to 4 lines). */
export function allSubsets(items = FOUR) {
  const out = [[]];
  for (const item of items) {
    for (const prev of [...out]) out.push([...prev, item]);
  }
  return out;
}

/**
 * Works out the result of one recorded week straight from its events.
 * Jobs with `why === "no answer"` were not tested and do not decide when you have to be back.
 */
export function summarizeRun(week) {
  const ends = new Map();
  for (const event of week.events ?? []) {
    if (event.type === 'lit' || event.type === 'dark') ends.set(event.job, event);
  }
  const lit = [];
  const dark = [];
  const unanswered = [];
  for (const job of week.jobs ?? []) {
    const end = ends.get(job.id);
    if (!end || end.type === 'lit') {
      if (end) lit.push(job);
    } else if (end.why === 'no answer') {
      unanswered.push(job);
    } else {
      dark.push(job);
    }
  }
  const backAt = dark.length ? backBy(dark) : null;
  return {
    key: runKey(week.wrote ?? []),
    wrote: [...(week.wrote ?? [])],
    kind: week.kind,
    started: week.started,
    model: week.model,
    asked: week.asked,
    total: (week.jobs ?? []).length,
    lit: lit.map(({ id }) => id),
    dark: dark.map(({ id }) => id),
    unanswered: unanswered.map(({ id }) => id),
    backAt,
    backText: backAt ? dayAndTime(backAt) : 'not at all this week',
    free: !backAt,
  };
}

/** Builds the five-row progression table directly from the recorded runs map (`key -> week`). */
export function ladderOf(runs) {
  return LADDER_STEPS.map((step) => {
    const key = runKey(step.wrote);
    const week = runs.get(key);
    if (!week) throw new Error(`Missing recorded run: ${key}`);
    return { ...step, ...summarizeRun(week) };
  });
}
