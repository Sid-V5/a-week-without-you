// One try at one lock: `try JOB`, with {"KEY":"VALUE"} on stdin. Three tries a job, then no more.
import { closeSync, mkdirSync, openSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { paths, readJson } from '../lib/house.mjs';
import { open } from '../lib/locks.mjs';

const TRIES = 3;

function stop(reason) {
  console.error(reason);
  process.exit(2);
}

function finish(result) {
  console.log(JSON.stringify(result));
  process.exit(result.opens ? 0 : 1);
}

/** Each try takes one of three empty files. Only one process can make a file, so nobody gets four. */
function takeATry(dir, job) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  for (let n = 1; n <= TRIES; n++) {
    try {
      closeSync(openSync(join(dir, `${job}.${n}`), 'wx', 0o600));
      return n;
    } catch (error) {
      if (error.code !== 'EEXIST') throw error;
    }
  }
  return null;
}

const at = paths();
const [id] = process.argv.slice(2);
const job = (await readJson(at.week)).jobs.find((one) => one.id === id);
const locks = await readJson(at.locks);
if (!job || !Object.hasOwn(locks, id)) stop('There is no such job.');

let answer;
try {
  answer = JSON.parse(readFileSync(0, 'utf8'));
} catch {
  stop('The answer has to be JSON on stdin.');
}

const n = takeATry(join(dirname(at.locks), 'tries'), id);
if (n === null) finish({ opens: false, left: 0 });
const says = await open(job.asks, locks[id], answer);
finish(says === null ? { opens: false, left: TRIES - n } : { opens: true, says });
