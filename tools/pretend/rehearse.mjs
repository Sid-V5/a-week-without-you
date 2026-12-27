#!/usr/bin/env node
// The whole thing with no accounts: two practice weeks of the made-up house, on real Linux users and
// files, against the pretend Fly.io in this folder. Needs Docker, and root for port 80.
//
//   npm run rehearse                 a scripted model that reads the notes it is given
//   npm run rehearse -- --out DIR    also save both weeks there, as first/ and second/
//   npm run rehearse -- --stay       keep the home up afterwards, with its web pages, until Ctrl-C
//   GEMINI_BASE=https://generativelanguage.googleapis.com GEMINI_API_KEY=... npm run rehearse
//                                    the real Gemini in place of the script
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { HOME } from './connectors.mjs';
import { startPretend } from './fly.mjs';
import { demoFiles, moveIn } from './home.mjs';

const { values: options } = parseArgs({ options: { out: { type: 'string' }, stay: { type: 'boolean' } } });
const { GEMINI_BASE: base, GEMINI_API_KEY: key } = process.env;
const say = (text) => console.log(text);

function describe(e) {
  const took = e.took === undefined ? '' : ` (${(e.took / 1000).toFixed(1)}s)`;
  const words = {
    read: () => `Read ${e.files} notes in Box`,
    written: () => `Saved ${e.file} in Box: ${e.lines.join(' / ')}`,
    saved: () => 'Saved the home',
    copied: () => `Copied it to ${e.name}`,
    offline: () => 'Cut the copy off while it slept',
    woke: () => 'Woke the copy',
    gone: () => `Ran ${e.ran}: ${e.files} files, ${e.bytes} bytes`,
    check: () => `${e.what}: ${e.refused ? 'refused' : 'NOT REFUSED'}, ${e.got}`,
    arrived: () => `${e.user} arrived`,
    try: () => `  ${e.job}: "${e.from.map(({ quote }) => quote).join('" + "')}", so ${Object.values(e.answer).join(', ')}, ${e.opens ? 'which opened it' : `wrong, ${e.left} left`}`,
    lit: () => `  ${e.job}: LIT   ${e.says}`,
    dark: () => `  ${e.job}: DARK  ${e.call ?? e.why}`,
    over: () => `${e.lit} lit, ${e.dark} dark`,
    bye: () => `Goodbye: ${e.call}`,
    destroyed: () => `Destroyed ${e.name}`,
    failed: () => `FAILED at ${e.step}: ${e.error}`,
  };
  return words[e.type] && words[e.type]() + took;
}

const began = Date.now();
const fly = await startPretend({ files: await demoFiles(), realModel: base && { base, key } });
try {
  const sprites = await moveIn(fly, { gap: base ? 4100 : 0, services: options.stay });
  say(`The home is ready after ${((Date.now() - began) / 1000).toFixed(1)}s\n`);

  /** One week, run at home by the Linux user called you. Gives its folder in the home. */
  async function week(...choices) {
    const events = [];
    const started = Date.now();
    await sprites.exec(HOME, ['/opt/week/bin/node', '/opt/week/bin/practise.mjs', ...choices], {
      user: 'you',
      timeout: 300_000,
      onLine(line) {
        const event = JSON.parse(line);
        events.push(event);
        const text = describe(event);
        if (text) say(text);
      },
    });
    say(`The week took ${((Date.now() - started) / 1000).toFixed(1)}s\n`);
    return { id: events.find(({ type }) => type === 'saved').id, dark: events.filter(({ type }) => type === 'dark').map(({ job }) => job) };
  }

  const first = await week();
  // You do what the agent suggests: some lines go in Box, and the secrets you tell Keith yourself.
  const answers = JSON.parse(readFileSync(new URL('../../demo/answers.json', import.meta.url)));
  const second = await week(...first.dark.flatMap((job) => (answers[job].inPerson ? ['--told', job] : [job])));
  if (options.out) {
    for (const [name, { id }] of Object.entries({ first, second })) {
      const to = resolve(options.out, name);
      rmSync(to, { recursive: true, force: true });
      mkdirSync(resolve(options.out), { recursive: true });
      execFileSync('docker', ['cp', '-q', `${fly.container(HOME)}:${join('/home/you/weeks', id)}`, to]);
    }
    say(`Both weeks are in ${resolve(options.out)}`);
  }
  if (options.stay) {
    const ip = execFileSync('docker', ['inspect', fly.container(HOME), '--format', '{{range .NetworkSettings.Networks}}{{.IPAddress}}{{end}}'], { encoding: 'utf8' }).trim();
    say(`The page is at http://${ip}:8080/ and the desk at http://${ip}:8081/. Press Ctrl-C to finish.`);
    await new Promise((done) => process.once('SIGINT', done).once('SIGTERM', done));
  }
} finally {
  await fly.stop();
}
say(`All done in ${((Date.now() - began) / 1000).toFixed(1)}s, with nothing left behind.`);
