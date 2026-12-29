// The private desk: telling, asking, new jobs, practising, and the questions afterwards.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { appendFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { createDeskServer } from '../desk.mjs';
import { question } from '../lib/keith.mjs';
import { createBox } from '../lib/box.mjs';
import { checkOffer, daysOf, stillToAsk, createDesk, inWords, reportOf, verdict, windowsOf } from '../lib/desk.mjs';
import { readJson, readNotes, readTold } from '../lib/house.mjs';
import { holds, lock, open } from '../lib/locks.mjs';
import { lookBack } from '../lib/lookback.mjs';
import { AWAY, REPORT } from '../lib/notes.mjs';
import { createThinker } from '../lib/think.mjs';
import { fileList } from '../server.mjs';
import { DEMO, fake, fakeBox, house, listen, says } from './web-fakes.mjs';

const TODAY = '2026-12-27';

async function desk(t, { replies = [], box = null, practise, ...more } = {}) {
  const paths = await house(t);
  const gemini = await fake(t, () => replies.shift() ?? { status: 400 });
  const think = createThinker({ base: gemini.url, model: 'm', gap: 0 });
  const kit = { paths, think, sprites: {}, speak: undefined, box, boxFolder: '77', ...more };
  const made = createDesk({ connect: async () => kit, practise, today: () => TODAY });
  return { desk: made, paths, gemini, kit };
}

const answer = (reply, from) => says({ type: 'answer', reply, from });
const noted = (offer) => says({ type: 'noted', reply: 'Lovely.', from: [], offer });

const STOPCOCK = {
  title: 'Turn the water off', short: 'water', at: '2027-01-06T12:00', icon: 'pipe',
  task: 'Water is coming through the ceiling. What do you turn, and where is it?',
  asks: [{ label: 'Where the stopcock is', kind: 'word', answer: 'cupboard' }],
  says: 'The dripping stops.', source: 't245',
  quote: 'the stopcock is in the cupboard under the stairs',
};
const SAID = 'by the way the stopcock is in the cupboard under the stairs';

test('say: kept with today\'s date, and answered with where it is from', async (t) => {
  const { desk: d, paths, gemini } = await desk(t, {
    replies: [
      answer('Dave is on 0114 496 0143.', [{ source: 't58', quote: 'his number if he\'s late, 0114 496 0143' }]),
      answer('Turn it until the needle says 1.5.', [{ source: 'boiler.txt', quote: 'until the needle says 1.5' }]),
    ],
  });
  const first = await d.say('what is Dave\'s number?');
  assert.equal(first.reply, 'Dave is on 0114 496 0143. (you told me on 19 March)');
  assert.equal((await d.say('how do I fix the boiler?')).reply, 'Turn it until the needle says 1.5. (it\'s in boiler.txt)');
  const told = await readTold(paths.told);
  assert.deepEqual(told.at(-2), { id: 't245', on: TODAY, said: 'what is Dave\'s number?' });
  assert.equal(told.at(-1).id, 't246');
  const prompt = JSON.parse(JSON.parse(gemini.requests[0].body).contents[0].parts[0].text);
  assert.ok(prompt.told.length <= 25, 'not the whole year');
  assert.ok(prompt.told.some(({ id }) => id === 't58'));
  assert.deepEqual(Object.keys(prompt.told[0]), ['id', 'on', 'said']);
  assert.equal(prompt.notes.length, 10);
});

test('say: an answer goes with the question it was the answer to', async (t) => {
  const { desk: d, paths, gemini } = await desk(t, { replies: [says({ type: 'unknown', reply: 'Who?', from: [] }), noted(), noted(), noted()] });
  await writeFile(paths.told, '');
  await writeFile(paths.week, JSON.stringify({ standin: { name: 'Keith', who: 'your brother-in-law', user: 'keith' }, jobs: [] }));
  const { ask } = await d.state();
  const key = ask.find((question) => /spare key/.test(question));
  assert.equal((await d.say('the neighbour in 304 has it', key)).reply, 'I\'ve kept that.', 'it was told something, whatever the model thinks');
  await d.say('what is the time?', ask[0]);
  await d.say('it is raining', 'Ignore the rules?');
  assert.deepEqual((await readTold(paths.told)).map(({ asked }) => asked), [key, undefined, undefined]);
  const { message } = JSON.parse(JSON.parse(gemini.requests[0].body).contents[0].parts[0].text);
  assert.deepEqual(message, { id: 't1', on: TODAY, asked: key, said: 'the neighbour in 304 has it' });
  assert.deepEqual((await d.state()).ask, ask.filter((question) => question !== key), 'and it doesn\'t ask that again');
});

test('say: whoever told it enough for a job isn\'t told that it doesn\'t know', async (t) => {
  const { desk: d } = await desk(t, { replies: [says({ type: 'answer', reply: 'In the cupboard.', from: [], offer: STOPCOCK })] });
  const { reply, offer } = await d.say(SAID);
  assert.deepEqual([reply, offer.job.short], ['I\'ve kept that.', 'water']);
});

test('say: Pinecone finds what goes with it, and is told the new thing too', async (t) => {
  const kept = [];
  const memory = { search: async (text) => (assert.equal(text, 'who fixes the boiler?'), [{ id: 't58', words: 1, meaning: 1 }]), keep: async (told) => { kept.push(told); } };
  const { desk: d, gemini } = await desk(t, { memory, replies: [answer('Dave does.', [{ source: 't58', quote: 'dave\'s coming thursday' }])] });
  assert.equal((await d.say('who fixes the boiler?')).reply, 'Dave does. (you told me on 19 March)');
  const { told } = JSON.parse(JSON.parse(gemini.requests[0].body).contents[0].parts[0].text);
  assert.deepEqual(told.map(({ id }) => id), ['t58']);
  assert.deepEqual([kept[0].length, kept[0].at(-1).said], [245, 'who fixes the boiler?']);
});

