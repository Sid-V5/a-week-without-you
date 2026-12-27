// Small stand-ins for the gateway, Gemini, Deepgram and Box, and a made-up house in a folder.
import { cp, mkdir, mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { paths as housePaths } from '../lib/house.mjs';

export const DEMO = join(dirname(fileURLToPath(import.meta.url)), '..', 'demo');

/** An HTTP server on a free port. handle(request) returns { status, headers, body }. */
export async function fake(t, handle) {
  const requests = [];
  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const request = { method: req.method, url: req.url, headers: req.headers, body: Buffer.concat(chunks) };
    requests.push(request);
    const { status = 200, headers = {}, body = '' } = await handle(request, requests.length);
    const plain = typeof body === 'string' || Buffer.isBuffer(body);
    res.writeHead(status, { 'content-type': plain ? 'text/plain' : 'application/json', ...headers });
    res.end(plain ? body : JSON.stringify(body));
  });
  const url = await listen(t, server);
  return { url, requests };
}

export async function listen(t, server) {
  await new Promise((done) => server.listen(0, '127.0.0.1', done));
  t.after(() => new Promise((done) => {
    server.closeAllConnections();
    server.close(done);
  }));
  return `http://127.0.0.1:${server.address().port}`;
}

export async function folder(t) {
  const dir = await mkdtemp(join(tmpdir(), 'week-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

/** The made-up house laid out under a folder, as it is on the home Sprite. */
export async function house(t) {
  const paths = housePaths(await folder(t));
  await mkdir(paths.you, { recursive: true });
  await cp(join(DEMO, 'notes'), paths.notes, { recursive: true });
  await cp(join(DEMO, 'week.json'), paths.week);
  await cp(join(DEMO, 'answers.json'), paths.answers);
  await cp(join(DEMO, 'told.jsonl'), paths.told);
  return paths;
}

/** A generateContent reply carrying this value. */
export const says = (value, finishReason = 'STOP') => ({
  body: { candidates: [{ finishReason, content: { role: 'model', parts: [{ text: typeof value === 'string' ? value : JSON.stringify(value) }] } }] },
});

/** MPEG-2 layer III, 48 kbit/s, 22050 Hz: 156 bytes and 576 samples a frame. */
export function mp3(frames, head = [0xff, 0xf3, 0x60, 0xc4], size = 156) {
  const frame = Buffer.alloc(size);
  Buffer.from(head).copy(frame);
  return Buffer.concat(Array(frames).fill(frame));
}

/** Box, as the gateway shows it: 2.0/... to read and upload/files/... to write. beforeUpload() runs just before one. */
export async function fakeBox(t, files = {}, { beforeUpload } = {}) {
  const store = new Map(Object.entries(files).map(([name, text], i) => [String(i + 1), { name, text, etag: '0' }]));
  const uploads = [];
  const server = await fake(t, async (request) => {
    const { method, url, headers, body } = request;
    const items = /^\/2\.0\/folders\/77\/items\?.*offset=(\d+)/.exec(url);
    if (method === 'GET' && items) {
      const entries = [...store].map(([id, f]) => ({ type: 'file', id, name: f.name, size: f.text.length, etag: f.etag }));
      return { body: { total_count: entries.length, entries: entries.slice(Number(items[1]), Number(items[1]) + 2) } };
    }
    const download = /^\/2\.0\/files\/(\d+)\/content$/.exec(url);
    if (method === 'GET' && download) {
      const file = store.get(download[1]);
      return file ? { body: file.text } : { status: 404, body: { code: 'not_found' } };
    }
    const upload = /^\/upload\/files\/(?:(\d+)\/)?content$/.exec(url);
    if (method === 'POST' && upload) {
      const form = await new Response(body, { headers: { 'content-type': headers['content-type'] } }).formData();
      const order = [...form.keys()];
      if (order.join() !== 'attributes,file') return { status: 400, body: { code: 'metadata_after_file_contents' } };
      const attributes = JSON.parse(form.get('attributes'));
      const text = await form.get('file').text();
      const id = upload[1] ?? String(store.size + 1);
      await beforeUpload?.(store);
      const wanted = headers['if-match'];
      if (upload[1] && wanted !== undefined && wanted !== store.get(id).etag) return { status: 412, body: { code: 'precondition_failed' } };
      if (!upload[1]) {
        const clash = [...store].find(([, f]) => f.name === attributes.name);
        if (clash) return { status: 409, body: { code: 'item_name_in_use', context_info: { conflicts: { id: clash[0] } } } };
      }
      store.set(id, { name: attributes.name, text, etag: String(Number(store.get(id)?.etag ?? -1) + 1) });
      uploads.push({ url, attributes, text });
      return { status: 201, body: { entries: [{ id, type: 'file', name: attributes.name }] } };
    }
    return { status: 403, body: { message: 'endpoint is not supported by the Box connector' } };
  });
  const text = (name) => [...store.values()].find((f) => f.name === name)?.text;
  return { ...server, store, uploads, text };
}
