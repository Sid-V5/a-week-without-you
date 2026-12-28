// The public page: a fixed list of files from web/, and a few small calls about the made-up house.
// It is open to anyone, so it takes little, says little and keeps nothing a visitor types.
import { createReadStream } from 'node:fs';
import { readdir, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { CAPS, createLimits, EACH, visitorOf } from './lib/limits.mjs';
import { askKeith, createLive, homeKit } from './lib/live.mjs';
import { paths as housePaths, readJson } from './lib/house.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.txt': 'text/plain; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.ico': 'image/x-icon',
  '.mp3': 'audio/mpeg', '.woff2': 'font/woff2',
};

export const HEADERS = {
  'content-security-policy': "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; "
    + "media-src 'self'; font-src 'self'; connect-src 'self'; manifest-src 'self'; "
    + "base-uri 'none'; form-action 'self'; frame-ancestors 'none'",
  'x-content-type-options': 'nosniff',
  'x-frame-options': 'DENY',
  'referrer-policy': 'no-referrer',
  'cross-origin-opener-policy': 'same-origin',
  'cross-origin-resource-policy': 'same-origin',
  'permissions-policy': 'camera=(), microphone=(), geolocation=()',
  'strict-transport-security': 'max-age=31536000',
};

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'content-type': TYPES['.json'], 'content-length': Buffer.byteLength(body), 'cache-control': 'no-store',
  });
  res.end(body);
}

/** A small JSON object from the request, or an HttpError. */
export async function readBody(req, limit = 4096) {
  // Insisting on this type also stops another site's plain form from posting here.
  if (!/^application\/json\b/i.test(req.headers['content-type'] ?? '')) throw new HttpError(415, 'Send JSON.');
  const tooBig = new HttpError(413, 'That is too long.');
  if (Number(req.headers['content-length']) > limit) throw tooBig;
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > limit) throw tooBig;
    chunks.push(chunk);
  }
  let value;
  try {
    value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  } catch {
    throw new HttpError(400, 'That was not JSON.');
  }
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new HttpError(400, 'Send an object.');
  return value;
}

/**
 * The list of files that may be served, made once: URL path to file. A request is only ever looked
 * up in it, so no part of what a visitor sends is turned into a file name. Links are left out.
 */
export async function fileList(dir, prefix = '/', list = new Map()) {
  const entries = await readdir(dir, { withFileTypes: true }).catch(() => []);
  for (const entry of entries) {
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]*$/.test(entry.name)) continue;
    const file = join(dir, entry.name);
    if (entry.isDirectory()) await fileList(file, `${prefix}${entry.name}/`, list);
    else if (entry.isFile() && TYPES[extname(entry.name)]) {
      list.set(`${prefix}${entry.name}`, { file, type: TYPES[extname(entry.name)] });
    }
  }
  if (list.has(`${prefix}index.html`)) list.set(prefix, list.get(`${prefix}index.html`));
  return list;
}

/** Sends one file, or the part of it asked for (some browsers only play sound that way). */
export async function sendFile(req, res, { file, type }) {
  const size = await stat(file).then((s) => s.size, () => null);
  if (size === null) return sendJson(res, 404, { error: 'Not found.' });
  const headers = { 'content-type': type, 'accept-ranges': 'bytes', 'cache-control': 'no-cache' };
  let start = 0;
  let end = size - 1;
  let status = 200;
  const range = /^bytes=(\d{0,12})-(\d{0,12})$/.exec(req.headers.range ?? '');
  if (range && (range[1] || range[2])) {
    if (range[1]) {
      start = Number(range[1]);
      end = range[2] ? Math.min(Number(range[2]), end) : end;
    } else start = Math.max(0, size - Number(range[2]));
    if (start > end) {
      res.writeHead(416, { 'content-range': `bytes */${size}` });
      return res.end();
    }
    status = 206;
    headers['content-range'] = `bytes ${start}-${end}/${size}`;
  }
  headers['content-length'] = end - start + 1;
  res.writeHead(status, headers);
  if (req.method === 'HEAD' || !size) return res.end();
  createReadStream(file, { start, end }).on('error', () => res.destroy()).pipe(res);
}

/** An HTTP server with the headers, timeouts and error handling both pages need. */
export function makeServer(handle) {
  const server = createServer({ connectionsCheckingInterval: 2000 }, async (req, res) => {
    for (const [name, value] of Object.entries(HEADERS)) res.setHeader(name, value);
    try {
      await handle(req, res, (req.url ?? '/').split('?')[0]);
    } catch (error) {
      if (res.headersSent) return res.destroy();
      const known = error instanceof HttpError;
      if (!known) console.error(`A request failed: ${error?.name}`); // never what was sent
      if (!req.complete) res.setHeader('connection', 'close');
      sendJson(res, known ? error.status : 500, { error: known ? error.message : 'Something went wrong.' });
    }
  });
  server.headersTimeout = 10_000;
  server.requestTimeout = 15_000;
  server.keepAliveTimeout = 5_000;
  server.maxConnections = 500;
  return server;
}

function only(req, ...methods) {
  if (!methods.includes(req.method)) throw new HttpError(405, 'Not like that.');
}

