// What you've told the agent: kept in Pinecone, searched by a voicemail, and settled by the lock.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { readTold } from '../lib/house.mjs';
import { lineFor, lookBack, opensALock } from '../lib/lookback.mjs';
import { lock } from '../lib/locks.mjs';
import { byWords, createMemory, recall } from '../lib/memory.mjs';
import { pretendPinecone } from '../tools/pretend/pinecone.mjs';
import { fake } from './web-fakes.mjs';

const read = async (name) => JSON.parse(await readFile(new URL(`../${name}`, import.meta.url), 'utf8'));
const TOLD = await readTold(new URL('../demo/told.jsonl', import.meta.url));

/** A Pinecone to talk to. `trouble` may give a status in place of an answer. */
async function pinecone(t, trouble = () => null) {
  const indexes = new Map();
  const answer = pretendPinecone(indexes);
  const server = await fake(t, async ({ method, url, body }, n) => {
    const status = trouble({ method, url }, n);
    return status ? { status } : answer({ method, path: url, body });
  });
  const kept = () => indexes.get('a-week-without-you')?.get('said') ?? new Map();
  return { memory: createMemory({ base: `${server.url}/`, pause: 1 }), requests: server.requests, indexes, kept };
}

test('keep: makes the index once, sends only what is new, and forgets what you took back', async (t) => {
  const { memory, requests, kept } = await pinecone(t);
  const sent = () => requests.splice(0).map(({ method, url }) => `${method} ${url.replace('/indexes/a-week-without-you', '…')}`);
  const upsert = 'POST …/namespaces/said/documents/upsert';
  await memory.keep(TOLD);
  assert.ok(requests.every(({ headers }) => headers['x-pinecone-api-version'] === '2026-10'));
  const create = JSON.parse(requests[1].body);
  assert.deepEqual(Object.keys(create.schema.fields.said).sort(), ['embed', 'full_text_search', 'type'], 'by words and by meaning');
  assert.deepEqual(sent(), ['GET …', 'POST /indexes', 'GET …/namespaces/said', upsert, upsert, upsert]);
  assert.equal(kept().size, 244);
  assert.deepEqual(kept().get('t154'), { _id: 't154', on: '2026-08-23', said: 'passports are back in the safe. still 4471' });

  await memory.keep(TOLD);
  assert.deepEqual(sent(), ['GET …', 'GET …/namespaces/said'], 'nothing new, nothing sent');
  await memory.keep([...TOLD, { id: 't245', on: '2026-12-27', said: 'hello' }]);
  assert.deepEqual(JSON.parse(requests.at(-1).body).documents.map(({ _id }) => _id), ['t245']);
  sent();
  await memory.keep(TOLD.slice(0, 5));
  assert.equal(kept().size, 5);
  assert.deepEqual(sent().slice(2), ['POST …/namespaces/said/documents/delete', upsert]);
});

test('keep: a home with another name has an index of its own', async (t) => {
  const indexes = new Map();
  const answer = pretendPinecone(indexes);
  const server = await fake(t, ({ method, url, body }) => answer({ method, path: url, body }));
  for (const index of ['a-week-without-you', 'a-week-without-you-mine']) {
    await createMemory({ base: server.url, index, pause: 1 }).keep(TOLD.slice(0, index.length));
    assert.equal(indexes.get(index).get('said').size, index.length);
  }
});

test('keep and search: straight to one index, through a custom connector', async (t) => {
  const { memory, indexes } = await pinecone(t);
  await memory.keep(TOLD.slice(0, 100)); // somebody has made it
  const answer = pretendPinecone(indexes);
  const there = await fake(t, ({ method, url, body }) => answer({ method, path: `/indexes/a-week-without-you${url}`, body }));
  const straight = createMemory({ base: there.url, straight: true, pause: 1 });
  await straight.keep(TOLD);
  assert.equal(indexes.get('a-week-without-you').get('said').size, 244);
  assert.equal((await straight.search('the passports are in the safe'))[0].id, 't154');
  assert.deepEqual([...new Set(there.requests.map(({ url }) => url))], ['/namespaces/said', '/namespaces/said/documents/upsert', '/namespaces/said/documents/search']);
});

