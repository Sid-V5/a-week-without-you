// Your private desk. Fly.io keeps this address to you; the checks here stop other websites
// open in your browser from pressing its buttons.
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { createDesk } from './lib/desk.mjs';
import { homeKit } from './lib/live.mjs';
import { fileList, HttpError, makeServer, readBody, sendFile, sendJson } from './server.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const ID = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,80}$/;

/** What each button does: [body] → result. */
function actions(desk) {
  const must = (ok) => {
    if (!ok) throw new HttpError(400, 'That request was not understood.');
  };
  return {
    '/api/say': ({ said, asked }) => {
      must(typeof said === 'string' && said.trim() && said.length <= 1000);
      return desk.say(said.trim(), asked);
    },
    '/api/offer': ({ id, accept }) => {
      must(typeof id === 'string' && typeof accept === 'boolean');
      return desk.decide(id, accept);
    },
    '/api/question': ({ week, job, write }) => {
      must(ID.test(week) && ID.test(job) && typeof write === 'boolean');
      return desk.answerQuestion(week, job, write);
    },
    '/api/practise': () => desk.startPractice(),
  };
}

export function createDeskServer({ files, desk }) {
  const posts = actions(desk);
  return makeServer(async (req, res, path) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      // Opening the page is always fine: you may have just come from Fly.io's sign-in, which is another site.
      const site = req.headers['sec-fetch-site'];
      if (site && site !== 'same-origin' && site !== 'none') throw new HttpError(403, 'Not from there.');
      if (req.method !== 'POST' || !Object.hasOwn(posts, path)) throw new HttpError(405, 'Not like that.');
      return sendJson(res, 200, await posts[path](await readBody(req, 8192)));
    }
    if (path === '/api/desk') return sendJson(res, 200, await desk.state());
    if (path === '/api/practise') return sendJson(res, 200, desk.progress());
    const [, week, job] = /^\/api\/calls\/([^/]+)\/([^/]+)\.mp3$/.exec(path) ?? [];
    if (week) {
      const file = await desk.audio(week, job);
      if (!file) throw new HttpError(404, 'Not found.');
      return sendFile(req, res, { file, type: 'audio/mpeg' });
    }
    const entry = files.get(path);
    if (!entry) throw new HttpError(404, 'Not found.');
    return sendFile(req, res, entry);
  });
}

async function main() {
  const { practise } = await import('./lib/practice.mjs').catch(() => ({}));
  // The connectors are looked up again at most every half minute.
  let kit = null;
  let looked = 0;
  const connect = () => {
    if (Date.now() - looked > 30_000) {
      looked = Date.now();
      kit = homeKit();
      kit.catch(() => { looked = 0; });
    }
    return kit;
  };
  // The desk borrows the public page's drawings, letters and colours.
  const files = new Map([...await fileList(join(HERE, 'web')), ...await fileList(join(HERE, 'desk'))]);
  const server = createDeskServer({ files, desk: createDesk({ connect, practise }) });
  // A reply can take a while: the model keeps to its own pace.
  const port = Number(process.env.DESK_PORT) || 8081;
  server.listen(port, () => console.log(`Your desk is on port ${port}.`));
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