/** Everything so far, then each new event as it happens. */
function stream(req, res, run, viewers, most) {
  only(req, 'GET');
  const seen = Math.min(Number.parseInt(req.headers['last-event-id'], 10) || 0, run.events.length);
  // A browser that reconnects after the end is told there is nothing more, so it stops trying.
  if (run.done && seen && seen === run.events.length) {
    res.writeHead(204);
    return res.end();
  }
  if (viewers.size >= most) throw new HttpError(503, 'Too many people are watching. Try again shortly.');
  res.writeHead(200, {
    'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no',
  });
  res.write('retry: 5000\n\n');
  const send = (event, number) => {
    if (!event) return res.end(); // the week is over
    res.write(`id: ${number}\ndata: ${JSON.stringify(event)}\n\n`);
    if (res.writableLength > 1_000_000) res.destroy();
  };
  // Nothing may wait between the replay and joining, or an event could slip past.
  for (let i = seen; i < run.events.length; i++) send(run.events[i], i + 1);
  if (run.done) return res.end();
  const beat = setInterval(() => res.write(': still here\n\n'), 15_000);
  viewers.add(res);
  run.watchers.add(send);
  res.on('close', () => {
    clearInterval(beat);
    viewers.delete(res);
    run.watchers.delete(send);
  });
}

/** Fly.io says who is calling. Without that, every visitor looks the same and shares one limit. */
const visitor = (req) => visitorOf(req.headers['fly-client-ip']);

const text = (value, most) => typeof value === 'string' && value.trim().length > 0 && value.length <= most;

/**
 * live is from createLive, thinker() gives the model or null, limits counts the day,
 * week is the made-up house's week.json and files comes from fileList.
 */
export function createPublicServer({
  files, live, thinker, limits, week, viewersMost = 200, atOnce = 3, noteTime = 40_000,
}) {
  const viewers = new Set();
  let thinking = 0;

  async function note(req, res) {
    only(req, 'POST');
    const body = await readBody(req);
    if (!text(body.task, 200) || !text(body.note, 600)) {
      throw new HttpError(400, 'Give a task, and a note of 600 characters or fewer.');
    }
    // A job's id stands for that job, with its own form; anything else is a task in words.
    const job = week.jobs.find((one) => one.id === body.task) ?? { task: body.task };
    const think = await thinker();
    if (!think) return sendJson(res, 429, { left: 0 });
    if (thinking >= atOnce) throw new HttpError(503, 'Keith is busy. Try again in a moment.');
    if (!limits.take('note', visitor(req))) return sendJson(res, 429, { left: 0 });
    thinking++;
    const work = askKeith(think, { standin: week.standin, job, note: body.note }).finally(() => thinking--);
    let timer;
    const late = new Promise((_, no) => { timer = setTimeout(no, noteTime, new Error('slow')); });
    try {
      sendJson(res, 200, await Promise.race([work, late]));
    } catch (error) {
      if (error.why === 'used up') throw new HttpError(503, 'Keith has read all he can for one day. Try again tomorrow.');
      throw new HttpError(502, 'Keith did not answer. Try again in a minute.');
    } finally {
      clearTimeout(timer);
    }
  }

  async function status(req, res) {
    only(req, 'GET');
    const weeks = await live.status(visitor(req)).catch(() => ({ left: 0, running: null }));
    const think = await thinker().catch(() => null);
    sendJson(res, 200, { live: weeks, notes: { left: think ? limits.left('note', visitor(req)) : 0 } });
  }

  async function startWeek(req, res) {
    only(req, 'POST');
    const { wrote, told } = await readBody(req, 1024);
    const result = await live.start({ wrote, told }, visitor(req));
    if (result.bad) throw new HttpError(400, 'Those are not jobs that can be written down.');
    sendJson(res, result.id ? 200 : result.running ? 409 : 429, result);
  }

  return makeServer(async (req, res, path) => {
    if (path === '/api/status') return status(req, res);
    if (path === '/api/note') return note(req, res);
    if (path === '/api/live') return startWeek(req, res);

    const watch = /^\/api\/live\/([0-9a-f]{16})$/.exec(path);
    if (watch) {
      const run = live.get(watch[1]);
      if (!run) throw new HttpError(404, 'Not found.');
      return stream(req, res, run, viewers, viewersMost);
    }
    const call = /^\/api\/live\/([0-9a-f]{16})\/calls\/([a-z0-9_-]{1,30})\.mp3$/.exec(path);
    if (call) {
      only(req, 'GET', 'HEAD');
      const file = await live.audio(call[1], call[2]);
      if (!file) throw new HttpError(404, 'Not found.');
      return sendFile(req, res, { file, type: TYPES['.mp3'] });
    }
    const entry = files.get(path);
    if (!entry) throw new HttpError(404, 'Not found.');
    only(req, 'GET', 'HEAD');
    return sendFile(req, res, entry);
  });
}

async function main() {
  const paths = housePaths();
  const demo = join(HERE, 'demo');
  const settings = await readJson(paths.settings, {}).catch(() => ({}));
  const limits = createLimits({
    file: process.env.WEEK_LIMITS || join(paths.you, 'limits.json'),
    caps: { ...CAPS, ...settings.limits },
    each: { ...EACH, ...settings.limitsEach },
  });
  let kit = null;
  let looked = 0;
  // The gateway is asked at most every half minute, however many visitors there are.
  const connect = () => {
    if (Date.now() - looked > 30_000) {
      looked = Date.now();
      kit = homeKit(paths);
    }
    return kit;
  };
  const { practise } = await import('./lib/practice.mjs').catch(() => ({}));
  const { questions = [] } = await readJson(join(HERE, 'web', 'recorded', 'first', 'week.json'), {});
  const live = createLive({
    connect: practise ? connect : async () => null, practise, limits, demo,
    lines: Object.fromEntries(questions.map(({ job, line }) => [job, line])),
  });
  const server = createPublicServer({
    files: await fileList(join(HERE, 'web')),
    live,
    thinker: () => connect().then((k) => k.think, () => null),
    limits,
    week: await readJson(join(demo, 'week.json')),
  });
  const port = Number(process.env.PORT) || 8080;
  server.listen(port, () => console.log(`The public page is on port ${port}.`));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
