// How good is the search? Every voicemail in voicemails.json is looked up in the made-up family's year, in
// a real Pinecone index: once the ordinary way, with one search, and once the way this agent does it.
//
//   PINECONE_API_KEY=… node tools/measure-search.mjs
//
// The first time, it makes the index and puts the year in. PINECONE_INDEX says which index to use.
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { readJson, readTold } from '../lib/house.mjs';
import { lookBack } from '../lib/lookback.mjs';
import { createMemory } from '../lib/memory.mjs';
import { realPinecone } from './pretend/pinecone.mjs';

const key = process.env.PINECONE_API_KEY;
if (!key) throw new Error('Set PINECONE_API_KEY to a key from app.pinecone.io.');
const file = (path) => fileURLToPath(new URL(path, import.meta.url));
const voicemails = await readJson(process.argv[2] ?? file('voicemails.json'));
const [told, { jobs }, locks] = [await readTold(file('../demo/told.jsonl')), await readJson(file('../demo/week.json')), await readJson(file('../demo/locks.json'))];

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

const queue = Object.entries(voicemails).flatMap(([id, calls]) => calls.map((call) => ({ job: jobs.find((job) => job.id === id), call })));
const rows = [];
await Promise.all(Array.from({ length: 4 }, async () => {
  for (let next; (next = queue.shift());) {
    const { job, call } = next;
    const began = performance.now();
    const found = await lookBack({ job, call, lock: locks[job.id], told, memory });
    const took = performance.now() - began;
    rows.push({ job: job.id, call, took, opened: Boolean(found.line), right: told.find(({ said }) => said === found.said)?.id, tries: found.hits.reduce((sum, { tried }) => sum + tried.length, 0), once: await memory.search(`${job.title}. ${call}`) });
  }
}));
gateway.close();

// The right line for a job is the one that opens its lock. Where does one search put it?
const rights = Object.fromEntries(rows.filter(({ opened }) => opened).map(({ job, right }) => [job, right]));
const place = ({ job, once }, by) => {
  const order = by ? once.filter((line) => line[by]).sort((a, b) => a[by] - b[by]) : once;
  return order.findIndex(({ id }) => id === rights[job]) + 1 || Infinity;
};
const of = (list) => `${list.length} of ${rows.length}`;
console.log(`${rows.length} voicemails, ${told.length} lines.\n\n| One search for the voicemail | The right line comes first | It's in the first five |\n|---|---|---|`);
for (const [name, by] of [['By its words', 'words'], ['By its meaning', 'meaning'], ['By both, added up', null]]) {
  console.log(`| ${name} | ${of(rows.filter((row) => place(row, by) === 1))} | ${of(rows.filter((row) => place(row, by) <= 5))} |`);
}
const opened = rows.filter((row) => row.opened);
const tries = opened.map((row) => row.tries).sort((a, b) => a - b);
console.log(`\nThree searches at once, until the lock opens: ${of(opened)} opened, ${of(opened.filter((row) => row.tries === 1))} at the first try, ${of(opened.filter((row) => row.tries <= 3))} within three. The most it took was ${tries.at(-1)} tries. Half of them took under ${Math.ceil(rows.map(({ took }) => took).sort((a, b) => a - b)[rows.length >> 1])} ms.`);
for (const row of rows.filter(({ opened: done }) => !done)) console.log(`Not found: ${row.job}, "${row.call}"`);
if (process.argv.includes('--all')) for (const row of rows) console.log(`${row.job.padEnd(9)} tries ${String(row.tries).padStart(3)}  one search: words ${place(row, 'words')}, meaning ${place(row, 'meaning')}, both ${place(row)}  ${row.call}`);