test('keep: two homes\' programs starting together, a busy moment and a refusal', async (t) => {
  const both = await pinecone(t);
  await Promise.all([both.memory.keep(TOLD), both.memory.keep(TOLD)]);
  assert.equal(both.kept().size, 244);

  const busy = await pinecone(t, (_, n) => (n % 3 ? 0 : 429));
  await busy.memory.keep(TOLD);
  assert.equal(busy.kept().size, 244);

  const refused = await pinecone(t, () => 403);
  await assert.rejects(refused.memory.keep(TOLD), /did not answer \(403\)/);
  assert.equal(refused.requests.length, 1, 'a refusal is not asked again');
});

test('search: one request, both ways at once, and only ids come back', async (t) => {
  const { memory, requests } = await pinecone(t);
  await memory.keep(TOLD);
  const [best] = await memory.search('the passports are in the safe');
  assert.equal(best.id, 't154');
  assert.ok(best.words && best.meaning);
  const asked = JSON.parse(requests.at(-1).body);
  assert.deepEqual(asked.score_by.map(({ type, query }) => [type, query]), [
    ['text', 'the passports are in the safe'], ['embed', 'the passports are in the safe'],
  ]);
  assert.deepEqual(asked.include_fields, []);
});

test('recall: what you said is read from this disk, and without Pinecone the words will do', async (t) => {
  const memory = { search: async () => [{ id: 'gone', words: 1, meaning: 1 }, { id: 't28', words: null, meaning: 2 }] };
  assert.deepEqual(await recall({ memory, told: TOLD, texts: ['x'] }), [{ id: 't28', words: null, meaning: 2, on: '2026-02-02', said: TOLD[27].said }]);
  const { memory: down } = await pinecone(t, () => 500);
  for (const none of [null, down, { search: async () => [] }]) {
    const [first] = await recall({ memory: none, told: TOLD, texts: ['which boiler man is dave?'] });
    assert.match(first.said, /dave/);
    assert.equal(first.meaning, null, 'so nobody can take it for the search by meaning');
  }
  assert.deepEqual(byWords(TOLD, 'zebra'), []);
});

test('recall: "the neighbour has it" is found by the question it answered', async (t) => {
  const told = [...TOLD, { id: 't245', on: '2026-12-29', asked: 'Who has your spare key, or where is it?', said: 'the neighbour in 304 has it' }];
  const { memory, kept } = await pinecone(t);
  await memory.keep(told);
  assert.equal(kept().get('t245').said, 'Who has your spare key, or where is it? the neighbour in 304 has it');
  for (const by of [memory, null]) {
    const [first] = await recall({ memory: by, told, texts: ['who has the spare key'] });
    assert.deepEqual([first.id, first.said], ['t245', 'the neighbour in 304 has it'], 'but only what you said is tried on a lock');
  }
});

test('recall: several searches at once, and a line that only one list can see is not buried', async () => {
  const lists = {
    a: [{ id: 't1', words: 2, meaning: 2 }, { id: 't2', words: 90, meaning: 1 }],
    b: [{ id: 't1', words: 3, meaning: 4 }, { id: 't3', words: null, meaning: 1 }, { id: 't2', words: null, meaning: 2 }],
  };
  const memory = { search: async (text) => lists[text] };
  const found = await recall({ memory, told: TOLD, texts: ['a', 'b'] });
  assert.deepEqual(found.map(({ id, words, meaning }) => [id, words, meaning]), [['t2', 90, 1], ['t3', null, 1], ['t1', 2, 2]]);
  assert.equal((await recall({ memory, told: TOLD, texts: ['a', 'b'], top: 1 })).length, 1);
});

