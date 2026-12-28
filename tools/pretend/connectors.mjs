// The pretend gateway: which connectors there are, who may use each, and what answers behind them.
// The rules are the real ones, a name prefix or a set of labels, and nobody is let in by default.
import { createHash } from 'node:crypto';
import { reply as think } from './model.mjs';
import { pretendPinecone, realPinecone } from './pinecone.mjs';

export const HOME = 'a-week-without-you';

const json = (status, body) => ({ status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

/** Passes a request on to the real service, with its key. */
async function forward(base, { path, body }, key) {
  const reply = await fetch(base + path, { method: 'POST', body, headers: { 'content-type': 'application/json', ...key } });
  return {
    status: reply.status,
    headers: { 'content-type': reply.headers.get('content-type') ?? 'application/octet-stream' },
    body: Buffer.from(await reply.arrayBuffer()),
  };
}

/** Gemini: a scripted model, or the real one if there is a key. */
const gemini = (key, base = 'https://generativelanguage.googleapis.com') => async (request) => (key
  ? forward(base, request, { 'x-goog-api-key': key })
  : json(200, think(JSON.parse(request.body))));

/** Deepgram: silence, as long as the words would take to say, or the real voice if there is a key. */
const deepgram = (key) => async (request) => (key
  ? forward('https://api.deepgram.com', request, { authorization: `Token ${key}` })
  : silence(JSON.parse(request.body).text));

function silence(text) {
  const words = text.split(/\s+/).length;
  const frame = Buffer.alloc(417); // MPEG-1 layer III, 128 kbit/s, 44.1 kHz: 26 ms
  frame.set([0xff, 0xfb, 0x90, 0x00]);
  const frames = Math.ceil((words / 2.5) * (44100 / 1152));
  return { status: 200, headers: { 'content-type': 'audio/mpeg' }, body: Buffer.concat(Array(frames).fill(frame)) };
}

/** Box: one folder, kept in memory as name → text. Like the real one, it won't replace a file that has changed since. */
const box = (files) => async ({ method, path, headers, body }) => {
  const names = () => [...files.keys()];
  const etag = (name) => createHash('sha1').update(files.get(name)).digest('hex').slice(0, 8);
  const [route] = path.split('?');
  if (method === 'GET' && /^\/2\.0\/folders\/\w+\/items$/.test(route)) {
    const offset = Number(new URLSearchParams(path.split('?')[1]).get('offset') ?? 0);
    const entries = names().map((name, i) => ({ type: 'file', id: String(i + 1), name, size: files.get(name).length, etag: etag(name) }));
    return json(200, { total_count: entries.length, entries: entries.slice(offset) });
  }
  if (method === 'POST' && route === '/2.0/folders') return json(201, { type: 'folder', id: '1', name: JSON.parse(body).name });
  const read = route.match(/^\/2\.0\/files\/(\d+)\/content$/);
  if (method === 'GET' && read) return { status: 200, headers: { 'content-type': 'text/plain' }, body: files.get(names()[read[1] - 1]) };
  const upload = route.match(/^\/upload\/files\/(?:(\d+)\/)?content$/);
  if (method === 'POST' && upload) {
    const form = await new Response(body, { headers: { 'content-type': headers['content-type'] } }).formData();
    const name = upload[1] ? names()[upload[1] - 1] : JSON.parse(form.get('attributes')).name;
    if (upload[1] && (headers['if-match'] ?? etag(name)) !== etag(name)) return json(412, { code: 'precondition_failed' });
    files.set(name, await form.get('file').text());
    return json(201, { entries: [{ type: 'file', id: String(names().indexOf(name) + 1), name }] });
  }
  return json(404, { code: 'not_found' });
};

/** keys has the real service's key for each connector that shouldn't be pretend: { gemini, geminiBase, deepgram, pinecone, pineconeIndex }. */
export const makeConnectors = ({ files, indexes, sprites, keys = {} }) => [
  { id: 'conn_box', provider: 'box', name: 'Box', prefix: HOME, answer: box(files) },
  { id: 'conn_gemini', provider: 'gemini', name: 'Google Gemini', labels: ['week'], answer: gemini(keys.gemini, keys.geminiBase) },
  { id: 'conn_deepgram', provider: 'deepgram', name: 'Deepgram', prefix: HOME, answer: deepgram(keys.deepgram) },
  {
    id: 'conn_pinecone', provider: 'pinecone', name: 'Pinecone', prefix: HOME,
    answer: keys.pinecone ? realPinecone({ key: keys.pinecone, index: keys.pineconeIndex }) : pretendPinecone(indexes),
  },
  { id: 'conn_sprites', provider: 'custom_api', name: 'Sprites API', address: 'https://api.sprites.dev/v1', prefix: HOME, answer: sprites },
];

/** Why this Sprite may not use a connector, or null if it may. */
export function whyNot(connector, sprite) {
  if (connector.prefix && !sprite.name.startsWith(connector.prefix)) {
    return `${connector.name} is only for Sprites whose name starts with ${connector.prefix}. This one is ${sprite.name}.`;
  }
  if (connector.labels && !connector.labels.every((label) => sprite.labels.includes(label))) {
    return `${connector.name} is only for Sprites labelled ${connector.labels.join(' and ')}.`;
  }
  return null;
}

/** GET /v1/gateway/list, as this Sprite sees it. */
export function listFor(sprite, connectors) {
  const lists = { connections: [], restricted: [], available: [] };
  for (const connector of connectors) {
    const { id, provider, name, address } = connector;
    const why = whyNot(connector, sprite);
    const about = { id, provider, name, ...(address && { base_api_url: address }) };
    if (why) lists.restricted.push({ ...about, access_reason: why });
    else lists.connections.push({ ...about, gateway_base_url: `http://sprite.internal/v1/gateway/${provider}/${id}` });
  }
  return lists;
}
