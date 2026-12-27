import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import { lock, lockUp, open, tidy } from '../lib/locks.mjs';

const demo = async (name) => JSON.parse(await readFile(new URL(`../demo/${name}`, import.meta.url), 'utf8'));

test('answers are tidied by kind', () => {
  const same = {
    exact: [[' mj2019 ', 'mj2019'], ['Mj 2019', 'Mj 2019']],
    word: [['Blue', 'blue'], ['PELICAN!', 'pelican'], ['The blue bin', 'thebluebin']],
    number: [
      ['1.50 bar', '1.5'], ['half', '0.5'], ['½', '0.5'], ['1/2', '0.5'], ['Half a tablet', '0.5'], ['one half', '0.5'],
      ['1½', '1.5'], ['1 1/2', '1.5'], ['two and a half', '2.5'], ['three quarters', '0.75'], ['1,250', '1250'], ['.5', '0.5'],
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

test('the right answer opens a lock and nothing else does', () => {
  const sealed = lock(ASKS, { code: 'ab-12', time: '3pm' }, 'Click.');
  assert.equal(open(ASKS, sealed, { code: 'AB12', time: '15:00' }), 'Click.');
  for (const wrong of [{ code: 'AB13', time: '15:00' }, { code: 'AB12' }, {}, null, { code: '15:00', time: 'AB12' }]) {
    assert.equal(open(ASKS, sealed, wrong), null);
  }
  assert.equal(open(ASKS, { ...sealed, tag: lock(ASKS, { code: 'x', time: '1am' }, 'x').tag }, { code: 'AB12', time: '15:00' }), null);
});

test('a lock gives away neither the answer nor the sentence, and is never the same twice', () => {
  const make = () => lock(ASKS, { code: 'marker77', time: '3pm' }, 'Secret sentence.');
  const sealed = make();
  assert.deepEqual(Object.keys(sealed).sort(), ['iv', 'salt', 'sealed', 'tag']);
  const bytes = Object.values(sealed).map((part) => Buffer.from(part, 'base64').toString('latin1')).join();
  assert.doesNotMatch(bytes + JSON.stringify(sealed), /marker77|MARKER77|Secret/);
  assert.notEqual(make().sealed, sealed.sealed);
  assert.throws(() => lock(ASKS, { code: '!!', time: '3pm' }, 'x'), /no usable answer/);
});

test('the whole made-up house locks up, and its own answers open it', async () => {
  const week = await demo('week.json');
  const answers = await demo('answers.json');
  const locks = lockUp(week, answers);
  for (const { id, asks } of week.jobs) assert.equal(open(asks, locks[id], answers[id].answer), answers[id].says);
  assert.throws(() => lockUp(week, {}), /wifi/);
});
