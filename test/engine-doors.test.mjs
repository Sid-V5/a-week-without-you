// Can the copy still get out? What counts as a refusal, and what doesn't.
import assert from 'node:assert/strict';
import { createServer } from 'node:net';
import { test } from 'node:test';
import { checkConnector, checkInternet } from '../lib/doors.mjs';
import { fake, listen } from './web-fakes.mjs';

const box = async (t, ...replies) => {
  const { url, requests } = await fake(t, () => (replies.length > 1 ? replies.shift() : replies[0]));
  const { refused, got } = await checkConnector('box', `${url}/2.0/folders/0/items?limit=1`);
  return [refused, got, requests.length];
};

test('an answer means it got in, and a no is a no', async (t) => {
  assert.deepEqual(await box(t, { body: { entries: [] } }), [false, 'answered 200', 1]);
  assert.deepEqual(await box(t, { status: 403, body: { error: { message: 'Only for Sprites\n named a-week.' } } }), [true, '403 Only for Sprites named a-week.', 1]);
  assert.deepEqual(await box(t, { status: 401, body: 'no' }), [true, '401', 1]);
});

test('being busy, broken or silent is not a refusal: it knocks once more and then says so', async (t) => {
  assert.deepEqual(await box(t, { status: 503, body: { message: 'Try later' } }), [null, '503 Try later', 2]);
  assert.deepEqual(await box(t, { status: 429 }), [null, '429', 2]);
  assert.deepEqual(await box(t, { status: 500 }, { status: 403 }), [true, '403', 2], 'the second time it is told no');
  assert.deepEqual(await box(t, { status: 500 }, {}), [false, 'answered 200', 2], 'and here it was let in after all');
  const silent = await listen(t, Object.assign(createServer((socket) => socket.resume()), { closeAllConnections() {} }));
  assert.deepEqual(await checkConnector('box', silent, 60), { type: 'check', what: 'box', refused: null, got: 'no answer' });
  const etimedout = () => Promise.reject(Object.assign(new TypeError('fetch failed'), { cause: { code: 'ETIMEDOUT' } }));
  assert.deepEqual(await checkInternet('http://fly.io', 60, etimedout), { type: 'check', what: 'internet', refused: null, got: 'no answer' });
  assert.deepEqual(await checkConnector('box', 'http://box', 60, etimedout), { type: 'check', what: 'box', refused: null, got: 'no answer' });
});

test('the internet: only Fly.io\'s own refusal, or no way there at all, counts as cut off', async (t) => {
  const denied = await fake(t, () => ({ status: 403, headers: { 'x-sprite-egress-error': 'domain not allowed' } }));
  assert.deepEqual(await checkInternet(denied.url), { type: 'check', what: 'internet', refused: true, got: 'domain not allowed' });
  const open = await fake(t, () => ({ status: 503 }));
  assert.equal((await checkInternet(open.url)).refused, false, 'even an error page comes from out there');
  const gone = createServer();
  await new Promise((done) => gone.listen(0, '127.0.0.1', done));
  const { port } = gone.address();
  await new Promise((done) => gone.close(done));
  assert.deepEqual(await checkInternet(`http://127.0.0.1:${port}`), { type: 'check', what: 'internet', refused: true, got: 'ECONNREFUSED' });
});
