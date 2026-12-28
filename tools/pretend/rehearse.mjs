#!/usr/bin/env node
// The whole thing with no accounts: two practice weeks of the made-up house, on real Linux users and
// files, against the pretend Fly.io in this folder. Needs Docker, and root for port 80.
//
//   npm run rehearse                 two weeks, told as they happen. A script stands in for the model
//   npm run rehearse -- --out DIR    record every week the page can play, into DIR, in place of telling them.
//                                    A week that is in DIR already stays as it is, so start with an empty one
//   npm run rehearse -- --stay       keep the home up afterwards, with its web pages, until Ctrl-C
//
// With GEMINI_API_KEY, DEEPGRAM_API_KEY or PINECONE_API_KEY set, that service is the real one. The real
// Pinecone makes the index this agent uses, unless PINECONE_INDEX names another to use in its place. GEMINI_BASE
// is for a Gemini at another address.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { HOME } from './connectors.mjs';
import { startPretend } from './fly.mjs';
import { demoFiles, moveIn } from './home.mjs';

const { values: options } = parseArgs({ options: { out: { type: 'string' }, stay: { type: 'boolean' } } });
const {
  GEMINI_API_KEY: gemini, GEMINI_BASE: geminiBase, DEEPGRAM_API_KEY: deepgram, PINECONE_API_KEY: pinecone, PINECONE_INDEX: pineconeIndex,
} = process.env;
const say = (text) => console.log(text);

function describe(e) {
  const took = e.took === undefined ? '' : ` (${(e.took / 1000).toFixed(1)}s)`;
  const words = {
    read: () => `Read ${e.files} notes in Box`,
    written: () => `${e.file ? `Saved ${e.file} in Box` : 'Box did not save these, so only the copy has them'}: ${e.lines.join(' / ')}`,
    saved: () => 'Saved the home',
    copied: () => `Copied it to ${e.name}`,
    offline: () => 'Cut the copy off while it slept',
    woke: () => 'Woke the copy',
    together: () => (e.skipped ? 'With you still there: that part did not work' : `With you still there: ${e.lit.length} lit, ${e.dark.length} dark, out of the notes and ${e.said} things you've said`),
    gone: () => `Ran ${e.ran}: ${e.files} files, ${e.bytes} bytes`,
    check: () => `${e.what}: ${e.refused ? 'refused' : e.refused === null ? 'no answer' : 'NOT REFUSED'}, ${e.got}`,
    arrived: () => `${e.user} arrived`,
    try: () => `  ${e.job}: "${e.from.map(({ quote }) => quote).join('" + "')}", so ${Object.values(e.answer).join(', ')}, ${e.opens ? 'which opened it' : `wrong, ${e.left} left`}`,
    lit: () => `  ${e.job}: LIT   ${e.says}`,
    dark: () => `  ${e.job}: DARK  ${e.call ?? e.why}`,
    found: () => [`  ${e.job}: ${e.failed ? 'COULD NOT LOOK' : `looked through ${e.among} things, ${e.pinecone ? 'with Pinecone' : 'by words alone'}`}`, ...e.hits.map((hit) => `      words ${hit.words ?? '-'}, meaning ${hit.meaning ?? '-'}: ${hit.on} "${hit.said}", ${hit.opens ? `opened with ${hit.opens}` : `${hit.tried.length} refused`}`), `      ${e.line ?? 'nothing opened it'}${e.inPerson ? ' (better told than written down)' : ''}`].join('\n'),
    over: () => `${e.lit} lit, ${e.dark} dark`,
    bye: () => `Goodbye: ${e.call}`,
    destroyed: () => `Destroyed ${e.name}`,
    failed: () => `FAILED at ${e.step}: ${e.error}`,
  };
  return words[e.type] && words[e.type]() + took;
}

const began = Date.now();
const fly = await startPretend({ files: await demoFiles(), keys: { gemini, geminiBase, deepgram, pinecone, pineconeIndex } });
try {
  const sprites = await moveIn(fly, { scripted: !gemini, services: options.stay });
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
    return events.filter(({ type, line }) => type === 'found' && line);
  }

  if (options.out) {
    // It goes on from the weeks that are there already, and brings home what it has even if it has to stop.
    const [from, to] = ['/home/you/recorded', resolve(options.out)];
    const docker = (...args) => execFileSync('docker', args, { stdio: ['ignore', 'pipe', 'inherit'] });
    mkdirSync(to, { recursive: true });
    docker('cp', '-q', `${to}/.`, `${fly.container(HOME)}:${from}`);
    docker('exec', fly.container(HOME), 'chown', '-R', 'you:you', from);
    try {
      await sprites.exec(HOME, ['/opt/week/bin/node', '/opt/week/bin/record.mjs', '--out', from], {
        user: 'you', timeout: 3_600_000, onLine: say, // free Gemini takes 15 calls a minute, so about 20 minutes
      });
    } finally {
      docker('exec', fly.container(HOME), 'rm', '-rf', `${from}/.new`);
      docker('cp', '-q', `${fly.container(HOME)}:${from}/.`, to);
      say(`They are in ${to}`);
    }
  } else {
    // You do what the agent suggests: some lines go in Box. The secrets are for telling Keith yourself, so in
    // the second week he still doesn't know them.
    const found = await week();
    await week(...found.filter(({ inPerson }) => !inPerson).map(({ job }) => job));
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
