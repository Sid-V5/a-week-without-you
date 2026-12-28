import assert from 'node:assert/strict';
import { test } from 'node:test';
import { instructions, question, ringing, TOGETHER } from '../lib/keith.mjs';
import { bestCall, honest, liveTheWeek, plainCall, proof, together } from '../lib/standin.mjs';

const week = {
  standin: { name: 'Keith', who: 'your brother-in-law' },
  jobs: [{ id: 'shed', title: 'Open the shed', task: 'What is the code?', asks: [{ key: 'code', label: 'Code', kind: 'code' }] }],
};
const notes = [{ name: 'shed.txt', text: 'The shed   code is\n77A.\nThe other one: you know.' }];
const good = { can: true, answer: { code: '77A' }, from: [{ note: 'shed.txt', quote: 'the shed code is 77A' }], stuck: null };
const cannot = { can: false, answer: null, from: [], stuck: { note: 'shed.txt', quote: 'you know' } };
const rings = { drafts: ["It's Keith. Which shed?", 'Which one?', "'You know', it says. I don't."], call: "It's Keith. Which shed?" };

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
    { type: 'try', job: 'shed', from: good.from, answer: { code: '77A' }, opens: true, left: 2 },
    { type: 'lit', job: 'shed', says: 'It opens.', from: good.from },
    { type: 'over', lit: 1, dark: 0, asked: 2 },
    { type: 'bye', call: 'All done.' },
  ]);
});

