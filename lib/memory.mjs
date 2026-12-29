// Everything you've ever told the agent, in one Pinecone index, searched by the exact words and by what
// they mean, for several things at once. The gateway adds the key. The file on this Sprite's own disk
// stays the original: the index only says which of its lines fit best.
import { inFull } from './house.mjs';

const VERSION = '2026-10'; // the first that puts both kinds of search together
const SCHEMA = { fields: { said: { type: 'string', full_text_search: { language: 'en' }, embed: { model: 'llama-text-embed-v2' } } } };
const BATCH = 96; // the most it takes in one request
export const LINES = 15; // how many of the best lines it goes on with
const DEEP = 100; // how far down to look. A line can be first by its meaning and fiftieth by its words

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/**
 * base is the Pinecone connector's address, and index is the home's name: two homes never share one. With
 * straight, base is a custom connector's, which leads to that one index, and somebody has made it already.
 */
export function createMemory({ base, index: name = 'a-week-without-you', straight = false, headers = {}, tries = 3, timeout = 8000, pause = 500 }) {
  const root = base.replace(/\/+$/, '');
  const SAID = `${straight ? '' : `/indexes/${name}`}/namespaces/said`;

  /** One request. Gives the JSON that came back, or null if there is no such thing, or already is one. */
  async function call(method, path, body) {
    for (let attempt = 1; ; attempt++) {
      const reply = await fetch(root + path, {
        method, redirect: 'error', signal: AbortSignal.timeout(timeout), body: body && JSON.stringify(body),
        headers: { ...headers, 'x-pinecone-api-version': VERSION, ...(body && { 'content-type': 'application/json' }) },
      }).catch(() => null);
      if (reply?.ok) return reply.json();
      if (reply?.status === 404 || reply?.status === 409) return null;
      const passing = !reply || reply.status === 429 || reply.status >= 500;
      if (!passing || attempt >= tries) throw new Error(`Pinecone did not answer (${reply?.status ?? 'no reply'})`);
      await sleep(pause * 2 ** attempt);
    }
  }

  /** Makes the index the first time, and waits until it can be used. */
  async function ready() {
    if (straight) return;
    let index = await call('GET', `/indexes/${name}`) ?? await call('POST', '/indexes', {
      name, schema: SCHEMA, deployment: { deployment_type: 'managed', cloud: 'aws', region: 'us-east-1' }, // the free plan's only region
    });
    for (let n = 0; !index?.status?.ready; n++) {
      if (n === 30) throw new Error('The Pinecone index is not ready');
      await sleep(pause * 2);
      index = await call('GET', `/indexes/${name}`);
    }
  }

  /** Sends on whatever you've said since last time. told is everything, oldest first. */
  async function keep(told) {
    await ready();
    // Fly.io's connector doesn't pass this question on. Then everything is sent again, which changes nothing:
    // the same line has the same id.
    const count = await call('GET', SAID).catch((error) => { if (/\(403\)/.test(error.message)) return null; throw error; });
    let there = Number(count?.record_count ?? 0);
    if (there > told.length) { // you took something back, so it forgets everything and starts again
      await call('POST', `${SAID}/documents/delete`, { delete_all: true });
      there = 0;
    }
    for (let from = there; from < told.length; from += BATCH) {
      const documents = told.slice(from, from + BATCH).map((item) => ({ _id: item.id, on: item.on, said: inFull(item) }));
      await call('POST', `${SAID}/documents/upsert`, { documents });
    }
  }

  /** The best lines for this text, with the place each kind of search gave them: [{ id, words, meaning }]. */
  async function search(text) {
    const by = (type, alias) => ({ type, alias, fields: ['said'], query: text.slice(0, 2000) });
    const found = await call('POST', `${SAID}/documents/search`, {
      score_by: [by('text', 'words'), by('embed', 'meaning')],
      fusion: { type: 'rrf', include_scores: true }, include_fields: [], top_k: DEEP,
    });
    return (found?.matches ?? []).map(({ _id, _clauses }) => (
      { id: _id, words: _clauses?.[0]?.rank ?? null, meaning: _clauses?.[1]?.rank ?? null }));
  }

  return { address: root, keep, search };
}

const wordsIn = (text) => new Set(text.toLowerCase().match(/[\p{L}\p{N}]{3,}/gu));

/** The lines that share the rarest words with this text. */
export function byWords(told, text, top = DEEP) {
  const lines = told.map((item) => ({ id: item.id, has: wordsIn(inFull(item)) }));
  const asked = [...wordsIn(text)].map((word) => [word, Math.log(1 + told.length / (1 + lines.filter(({ has }) => has.has(word)).length))]);
  return lines.map(({ id, has }) => ({ id, score: asked.reduce((sum, [word, rare]) => sum + (has.has(word) ? rare : 0), 0) }))
    .filter(({ score }) => score > 0).sort((a, b) => b.score - a.score).slice(0, top)
    .map(({ id }, i) => ({ id, words: i + 1, meaning: null }));
}

/**
 * What you once said that fits any of these texts best. Each text is searched for by its words and by its
 * meaning, and a line counts for the best place it got in any of those lists: adding the lists up, which is
 * usual, would bury a line that only one of them can see. Without Pinecone it goes by words alone. Gives
 * [{ id, words, meaning, on, said, asked? }], best first, with the best place it got by each.
 */
export async function recall({ memory, told, texts, top = LINES }) {
  const lists = await Promise.all(texts.map(async (text) => {
    const hits = await memory?.search(text).catch(() => null);
    return hits?.length ? hits : byWords(told, text);
  }));
  const lines = new Map();
  for (const { id, ...places } of lists.flat()) {
    const line = lines.get(id) ?? { id, words: null, meaning: null, all: 0 };
    for (const by of ['words', 'meaning']) {
      if (!places[by]) continue;
      line[by] = Math.min(line[by] ?? Infinity, places[by]);
      line.all += 1 / (60 + places[by]); // settles a draw
    }
    lines.set(id, line);
  }
  const best = ({ words, meaning }) => Math.min(words ?? Infinity, meaning ?? Infinity);
  return [...lines.values()].sort((a, b) => best(a) - best(b) || b.all - a.all).flatMap(({ all, ...line }) => {
    const item = told.find(({ id }) => id === line.id);
    return item ? [{ ...line, ...item }] : [];
  }).slice(0, top);
}
