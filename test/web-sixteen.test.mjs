// Verifies the "244 things, 16 runs, 4 missing lines" result straight from demo/told.jsonl and web/recorded/.
// If new real recordings replace the rehearsals, this test guarantees the page's table still matches the files.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { allSubsets, FOUR, ladderOf, runKey, summarizeRun } from '../web/sixteen.js';

const ROOT = new URL('..', import.meta.url);

test('the family told its agent 244 things, and all 16 recorded mixes exist and match the ladder', async () => {
  const told = (await readFile(new URL('demo/told.jsonl', ROOT), 'utf8')).trim().split('\n').filter(Boolean);
  assert.equal(told.length, 244);

  const runs = new Map();
  for (const subset of allSubsets(FOUR)) {
    const key = runKey(subset);
    const week = JSON.parse(await readFile(new URL(`web/recorded/${key}/week.json`, ROOT), 'utf8'));
    runs.set(key, week);
    const sum = summarizeRun(week);
    assert.deepEqual([...sum.wrote].sort(), [...subset].sort(), key);
    assert.equal(sum.lit.length + sum.dark.length + sum.unanswered.length, sum.total, key);
    for (const id of FOUR) {
      if (subset.includes(id)) assert.ok(sum.lit.includes(id), `${key}: expected ${id} lit`);
      else assert.ok(sum.dark.includes(id), `${key}: expected ${id} dark`);
    }
  }
  assert.equal(runs.size, 16);

  const ladder = ladderOf(runs);
  assert.deepEqual(ladder.map(({ label, backText }) => [label, backText]), [
    ['Nothing more', 'Monday at 18:10'],
    ['The wifi', 'Tuesday at 19:30'],
    ['And the engineer', 'Thursday at 15:15'],
    ['And the school', 'Sunday at 09:00'],
    ['And the safe', 'not at all this week'],
  ]);
});

test('an untested job ("no answer") does not decide when you have to be back', () => {
  const fake = {
    kind: 'real',
    wrote: [],
    jobs: [
      { id: 'wifi', at: '2027-01-04T18:10', short: 'wifi', title: 'Get on the wifi' },
      { id: 'school', at: '2027-01-07T15:15', short: 'school', title: 'Pick Mia up' },
    ],
    events: [
      { type: 'dark', job: 'wifi', why: 'no answer' },
      { type: 'dark', job: 'school', why: 'called' },
    ],
  };
  const sum = summarizeRun(fake);
  assert.deepEqual(sum.unanswered, ['wifi']);
  assert.deepEqual(sum.dark, ['school']);
  assert.equal(sum.backText, 'Thursday at 15:15');
});
