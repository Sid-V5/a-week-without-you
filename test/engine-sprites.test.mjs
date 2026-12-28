import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { createSprites } from '../lib/sprites.mjs';

const KEY = 'fm2_not-a-real-key';

/** A server that gives these replies in turn (the last one for ever), and a client that talks to it. */
async function talk(t, replies, options = {}) {
  const calls = [];
  const server = createServer(async (req, res) => {
    let body = '';
    for await (const chunk of req) body += chunk;
    calls.push({ call: `${req.method} ${req.url}`, headers: req.headers, body: body && JSON.parse(body) });
    const answer = replies[Math.min(calls.length, replies.length) - 1];
    if (typeof answer === 'function') return answer(res);
    const [status, value, headers] = answer;
    const lines = Array.isArray(value);
    res.writeHead(status, { 'content-type': lines ? 'application/x-ndjson' : 'application/json', ...headers });
    res.end(lines ? value.map((one) => `${JSON.stringify(one)}\n`).join('') : value && JSON.stringify(value));
  });
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => { server.closeAllConnections(); server.close(); });
  return { calls, sprites: createSprites({ base: `http://127.0.0.1:${server.address().port}/v1`, pause: 1, ...options }) };
}

const drop = (res) => res.destroy();
const done = { type: 'exec', exit_status: 0 };

test('asks in the way Fly.io expects', async (t) => {
  const { calls, sprites } = await talk(t, [[200, [{ type: 'fork' }]]], { token: KEY });
  await sprites.fork('home', 'v1', 'copy');
  assert.equal(calls[0].call, 'POST /v1/sprites/home/fork');
  assert.deepEqual(calls[0].body, { id: 'v1', new_sprite_name: 'copy' });
  assert.equal(calls[0].headers['sprites-api-version'], '2026-12-01');
  assert.equal(calls[0].headers.authorization, `Bearer ${KEY}`);
});

test('through a connector no key is sent', async (t) => {
  const { calls, sprites } = await talk(t, [[200, {}]]);
  await sprites.offline('copy');
  assert.equal(calls[0].headers.authorization, undefined);
  assert.deepEqual(calls[0].body, { rules: [{ domain: '*', action: 'deny' }] });
});

test('waits its turn when Fly.io is busy, and gives up on a real no', async (t) => {
  const busy = await talk(t, [
    [409, { error: { code: 'fork_source_busy', message: 'busy' } }],
    [429, { error: 'slow down' }],
    [429, { error: 'sprite_creation_rate_limited', message: 'Ten a minute is the limit', retry_after_seconds: 1 }],
    [200, [{ type: 'error', error: { code: 'storage_busy', message: 'busy' } }]],
    [200, [{ type: 'fork' }]],
  ]);
  await busy.sprites.fork('home', 'v1', 'copy');
  assert.equal(busy.calls.length, 5);

  const no = await talk(t, [[402, { error: { code: 'free_plan_limit', message: 'Three Sprites is the limit' } }]], { token: KEY });
  await assert.rejects(no.sprites.fork('home', 'v1', 'copy'), (error) => /Three Sprites/.test(error.message) && !error.message.includes(KEY));
  assert.equal(no.calls.length, 1);
});

test('an error after a 200 is still an error, in both of its shapes', async (t) => {
  for (const bad of [{ type: 'error', error: { code: 'x', message: 'It broke' } }, { type: 'error', code: 'x', error: 'It broke' }]) {
    const { sprites } = await talk(t, [[200, [{ type: 'info' }, bad]]]);
    await assert.rejects(sprites.checkpoint('home', 'v1'), /It broke/);
  }
});

test('gives whole lines, however they arrive', async (t) => {
  const pieces = [{ type: 'stdout', data: 'one\ntw' }, { type: 'stderr', data: 'noise' }, { type: 'stdout', data: 'o\nthree' }, done]
    .map((event) => `${JSON.stringify(event)}\n`).join('');
  const { calls, sprites } = await talk(t, [(res) => {
    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    res.write(pieces.slice(0, 25));
    setTimeout(() => res.end(pieces.slice(25)), 20);
  }]);
  const lines = [];
  await sprites.exec('copy', ['ls'], { user: 'keith', timeout: 5000, onLine: (line) => lines.push(line) });
  assert.deepEqual(lines, ['one', 'two', 'three']);
  assert.deepEqual(calls[0].body, { argv: ['ls'], user: 'keith', timeout_ms: 5000 });
});

test('a command that fails, is cut off or runs out of time is an error', async (t) => {
  const failed = await talk(t, [[200, [{ type: 'stderr', data: 'No such file\n' }, { type: 'exec', exit_status: 2 }]]]);
  await assert.rejects(failed.sprites.exec('copy', ['ls']), /No such file/);
  const cut = await talk(t, [[200, [{ type: 'stdout', data: 'one\n' }]]]);
  await assert.rejects(cut.sprites.exec('copy', ['ls']), /connection ended/i);
  const late = await talk(t, [[200, [{ type: 'error', error: { code: 'exec_timeout', message: 'Too long' } }]]]);
  await assert.rejects(late.sprites.exec('copy', ['ls']), /Too long/);
  assert.equal(late.calls.length, 1);
});

test('a command that has already said something is never run twice', async (t) => {
  const busy = { type: 'error', error: { code: 'rate_limited', message: 'busy' } };
  const { calls, sprites } = await talk(t, [[200, [{ type: 'stdout', data: 'one\n' }, busy]], [200, [done]]]);
  await assert.rejects(sprites.exec('copy', ['ls']), /busy/);
  assert.equal(calls.length, 1);
});

test('destroying keeps trying through a bad line, and gone is gone', async (t) => {
  const { calls, sprites } = await talk(t, [drop, [500, {}], drop, [404, { error: { code: 'not_found' } }]]);
  await sprites.destroy('copy');
  assert.equal(calls.length, 4);
  const never = await talk(t, [drop], { tries: 3 });
  await assert.rejects(never.sprites.destroy('copy'));
  assert.equal(never.calls.length, 3);
});

test('keeps the one service that can\'t be deleted, with nothing to run, and deletes every automation', async (t) => {
  const services = await talk(t, [[200, [{ type: 'sprite' }]]]);
  await services.sprites.dropServices('copy');
  assert.deepEqual(services.calls[0].body, { services: { http: { endpoint: { port: 8080, protocol: 'http' } } } });
  const jobs = await talk(t, [[200, { data: [{ name: 'practice' }, { name: 'b' }] }], [204]]);
  await jobs.sprites.dropAutomations('copy');
  assert.deepEqual(jobs.calls.map(({ call }) => call), [
    'GET /v1/sprites/copy/automations', 'DELETE /v1/sprites/copy/automations/practice', 'DELETE /v1/sprites/copy/automations/b',
  ]);
});

test('knows when it is talking to the pretend Fly.io', async (t) => {
  const real = await talk(t, [[200, {}]]);
  await real.sprites.offline('copy');
  assert.equal(real.sprites.pretend, false);
  const pretend = await talk(t, [[200, {}, { 'x-pretend': 'yes' }]]);
  await pretend.sprites.offline('copy');
  assert.equal(pretend.sprites.pretend, true);
});
