import assert from 'node:assert/strict';
import { access, cp, mkdir, mkdtemp, readFile, readdir, rm, stat, writeFile } from 'node:fs/promises';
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
  for (const [from, to] of [['week.json', paths.week], ['answers.json', paths.answers], ['told.jsonl', paths.told]]) await cp(join(DEMO, from), to);
  await writeJson(paths.home, { name: HOME, model: 'some-model', gateway: 'http://sprite.internal/v1/gateway' });
  return paths;
}

const DARK = { type: 'dark', job: 'wifi', why: 'called', call: 'Which wifi?' };

/** Fly.io as a list of what was asked of it. `breaks` names the call that fails. */
function fakeSprites({ breaks, says = [{ type: 'start', job: 'wifi' }, DARK, { type: 'over', lit: 9, dark: 1, asked: 11 }] } = {}) {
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
    if (what.endsWith('live.mjs')) for (const event of says) await onLine(typeof event === 'string' ? event : JSON.stringify(event));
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
    'stayAwake', 'checkpoint', 'fork', 'offline', 'dropServices', 'dropAutomations', 'true', 'take-you-out', 'live.mjs', 'destroy', 'dropCheckpoint',
  ]);
  assert.deepEqual(calls.find(([name]) => name === 'live.mjs').slice(2, 6), ['runuser', '-u', 'keith', '--']);
  assert.deepEqual(calls.find(([name]) => name === 'destroy'), ['destroy', 'without-you-abc123']);
  assert.deepEqual(week.events.map(({ type }) => type), ['saved', 'copied', 'offline', 'woke', 'start', 'dark', 'over', 'destroyed']);
  const last = seen.pop();
  assert.deepEqual([last.type, last.kind, last.questions], ['record', week.kind, week.questions], 'whoever listens hears how it ended');
  assert.deepEqual(seen, week.events);
  assert.ok(week.events.every(({ at }, i) => at >= (week.events[i - 1]?.at ?? 0)));
});

test('records the week, with voicemails and the questions to ask you', async (t) => {
  const paths = await house(t);
  const week = await practise({ paths, sprites: fakeSprites().sprites, voice });
  const folder = join(paths.weeks, week.id);
  assert.deepEqual(JSON.parse(await readFile(join(folder, 'week.json'), 'utf8')), week);
  assert.deepEqual({ kind: week.kind, asked: week.asked, voice: week.voice, model: week.model }, { kind: 'real', asked: 11, voice: 'a-voice', model: 'some-model' });
  const dark = week.events.find(({ type }) => type === 'dark');
  assert.equal(dark.audio, 'calls/wifi.mp3');
  assert.equal(dark.seconds, 3.2);
  assert.equal(await readFile(join(folder, dark.audio), 'utf8'), 'sound');
  assert.equal(week.questions.length, 1);
  assert.deepEqual(Object.keys(week.questions[0]), ['job', 'on', 'said', 'line']);
  assert.equal(week.questions[0].on, '2026-02-02');
  assert.equal((await stat(paths.locks)).mode & 0o777, 0o600);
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
    assert.deepEqual(events.slice(-2).map(({ type, step: at }) => at ?? type), [step, 'destroyed'], breaks);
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
});

test('a listener that throws, or a line that is not an event, changes nothing', async (t) => {
  const says = ['Welcome to the copy!', { type: 'over', lit: 1, dark: 0, asked: 1 }];
  const { events } = await practise({ paths: await house(t), sprites: fakeSprites({ says }).sprites, emit() { throw new Error('gone'); } });
  assert.deepEqual(events.slice(-2).map(({ type }) => type), ['over', 'destroyed']);
});

test('the lines you agree to are written in the copy only', async (t) => {
  const paths = await house(t);
  const { sprites, calls, names } = fakeSprites();
  const week = await practise({ paths, sprites, wrote: ['safe'] });
  assert.ok(names().indexOf('take-you-out') < names().indexOf('/bin/sh'.split('/').at(-1)));
  assert.equal(calls.find(([name]) => name === 'sh').at(-1), 'Safe: 4471');
  assert.deepEqual(week.wrote, ['safe']);
  await assert.rejects(access(join(paths.notes, "If I'm away.txt")));
  await assert.rejects(practise({ paths, sprites, wrote: ['bins'] }), /no line to write/);
});

test('what you would tell Keith yourself is said in the copy, apart from the notes, and nowhere else', async (t) => {
  const paths = await house(t);
  const { sprites, calls } = fakeSprites();
  const box = { address: 'http://box', write: () => assert.fail('never in Box') };
  const week = await practise({ paths, sprites, box, wrote: ['wifi'], told: ['school', 'safe'] });
  assert.deepEqual(calls.filter(([name]) => name === 'sh').map((argv) => argv.slice(argv.lastIndexOf('sh') + 1)), [
    ["/house/notes/If I'm away.txt", 'Wifi password: marmalade-on-toast-41'],
    ['/house/notes/Told in person.txt', 'School collection word: PELICAN', 'Safe: 4471'],
  ]);
  assert.deepEqual([week.wrote, week.told], [['wifi'], ['school', 'safe']]);
  assert.equal((await readdir(paths.notes)).some((name) => /^(If I'm away|Told)/.test(name)), false);
  await assert.rejects(practise({ paths, sprites, told: ['bins'] }), /no line to write/);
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
    paths, sprites, wrote: ['safe', 'wifi'],
    async before(tell) {
      assert.ok(!names().includes('checkpoint'));
      await writeFile(join(paths.notes, "If I'm away.txt"), 'Safe: 4471\n');
      tell({ type: 'read', files: 11 });
    },
  });
  assert.deepEqual(week.events.slice(0, 2).map(({ type }) => type), ['read', 'saved']);
  assert.deepEqual(calls.find(([name]) => name === 'sh').slice(-2), ["/house/notes/If I'm away.txt", 'Wifi password: marmalade-on-toast-41']);

  const broken = await practise({ paths, sprites: fakeSprites().sprites, before: async () => { throw new Error('not that folder'); } });
  assert.deepEqual(broken.events.map(({ type, step }) => step ?? type), ['notes'], 'and nothing is copied');
});

test('the copy is given Box\'s own address to knock at, if the home has one', async (t) => {
  for (const [box, last] of [[{ address: 'http://sprite.internal/v1/gateway/box/c1' }, 'http://sprite.internal/v1/gateway/box/c1'], [null, '/opt/week/bin/live.mjs']]) {
    const { sprites, calls } = fakeSprites();
    await practise({ paths: await house(t), sprites, box });
    assert.equal(calls.find(([name]) => name === 'live.mjs').at(-1), last);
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
