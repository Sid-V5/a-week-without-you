// How good is the search? Every voicemail in voicemails.json is looked up in the made-up family's year, in
// a real Pinecone index, in six ways. Each way puts the lines in its own order. After that they all get the
// same: the first fifteen lines, tried on the same lock in the same way, 120 tries at most. The lock was made
// from the answer and knows nothing about the search, so it's the judge.
//
//   PINECONE_API_KEY=… node tools/measure-search.mjs [--all]
//
// The first time, it makes the index and puts the year in. PINECONE_INDEX says which index to use.
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { readJson, readTold } from '../lib/house.mjs';
import { open } from '../lib/locks.mjs';
import { textsFor, tryLines } from '../lib/lookback.mjs';
import { createMemory, LINES, recall } from '../lib/memory.mjs';
import { realPinecone } from './pretend/pinecone.mjs';

const key = process.env.PINECONE_API_KEY;
if (!key) throw new Error('Set PINECONE_API_KEY to a key from app.pinecone.io.');
const file = (path) => fileURLToPath(new URL(path, import.meta.url));
const [voicemails, told, { jobs }, locks] = [await readJson(file('voicemails.json')), await readTold(file('../demo/told.jsonl')),
  await readJson(file('../demo/week.json')), await readJson(file('../demo/locks.json'))];

// The agent reaches Pinecone through Fly.io's connector. This stands in for it.
const pinecone = realPinecone({ key, index: process.env.PINECONE_INDEX });
const gateway = createServer(async (request, response) => {
  const chunks = [];
  for await (const chunk of request) chunks.push(chunk);
  const reply = await pinecone({ method: request.method, path: request.url, body: Buffer.concat(chunks) });
  response.writeHead(reply.status, reply.headers).end(reply.body);
});
await new Promise((ready) => gateway.listen(0, '127.0.0.1', ready));
const memory = createMemory({ base: `http://127.0.0.1:${gateway.address().port}` });
await memory.keep(told);
for (let n = 0; (await memory.search('wifi password')).length === 0; n++) { // new lines take a few seconds to turn up
  if (n === 30) throw new Error('Nothing has turned up in the index.');
  await new Promise((done) => setTimeout(done, 1000));
}

/** One search for the voicemail, in the order of its words, of its meaning, or of both added up as Pinecone does it. */
const once = async (job, call, by) => {
  const found = await memory.search(`${job.title}. ${call}`);
  const order = by ? found.filter((line) => line[by]).sort((a, b) => a[by] - b[by]) : found;
  return order.slice(0, LINES).map(({ id }) => told.find((line) => line.id === id));
};
/** The agent's own three searches, but with every place a line got added up, which is what's usually done. */
const addedUp = async (job, call) => {
  const score = new Map();
  for (const found of await Promise.all(textsFor(job, call).map((text) => memory.search(text)))) {
    for (const { id, words, meaning } of found) {
      for (const place of [words, meaning]) if (place) score.set(id, (score.get(id) ?? 0) + 1 / (60 + place));
    }
  }
  return [...score].sort(([, a], [, b]) => b - a).slice(0, LINES).map(([id]) => told.find((line) => line.id === id));
};
const WAYS = {
  'One search, by its words': (job, call) => once(job, call, 'words'),
  'One search, by its meaning': (job, call) => once(job, call, 'meaning'),
  'One search, both added up': (job, call) => once(job, call),
  'Three searches, all added up': addedUp,
  'This agent without Pinecone': (job, call) => recall({ told, texts: textsFor(job, call) }),
  'This agent': (job, call) => recall({ memory, told, texts: textsFor(job, call) }),
};

// The same guess at the same lock always gets the same answer, so each is only worked out once.
const known = new Map();
const opens = (job) => (answer) => {
  const guess = JSON.stringify([job.id, answer]);
  if (!known.has(guess)) known.set(guess, open(job.asks, locks[job.id], answer).then((said) => said !== null));
  return known.get(guess);
};

const calls = Object.entries(voicemails).flatMap(([id, list]) => list.map((call) => ({ job: jobs.find((job) => job.id === id), call })));
const rows = [];
await Promise.all(Array.from({ length: 4 }, async (_, lane) => {
  for (let i = lane; i < calls.length; i += 4) {
    const { job, call } = calls[i];
    const tries = {};
    for (const [way, order] of Object.entries(WAYS)) {
      const { tried, answer } = await tryLines(await order(job, call), job.asks, opens(job));
      tries[way] = answer ? tried.flat().length : Infinity;
    }
    rows[i] = { job: job.id, call, tries };
  }
}));
gateway.close();

const within = (list, way, most) => list.filter(({ tries }) => tries[way] <= most).length;
const table = (list) => {
  console.log(`| ${list.length} voicemails | Opened at the first try | Within three | Within ten | Within 120 |\n|---|---|---|---|---|`);
  for (const way of Object.keys(WAYS)) console.log(`| ${way} | ${[1, 3, 10, 120].map((most) => within(list, way, most)).join(' | ')} |`);
};
console.log(`${told.length} lines, ${rows.length} voicemails, ${Object.keys(voicemails).length} locks.\n`);
table(rows);
for (const id of Object.keys(voicemails)) {
  console.log(`\nOnly ${id}:\n`);
  table(rows.filter(({ job }) => job === id));
}
if (process.argv.includes('--all')) for (const { job, call, tries } of rows) console.log(`${job.padEnd(9)} ${Object.values(tries).map((n) => String(n).padStart(8)).join(' ')}  ${call}`);
