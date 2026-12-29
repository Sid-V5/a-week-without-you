// The few things the home asks of Fly.io. `base` is either a connector for https://api.sprites.dev/v1,
// which adds the key itself, or that address with a token.
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const VERSION = '2026-12-01';

// What Fly.io says when the same request may well work in a moment.
const BUSY = new Set([
  'fork_source_busy', 'rate_limited', 'storage_busy', 'sprite_start_failed', 'org_limit_exceeded',
]);

export class SpriteError extends Error {
  constructor(message, { code, status, wait } = {}) {
    super(message);
    this.code = code;
    // It also says so in the middle of a 200, with a code that isn't in its docs.
    this.busy = BUSY.has(code) || status === 429 || status === 503 || /temporarily unavailable/i.test(message);
    this.wait = wait;
    this.missing = code === 'not_found' || status === 404;
  }
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/** Errors come as {error: {code, message}}, as {error: "message", code} or as {error: "code", message}. */
function readError(body, status, wait = body?.retry_after_seconds) {
  const inner = body?.error;
  const code = inner?.code ?? body?.code;
  const message = inner?.message ?? body?.message ?? (typeof inner === 'string' ? inner : `Fly.io answered ${status}`);
  return new SpriteError(String(message).slice(0, 300), { code, status, wait });
}

/** The reply as objects, one for each line. An error can still arrive after a 200. */
async function* events(reply) {
  let rest = '';
  const decoder = new TextDecoder();
  const read = function* (lines) {
    for (const line of lines) {
      if (!line.trim()) continue;
      const event = JSON.parse(line);
      if (event.type === 'error') throw readError(event);
      yield event;
    }
  };
  for await (const chunk of reply.body ?? []) {
    const lines = (rest + decoder.decode(chunk, { stream: true })).split('\n');
    rest = lines.pop();
    yield* read(lines);
  }
  yield* read([rest]);
}

export function createSprites({ base, token, tries = 6, pause = 1000 }) {
  const root = base.replace(/\/+$/, '');

  async function send(method, path, { json, timeout = 60_000 } = {}) {
    const reply = await fetch(root + path, {
      method,
      redirect: 'error',
      signal: AbortSignal.timeout(timeout),
      headers: {
        'Sprites-Api-Version': VERSION,
        ...(token && { Authorization: `Bearer ${token}` }),
        ...(json && { 'Content-Type': 'application/json' }),
      },
      body: json && JSON.stringify(json),
    });
    api.pretend ||= reply.headers.has('x-pretend');
    if (reply.ok) return reply;
    const text = await reply.text();
    let body;
    try { body = JSON.parse(text); } catch { /* not every error is JSON */ }
    throw readError(body, reply.status, Number(reply.headers.get('retry-after')) || undefined);
  }

  /** Runs `work`, and again after a short wait while `again(error)` says it is worth it. */
  async function patiently(work, again = (error) => error.busy) {
    for (let n = 1; ; n++) {
      try {
        return await work();
      } catch (error) {
        if (n === tries || !again(error)) throw error;
        await sleep(Math.min((error.wait ?? n) * pause, 15_000));
      }
    }
  }

  /** A request that is finished once its whole reply has been read. */
  const ask = (method, path, options) => patiently(async () => {
    const reply = await send(method, path, options);
    if (reply.headers.get('content-type')?.includes('ndjson')) return Array.fromAsync(events(reply));
    const text = await reply.text();
    return text ? JSON.parse(text) : null;
  });

  const at = (name, rest = '') => `/sprites/${encodeURIComponent(name)}${rest}`;

  /** One go at a command. Gives its exit code, and passes on each line it prints. */
  async function run(name, argv, { user, timeout, onLine }) {
    const reply = await send('POST', at(name, '/exec'), {
      json: { argv, user, timeout_ms: timeout },
      timeout: timeout + 15_000,
    });
    let line = '';
    let complaint = '';
    for await (const event of events(reply)) {
      if (event.type === 'stderr') complaint = (complaint + event.data).slice(-500);
      if (event.type === 'stdout') {
        const lines = (line + event.data).split('\n');
        line = lines.pop();
        for (const whole of lines) await onLine?.(whole);
      }
      if (event.type === 'exec') {
        if (line) await onLine?.(line);
        if (event.exit_status) throw new SpriteError(complaint.trim() || `${argv[0]} ended with ${event.exit_status}`);
        return;
      }
    }
    throw new SpriteError('The connection ended before the command did');
  }

  const api = {
    /** True once a reply has said that it came from the pretend Fly.io in tools/pretend. */
    pretend: false,

    checkpoint: (name, id) => ask('POST', at(name, '/checkpoint'), { json: { id } }),

    /** The copy may take a few seconds to let go of the checkpoint after it is deleted. */
    dropCheckpoint: (name, id) => patiently(
      () => send('DELETE', at(name, `/checkpoints/${encodeURIComponent(id)}`)),
      (error) => !error.missing,
    ),

    fork: (name, id, newName) => ask('POST', at(name, '/fork'), { json: { id, new_sprite_name: newName } }),

    /** From now on nothing resolves and nothing connects. Fly.io enforces this outside the Sprite. */
    offline: (name) => ask('POST', at(name, '/policy/network'), { json: { rules: [{ domain: '*', action: 'deny' }] } }),

    /** Every Sprite has to have a service called "http", so that one stays, with nothing to run. */
    dropServices: (name) => ask('PUT', at(name, '/services'), {
      json: { services: { http: { endpoint: { port: 8080, protocol: 'http' } } } },
    }),

    async dropAutomations(name) {
      const { data } = await ask('GET', at(name, '/automations'));
      for (const job of data) await ask('DELETE', at(name, `/automations/${encodeURIComponent(job.name)}`));
    },

    /** Runs a command to its end. Rejects if it fails, is cut off or takes longer than `timeout`. */
    async exec(name, argv, { user = 'root', timeout = 60_000, onLine } = {}) {
      let heard = false;
      const listen = (line) => { heard = true; return onLine?.(line); };
      await patiently(
        () => run(name, argv, { user, timeout: Math.round(timeout), onLine: listen }),
        (error) => error.busy && !heard,
      );
    },

    /** Gone for good. Keeps trying through a bad connection, and doesn't mind if it is gone already. */
    destroy: (name) => patiently(
      () => send('DELETE', at(name), { timeout: 20_000 }).catch((error) => { if (!error.missing) throw error; }),
      () => true,
    ),

    async list(prefix) {
      const { sprites } = await ask('GET', `/sprites?max_results=500&prefix=${encodeURIComponent(prefix)}`);
      return sprites.filter(({ name }) => name.startsWith(prefix));
    },

    /** Holds the home awake, so that it doesn't doze off in the middle of a week. A Sprite may always do
     *  this for itself; asking from outside needs a key with full access. */
    stayAwake: (name, ms) => promisify(execFile)('/.sprite/bin/sprite-env', ['keep-awake', '--for', `${Math.ceil(ms / 60_000)}m`], { timeout: 10_000 })
      .catch(() => ask('POST', at(name, '/keep-awake'), { json: { duration_ms: ms } })),
  };
  return api;
}
