import assert from 'node:assert/strict';
import { test } from 'node:test';
import { instructions, question } from '../lib/keith.mjs';
import { liveTheWeek } from '../lib/standin.mjs';

const week = {
  standin: { name: 'Keith', who: 'your brother-in-law' },
  jobs: [{ id: 'shed', title: 'Open the shed', task: 'What is the code?', asks: [{ key: 'code', label: 'Code', kind: 'code' }] }],
};
const notes = [{ name: 'shed.txt', text: 'The shed   code is\n77A.\nThe other one: you know.' }];
const good = { can: true, answer: { code: '77A' }, from: [{ note: 'shed.txt', quote: 'the shed code is 77A' }], call: null, stuck: null };
const rings = { can: false, answer: null, from: [], call: "It's Keith. Which shed?", stuck: { note: 'shed.txt', quote: 'you know' } };

/** Lives the week with these replies in turn. An Error is thrown, not returned. */
async function live(replies, { right = '77A', of = week } = {}) {
  const events = [];
  const prompts = [];
  const tried = [];
  await liveTheWeek({
    week: of,
    notes,
    emit: (event) => events.push(event),
    async think(request) {
      prompts.push(request);
      const reply = replies[prompts.length - 1];
      if (reply instanceof Error) throw reply;
      return reply;
    },
    async tryLock(job, answer) {
      tried.push(answer.code);
      return answer.code === right ? { opens: true, says: 'It opens.' } : { opens: false, left: 3 - tried.length };
    },
  });
  return { events, prompts, tried, end: events.find(({ type }) => type === 'lit' || type === 'dark') };
}

test('a right answer with a real line lights the window, and a clean week ends with a goodbye', async () => {
  const { events } = await live([good, { call: 'All done.' }]);
  assert.deepEqual(events, [
    { type: 'start', job: 'shed' },
    { type: 'try', job: 'shed', answer: { code: '77A' }, opens: true, left: 2 },
    { type: 'lit', job: 'shed', says: 'It opens.', from: good.from },
    { type: 'over', lit: 1, dark: 0, asked: 2 },
    { type: 'bye', call: 'All done.' },
  ]);
});

test('no help in the notes means a voicemail and the line that let him down', async () => {
  const { events, tried } = await live([rings]);
  assert.deepEqual(events.slice(1), [
    { type: 'dark', job: 'shed', why: 'called', call: rings.call, stuck: rings.stuck },
    { type: 'over', lit: 0, dark: 1, asked: 1 },
  ]);
  assert.equal(tried.length, 0);
});

test('an invented line is never shown, and never earns a try', async () => {
  const invented = { note: 'shed.txt', quote: 'the code is 77A, honest' };
  const ringing = await live([{ ...rings, stuck: invented }]);
  assert.equal(ringing.end.stuck, undefined);

  const guessing = await live([{ ...good, from: [invented] }, { ...good, from: [] }, rings]);
  assert.equal(guessing.tried.length, 0);
  assert.equal(guessing.end.type, 'dark');
  assert.match(guessing.prompts[1].prompt, /not in the notes/);
  assert.match(guessing.prompts[2].prompt, /"can" is now false/);

  const mixed = await live([{ ...good, from: [invented, ...good.from] }, { call: 'Bye.' }]);
  assert.deepEqual(mixed.end.from, good.from);
});

test('three wrong answers and he is locked out, with a voicemail', async () => {
  const wrong = (code) => ({ ...good, answer: { code } });
  const { end, tried, prompts, events } = await live([wrong('1'), wrong('2'), wrong('3'), rings]);
  assert.deepEqual(tried, ['1', '2', '3']);
  assert.deepEqual(events.filter(({ type }) => type === 'try').map(({ left }) => left), [2, 1, 0]);
  assert.equal(end.why, 'locked out');
  assert.equal(end.call, rings.call);
  assert.match(prompts[1].prompt, /2 tries left/);
  assert.match(prompts[2].prompt, /one try left/);
});

test('a model that fails or talks rubbish gets one more chance, then the window is dark with no call', async () => {
  const saved = await live([new Error('busy'), rings]);
  assert.equal(saved.end.why, 'called');
  for (const rubbish of [new Error('busy'), null, {}, { can: true, answer: {} }, { can: false, call: ' ' }, 'yes']) {
    const { end, prompts } = await live([rubbish, rubbish]);
    assert.deepEqual(end, { type: 'dark', job: 'shed', why: 'no answer', call: null });
    assert.equal(prompts.length, 2);
  }
});

test('he remembers what he has already rung about', async () => {
  const two = { ...week, jobs: [week.jobs[0], { ...week.jobs[0], id: 'gate', title: 'Open the gate' }] };
  const { prompts } = await live([rings, rings], { of: two });
  assert.match(prompts[0].prompt, /first job/);
  assert.match(prompts[1].prompt, /Open the shed \(you rang: "It's Keith\. Which shed\?"\)/);
});

test('if the lock itself is broken the week stops', async () => {
  const run = liveTheWeek({ week, notes, emit() {}, think: async () => good, tryLock: async () => { throw new Error('no lock'); } });
  await assert.rejects(run, /no lock/);
});

test('what Keith is told gives away nothing about the made-up house', () => {
  const said = instructions(week.standin);
  assert.doesNotMatch(said, /wifi|boiler|dave|alarm|safe\b|tablet|insur|pelican|laptop|you know/i);
  assert.match(question({ notes, job: week.jobs[0] }), /=== shed\.txt ===[\s\S]+=== end of the notes ===/);
});