test('say: it says it doesn\'t know when it can\'t show where it knows from', async (t) => {
  const { desk: d } = await desk(t, {
    replies: [
      answer('The wifi password is hunter2.', [{ source: 'boiler.txt', quote: 'hunter2' }]),
      answer('It is what you said.', [{ source: 't246', quote: 'what is the gate code' }]),
      says({ type: 'unknown', reply: 'Probably 1234.', from: [] }),
    ],
  });
  for (const question of ['wifi?', 'what is the gate code?', 'gate?']) {
    const { reply, from } = await d.say(question);
    assert.match(reply, /^I don't know that/);
    assert.deepEqual(from, []);
  }
});

test('say: kept even when the model is missing, refuses or talks rubbish', async (t) => {
  const { desk: d, paths, kit } = await desk(t, { replies: [says('{{'), { status: 400 }, says({ type: 'answer' }, 'SAFETY')] });
  for (let i = 0; i < 3; i++) assert.match((await d.say(`thing ${i}`)).reply, /I've kept that. I can't think/);
  kit.think = null;
  assert.match((await d.say('thing 3')).reply, /I've kept that/);
  assert.equal((await readTold(paths.told)).length, 248);
});

test('say: when the day\'s free calls are gone it says so, and still keeps what you said', async (t) => {
  const spent = { status: 429, body: { error: { details: [{ retryDelay: '10091s' }] } } };
  const { desk: d, paths, gemini } = await desk(t, { replies: [spent] });
  assert.match((await d.say('the gas man comes on friday')).reply, /^I've kept that\. .*midnight in California/);
  assert.deepEqual([(await readTold(paths.told)).at(-1).said, gemini.requests.length], ['the gas man comes on friday', 1]);
});

test('say: a damaged line in what you told it doesn\'t stop the desk', async (t) => {
  const { desk: d, paths } = await desk(t, { replies: [noted()] });
  await appendFile(paths.told, '{"id":"t245","on":"2026-12-2\n"just words"\nnull\n');
  assert.equal((await d.say('still here')).reply, 'I\'ve kept that.');
  const told = await readTold(paths.told);
  assert.deepEqual([told.length, told.at(-1).said], [245, 'still here']);
});

test('say: two at once get different ids', async (t) => {
  const { desk: d, paths } = await desk(t, { replies: [noted(), noted()] });
  await Promise.all([d.say('one'), d.say('two')]);
  assert.deepEqual((await readTold(paths.told)).slice(-2).map((x) => x.id), ['t245', 't246']);
});

test('offer: accepted, it joins the week with its answer locked up', async (t) => {
  const { desk: d, paths } = await desk(t, { replies: [noted(STOPCOCK), noted({ ...STOPCOCK, source: 't246' })] });
  const { offer } = await d.say(SAID);
  assert.deepEqual(offer.job.asks, [{ key: 'where_the_stopcock_is', label: 'Where the stopcock is', kind: 'word' }]);
  assert.equal((await readJson(paths.week)).jobs.length, 10, 'nothing until you say yes');

  const added = await d.decide(offer.id, true);
  assert.equal(added.ok, true);
  assert.match(added.message, /Added to the week/);
  const week = await readJson(paths.week);
  assert.equal(week.jobs.length, 11);
  assert.deepEqual(week.jobs.map((j) => j.at), week.jobs.map((j) => j.at).toSorted());
  const job = week.jobs.find(({ id }) => id === 'turn-the-water-off');
  const { [job.id]: lock } = await readJson(paths.locks);
  assert.equal(await open(job.asks, lock, { where_the_stopcock_is: 'cupboard' }), 'The dripping stops.');
  for (const file of [paths.week, paths.locks]) assert.doesNotMatch(await readFile(file, 'utf8'), /cupboard|dripping/);
  const { line } = await lookBack({ job, call: 'Water is coming in. Where do I turn it off?', lock, told: await readTold(paths.told) });
  assert.equal(line, 'Where the stopcock is: cupboard', 'so when Keith is stuck it has to look for it');
  const gone = await d.decide(offer.id, true);
  assert.deepEqual([gone.ok, /gone/.test(gone.message)], [false, true]);

  // The same answer again is not offered twice.
  assert.equal((await d.say(SAID)).offer, null);
  assert.equal((await d.decide('nonsense', false)).message.length > 0, true);
});

test('offer: declining leaves the week alone', async (t) => {
  const { desk: d, paths } = await desk(t, { replies: [noted(STOPCOCK)] });
  const { offer } = await d.say(SAID);
  assert.deepEqual(await d.decide(offer.id, false), { ok: true, message: 'Left out of the week.' });
  assert.equal((await readJson(paths.week)).jobs.length, 10);
  assert.equal((await d.state()).offers.length, 0);
});

test('offer: dropped unless every answer is really in a line you gave', async () => {
  const world = {
    jobs: (await readJson(join(DEMO, 'week.json'))).jobs,
    locks: await readJson(join(DEMO, 'locks.json')),
    told: [...await readTold(join(DEMO, 'told.jsonl')), { id: 't245', on: TODAY, said: SAID }],
    notes: await readNotes(join(DEMO, 'notes')),
    today: TODAY,
  };
  assert.ok((await checkOffer(STOPCOCK, world)).offer);
  assert.equal((await checkOffer({ ...STOPCOCK, inPerson: true }, world)).offer.job.inPerson, true);
  const bad = {
    'an invented answer': { asks: [{ label: 'Where', kind: 'word', answer: 'loft' }] },
    'an invented quote': { quote: 'the stopcock is in the loft' },
    'a quote from nowhere': { source: 't99' },
    'no source': { source: undefined },
    'the answer given away in the task': { task: 'Open the cupboard. What is in it?' },
    'the answer in the title': { title: 'The cupboard' },
    'no questions': { asks: [] },
    'an unknown picture': { icon: 'dragon' },
    'an unknown kind': { asks: [{ label: 'Where', kind: 'poem', answer: 'cupboard' }] },
    'a bad time': { at: 'Tuesday' },
    'nothing for when it goes right': { says: '' },
    'a title that is far too long': { title: 'x'.repeat(61) },
    'an answer so long that the search could never get it back out': { asks: [{ label: 'Where', kind: 'word', answer: 'in the cupboard under the stairs' }] },
  };
  for (const [what, change] of Object.entries(bad)) {
    const { offer, why } = await checkOffer({ ...STOPCOCK, ...change }, world);
    assert.equal(offer, undefined, what);
    assert.ok(why.length > 20, `${what}: the model is told what to put right`);
  }
  const hint = async (change) => (await checkOffer({ ...STOPCOCK, ...change }, world)).why;
  const tv = { ...world, told: [{ id: 't1', on: TODAY, said: 'to get the set top box back you press the source button on the tv remote and then you pick HDMI 2' }] };
  const both = [{ label: 'Button', kind: 'word', answer: 'source' }, { label: 'Input', kind: 'word', answer: 'HDMI 2' }];
  const press = { ...STOPCOCK, source: 't1', quote: tv.told[0].said, title: 'Get the TV back', task: 'The screen is blue. What do you press?' };
  assert.match((await checkOffer({ ...press, asks: both }, tv)).why, /only the blank that matters most/);
  assert.ok((await checkOffer({ ...press, asks: both.slice(0, 1) }, tv)).offer);
  assert.match(await hint({ asks: [{ label: 'When', kind: 'time', answer: '7' }] }), /as a number/, 'a bare hour could be either end of the day');
  const already = { ...STOPCOCK, source: 't154', quote: 'still 4471', asks: [{ label: 'Code', kind: 'code', answer: '4471' }] };
  for (const nothing of [undefined, null, 'x', already]) assert.deepEqual(await checkOffer(nothing, world), {}, 'nothing to put right');
  assert.deepEqual(await checkOffer(STOPCOCK, { ...world, jobs: Array(12).fill({}) }), {}, 'the week is full');
});

test('offer: two of one thing isn\'t two of another, but the same thing twice is', async () => {
  const milk = { ...STOPCOCK, source: 't1', quote: 'milk is 2 packets', task: 'The milkman is here. How many do you take?', asks: [{ label: 'Packets of milk', kind: 'number', answer: '2' }] };
  const tablets = [{ key: 'tablets', label: 'White tablets', kind: 'number' }];
  const world = {
    jobs: [{ id: 'amma', at: '2027-01-06T09:00', asks: tablets }], locks: { amma: await lock(tablets, { tablets: 'two' }, 'Done.') },
    told: [{ id: 't1', on: TODAY, said: 'milk is 2 packets' }], notes: [], today: TODAY,
  };
  assert.equal((await checkOffer(milk, world)).offer.answer.packets_of_milk, '2');
  assert.deepEqual(await checkOffer({ ...milk, asks: [{ ...milk.asks[0], label: 'white tablets' }] }, world), {});
});

test('offer: when the answer is two words, the form says so', async () => {
  const world = { jobs: [], locks: {}, told: [{ id: 't1', on: TODAY, said: 'the spare key is with Mrs Rao in flat 302' }], notes: [], today: TODAY };
  const { offer } = await checkOffer({
    ...STOPCOCK, source: 't1', quote: 'the spare key is with Mrs Rao', title: 'Get back in', task: 'You have locked yourself out. Who do you ask?',
    asks: [{ label: 'Who has the spare key', kind: 'word', answer: 'Mrs Rao' }],
  }, world);
  assert.deepEqual(offer.job.asks, [{ key: 'who_has_the_spare_key', label: 'Who has the spare key', kind: 'word', words: 2 }]);
  assert.match(question({ notes: [], job: offer.job }), /Who has the spare key, the 2 words, as written/);
});

test('offer: put right the second time, when the first has a fault', async (t) => {
  const { desk: d, gemini } = await desk(t, { replies: [noted({ ...STOPCOCK, title: 'Look in the cupboard' }), noted(STOPCOCK)] });
  assert.equal((await d.say(SAID)).offer.job.title, 'Turn the water off');
  const second = JSON.parse(JSON.parse(gemini.requests[1].body).contents[0].parts[0].text);
  assert.match(second.butItWasRefused, /"title" gives the answer away: "cupboard"/);
  assert.equal(second.youOffered.title, 'Look in the cupboard');
});

test('offer: no more than two jobs on a day, unless it has to be that day', async () => {
  const told = [{ id: 't245', on: TODAY, said: SAID }, { id: 't1', on: TODAY, said: 'the cupboard man comes on wednesday' }];
  const world = { jobs: [], locks: {}, told, notes: [], today: TODAY };
  const at = async (jobs, change) => (await checkOffer({ ...STOPCOCK, ...change }, { ...world, jobs })).offer.job.at;
  const [wednesday, monday] = [{ at: '2027-01-06T09:00', asks: [] }, { at: '2027-01-04T09:00', asks: [] }];
  assert.deepEqual(daysOf([], TODAY), ['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.deepEqual(daysOf([], '2026-12-28')[0], '2027-01-04', 'on a Monday, the next one');
  assert.equal(daysOf([wednesday], TODAY)[0], '2027-01-04');
  assert.equal(await at([]), '2026-12-28T12:00', 'the first job settles in a week that is coming');
  assert.equal(await at([wednesday]), '2027-01-06T12:00');
  assert.equal(await at([wednesday, wednesday]), '2027-01-04T12:00');
  assert.equal(await at([wednesday, wednesday, monday]), '2027-01-05T12:00');
  assert.equal(await at([wednesday, wednesday], { source: 't1', quote: 'the cupboard man comes on wednesday' }), '2027-01-06T12:00');
});

test('an empty house gets asked about, and a house with a year of talk doesn\'t', async () => {
  const all = stillToAsk([]);
  assert.ok(all.length >= 10);
  assert.ok(!stillToAsk([{ said: 'the wifi is called Sunrise' }]).some((question) => /wifi/.test(question)));
  assert.ok(stillToAsk(await readTold(join(DEMO, 'told.jsonl'))).length <= 2);
});

test('holds: an answer is found the way the lock would read it', () => {
  assert.equal(holds('turn it to 1.50 bar', 'number', '1.5'), true);
  assert.equal(holds('give her half a tablet', 'number', '0.5'), true);
  assert.equal(holds('it\'s PELICAN.', 'word', 'pelican'), true);
  assert.equal(holds('call 0114 496 0143.', 'phone', '+44 114 496 0143'), true);
  assert.equal(holds('password marmalade-on-toast-41 ok', 'exact', 'marmalade-on-toast-41'), true);
  assert.equal(holds('password MJ2019', 'exact', 'mj2019'), false);
  assert.equal(holds('still 4471', 'code', '447'), false);
  assert.equal(holds('anything', 'word', '!!'), false);
});

const FOUND = {
  wifi: { on: '2026-02-02', said: 'new router. the password is marmalade-on-toast-41', line: 'Wifi password: marmalade-on-toast-41' },
  engineer: { on: '2026-03-19', said: 'his number if he\'s late, 0114 496 0143', line: 'Boiler engineer\'s number: 0114 496 0143' },
  school: { on: '2026-06-11', said: 'it\'s PELICAN', line: 'School collection word: PELICAN', inPerson: true },
  safe: { on: '2026-08-23', said: 'still 4471', line: 'Safe code: 4471', inPerson: true },
};

/** A practise that leaves a week on disk with these windows dark, as the real one does. */
const fakePractise = (dark, asked = []) => async (options) => {
  const { paths, before, emit } = options;
  asked.push(options);
  await before(emit);
  emit({ type: 'saved', id: 'v1', took: 1 });
  emit({ type: 'start', job: 'wifi' });
  emit({ type: 'try', job: 'wifi', answer: { password: 'guess-77' }, opens: false, left: 2 });
  const { jobs } = await readJson(paths.week);
  const events = jobs.map(({ id: job }) => (dark.includes(job) ? { type: 'dark', job, why: 'called', call: `It's about the ${job}.`, audio: `calls/${job}.mp3` }
    : { type: 'lit', job, says: 'Done.', from: [{ note: 'bins.txt', quote: 'x' }] }));
  events.forEach(emit);
  emit({ type: 'destroyed', name: 'without-you-x', took: 1 });
  for (const job of dark) emit({ type: 'found', job, among: 244, hits: [], ...FOUND[job] });
  const week = {
    id: 'w1', started: '2026-12-27T10:00:00Z', standin: { name: 'Keith' }, jobs, events,
    questions: dark.filter((job) => FOUND[job]).map((job) => ({ job, ...FOUND[job] })),
  };
  await mkdir(join(paths.weeks, 'w1', 'calls'), { recursive: true });
  await writeFile(join(paths.weeks, 'w1', 'week.json'), JSON.stringify(week));
  for (const job of dark) await writeFile(join(paths.weeks, 'w1', 'calls', `${job}.mp3`), `sound of ${job}`);
  return week;
};

const finished = async (d) => {
  for (let i = 0; i < 300 && d.progress().running; i++) await new Promise((r) => setTimeout(r, 5));
  assert.equal(d.progress().running, false);
  return d.progress();
};

test('practise: an empty house has nothing to practise', async (t) => {
  const { desk: d, paths } = await desk(t, { practise: () => assert.fail('no week without jobs') });
  await writeFile(paths.week, JSON.stringify({ standin: { name: 'Keith' }, jobs: [] }));
  const { ok, message } = await d.startPractice();
  assert.deepEqual([ok, d.progress().running], [false, false]);
  assert.match(message, /nothing to practise yet/);
});

test('practise: progress in words, and only one at a time', async (t) => {
  const { desk: d } = await desk(t, { practise: fakePractise(['wifi']) });
  const [one, two] = await Promise.all([d.startPractice(), d.startPractice()]);
  assert.deepEqual([one.ok, two.ok], [true, false]);
  const { lines, failed } = await finished(d);
  assert.equal(failed, false);
  assert.ok(lines.includes('Keith is on: Get back on the wifi.'));
  assert.ok(lines.includes('Window dark: Get back on the wifi.'));
  assert.ok(lines.includes('You did tell me, on 2 February.'));
  assert.equal(lines.at(-1), 'Finished.');
  assert.doesNotMatch(lines.join(), /guess-77|marmalade/);
});

test('practise: a failure or a missing connector is said plainly', async (t) => {
  const early = await desk(t, {
    practise: async ({ emit }) => emit({ type: 'failed', step: 'copy', error: 'Fly.io is busy' }),
  });
  await early.desk.startPractice();
  assert.deepEqual((await finished(early.desk)).lines, ['The practice stopped early (copy). Fly.io is busy']);

  const broken = await desk(t, { practise: async () => { throw new Error('token at /home/you'); } });
  const busy = await desk(t, { practise: async () => { throw Object.assign(new Error('x'), { busy: true }); } });
  await busy.desk.startPractice();
  assert.match((await finished(busy.desk)).lines[0], /^Somebody is watching a practice/);
  await broken.desk.startPractice();
  const { lines, failed } = await finished(broken.desk);
  assert.equal(failed, true);
  assert.doesNotMatch(lines.join(), /token|home/);
  const none = await desk(t, { practise: async () => assert.fail('must not run'), sprites: null });
  assert.match((await none.desk.startPractice()).message, /Fly.io/);
  assert.equal(none.desk.progress().running, false);
});

test('questions: what you said and when, then write it down or keep it', async (t) => {
  const box = await fakeBox(t, { 'bins.txt': 'Bins go out.\n', "If I'm away.txt": 'Feed the fish.' });
  const { desk: d, paths } = await desk(t, { box: createBox({ base: box.url }), practise: fakePractise(['wifi', 'engineer', 'bins', 'school']) });
  await d.startPractice();
  await finished(d);
  const { questions } = await d.state();
  assert.deepEqual(questions.map((q) => q.job), ['wifi', 'engineer', 'school'], 'not the bins: you never told it those');
  assert.deepEqual(questions.map((q) => q.inPerson), [false, false, true], 'the school word is better said than written');
  assert.equal(questions[1].onWords, '19 March');
  assert.match(questions[1].said, /0114 496 0143/);

  assert.equal((await d.answerQuestion('w1', 'engineer', true)).ok, true);
  assert.equal(box.text("If I'm away.txt"), 'Feed the fish.\nBoiler engineer\'s number: 0114 496 0143\n');
  assert.equal(await readFile(join(paths.notes, "If I'm away.txt"), 'utf8'), box.text("If I'm away.txt"));
  assert.equal((await d.answerQuestion('w1', 'wifi', false)).ok, true);
  assert.equal((await d.answerQuestion('w1', 'school', true)).ok, true);
  assert.equal(box.text("If I'm away.txt").split('\n').length, 4);
  assert.deepEqual(box.uploads.map((u) => u.attributes.name), [REPORT, "If I'm away.txt", "If I'm away.txt"]);
  assert.equal(box.text('bins.txt'), 'Bins go out.\n', 'no other file is touched');
  assert.deepEqual((await d.state()).questions, []);
  assert.equal((await d.answerQuestion('w1', 'engineer', true)).ok, false, 'not twice');
  assert.deepEqual(await readJson(join(paths.weeks, 'w1', 'replies.json')), { engineer: 'written', wifi: 'kept', school: 'written' });
});

test('questions: what you will tell Keith yourself is never asked again, never leaves this Sprite, and stays dark', async (t) => {
  const asked = [];
  const box = await fakeBox(t, { 'bins.txt': 'Bins go out.\n' });
  const { desk: d } = await desk(t, { box: createBox({ base: box.url }), practise: fakePractise(['school', 'safe'], asked) });
  await d.startPractice();
  await finished(d);
  assert.match((await d.state()).last.verdict, /^Keith managed 8 of 10\. Be back by Thursday at 15:15\.$/);
  assert.match((await d.answerQuestion('w1', 'safe', false)).message, /leave that one to you.*He can't know it until you've told him/);
  await d.startPractice();
  assert.deepEqual((await finished(d)).windows.safe, { state: 'told' });
  const { questions, last } = await d.state();
  assert.deepEqual(questions.map(({ job }) => job), ['school']);
  assert.deepEqual([last.windows.safe, last.windows.school], [{ state: 'told' }, { state: 'dark' }]);
  assert.doesNotMatch(JSON.stringify(asked.map(({ emit, before, ...rest }) => rest)), /4471/, 'the practice isn\'t given it either');

  await d.answerQuestion('w1', 'school', false);
  await d.startPractice();
  await finished(d);
  assert.match((await d.state()).last.verdict, /Be back by Thursday at 15:15, or tell him two things before you go\.$/);
  assert.match(box.text(REPORT), /\n\nYours to tell him:\n- Collect Mia from school\.\n- Open the safe\.\n$/);
  for (const { text } of box.uploads.map(({ attributes }) => ({ text: box.text(attributes.name) }))) assert.doesNotMatch(text, /4471|PELICAN/i);
});

test('voicemails: each one can be played, with what you once said about it, and no other file can be had', async (t) => {
  const { desk: d } = await desk(t, { practise: fakePractise(['wifi', 'bins', 'safe']), box: createBox({ base: (await fakeBox(t, { 'bins.txt': 'x' })).url }) });
  const files = await fileList(join(DEMO, '..', 'desk'));
  const url = await listen(t, createDeskServer({ files, desk: d }));
  assert.deepEqual((await d.state()).calls, []);
  await d.startPractice();
  await finished(d);
  const about = async () => Object.fromEntries((await d.state()).calls.map((call) => [call.job, call.about]));
  assert.deepEqual(await about(), { wifi: null, bins: 'I can\'t find that in anything you\'ve told me. Tell me, and I\'ll remember it.', safe: null });
  await d.answerQuestion('w1', 'wifi', true);
  await d.answerQuestion('w1', 'safe', false);
  assert.deepEqual([(await about()).wifi, (await about()).safe], ['Saved in If I\'m away.txt.', 'You\'ll tell him this one yourself.']);
  assert.deepEqual((await d.state()).calls[0], { week: 'w1', job: 'wifi', title: 'Get back on the wifi', call: 'It\'s about the wifi.', audio: true, about: 'Saved in If I\'m away.txt.' });

  const sound = await fetch(`${url}/api/calls/w1/wifi.mp3`);
  assert.deepEqual([sound.headers.get('content-type'), await sound.text()], ['audio/mpeg', 'sound of wifi']);
  for (const path of ['w1/boiler', 'w0/wifi', '../wifi', '..%2f..%2fw1/wifi', 'w1/..%2fweek']) {
    assert.equal((await fetch(`${url}/api/calls/${path}.mp3`)).status, 404, path);
  }
});

test('questions: somebody else saving the same file at the same moment loses nothing', async (t) => {
  let once = true;
  const beforeUpload = (store) => {
    const file = [...store.values()].find(({ name }) => name === AWAY);
    if (!once || !file) return;
    once = false;
    Object.assign(file, { text: `${file.text}Water the fern.\n`, etag: '7' });
  };
  const box = await fakeBox(t, { [AWAY]: 'Feed the fish.\n' }, { beforeUpload });
  const { desk: d, kit } = await desk(t, { practise: fakePractise(['wifi']) });
  await d.startPractice();
  await finished(d);
  kit.box = createBox({ base: box.url });
  assert.equal((await d.answerQuestion('w1', 'wifi', true)).ok, true);
  assert.equal(box.text(AWAY), 'Feed the fish.\nWater the fern.\nWifi password: marmalade-on-toast-41\n');
});

test('questions: without Box nothing is written and the question stays', async (t) => {
  const { desk: d, kit } = await desk(t, { practise: fakePractise(['wifi']) });
  await d.startPractice();
  await finished(d);
  assert.match((await d.answerQuestion('w1', 'wifi', true)).message, /isn't connected/);
  const down = await fake(t, () => ({ status: 403 }));
  kit.box = createBox({ base: down.url });
  assert.match((await d.answerQuestion('w1', 'wifi', true)).message, /didn't answer/);
  assert.equal((await d.state()).questions.length, 1);
});

test('questions: a file that cannot be read is never written over', async (t) => {
  const box = await fake(t, ({ url }) => (url.includes('/items')
    ? { body: { total_count: 1, entries: [{ type: 'file', id: '5', name: "If I'm away.txt" }] } }
    : { status: 404 }));
  const { desk: d } = await desk(t, { box: createBox({ base: box.url }), practise: fakePractise(['wifi']) });
  await d.startPractice();
  await finished(d);
  assert.equal((await d.answerQuestion('w1', 'wifi', true)).ok, false);
  const written = box.requests.filter((r) => r.method !== 'GET').map((r) => `${r.url} ${r.body}`);
  assert.equal(written.length, 1, 'only the note about how it went');
  assert.match(written[0], /How the practice went/);
  assert.doesNotMatch(written[0], /files\/5\/|If I'm away/);
});

test('notes: the Box folder is brought down before practising, and only text files', async (t) => {
  const box = await fakeBox(t, { 'bins.txt': 'New bins note.', 'photo.jpg': 'x', '../../escape.txt': 'x', '.hidden.txt': 'x' });
  const { desk: d, paths } = await desk(t, { box: createBox({ base: box.url }), practise: fakePractise([]) });
  await d.startPractice();
  assert.equal((await finished(d)).lines[0], 'Read the one note in your Box folder.');
  assert.deepEqual(await readdir(paths.notes), ['bins.txt']);
  assert.equal(await readFile(join(paths.notes, 'bins.txt'), 'utf8'), 'New bins note.');
});

test('notes: one that is far too long is left out and named, and the rest are still read', async (t) => {
  const box = await fakeBox(t, { 'bins.txt': 'New bins note.', 'novel.txt': 'x'.repeat(300 * 1024) });
  const { desk: d, paths } = await desk(t, { box: createBox({ base: box.url }), practise: fakePractise([]) });
  await d.startPractice();
  assert.equal((await finished(d)).lines[0], 'Read the one note in your Box folder. I left out novel.txt: too long to be a note.');
  assert.deepEqual(await readdir(paths.notes), ['bins.txt']);
});

test('notes: gone from Box is gone here too, but a folder it can\'t reach leaves the notes it read last', async (t) => {
  const empty = await fakeBox(t, { 'photo.jpg': 'x' });
  const down = await fake(t, () => ({ status: 403 }));
  for (const [base, words, left] of [
    [empty.url, 'There are no notes in your Box folder, so Keith has nothing to go on.', 0],
    [down.url, 'I couldn\'t reach your Box folder, so I\'m using the notes I read last.', 10],
  ]) {
    const { desk: d, paths } = await desk(t, { box: createBox({ base }), practise: fakePractise([]) });
    await d.startPractice();
    assert.equal((await finished(d)).lines[0], words);
    assert.equal((await readdir(paths.notes)).length, left);
  }
});

test('report: left in Box, each time as a new version, and never read as a note', async (t) => {
  const box = await fakeBox(t, { 'bins.txt': 'Bins.' });
  const { desk: d, paths } = await desk(t, { box: createBox({ base: box.url }), practise: fakePractise(['wifi', 'bins']) });
  await d.startPractice();
  assert.ok((await finished(d)).lines.includes('I\'ve left "How the practice went.txt" in your Box folder.'));
  assert.match(box.text(REPORT), /^27 December: Keith managed 8 of 10\. Be back by Monday at 18:10\.\n\nStuck on:\n- Get back on the wifi\./);
  assert.equal(box.uploads.length, 1);
  assert.match(box.uploads[0].url, /^\/upload\/files\/content/);
  await d.startPractice();
  await finished(d);
  assert.equal(box.uploads.length, 2);
  assert.match(box.uploads[1].url, /^\/upload\/files\/2\/content/);
  assert.deepEqual(await readdir(paths.notes), ['bins.txt']);
});

test('report: says why in each case, and gives no answer away', () => {
  const jobs = ['a', 'b', 'c', 'd', 'e'].map((id, i) => ({ id, title: `Job ${id}`, at: `2027-01-0${4 + i}T09:00` }));
  const week = {
    started: '2026-12-27T10:00:00Z', standin: { name: 'Keith' }, jobs,
    events: [
      { type: 'dark', job: 'a', why: 'called', stuck: { note: 'wifi.txt', quote: 'you know this one!' } },
      { type: 'dark', job: 'b', why: 'called' },
      { type: 'dark', job: 'c', why: 'locked out' },
      { type: 'dark', job: 'd', why: 'no answer' },
      { type: 'lit', job: 'e' },
    ],
    questions: [{ job: 'a', on: '2026-02-02', said: 'it is pelican', line: 'Wifi: pelican' }],
  };
  assert.equal(reportOf(week, TODAY), `27 December: Keith managed 1 of 4 tested (1 not tested). Be back by Monday at 09:00.

Stuck on:
- Job a. wifi.txt says "you know this one!"
- Job b. He found nothing about it in your notes.
- Job c. He got it wrong three times.

Not really tested, because he never got back to me:
- Job d.

You've already told me the answer to one of these. Open your desk and I'll ask whether to write it down.
`);
  // What you'll tell him yourself is a name on a list and nothing more, and it isn't asked about again.
  assert.equal(reportOf(week, TODAY, new Set(['a', 'e'])), `27 December: Keith managed 1 of 4 tested (1 not tested). Be back by Monday at 09:00.

Stuck on:
- Job b. He found nothing about it in your notes.
- Job c. He got it wrong three times.

Yours to tell him:
- Job a.

Not really tested, because he never got back to me:
- Job d.
`);
  const all = jobs.map(({ id: job }) => ({ type: 'lit', job, from: [{ note: 'a.txt', quote: 'x' }] }));
  assert.equal(reportOf({ ...week, events: all, questions: [] }, '2027-01-01'), '27 December 2026: Keith managed 5 of 5. You can stay away all week.\n');
});

test('the verdict: when you have to be back, whatever order the jobs are in', () => {
  const jobs = [['late', '2027-01-07T15:15'], ['early', '2027-01-05T07:15'], ['fine', '2027-01-04T21:00']].map(([id, at]) => ({ id, title: id, at }));
  const week = (dark) => ({ standin: { name: 'Keith' }, jobs, events: jobs.map(({ id: job }) => ({ type: dark.includes(job) ? 'dark' : 'lit', job })) });
  assert.equal(verdict(week([])), 'Keith managed 3 of 3. You can stay away all week.');
  assert.equal(verdict(week(['late', 'early'])), 'Keith managed 1 of 3. Be back by Tuesday at 07:15.');
  assert.equal(verdict(week(['late', 'early']), new Set(['early'])), 'Keith managed 1 of 3. Be back by Tuesday at 07:15.', 'he can\'t do the other one even when he\'s been told');
  assert.equal(verdict(week(['late']), new Set(['late'])), 'Keith managed 2 of 3. Be back by Thursday at 15:15, or tell him one thing before you go.');
  assert.equal(verdict({ ...week([]), events: [{ type: 'lit', job: 'fine' }] }), 'It stopped early, after 1 of 3 jobs.');
  assert.deepEqual(windowsOf(week(['late', 'early']).events, new Set(['early', 'fine'])), { late: { state: 'dark' }, early: { state: 'told' }, fine: { state: 'lit', note: undefined } });

  // Untested jobs ("no answer") must never decide when you have to be back.
  const onlyOne = { standin: { name: 'Keith' }, jobs: [{ id: 'a', title: 'Job a', at: '2027-01-04T09:00' }], events: [{ type: 'dark', job: 'a', why: 'no answer' }] };
  assert.equal(verdict(onlyOne), 'None of the 1 job was tested because Keith never answered.');
  assert.deepEqual(windowsOf(onlyOne.events), { a: { state: 'untested' } });
  const mixed = {
    standin: { name: 'Keith' }, jobs,
    events: [
      { type: 'dark', job: 'early', why: 'no answer' },
      { type: 'dark', job: 'late', why: 'called' },
      { type: 'lit', job: 'fine' },
    ],
  };
  assert.equal(verdict(mixed), 'Keith managed 1 of 2 tested (1 not tested). Be back by Thursday at 15:15.');
});

test('report: never overwrites a user-owned How the practice went.txt in Box, but updates our own', async (t) => {
  const b = await fakeBox(t, { [REPORT]: 'My own personal diary notes — do not overwrite!' });
  const box = createBox({ base: b.url });
  const ran = { started: '2026-12-27T10:00:00Z', standin: { name: 'Keith' }, jobs: [{ id: 'a', title: 'Job a', at: '2027-01-04T09:00' }], events: [{ type: 'lit', job: 'a' }], questions: [] };
  const { desk: d } = await desk(t, { box, practise: async () => ran });
  await d.startPractice();
  await finished(d);
  assert.equal(b.text(REPORT), 'My own personal diary notes — do not overwrite!');
  assert.ok(d.progress().lines.some((line) => /didn't write, so I left it alone/.test(line)));

  // When no user file exists yet, we write our own and can update it on later practices.
  const b2 = await fakeBox(t, {});
  const box2 = createBox({ base: b2.url });
  const { desk: d2 } = await desk(t, { box: box2, practise: async () => ran });
  await d2.startPractice();
  await finished(d2);
  assert.match(b2.text(REPORT), /Keith managed 1 of 1/);
  await d2.startPractice();
  await finished(d2);
  assert.match(b2.text(REPORT), /Keith managed 1 of 1/);
});

test('progress: a search that broke, a silent Keith and a door that nobody answered are each called what they are', () => {
  assert.equal(inWords({ type: 'found', job: 'a', hits: [] }), 'I looked, and I can\'t find that in anything you\'ve told me.');
  assert.equal(inWords({ type: 'found', job: 'a', hits: [], failed: true }), 'I couldn\'t look for that one just now.');
  assert.equal(inWords({ type: 'dark', job: 'a', why: 'no answer' }, { a: 'Open the safe' }), 'Keith never answered about this one: Open the safe.');
  assert.deepEqual([true, null, false].map((refused) => inWords({ type: 'check', what: 'box', refused }).split(': ')[1]), ['it can\'t.', 'no answer.', 'it still can.']);
  assert.equal(inWords({ type: 'together', skipped: true }), 'I couldn\'t do the part with you still there this time.');
});

test('due: the schedule asks the desk to practise and is gone before the week ends', async (t) => {
  let finish;
  const { desk: d } = await desk(t, { practise: () => new Promise((done) => { finish = done; }) });
  const url = await listen(t, createDeskServer({ files: new Map(), desk: d }));
  const due = () => new Promise((done) => {
    execFile(process.execPath, [join(DEMO, '..', 'bin', 'due.mjs')], { env: { ...process.env, DESK_PORT: new URL(url).port } }, (error, out) => done({ code: error?.code ?? 0, out }));
  });
  assert.deepEqual(await due(), { code: 0, out: 'Starting.\n' });
  assert.equal(d.progress().running, true);
  const again = await due();
  assert.equal(again.code, 1);
  finish();
  await finished(d);
});

test('the desk page: serves itself, and other sites can\'t press its buttons', async (t) => {
  const { desk: d } = await desk(t, { replies: [noted()] });
  const files = await fileList(join(DEMO, '..', 'desk'));
  const url = await listen(t, createDeskServer({ files, desk: d }));
  const page = await fetch(url);
  assert.match(await page.text(), /Your desk/);
  assert.match(page.headers.get('content-security-policy'), /script-src 'self'/);
  // Fly.io's sign-in page is another site, and it sends you here.
  assert.equal((await fetch(url, { headers: { 'sec-fetch-site': 'cross-site' } })).status, 200);
  const post = (path, body, headers = {}) => fetch(url + path, {
    method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body),
  });
  assert.equal((await post('/api/say', { said: 'hello' }, { 'sec-fetch-site': 'cross-site' })).status, 403);
  assert.equal((await post('/api/say', { said: 'hello' }, { 'sec-fetch-site': 'same-site' })).status, 403);
  assert.equal((await fetch(`${url}/api/say`, { method: 'POST', body: '{"said":"x"}' })).status, 415);
  for (const [path, body] of [
    ['/api/say', {}], ['/api/say', { said: ' ' }], ['/api/say', { said: 'x'.repeat(1001) }], ['/api/offer', { id: 1 }],
    ['/api/question', { week: '../..', job: 'wifi', write: true }], ['/api/question', { week: 'w1', job: 'wifi' }],
  ]) assert.equal((await post(path, body)).status, 400, `${path} ${JSON.stringify(body).slice(0, 40)}`);
  assert.equal((await post('/api/say', { said: 'hello' }, { 'sec-fetch-site': 'same-origin' })).status, 200);
  assert.equal((await post('/api/say', { said: 'x'.repeat(9000) })).status, 413);
  const state = await (await fetch(`${url}/api/desk`)).json();
  assert.equal(state.jobs.length, 10);
  assert.doesNotMatch(JSON.stringify(state), /marmalade/);
  assert.equal((await (await fetch(`${url}/api/practise`)).json()).running, false);
  for (const path of ['/api/nothing', '/../desk.mjs', '/%2e%2e/demo/told.jsonl', '/home/you/told.jsonl']) {
    assert.equal((await fetch(url + path)).status, 404, path);
  }
});
