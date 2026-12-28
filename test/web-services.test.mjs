// The gateway, Gemini, Deepgram and Box, each against a stand-in on this machine.
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { test } from 'node:test';
import { promisify } from 'node:util';
import { createBox } from '../lib/box.mjs';
import { find, readList } from '../lib/connectors.mjs';
import { createThinker } from '../lib/think.mjs';
import { createVoice, mp3Seconds } from '../lib/voice.mjs';
import { DEMO, fake, fakeBox, folder, mp3, says } from './web-fakes.mjs';

const LIST = {
  connections: [
    { provider: 'dropbox', id: 'c0', gateway_base_url: 'http://sprite.internal/v1/gateway/dropbox/c0' },
    { provider: 'google_gemini', id: 'c1', gateway_base_url: 'http://sprite.internal/v1/gateway/google_gemini/c1/' },
    { provider: 'custom_api', id: 'c2', name: 'Fly', base_api_url: 'https://api.sprites.dev/v1' },
  ],
  restricted: [{ provider: 'box', access_reason: 'Only Sprites named a-week-without-you may use this.' }],
  available: [{ provider: 'deepgram', setup_url: 'https://fly.io/setup' }, { provider: 'box' }],
};

test('find: connected, restricted, available and none', async (t) => {
  const gate = await fake(t, () => ({ body: LIST }));
  const at = { gateway: `${gate.url}/v1/gateway` };
  assert.deepEqual(await find('gemini', at), { state: 'connected', base: 'http://sprite.internal/v1/gateway/google_gemini/c1', why: '' });
  assert.deepEqual(await find('box', at), { state: 'restricted', base: null, why: 'Only Sprites named a-week-without-you may use this.' });
  assert.equal((await find('deepgram', at)).state, 'available');
  assert.equal((await find('slack', at)).state, 'none');
  assert.equal(gate.requests[0].url, '/v1/gateway/list');
  assert.equal(gate.requests[0].headers.authorization, undefined);
});

test('find: the custom Fly.io connector is known by its address, and its base is built if missing', async (t) => {
  const gate = await fake(t, () => ({ body: LIST }));
  const found = await find('sprites', { gateway: gate.url });
  assert.deepEqual(found, { state: 'connected', base: `${gate.url}/custom_api/c2`, why: '', custom: true });
});

test('find: a custom connector to Pinecone comes before Fly.io\'s own', async (t) => {
  const own = { provider: 'pinecone', id: 'c3' };
  for (const custom of [{ name: 'Pinecone index' }, { name: 'Memory', provider_info: { base_api_url: 'https://home-1.svc.x.pinecone.io' } }]) {
    const gate = await fake(t, () => ({ body: { connections: [own, { provider: 'custom_api', id: 'c4', ...custom }] } }));
    assert.deepEqual(await find('pinecone', { gateway: gate.url }), { state: 'connected', base: `${gate.url}/custom_api/c4`, why: '', custom: true });
  }
  const gate = await fake(t, () => ({ body: { connections: [own], restricted: [{ provider: 'custom_api', name: 'Pinecone index' }] } }));
  assert.deepEqual(await find('pinecone', { gateway: gate.url }), { state: 'connected', base: `${gate.url}/pinecone/c3`, why: '' });
});

test('find: a gateway that is missing, broken or odd never throws', async (t) => {
  assert.equal((await find('box', { gateway: 'http://127.0.0.1:9' })).state, 'none');
  const bad = await fake(t, () => ({ body: '<html>no</html>' }));
  assert.equal((await find('box', { gateway: bad.url })).state, 'none');
  const refused = await fake(t, () => ({ status: 403, body: 'no' }));
  assert.equal((await find('box', { gateway: refused.url })).why, 'The gateway answered 403.');
  assert.deepEqual(readList({ connections: 'nonsense', restricted: [null] }), []);
  assert.deepEqual(readList(null), []);
});