test('look back: the closest line is not always the right one, and the lock knows', async () => {
  const { jobs } = await read('demo/week.json');
  const locks = await read('demo/locks.json');
  const job = jobs.find(({ id }) => id === 'safe');
  const texts = [];
  const memory = { search: async (text) => (texts.push(text), [{ id: 't153', words: 1, meaning: 1 }, { id: 't154', words: 2, meaning: 4 }, { id: 't28', words: 3, meaning: 9 }]) };
  const found = await lookBack({ job, call: 'Usual for whom?', lock: locks.safe, told: TOLD, memory });
  assert.deepEqual([found.job, found.among, found.on, found.line, found.inPerson], ['safe', 244, '2026-08-23', 'Safe code: 4471', true]);
  assert.deepEqual(found.hits.map(({ tried, opens }) => [tried, opens]), [[['1234'], null], [['4471'], '4471']], 'and then it stops');
  assert.deepEqual(texts, [`Open the safe. Usual for whom?`, `Open the safe. ${job.task}`, 'Safe code'], 'what he said, what he is facing and what the form asks');

  const never = await lookBack({ job, call: 'Usual for whom?', lock: locks.safe, told: TOLD.filter(({ id }) => id !== 't154'), memory: null });
  assert.equal(never.line, undefined);
  assert.ok(never.hits.length && never.hits.every(({ opens }) => opens === null));
  assert.ok(never.hits.reduce((sum, { tried }) => sum + tried.length, 0) <= 120, 'it does give up');
});

test('look back: the likeliest thing in every line is tried before the rest of any', async () => {
  const asks = [{ key: 'word', label: 'Word', kind: 'word' }];
  const told = ['the cat sat on it', 'somebody said KETTLE or teapot', 'nothing here'].map((said, i) => ({ id: `t${i + 1}`, on: '2026-01-01', said }));
  const memory = { search: async () => told.map(({ id }, i) => ({ id, words: i + 1, meaning: null })) };
  const go = async (word) => lookBack({ job: { id: 'x', title: 'X', task: 'X', asks }, lock: await lock(asks, { word }, 'x'), told, memory });
  assert.deepEqual((await go('kettle')).hits.map(({ tried }) => tried), [['the'], ['KETTLE']]);
  const late = await go('teapot');
  assert.deepEqual(late.hits.map(({ tried }) => tried.length), [3, 3, 1]);
  assert.equal(late.line, 'Word: teapot');
});

test('look back: by words alone it finds three of the four things only you knew. The school word takes the search by meaning', async () => {
  const { jobs } = await read('demo/week.json');
  const locks = await read('demo/locks.json');
  const answers = await read('test/answers.json');
  const look = (id, memory) => lookBack({ job: jobs.find((one) => one.id === id), call: null, lock: locks[id], told: TOLD, memory });
  const right = (id) => lineFor(jobs.find((one) => one.id === id).asks, answers[id].answer).toLowerCase();
  for (const id of ['wifi', 'engineer', 'safe']) assert.equal((await look(id)).line.toLowerCase(), right(id));
  assert.equal((await look('school')).line, undefined);
  const memory = { search: async () => [{ id: 't46', words: 1, meaning: 6 }, { id: 't107', words: 14, meaning: 1 }] }; // as the real one had it
  assert.equal((await look('school', memory)).line.toLowerCase(), right('school'));
});

test('a line belongs to the made-up house only if it opens one of its locks', async () => {
  const asks = [{ key: 'who', label: 'Who', kind: 'word' }, { key: 'when', label: 'When', kind: 'time' }];
  const jobs = [{ id: 'visit', asks }];
  const locks = { visit: await lock(asks, { who: 'Pam', when: '3pm' }, 'x') };
  assert.equal(lineFor(asks, { who: 'Pam', when: '3pm' }), 'Who: Pam, When: 3pm');
  assert.equal(await opensALock('Who: Pam, When: 15:00', jobs, locks), true);
  for (const other of ['Who: Pam, When: 4pm', 'Who: Pam', 'When: 3pm, Who: Pam', 'Who: Pam, When: 3pm, PS: hi', 'my own words', '']) {
    assert.equal(await opensALock(other, jobs, locks), false, other);
  }
});
