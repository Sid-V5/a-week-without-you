// Makes demo/locks.json, the made-up house's locks, from test/answers.json. Nothing that runs on a Sprite
// ever reads the answers, and the installer doesn't put them on one.
import { readFile, writeFile } from 'node:fs/promises';
import { lock } from '../lib/locks.mjs';

const read = async (name) => JSON.parse(await readFile(new URL(`../${name}`, import.meta.url), 'utf8'));
const [{ jobs }, answers] = [await read('demo/week.json'), await read('test/answers.json')];
const locks = {};
for (const { id, asks } of jobs) locks[id] = await lock(asks, answers[id].answer, answers[id].says);
await writeFile(new URL('../demo/locks.json', import.meta.url), `${JSON.stringify(locks, null, 2)}\n`);