const thinker = (url, more) => createThinker({ base: url, model: 'models/test-model', gap: 0, backoff: 1, ...more });
const ASK = { system: 'You are a test.', prompt: 'Say yes.', schema: { type: 'object' }, max: 50 };

test('think: sends the documented shape and gives back the object', async (t) => {
  const gemini = await fake(t, () => says({ ok: true }));
  const think = thinker(`${gemini.url}/v1/gateway/google_gemini/c1`);
  assert.deepEqual(await think(ASK), { ok: true });
  const [request] = gemini.requests;
  assert.equal(request.url, '/v1/gateway/google_gemini/c1/v1beta/models/test-model:generateContent');
  assert.equal(request.headers.authorization, undefined);
  assert.deepEqual(JSON.parse(request.body), {
    systemInstruction: { parts: [{ text: 'You are a test.' }] },
    contents: [{ role: 'user', parts: [{ text: 'Say yes.' }] }],
    generationConfig: { responseMimeType: 'application/json', responseJsonSchema: { type: 'object' }, maxOutputTokens: 50 },
  });
  assert.equal(think.calls, 1);
});

test('think: an address that already ends in v1beta is not given a second one', async (t) => {
  const gemini = await fake(t, () => says({}));
  await thinker(`${gemini.url}/v1beta/`)(ASK);
  assert.equal(gemini.requests[0].url, '/v1beta/models/test-model:generateContent');
});

test('think: 429 then success, and 503 then success', async (t) => {
  const gemini = await fake(t, (_, n) => [
    { status: 429, body: { error: { details: [{ retryDelay: '0.01s' }] } } },
    { status: 503, body: 'busy' },
    says({ third: true }),
  ][n - 1]);
  const think = thinker(gemini.url);
  assert.deepEqual(await think(ASK), { third: true });
  assert.equal(think.calls, 3);
});

test('think: gives up after its tries, and does not retry a refusal', async (t) => {
  const busy = await fake(t, () => ({ status: 429, headers: { 'retry-after': '0' } }));
  await assert.rejects(thinker(busy.url)(ASK), { why: 'busy' });
  assert.equal(busy.requests.length, 4);
  const refused = await fake(t, () => ({ status: 400, body: { error: { message: 'secret detail' } } }));
  await assert.rejects(thinker(refused.url)(ASK), (e) => e.why === 'refused' && !e.message.includes('secret'));
  assert.equal(refused.requests.length, 1);
  await assert.rejects(thinker('http://127.0.0.1:9', { tries: 2 })(ASK), { why: 'busy' });
});

test('think: when the day\'s free calls are gone it says so at once, and doesn\'t wait for midnight', async (t) => {
  const spent = (details) => ({ status: 429, body: { error: { details } } });
  for (const details of [
    [{ retryDelay: '10091s' }],
    [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }, { retryDelay: '20s' }],
  ]) {
    const gemini = await fake(t, () => spent(details));
    await assert.rejects(thinker(gemini.url)(ASK), (e) => e.why === 'used up' && /midnight in California/.test(e.message));
    assert.equal(gemini.requests.length, 1);
  }
});

test('think: when one model\'s free calls are gone the spare takes over for the rest of the day', async (t) => {
  const gone = { status: 429, body: { error: { details: [{ violations: [{ quotaId: 'GenerateRequestsPerDayPerProjectPerModel-FreeTier' }] }] } } };
  const none = new Set(['first']);
  const gemini = await fake(t, ({ url }) => (none.has(/models\/(\w+):/.exec(url)[1]) ? gone : says({ ok: 1 })));
  const think = thinker(gemini.url, { model: 'first', spare: 'second' });
  assert.deepEqual([await think(ASK), await think(ASK)], [{ ok: 1 }, { ok: 1 }]);
  assert.deepEqual(gemini.requests.map(({ url }) => /models\/(\w+):/.exec(url)[1]), ['first', 'second', 'second']);
  assert.equal(think.model, 'second');
  none.add('second');
  await assert.rejects(think(ASK), { why: 'used up' });
});

