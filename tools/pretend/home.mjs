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

/**
 * The tests stay behind: they have the answers. With the script instead of a model there is no need to wait between
 * calls, and the record says it was a script. Without demo it's an empty house, like yours on its first day.
 */
export async function moveIn(fly, { scripted = true, services = false, demo = true } = {}) {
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
  await call('PUT', `/sprites/${HOME}/fs/write?path=/tmp/week.tgz`, execFileSync('tar', ['-cz', '-C', PROGRAM, '--exclude=./test', '.'], { maxBuffer: 2 ** 26 }));
  await asRoot('mkdir -p /opt/week && tar -xzf /tmp/week.tgz -C /opt/week && rm /tmp/week.tgz && /opt/week/bin/install "$@"', ...(demo ? ['--demo'] : []), '--box', '1');
  if (scripted) {
    await asRoot('node -e \'const f = "/house/home.json"; fs.writeFileSync(f, JSON.stringify({ ...require(f), gap: 0, model: "a-script-not-a-model" }))\'');
  }
  if (services) {
    const service = (program, port) => ({
      process: { argv: ['sudo', '/opt/week/bin/start', program] }, endpoint: { port, protocol: 'http' }, restart: 'always',
    });
    await call('PUT', `/sprites/${HOME}/services/http`, service('server.mjs', 8080));
    await call('PUT', `/sprites/${HOME}/services/desk`, service('desk.mjs', 8081));
  }
  return sprites;
}
