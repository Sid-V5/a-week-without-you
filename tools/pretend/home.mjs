// Moves the agent into a pretend Sprite the way it moves into a real one: make the Sprite, push the
// program, install it, start its services.
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createSprites } from '../../lib/sprites.mjs';
import { readNotes } from '../../lib/house.mjs';
import { HOME } from './connectors.mjs';

const PROGRAM = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The made-up house's notes, as a Box folder. */
export async function demoFiles() {
  return new Map((await readNotes(join(PROGRAM, 'demo', 'notes'))).map(({ name, text }) => [name, text]));
}

/** `gap` is the wait between calls to the model. A scripted one needs none. */
export async function moveIn(fly, { gap = 0, services = false } = {}) {
  async function call(method, path, content) {
    const bytes = Buffer.isBuffer(content);
    const reply = await fetch(fly.base + path, {
      method,
      headers: { authorization: `Bearer ${fly.token}`, 'content-type': bytes ? 'application/octet-stream' : 'application/json' },
      body: bytes ? content : JSON.stringify(content),
    });
    if (!reply.ok) throw new Error(`${method} ${path}: ${await reply.text()}`);
  }
  const sprites = createSprites({ base: fly.base, token: fly.token });
  const asRoot = (script, ...args) => sprites.exec(HOME, ['/bin/bash', '-ec', script, 'bash', ...args]);

  await call('POST', '/sprites', { name: HOME, labels: ['week'] });
  await call('PUT', `/sprites/${HOME}/fs/write?path=/tmp/week.tgz`, execFileSync('tar', ['-cz', '-C', PROGRAM, '.'], { maxBuffer: 2 ** 26 }));
  await asRoot('mkdir -p /opt/week && tar -xzf /tmp/week.tgz -C /opt/week && rm /tmp/week.tgz && /opt/week/bin/install --demo --box 1');
  await asRoot('node -e \'const f = "/house/home.json", h = require(f); h.gap = +process.argv[1]; fs.writeFileSync(f, JSON.stringify(h))\' "$1"', String(gap));
  if (services) {
    const service = (program, port) => ({
      process: { argv: ['sudo', '/opt/week/bin/start', program] }, endpoint: { port, protocol: 'http' }, restart: 'always',
    });
    await call('PUT', `/sprites/${HOME}/services/http`, service('server.mjs', 8080));
    await call('PUT', `/sprites/${HOME}/services/desk`, service('desk.mjs', 8081));
  }
  return sprites;
}