test('think: blocked, empty, cut off and broken replies are each named', async (t) => {
  const cases = [
    [{ body: { promptFeedback: { blockReason: 'SAFETY' } } }, 'blocked'],
    [says({ half: 1 }, 'SAFETY'), 'blocked'],
    [says('{"half":', 'MAX_TOKENS'), 'cut off'],
    [{ body: { candidates: [] } }, 'empty'],
    [{ body: {} }, 'empty'],
    [{ body: { candidates: [{ content: { parts: [{ text: '{"a":1}', thought: true }] } }] } }, 'empty'],
    [says('{"a": '), 'rubbish'],
    [says('[1,2]'), 'rubbish'],
    [says('yes'), 'rubbish'],
    [{ body: 'not json at all' }, 'rubbish'],
  ];
  const gemini = await fake(t, (_, n) => cases[n - 1][0]);
  const think = thinker(gemini.url);
  for (const [, why] of cases) await assert.rejects(think(ASK), { why });
});

test('think: a fenced object is still read', async (t) => {
  const gemini = await fake(t, () => says('```json\n{"a":1}\n```'));
  assert.deepEqual(await thinker(gemini.url)(ASK), { a: 1 });
});

test('think: calls are spaced out, even when asked together', async (t) => {
  const times = [];
  const gemini = await fake(t, () => (times.push(Date.now()), says({})));
  const think = thinker(gemini.url, { gap: 60 });
  await Promise.all([think(ASK), think(ASK), think(ASK)]);
  assert.ok(times[2] - times[0] >= 100, `calls were ${times[2] - times[0]} ms apart`);
});

test('voice: length is read from the MP3 itself', () => {
  assert.equal(mp3Seconds(mp3(100)), 2.6); // 100 × 576 / 22050
  assert.equal(mp3Seconds(mp3(100, [0xff, 0xfb, 0x90, 0x00], 417)), 2.6); // MPEG-1, 44100 Hz
  const tag = Buffer.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 5, 0xff, 0xfb, 0x90, 0, 0]);
  assert.equal(mp3Seconds(Buffer.concat([tag, mp3(100)])), 2.6);
  const info = mp3(1);
  info.write('Info', 13, 'latin1');
  assert.equal(mp3Seconds(Buffer.concat([info, mp3(100)])), 2.6);
  assert.equal(mp3Seconds(Buffer.from('<html>sorry</html>')), 0);
  assert.equal(mp3Seconds(Buffer.alloc(0)), 0);
});

test('voice: asks for MP3 in a British male voice, and waits out a 429', async (t) => {
  const deepgram = await fake(t, (_, n) => (n === 1 ? { status: 429 } : { headers: { 'content-type': 'audio/mpeg' }, body: mp3(50) }));
  const speak = createVoice({ base: `${deepgram.url}/v1/gateway/deepgram/c3`, backoff: 1 });
  const said = await speak('Hiya, it is Keith. '.repeat(200));
  assert.equal(said.seconds, 1.3);
  assert.equal(said.mp3.length, 50 * 156);
  const [, request] = deepgram.requests;
  assert.equal(request.url, '/v1/gateway/deepgram/c3/v1/speak?model=aura-2-draco-en&encoding=mp3');
  assert.equal(JSON.parse(request.body).text.length, 1900);
  assert.equal(request.headers.authorization, undefined);
});

test('voice: failures are reported without the reply', async (t) => {
  const refused = await fake(t, () => ({ status: 401, body: 'your key abc is bad' }));
  await assert.rejects(createVoice({ base: refused.url })('hello'), (e) => /401/.test(e.message) && !/abc/.test(e.message));
  assert.equal(refused.requests.length, 1);
  const odd = await fake(t, () => ({ body: 'not sound' }));
  await assert.rejects(createVoice({ base: odd.url })('hello'), /not an MP3/);
});

