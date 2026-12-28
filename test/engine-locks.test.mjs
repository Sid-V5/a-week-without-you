import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { lock, open, readings, tidy } from '../lib/locks.mjs';

const read = async (name) => JSON.parse(await readFile(new URL(`../${name}`, import.meta.url), 'utf8'));

test('answers are tidied by kind', () => {
  const same = {
    exact: [[' mj2019 ', 'mj2019'], ['Mj 2019', 'Mj 2019']],
    word: [['Blue', 'blue'], ['PELICAN!', 'pelican'], ['The blue bin', 'bluebin']],
    number: [
      ['1.50 bar', '1.5'], ['half', '0.5'], ['½', '0.5'], ['1/2', '0.5'], ['Half a tablet', '0.5'], ['one half', '0.5'],
      ['1½', '1.5'], ['1 1/2', '1.5'], ['two and a half', '2.5'], ['three quarters', '0.75'], ['1,250', '1250'], ['.5', '0.5'],
      ['twenty minutes', '20'], ['Twenty-five', '25'], ['ninety nine', '99'], ['twelve', '12'],
    ],
    phone: [['+44 (0)114 496 0143', '01144960143'], ['0044 114 4960143', '01144960143'], ['0114-496-0143', '01144960143']],
    code: [['hx-2026 90318', 'HX202690318']],
    time: [['3:15 pm', '15:15'], ['3pm', '15:00'], ['12:30 am', '00:30'], ['15.15', '15:15']],
  };
  for (const [kind, pairs] of Object.entries(same)) for (const [from, to] of pairs) assert.equal(tidy(kind, from), to, `${kind}: ${from}`);
});

test('nonsense becomes nothing, and nothing throws', () => {
  const nonsense = [['number', 'lots'], ['number', '1 or 2'], ['number', '1.5-2'], ['number', '1/0'], ['time', '25:00'], ['time', 'teatime'],
    ['phone', 'Dave'], ['word', '...'], ['exact', null], ['code', {}], ['colour', 'x'], ['toString', 'x'], [undefined, undefined]];
  for (const [kind, value] of nonsense) assert.equal(tidy(kind, value), '', `${kind}: ${value}`);
});

const ASKS = [{ key: 'code', kind: 'code' }, { key: 'time', kind: 'time' }];

test('the right answer opens a lock and nothing else does', async () => {
  const sealed = await lock(ASKS, { code: 'ab-12', time: '3pm' }, 'Click.');
  assert.equal(await open(ASKS, sealed, { code: 'AB12', time: '15:00' }), 'Click.');
  for (const wrong of [{ code: 'AB13', time: '15:00' }, { code: 'AB12' }, {}, null, { code: '15:00', time: 'AB12' }]) {
    assert.equal(await open(ASKS, sealed, wrong), null);
  }
  const { tag } = await lock(ASKS, { code: 'x', time: '1am' }, 'x');
  assert.equal(await open(ASKS, { ...sealed, tag }, { code: 'AB12', time: '15:00' }), null);
});

test('a lock gives away neither the answer nor the sentence, and is never the same twice', async () => {
  const make = () => lock(ASKS, { code: 'marker77', time: '3pm' }, 'Secret sentence.');
  const sealed = await make();
  assert.deepEqual(Object.keys(sealed).sort(), ['iv', 'salt', 'sealed', 'tag']);
  const bytes = Object.values(sealed).map((part) => Buffer.from(part, 'base64').toString('latin1')).join();
  assert.doesNotMatch(bytes + JSON.stringify(sealed), /marker77|MARKER77|Secret/);
  assert.notEqual((await make()).sealed, sealed.sealed);
  await assert.rejects(lock(ASKS, { code: '!!', time: '3pm' }, 'x'), /no usable answer/);
});

test('the made-up house: the answers open its locks, and are nowhere in what ships with it but the notes and what was said', async () => {
  const [week, locks, answers] = [await read('demo/week.json'), await read('demo/locks.json'), await read('test/answers.json')];
  for (const { id, asks } of week.jobs) assert.equal(await open(asks, locks[id], answers[id].answer), answers[id].says);
  assert.deepEqual(Object.keys(locks).sort(), week.jobs.map(({ id }) => id).sort());
  for (const secret of ['marmalade', 'pelican', '4471', '496 0143']) assert.ok(!JSON.stringify([week, locks]).toLowerCase().includes(secret), secret);
});

test('readings: what in a line might be the answer, likeliest first', () => {
  const said = "collecting mia today. it's PELICAN isn't it. yes it's pelican, not flamingo99";
  assert.deepEqual(readings(said, 'word').slice(0, 2), ['flamingo99', 'PELICAN']);
  assert.equal(readings(said, 'word').filter((word) => /^pelican$/i.test(word)).length, 1, 'the same thing twice is one try');
  assert.deepEqual(readings('the key is with Mrs Rao', 'word'), ['with', 'the', 'key', 'Mrs', 'Rao', 'Mrs Rao'], 'words together come last');
  assert.deepEqual(readings('the usual four, still 4471 or AB12.', 'code'), ['4471', 'AB12']);
  assert.equal(readings("his number if he's late, 0114 496 0143. room 12", 'phone')[0], '0114 496 0143');
  assert.deepEqual(readings('give her half a tablet', 'number'), ['half']);
  assert.deepEqual(readings('fetch them at 3 pm', 'time').map((value) => tidy('time', value)), ['15:00']);
  assert.equal(readings('the password is “two words, Then 7”', 'exact')[0], 'two words, Then 7');
  for (const kind of ['exact', 'word', 'number', 'phone', 'code', 'time', 'nonsense']) assert.deepEqual(readings('', kind), []);
});
