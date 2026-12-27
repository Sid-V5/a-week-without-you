// A pretend Pinecone, or the way through to a real one. The pretend one keeps documents in memory and
// ranks them twice: by the words they share, and by how those words begin, which stands in for meaning.
import { byWords } from '../../lib/memory.mjs';

const json = (status, body) => ({ status, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const starts = (text) => text.toLowerCase()
  .replace(/collect\w*|pick\w*[ -]?up/g, 'pick') // it knows one thing: these mean the same
  .replace(/([\p{L}\p{N}]{4})[\p{L}\p{N}]*/gu, '$1');

/** Both searches put together the way Pinecone does it: a line's score is the sum of 1 / (60 + its place in each). */
function search(documents, { score_by: [{ query }], top_k: top }) {
  const told = documents.map(({ _id: id, said }) => ({ id, said }));
  const beginnings = told.map(({ id, said }) => ({ id, said: starts(said) }));
  const lists = [byWords(told, query, 50), byWords(beginnings, starts(query), 50)];
  const matches = new Map();
  lists.forEach((list, which) => list.forEach(({ id }, i) => {
    const match = matches.get(id) ?? { _id: id, _score: 0, _clauses: [null, null] };
    match._score += 1 / (61 + i);
    match._clauses[which] = { rank: i + 1, score: 1 / (i + 1) };
    matches.set(id, match);
  }));
  return { matches: [...matches.values()].sort((a, b) => b._score - a._score).slice(0, top) };
}

/** indexes is where the pretend one keeps things: name → namespace → id → document. */
export function pretendPinecone(indexes = new Map()) {
  return async ({ method, path, body }) => {
    const [, name, space, documents] = path.match(/^\/indexes(?:\/([\w-]+)(?:\/namespaces\/([\w-]+)(?:\/documents\/(\w+))?)?)?$/) ?? [];
    const asked = body?.length ? JSON.parse(body) : {};
    const about = (index) => ({ name: index, status: { ready: true, state: 'Ready' } });
    if (!name && method === 'GET') return json(200, { indexes: [...indexes.keys()].map(about) });
    if (!name) {
      if (indexes.has(asked.name)) return json(409, { error: { code: 'ALREADY_EXISTS', message: 'Resource already exists' } });
      indexes.set(asked.name, new Map());
      return json(201, about(asked.name));
    }
    const index = indexes.get(name);
    if (!index) return json(404, { error: { code: 'NOT_FOUND', message: `Resource ${name} not found` } });
    if (!space) return json(200, about(name));
    const kept = index.get(space) ?? new Map();
    switch (documents) {
      case undefined: return index.has(space) ? json(200, { name: space, record_count: String(kept.size) }) : json(404, {});
      case 'upsert':
        for (const document of asked.documents) kept.set(document._id, document);
        index.set(space, kept);
        return json(202, { upserted_count: asked.documents.length });
      case 'delete':
        if (asked.delete_all) index.delete(space);
        return json(202, {});
      case 'search': return json(200, search([...kept.values()], asked));
      default: return json(404, {});
    }
  };
}

/** The real one. Like Fly.io's connector, it finds each index's own address. `index` is the one to use whatever name is asked for. */
export function realPinecone({ key, index }) {
  const hosts = new Map();
  const send = async (url, { method, body }) => {
    const reply = await fetch(url, {
      method, body: body?.length ? body : undefined,
      headers: { 'api-key': key, 'x-pinecone-api-version': '2026-10', 'content-type': 'application/json' },
    });
    return { status: reply.status, headers: { 'content-type': 'application/json' }, body: await reply.text() };
  };
  return async (request) => {
    const [, name, rest = ''] = request.path.match(/^\/indexes\/([\w-]+)(\/.*)?$/) ?? [];
    const real = name && (index ?? name);
    const control = `https://api.pinecone.io/indexes${real ? `/${real}` : ''}`;
    if (!rest) return send(control, request);
    if (!hosts.has(real)) hosts.set(real, JSON.parse((await send(control, { method: 'GET' })).body).host);
    return send(`https://${hosts.get(real)}${rest}`, request);
  };
}