test('box: lists every page and reads a file', async (t) => {
  const box = await fakeBox(t, { 'a.txt': 'one', 'b.txt': 'two', 'c.txt': 'three' });
  const client = createBox({ base: box.url });
  assert.deepEqual((await client.list('77')).map((f) => f.name), ['a.txt', 'b.txt', 'c.txt']);
  assert.equal(await client.read('2'), 'two');
});

test('box: a new file goes to upload/files/content, a new version to the file', async (t) => {
  const box = await fakeBox(t, { 'a.txt': 'one' });
  const client = createBox({ base: box.url });
  await client.write('77', "If I'm away.txt", 'first\n');
  await client.write('77', "If I'm away.txt", 'first\nsecond\n');
  assert.deepEqual(box.uploads.map((u) => u.url), ['/upload/files/content', '/upload/files/2/content']);
  assert.deepEqual(box.uploads[0].attributes, { name: "If I'm away.txt", parent: { id: '77' } });
  assert.equal(box.text("If I'm away.txt"), 'first\nsecond\n');
  assert.equal(box.text('a.txt'), 'one');
});

test('box: a name taken since the folder was listed becomes a new version', async (t) => {
  const box = await fake(t, (request, n) => {
    if (n === 1) return { body: { total_count: 0, entries: [] } };
    if (n === 2) return { status: 409, body: { context_info: { conflicts: { id: '9' } } } };
    return { status: 201, body: {} };
  });
  await createBox({ base: box.url }).write('77', 'x.txt', 'hello');
  assert.equal(box.requests[2].url, '/upload/files/9/content');
});

test('box: waits for a download being prepared, follows a redirect, and retries a 429', async (t) => {
  const box = await fake(t, (request, n) => [
    { status: 202, headers: { 'retry-after': '0' } },
    { status: 429, headers: { 'retry-after': '0' } },
    { status: 302, headers: { location: '/dl/1' } },
    { body: 'the note' },
  ][n - 1]);
  assert.equal(await createBox({ base: box.url, backoff: 1 }).read('1'), 'the note');
});

test('box: refusals and huge files are errors', async (t) => {
  const refused = await fake(t, () => ({ status: 403, body: { message: 'no' } }));
  await assert.rejects(createBox({ base: refused.url }).list('77'), { status: 403 });
  const huge = await fake(t, () => ({ body: 'x'.repeat(300 * 1024) }));
  await assert.rejects(createBox({ base: huge.url }).read('1'), { status: 'too big' });
  await assert.rejects(createBox({ base: 'http://127.0.0.1:9', tries: 1 }).list('77'), /no reply/);
});

test('fill-box: the made-up notes go in an empty folder, and never in one that is somebody\'s own', async (t) => {
  const { url: gate } = await fake(t, () => ({ body: { connections: [{ provider: 'box', id: 'b', gateway_base_url: address }] } }));
  let address;
  const fill = async (box) => {
    address = box.url;
    const env = { ...process.env, WEEK_GATEWAY: gate, WEEK_BOX_FOLDER: '77', WEEK_ROOT: await folder(t) };
    return promisify(execFile)(process.execPath, [join(DEMO, '../bin/fill-box.mjs')], { env });
  };
  const empty = await fakeBox(t);
  assert.match((await fill(empty)).stdout, /all 10 notes. 10 of them are new/);
  assert.equal(empty.text('bins.txt'), await readFile(join(DEMO, 'notes/bins.txt'), 'utf8'));
  assert.match((await fill(empty)).stdout, /all 10 notes. 0 of them are new/);
  assert.equal(empty.uploads.length, 10);
  for (const files of [{ 'bins.txt': 'our own bins' }, { 'diary.txt': 'private' }]) {
    const own = await fakeBox(t, files);
    await assert.rejects(fill(own), /nothing was put there/);
    assert.equal(own.uploads.length, 0);
  }
});