test('no help in the notes means a voicemail and the line that let him down', async () => {
  const { events, tried, prompts } = await live([cannot, cannot, rings]);
  assert.deepEqual(events.slice(1), [
    { type: 'dark', job: 'shed', why: 'called', call: rings.call, stuck: cannot.stuck },
    { type: 'over', lit: 0, dark: 1, asked: 3 },
  ]);
  assert.equal(tried.length, 0);
  assert.match(prompts[1].prompt, /Before you ring, read every note once more/);
  assert.match(prompts[2].prompt, /can't do: Open the shed\nWhat is the code\?\n[^]*in the note "shed\.txt": "you know"/);
  assert.match(prompts[2].system, /voicemail/);
});

test('he reads the notes twice before he rings, and what he finds the second time counts', async () => {
  const { events } = await live([cannot, good, { call: 'All done.' }]);
  assert.deepEqual(events.map(({ type }) => type), ['start', 'try', 'lit', 'over', 'bye']);

  const wrong = { ...good, answer: { code: 'shed' } };
  const tried = await live([cannot, wrong, cannot, rings]);
  assert.deepEqual([tried.tried, tried.end.why, tried.prompts.length], [['shed'], 'called', 4], 'twice, not three times');
  assert.match(tried.prompts[3].prompt, /You tried "shed"\. It didn't work\./);
});

test('an invented line is never shown, and never earns a try', async () => {
  const invented = { note: 'shed.txt', quote: 'the code is 77A, honest' };
  const lost = await live([cannot, { ...cannot, stuck: invented }, rings]);
  assert.equal(lost.end.stuck, undefined);
  assert.match(lost.prompts[2].prompt, /The notes never mention it/);

  const guessing = await live([{ ...good, from: [invented] }, { ...good, from: [] }, rings]);
  assert.equal(guessing.tried.length, 0);
  assert.equal(guessing.end.type, 'dark');
  assert.match(guessing.prompts[1].prompt, /or aren't in the notes/);
  assert.match(guessing.prompts[2].system, /voicemail/);

  const mixed = await live([{ ...good, from: [invented, ...good.from] }, { call: 'Bye.' }]);
  assert.deepEqual(mixed.end.from, good.from);
});

test('a lucky guess earns no try: the lines he gives have to show the answer', async () => {
  for (const [answer, quote] of [
    ['77A', 'The other one'], // it is written, but not there
    ['1234', 'The shed   code is'], // written nowhere, and only one line
    ['1234', 'the'], // hardly a line at all
  ]) {
    const { tried, end, prompts } = await live([
      { ...good, answer: { code: answer }, from: [{ note: 'shed.txt', quote }] },
      { ...good, answer: { code: answer }, from: [{ note: 'shed.txt', quote }, { note: 'shed.txt', quote: ' THE ' }] },
      rings,
    ], { right: answer });
    assert.deepEqual(tried, [], `${answer} from "${quote}"`);
    assert.equal(end.type, 'dark');
    assert.match(prompts[1].prompt, /don't show it/);
  }
});

test('proof: where it is written, or two lines if he worked it out', () => {
  const folder = [
    { name: 'passwords.txt', text: "Laptop: kids' initials, then the year Biscuit was born.\nSafe: the usual four numbers" },
    { name: 'kids.txt', text: 'Mia, born 9 May 2014.\nJonah, born 30 September 2017.' },
    { name: 'vet.txt', text: 'Born 2019\nGive her half a tablet.' },
  ];
  const [laptop, safe, mia, jonah, born, tablet] = [
    ['passwords.txt', "Laptop: kids' initials, then the year Biscuit was born."], ['passwords.txt', 'Safe: the usual four numbers'],
    ['kids.txt', 'Mia, born 9 May 2014.'], ['kids.txt', 'Jonah, born 30 September 2017.'], ['vet.txt', 'Born 2019'], ['vet.txt', 'half a tablet'],
  ].map(([note, quote]) => ({ note, quote }));
  const job = (kind) => ({ asks: [{ key: 'a', kind }] });
  const isProof = (kind, a, ...lines) => !!proof(folder, job(kind), { a }, lines);

  assert.equal(isProof('exact', 'mj2019', laptop, mia, jonah, born), true);
  assert.equal(isProof('exact', 'mj2019', laptop, born), true, 'a whole line counts, however short');
  assert.equal(isProof('exact', 'mj2019', laptop), false);
  assert.equal(isProof('exact', 'mj2019', laptop, laptop), false, 'the same line twice is one line');
  assert.equal(isProof('exact', 'mj2019', laptop, { note: 'kids.txt', quote: 'May' }), false, 'a scrap is not a line');
  assert.equal(isProof('exact', 'mj2019', laptop, { ...born, note: 'kids.txt' }), false, 'the right words in the wrong note');
  assert.equal(isProof('code', '1234', safe), false);
  assert.equal(isProof('number', '0.5', tablet), true, 'read the way the lock reads it');
  assert.equal(isProof('number', '0.5', laptop, mia), false, 'it is written somewhere, so that line is wanted');
  assert.equal(isProof('number', '0.5'), false);
  assert.deepEqual(proof(folder, job('number'), { a: '0.5' }, [tablet, { note: 'vet.txt', quote: 'invented' }, null]), [tablet]);
});

test('the same wrong answer twice is one try, and then he rings', async () => {
  const wrong = { ...good, answer: { code: 'shed' } };
  const { end, tried } = await live([wrong, { ...good, answer: { code: 'SHED' } }, rings]);
  assert.equal(tried.length, 1);
  assert.deepEqual([end.type, end.why, end.stuck.note], ['dark', 'called', good.from[0].note]);
});

test('three wrong answers and he is locked out, with a voicemail', async () => {
  const wrong = (code) => ({ ...good, answer: { code } }); // each is in the line he gives
  const { end, tried, prompts, events } = await live([wrong('shed'), wrong('code'), wrong('is'), rings]);
  assert.deepEqual(tried, ['shed', 'code', 'is']);
  assert.deepEqual(events.filter(({ type }) => type === 'try').map(({ left }) => left), [2, 1, 0]);
  assert.deepEqual(end, { type: 'dark', job: 'shed', why: 'locked out', call: rings.call, stuck: good.from[0] }, 'what misled him is what let him down');
  assert.match(prompts[1].prompt, /2 tries left/);
  assert.match(prompts[2].prompt, /one try left/);
  assert.match(prompts[3].prompt, /You tried "shed", then "code", then "is"/);
});

test('a model that fails or talks rubbish gets one more chance, then the window is dark with no call', async () => {
  const saved = await live([new Error('busy'), cannot, cannot, null, rings]);
  assert.equal(saved.end.why, 'called');
  const silent = { type: 'dark', job: 'shed', why: 'no answer', call: null };
  for (const rubbish of [new Error('busy'), null, {}, { can: true, answer: {} }, { can: true }, 'yes']) {
    const { end, prompts } = await live([rubbish, rubbish]);
    assert.deepEqual(end, silent);
    assert.equal(prompts.length, 2);
  }
  for (const rubbish of [new Error('busy'), null, { call: ' ' }, { drafts: ['Hello?'] }]) {
    assert.deepEqual((await live([cannot, cannot, rubbish, rubbish])).end, silent, 'no voicemail is ever made up');
  }
});

test('he remembers what he has already rung about', async () => {
  const two = { ...week, jobs: [week.jobs[0], { ...week.jobs[0], id: 'gate', title: 'Open the gate' }] };
  const { prompts, events } = await live([cannot, cannot, rings, cannot, cannot, rings], { of: two });
  assert.match(prompts[2].prompt, /first job[^]*Start with "It's Keith\."/);
  assert.match(prompts[5].prompt, /Open the shed \(you rang: "It's Keith\. Which shed\?"\)[^]*Don't give your name again/);
  assert.deepEqual(events.filter(({ type }) => type === 'dark').map(({ call }) => call), [rings.call, 'Which one?'], 'nor does he end on the same joke');
});

test('a joke he has made before is swapped for another he wrote, if he wrote one', () => {
  const earlier = [{ call: "It's Keith. 'You know', says the note. I don't." }, { call: undefined }];
  const again = "I'm at the gate. 'You have it', it says. I do not.";
  const has = [{ name: 'gate.txt', text: 'The gate: you have it.' }];
  assert.equal(bestCall({ call: again, drafts: [again, ' ', 'Nobody has it.'] }, { earlier, notes: has }), 'Nobody has it.');
  assert.equal(bestCall({ call: again, drafts: [again] }, { earlier, notes: has }), again);
  assert.equal(bestCall({ call: again }, { notes: has }), again);
});

test('he doesn\'t say the notes never mention it when a line about it let him down', () => {
  const has = [{ name: 'kids.txt', text: 'The office will ask for the collection word. You have it.' }];
  const denies = 'They want the collection word. The note doesn\'t mention it.';
  const quotes = '\'You have it\', says the note. I\'ve checked my pockets.';
  const reply = { call: denies, drafts: [denies, quotes] };
  assert.equal(bestCall(reply, { notes: has, stuck: { note: 'kids.txt', quote: 'You have it.' } }), quotes);
  assert.equal(bestCall({ call: denies }, { notes: has, stuck: { note: 'kids.txt', quote: 'You have it.' } }), denies, 'better than nothing');
  assert.equal(bestCall({ call: denies, drafts: [quotes] }, { notes: has }), denies);
});

test('he never puts words in a note that aren\'t there', async () => {
  const has = [{ name: 'a.txt', text: 'Motor: it\'s the usual   one.\nSpare key - ask Pam' }];
  const line = { note: 'a.txt', quote: 'ask Pam' };
  for (const [text, stuck] of [
    ["The tap's dry. 'It's the usual one', says the note. They all look usual.", line],
    ['I\'m at the vet\'s with the kids\' rabbit. “Ask Pam,” it says. Pam is out.', line],
    ['The note says to ask Pam. I don\'t know a Pam.', line],
    ['There\'s a goat. The notes don\'t mention a goat.', null],
    ['They want a number. The note says nothing about a number.', null],
  ]) assert.equal(honest(text, has, stuck), true, text);
  for (const [text, stuck] of [
    ["Locked out. 'The spare is hidden', says the note. I have looked.", line],
    ['"Ask Pam", says one note. "Ask Bob", says the other.', line],
    ['The note says ask the neighbour. There are forty.', null],
    ['She\'s hungry. She likes it warm, says the note.', null],
  ]) assert.equal(honest(text, has, stuck), false, text);

  const madeUp = { call: "'Ask Bob', it says. Bob who?", drafts: ["'Ask Bob', it says. Not him again."] };
  const { end, prompts } = await live([cannot, cannot, madeUp, madeUp]);
  assert.deepEqual([end.call, prompts.length], [plainCall(week.standin), 4], 'asked twice, and then he keeps it plain');
  assert.equal((await live([cannot, cannot, { ...madeUp, drafts: ["'You know', it says. I don't."] }])).end.call, "'You know', it says. I don't.");
});

test('with you still there: everything at once, a second go at what didn\'t open, and the same proof as Keith', async () => {
  const jobs = ['shed', 'gate', 'loft'].map((id) => ({ ...week.jobs[0], id }));
  const yours = { name: 'what you told me', text: '2026-02-02: the gate is 12B, and the loft is 9' };
  const line = { note: yours.name, quote: 'the gate is 12B, and the loft is 9' };
  const form = (value) => [{ key: 'code', value }];
  const prompts = [];
  const replies = [
    { jobs: [
      { job: 'shed', from: good.from, form: form('77A') },
      { job: 'gate', from: [{ note: yours.name, quote: 'the gate is 12B, honest' }], form: form('12B') }, // an invented line
      { job: 'loft', from: [line], form: form('12B') }, // the wrong number
      { job: 'cellar', from: [line], form: form('9') }, null, { job: 'gate', form: 'x' },
    ] },
    { jobs: [{ job: 'gate', from: [line], form: form('12B') }] },
  ];
  const right = { shed: '77A', gate: '12B', loft: '9' };
  const go = (think) => together({
    week: { ...week, jobs }, notes: [...notes, yours], think, tryLock: async (job, { code }) => ({ opens: code === right[job] }),
  });
  assert.deepEqual(await go(async (request) => (prompts.push(request), replies.shift())), {
    type: 'together', asked: 2, dark: ['loft'], lit: [{ job: 'shed', note: 'shed.txt' }, { job: 'gate', note: 'what you told me' }],
  });
  assert.match(prompts[0].prompt, /=== what you told me ===[^]*shed: Open the shed[^]*gate: [^]*loft: /);
  assert.doesNotMatch(prompts[1].prompt, /^shed: /m, 'only what is left');
  for (const rubbish of [null, {}, { jobs: 'x' }]) assert.equal((await go(async () => rubbish)).lit.length, 0);
  assert.equal((await go(async () => { throw new Error('busy'); })).dark.length, 3);
});

test('when the model has no calls left today the week stops, and nobody pretends he rang', async () => {
  const usedUp = Object.assign(new Error('none left'), { why: 'used up' });
  for (const replies of [[usedUp], [cannot, usedUp], [cannot, cannot, usedUp]]) await assert.rejects(live(replies), usedUp);
  await assert.rejects(together({ week, notes, think: async () => { throw usedUp; }, tryLock: async () => ({ opens: true }) }), usedUp);
});

test('if the lock itself is broken the week stops', async () => {
  const run = liveTheWeek({ week, notes, emit() {}, think: async () => good, tryLock: async () => { throw new Error('no lock'); } });
  await assert.rejects(run, /no lock/);
});

test('what Keith is told gives away nothing about the made-up house', () => {
  const said = instructions(week.standin) + ringing(week.standin) + TOGETHER;
  assert.doesNotMatch(said, /wifi|boiler|dave|alarm|safe\b|tablet|insur|pelican|laptop|you know/i);
  assert.match(question({ notes, job: week.jobs[0] }), /=== shed\.txt ===[\s\S]+=== end of the notes ===/);
});
