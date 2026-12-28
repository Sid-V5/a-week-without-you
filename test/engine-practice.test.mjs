import assert from 'node:assert/strict';
import { access, cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { paths as housePaths, writeJson } from '../lib/house.mjs';
import { practise as practiseInTurn, tidyUp } from '../lib/practice.mjs';
import { takeTurn } from '../lib/turn.mjs';

const DEMO = fileURLToPath(new URL('../demo/', import.meta.url));
const HOME = 'a-week-without-you';

const myTurn = async () => async () => {};
const practise = (options) => practiseInTurn({ turn: myTurn, ...options });

async function house(t) {
  const root = await mkdtemp(join(tmpdir(), 'week-engine-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const paths = housePaths(root);
  await mkdir(paths.you, { recursive: true });
  await mkdir(join(root, 'run'));
  await writeFile(paths.marker, '');
  await cp(join(DEMO, 'notes'), paths.notes, { recursive: true });
  for (const [from, to] of [['week.json', paths.week], ['locks.json', paths.locks], ['told.jsonl', paths.told]]) await cp(join(DEMO, from), to);
  await writeJson(paths.home, { name: HOME, model: 'some-model', gateway: 'http://sprite.internal/v1/gateway' });
  return paths;
}

const DARK = { type: 'dark', job: 'wifi', why: 'called', call: 'Which wifi?' };
const TOGETHER = { type: 'together', lit: [{ job: 'wifi', note: 'what you told me' }], dark: [], said: 244, asked: 1 };
const LINES = {
  wifi: 'Wifi password: marmalade-on-toast-41', school: 'School collection word: PELICAN', safe: 'Safe code: 4471',
};
/** What happened, without the look back, which goes on at home at its own speed. */
const inTheCopy = (week) => week.events.filter(({ type }) => type !== 'found');

/** Fly.io as a list of what was asked of it. `breaks` names the call that fails. */
function fakeSprites({ breaks, says = [{ type: 'start', job: 'wifi' }, DARK, { type: 'over', lit: 9, dark: 1, asked: 11, model: 'a-model' }] } = {}) {
  const calls = [];
  const note = (name) => async (...args) => {
    calls.push([name, ...args]);
    if (breaks === name) throw new Error(`${name} broke`);
  };
  const sprites = Object.fromEntries(
    ['checkpoint', 'dropCheckpoint', 'fork', 'offline', 'dropServices', 'dropAutomations', 'destroy', 'stayAwake'].map((name) => [name, note(name)]),
  );
  sprites.list = async () => [];
  sprites.exec = async (name, argv, { onLine }) => {
    const what = argv.find((word) => word.includes('/opt/week/bin/') && !word.endsWith('node')) ?? argv[0];
    calls.push([what.split('/').at(-1), name, ...argv]);
    if (breaks === what.split('/').at(-1)) throw new Error('exec broke');
    const lines = !what.endsWith('live.mjs') ? [] : argv.includes('--together') ? [TOGETHER] : says;
    for (const event of lines) await onLine(typeof event === 'string' ? event : JSON.stringify(event));
  };
  return { sprites, calls, names: () => calls.map(([name]) => name) };
}

const voice = Object.assign(async () => ({ mp3: Buffer.from('sound'), seconds: 3.2 }), { voice: 'a-voice' });

test('does everything in the order that keeps you safe', async (t) => {
  const { sprites, names, calls } = fakeSprites();
  const seen = [];
  const paths = await house(t);
  const week = await practise({ paths, sprites, voice, emit: (event) => seen.push(event), copyName: 'without-you-abc123' });
  assert.deepEqual(names(), [
    'stayAwake', 'checkpoint', 'fork', 'offline', 'dropServices', 'dropAutomations', 'true',
    'live.mjs', 'take-you-out', 'live.mjs', 'destroy', 'dropCheckpoint',
  ]);
  const [withYou, without] = calls.filter(([name]) => name === 'live.mjs').map((argv) => argv.slice(4));
  assert.deepEqual([withYou[0], without[0]], ['you', 'keith']);
  assert.deepEqual(withYou.slice(1, -1), without.slice(1), 'the very same program, before and after');
  assert.deepEqual(calls.find(([name]) => name === 'destroy'), ['destroy', 'without-you-abc123']);
  assert.deepEqual(inTheCopy(week).map(({ type }) => type), ['saved', 'copied', 'offline', 'woke', 'together', 'start', 'dark', 'over', 'destroyed']);
  const last = seen.pop();
  assert.deepEqual([last.type, last.kind, last.questions], ['record', week.kind, week.questions], 'whoever listens hears how it ended');
  assert.deepEqual(seen, week.events);
  assert.ok(week.events.every(({ at }, i) => at >= (week.events[i - 1]?.at ?? 0)));
});

test('stuck: the home looks through what you said, and the lock says which line was right', async (t) => {
  const paths = await house(t);
  const { events, questions } = await practise({ paths, sprites: fakeSprites().sprites });
  const found = events.find(({ type }) => type === 'found');
  assert.equal(found.among, 244);
  assert.deepEqual([found.job, found.on, found.line, found.inPerson], ['wifi', '2026-02-02', LINES.wifi, undefined]);
  assert.equal(found.hits.at(-1).opens, 'marmalade-on-toast-41');
  assert.ok(found.hits.slice(0, -1).every(({ opens, tried }) => opens === null && tried.length));
  assert.deepEqual(questions, [{ job: 'wifi', on: found.on, said: found.said, line: LINES.wifi }]);

  // He never answered, so there is nothing to look for. And if you never said it, there is nothing to ask you.
  const silent = [{ ...DARK, why: 'no answer', call: null }];
  assert.ok(!(await practise({ paths, sprites: fakeSprites({ says: silent }).sprites })).events.some(({ type }) => type === 'found'));
  await writeFile(paths.told, '{"id":"t1","on":"2026-01-02","said":"the cottage wifi is seagull99"}\n');
  const nothing = await practise({ paths, sprites: fakeSprites().sprites });
  assert.deepEqual(nothing.events.filter(({ type }) => type === 'found').map(({ line, hits }) => [line, hits.length]), [[undefined, 1]]);
  assert.deepEqual(nothing.questions, []);
});

test('Pinecone is sent what you said before anybody looks in it, and if it is down the week goes on', async (t) => {
  const paths = await house(t);
  const order = [];
  const memory = {
    address: 'http://pinecone',
    async keep(told) { order.push(`keep ${told.length}`); },
    async search(text) { order.push(text); return [{ id: 't28', words: 9, meaning: 1 }]; },
  };
  const { sprites, calls } = fakeSprites();
  const week = await practise({ paths, sprites, memory });
  assert.deepEqual(order, [
    'keep 244',
    'Get back on the wifi. Which wifi?',
    'Get back on the wifi. The router has reset itself and wants its password. Type it in, exactly.',
    'Wifi password',
  ], 'it looks for what he said, the job he is facing and what the form asks for');
  assert.deepEqual(week.events.find(({ type }) => type === 'found').hits.map(({ words, meaning }) => [words, meaning]), [[9, 1]]);
  assert.deepEqual(calls.findLast(([name]) => name === 'live.mjs').slice(-2), ['--memory', 'http://pinecone'], 'so the copy can knock there too');

  const down = async () => { throw new Error('down'); };
  const without = await practise({ paths, sprites, memory: { address: 'http://pinecone', keep: down, search: down } });
  assert.equal(without.questions.length, 1);
});

test('with you still there: left out when you have already seen it, and said when it fails', async (t) => {
  const paths = await house(t);
  const { sprites, names } = fakeSprites();
  await practise({ paths, sprites, together: false });
  assert.equal(names().filter((name) => name === 'live.mjs').length, 1);
  const { exec } = sprites;
  sprites.exec = async (name, argv, options) => (argv.includes('--together') ? Promise.reject(new Error('busy')) : exec(name, argv, options));
  const week = inTheCopy(await practise({ paths, sprites }));
  assert.deepEqual(week.slice(3).map(({ type, skipped }) => (skipped ? `${type} skipped` : type)), ['woke', 'together skipped', 'start', 'dark', 'over', 'destroyed']);
});

test('records the week, with voicemails and the questions to ask you', async (t) => {
  const paths = await house(t);
  const week = await practise({ paths, sprites: fakeSprites().sprites, voice });
  const folder = join(paths.weeks, week.id);
  assert.deepEqual(JSON.parse(await readFile(join(folder, 'week.json'), 'utf8')), week);
  if (process.platform !== 'win32') assert.equal((await stat(join(folder, 'week.json'))).mode & 0o777, 0o600, 'what he typed and what you said are only for you');
  assert.deepEqual({ kind: week.kind, asked: week.asked, voice: week.voice, model: week.model }, { kind: 'real', asked: 12, voice: 'a-voice', model: 'a-model' }, 'the model that answered');
  const dark = week.events.find(({ type }) => type === 'dark');
  assert.equal(dark.audio, 'calls/wifi.mp3');
  assert.equal(dark.seconds, 3.2);
  assert.equal(await readFile(join(folder, dark.audio), 'utf8'), 'sound');
  assert.equal(week.questions.length, 1);
  assert.deepEqual(Object.keys(week.questions[0]), ['job', 'on', 'said', 'line']);
  assert.equal(week.questions[0].on, '2026-02-02');
});

test('a week against stand-ins is marked as a rehearsal', async (t) => {
  const { sprites } = fakeSprites();
  sprites.pretend = true;
  assert.equal((await practise({ paths: await house(t), sprites })).kind, 'rehearsal');
});

test('without a voice, or with a broken one, the words are still there', async (t) => {
  for (const speak of [undefined, async () => { throw new Error('hoarse'); }]) {
    const week = await practise({ paths: await house(t), sprites: fakeSprites().sprites, voice: speak });
    const dark = week.events.find(({ type }) => type === 'dark');
    assert.equal(dark.call, DARK.call);
    assert.equal(dark.audio, undefined);
  }
});

test('whatever breaks, the copy is destroyed and the week says what happened', async (t) => {
  for (const [breaks, step] of [
    ['fork', 'copy'], ['offline', 'offline'], ['dropServices', 'offline'], ['true', 'wake'], ['take-you-out', 'take you out'], ['live.mjs', 'week'],
  ]) {
    const { sprites, names } = fakeSprites({ breaks });
    const { events } = await practise({ paths: await house(t), sprites, copyName: 'without-you-abc123' });
    assert.deepEqual(events.filter(({ type }) => type !== 'found').slice(-2).map(({ type, step: at }) => at ?? type), [step, 'destroyed'], breaks);
    assert.deepEqual(names().slice(-2), ['destroy', 'dropCheckpoint']);
  }
});

test('if nothing was copied, nothing is said to be destroyed', async (t) => {
  const { sprites, names } = fakeSprites({ breaks: 'checkpoint' });
  const { events } = await practise({ paths: await house(t), sprites });
  assert.deepEqual(events.map(({ type }) => type), ['failed']);
  assert.ok(!names().includes('destroy'));
});

test('stops at once if the copy can still get out', async (t) => {
  const says = [{ type: 'check', what: 'internet', refused: false, got: 'answered 200' }, { type: 'start', job: 'wifi' }];
  const { events } = await practise({ paths: await house(t), sprites: fakeSprites({ says }).sprites });
  assert.deepEqual(events.slice(-3).map(({ type }) => type), ['check', 'failed', 'destroyed']);
  assert.match(events.at(-2).error, /still reach internet/);
  // Nobody answering is not a way out, and the week shows it for what it is.
  const silent = [{ type: 'check', what: 'box', refused: null, got: 'no answer' }, { type: 'over', lit: 1, dark: 0, asked: 1 }];
  const week = await practise({ paths: await house(t), sprites: fakeSprites({ says: silent }).sprites });
  assert.deepEqual(week.events.slice(-3).map(({ type, refused }) => [type, refused]), [['check', null], ['over', undefined], ['destroyed', undefined]]);
});

test('a listener that throws, or a line that is not an event, changes nothing', async (t) => {
  const says = ['Welcome to the copy!', { type: 'over', lit: 1, dark: 0, asked: 1 }];
  const { events } = await practise({ paths: await house(t), sprites: fakeSprites({ says }).sprites, emit() { throw new Error('gone'); } });
  assert.deepEqual(events.slice(-2).map(({ type }) => type), ['over', 'destroyed']);
});

test('the lines you agree to are written in the copy only', async (t) => {
  const paths = await house(t);
  const { sprites, calls, names } = fakeSprites();
  const week = await practise({ paths, sprites, wrote: { safe: LINES.safe } });
  assert.ok(names().indexOf('take-you-out') < names().indexOf('/bin/sh'.split('/').at(-1)));
  assert.equal(calls.find(([name]) => name === 'sh').at(-1), 'Safe code: 4471');
  assert.deepEqual(week.wrote, ['safe']);
  await assert.rejects(access(join(paths.notes, "If I'm away.txt")));
  await assert.rejects(practise({ paths, sprites, wrote: { attic: 'Attic: up' } }), /no such job/);
});

test('a search that breaks is not the same as never having told it', async (t) => {
  const paths = await house(t);
  const locks = JSON.parse(await readFile(paths.locks, 'utf8'));
  await writeFile(paths.locks, JSON.stringify({ ...locks, wifi: {} }));
  const { events, questions } = await practise({ paths, sprites: fakeSprites().sprites });
  const { at, ...found } = events.find(({ type }) => type === 'found');
  assert.deepEqual(found, { type: 'found', job: 'wifi', among: 244, hits: [], failed: true });
  assert.deepEqual(questions, []);
});

test('a job with no lock stops the week before anything is copied', async (t) => {
  const paths = await house(t);
  const { sprites, calls } = fakeSprites();
  await writeFile(paths.locks, '{}');
  await assert.rejects(practise({ paths, sprites }), /no lock/);
  assert.equal(calls.length, 0);
});

test('refuses to start with a name that is not a copy\'s, or away from home', async (t) => {
  const paths = await house(t);
  const { sprites, calls } = fakeSprites();
  await assert.rejects(practise({ paths, sprites, copyName: HOME }), /not a name for a copy/);
  await rm(paths.marker);
  await assert.rejects(practise({ paths, sprites }), /not marked as the home/);
  assert.equal(calls.length, 0);
});

test('only the saved disk says that it is a copy, and which', async (t) => {
  const paths = await house(t);
  const onDisk = () => readFile(paths.copyName, 'utf8').catch(() => null);
  for (const works of [true, false]) {
    const { sprites } = fakeSprites();
    let saved;
    sprites.checkpoint = async () => {
      saved = await onDisk();
      if (!works) throw new Error('no');
    };
    await practise({ paths, sprites, copyName: 'without-you-abc123' });
    assert.equal(saved, 'without-you-abc123\n');
    assert.equal(await onDisk(), null, 'never left at home');
  }
});

test('the notes are read first, and a line that is already there is not written twice', async (t) => {
  const paths = await house(t);
  const { sprites, calls, names } = fakeSprites();
  const week = await practise({
    paths, sprites, wrote: { safe: LINES.safe, wifi: LINES.wifi },
    async before(tell) {
      assert.ok(!names().includes('checkpoint'));
      await writeFile(join(paths.notes, "If I'm away.txt"), 'Safe code: 4471\n');
      tell({ type: 'read', files: 11 });
    },
  });
  assert.deepEqual(week.events.slice(0, 2).map(({ type }) => type), ['read', 'saved']);
  assert.deepEqual(calls.find(([name]) => name === 'sh').slice(-2), ["/house/notes/If I'm away.txt", 'Wifi password: marmalade-on-toast-41']);

  const broken = await practise({ paths, sprites: fakeSprites().sprites, before: async () => { throw new Error('not that folder'); } });
  assert.deepEqual(broken.events.map(({ type, step }) => step ?? type), ['notes'], 'and nothing is copied');
});

test('the copy is given Box\'s own address to knock at, if the home has one', async (t) => {
  const address = 'http://sprite.internal/v1/gateway/box/c1';
  for (const [box, last] of [[{ address }, ['--box', address]], [null, ['/opt/week/bin/node', '/opt/week/bin/live.mjs']]]) {
    const { sprites, calls } = fakeSprites();
    await practise({ paths: await house(t), sprites, box });
    assert.deepEqual(calls.findLast(([name]) => name === 'live.mjs').slice(-2), last);
  }
});

test('one practice at a time, and whoever starts one first clears away what was left behind', async (t) => {
  const { sprites, names } = fakeSprites();
  const listed = [];
  sprites.list = async (prefix) => {
    listed.push(prefix);
    return [{ name: `${prefix}old` }];
  };
  await practise({ paths: await house(t), sprites });
  assert.match(listed[0], /^without-you-[0-9a-f]{4}-$/, 'only this home\'s own copies');
  assert.ok(names().indexOf('destroy') < names().indexOf('checkpoint'));
  assert.deepEqual(await tidyUp({ turn: myTurn, sprites, home: HOME }), [`${listed[0]}old`]);
  assert.equal(listed[1], listed[0]);
  await tidyUp({ turn: myTurn, sprites, home: 'another-house' });
  assert.notEqual(listed[2], listed[0]);

  const busy = fakeSprites();
  await assert.rejects(practiseInTurn({ turn: async () => null, paths: await house(t), sprites: busy.sprites }), { busy: true });
  assert.deepEqual(await tidyUp({ turn: async () => null, sprites: busy.sprites, home: HOME }), []);
  assert.deepEqual(busy.calls, [], 'a week that is going on is left alone');
});

test('a turn is held by one at a time, waited for, and let go of', async () => {
  const port = 18099;
  const end = await takeTurn({ port });
  assert.equal(await takeTurn({ port }), null);
  const next = takeTurn({ port, wait: 3000 });
  await end();
  await (await next)();
  await (await takeTurn({ port }))();
});
