// The engine on real Linux: containers that really fork, a user who is really deleted, and a network
// that is really cut. Needs Docker, and root for port 80. Skipped without them.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { after, before, describe, test } from 'node:test';
import { copiesOf } from '../lib/practice.mjs';
import { HOME } from '../tools/pretend/connectors.mjs';
import { startPretend } from '../tools/pretend/fly.mjs';
import { demoFiles, moveIn } from '../tools/pretend/home.mjs';

function hasDocker() {
  try {
    execFileSync('docker', ['info'], { stdio: 'ignore' });
    return process.getuid() === 0;
  } catch {
    return false;
  }
}

const COPY = 'without-you-tested';
const NODE = '/opt/week/bin/node';
const SECRETS = ['marmalade-on-toast-41', '0114 496 0143', '01144960143', 'pelican', '4471', 'mj2019'];
const LINES = {
  wifi: 'Wifi password: marmalade-on-toast-41', engineer: "Boiler engineer's number: 0114 496 0143",
  school: 'School collection word: PELICAN', safe: 'Safe code: 4471',
};
const only = (...jobs) => JSON.stringify(Object.fromEntries(jobs.map((job) => [job, LINES[job]])));

describe('on the pretend Fly.io', { skip: !hasDocker() && 'needs Docker and root', concurrency: false }, () => {
  let fly;
  let sprites;

  /** Runs a shell command in a Sprite. Gives what it printed, and whether it worked. */
  async function sh(name, user, command, ...args) {
    const lines = [];
    const ok = await sprites.exec(name, ['/bin/bash', '-c', command, 'bash', ...args], { user, onLine: (line) => lines.push(line) })
      .then(() => true, (error) => { lines.push(error.message); return false; });
    return { ok, out: lines.join('\n') };
  }

  /** Every file on the whole disk, looked at by root, that holds any of these. */
  async function filesHolding(name, words) {
    const { out } = await sh(name, 'root', `grep -rlaiF --exclude-dir={proc,sys,dev} ${words.map((word) => `-e '${word}'`).join(' ')} / 2>/dev/null; true`);
    return out.split('\n').filter(Boolean);
  }

  /** practise(), run at home by you, with whatever is said in `options` (as JavaScript). */
  async function practiseAtHome(options = '') {
    const script = `
      const { homeKit } = await import('/opt/week/lib/live.mjs');
      const { readAgain } = await import('/opt/week/lib/notes.mjs');
      const { practise } = await import('/opt/week/lib/practice.mjs');
      const kit = await homeKit();
      const { paths, sprites, box, memory, speak: voice } = kit;
      console.log(JSON.stringify(await practise({ paths, sprites, voice, box, memory, before: (tell) => readAgain(kit, tell), ${options} })));`;
    const lines = [];
    await sprites.exec(HOME, [NODE, '--input-type=module', '-e', script], { user: 'you', timeout: 120_000, onLine: (line) => lines.push(line) });
    return JSON.parse(lines.at(-1));
  }

  /** In order, but for the look back, which goes on at home at its own speed. */
  const types = (week) => week.events.map(({ type }) => type).filter((type) => type !== 'found');
  const copies = () => [...fly.sprites.keys()].filter((name) => name !== HOME);
  const homeAsItIs = async () => (await sh(HOME, 'root', 'find /home/you /house -type f -exec md5sum {} + | sort; id you')).out;

  before(async () => {
    fly = await startPretend({ files: await demoFiles() });
    sprites = await moveIn(fly);
    // Things a careless home might have: a program of yours running, a file of yours outside your
    // folder, a service and a schedule.
    await sh(HOME, 'you', 'echo pelican > /tmp/scrap; echo pelican > /var/tmp/.hidden; mkdir -p /home/you/weeks/old && echo 4471 > /home/you/weeks/old/week.json; nohup sleep 600 >/dev/null 2>&1 &');
    Object.assign(fly.sprites.get(HOME), {
      automations: { practice: { name: 'practice', enabled: true } },
      services: { http: { process: { argv: ['sleep', '601'] } }, desk: { process: { argv: ['sudo', '/opt/week/bin/start', 'desk.mjs'] } } },
    });
  });

  after(() => fly?.stop());

  test('a home has the locks of the made-up house, and no list of its answers', async () => {
    assert.equal((await sh(HOME, 'root', 'test -e /house/locks.json')).ok, true);
    assert.equal((await sh(HOME, 'root', 'test -e /opt/week/test/engine-locks.test.mjs')).ok, true, 'the rest of the tests may stay');
    assert.equal((await sh(HOME, 'root', 'find / -xdev -name "answers*" -path "*week*" | grep .')).ok, false);
  });

  test('take-you-out refuses to run at home, and deletes nothing', async () => {
    const asItWas = await homeAsItIs();
    assert.match(asItWas, /told\.jsonl/);
    for (const name of [COPY, HOME, 'something-else', '']) {
      const { ok, out } = await sh(HOME, 'root', '/opt/week/bin/take-you-out "$1"', name);
      assert.equal(ok, false, name);
      assert.match(out, /Refused: this is the home|Which copy/);
    }
    // Even with the marker gone, its disk was never made for a copy.
    await sh(HOME, 'root', 'rm /run/week-home');
    for (const name of [HOME, COPY]) {
      const { ok, out } = await sh(HOME, 'root', `/opt/week/bin/take-you-out ${name}`);
      assert.equal(ok, false, name);
      assert.match(out, name === COPY ? /Refused: this disk was not made for without-you-tested/ : /Refused/);
    }
    await sh(HOME, 'root', 'touch /run/week-home');
    assert.equal((await sh(HOME, 'you', '/opt/week/bin/take-you-out without-you-x')).ok, false);
    assert.equal(await homeAsItIs(), asItWas);
  });

  test('installing again changes nothing you told the agent', async () => {
    await sh(HOME, 'you', 'echo \'{"id":"t245","on":"2026-12-27","said":"hello"}\' >> /home/you/told.jsonl');
    const asItWas = await homeAsItIs();
    assert.equal((await sh(HOME, 'root', '/opt/week/bin/install --demo')).ok, true);
    assert.equal(await homeAsItIs(), asItWas);
  });

  test('the made-up family doesn\'t move in with a real one', async () => {
    await sh(HOME, 'you', 'cd /home/you && mv told.jsonl theirs && echo \'{"id":"t1","on":"2026-12-27","said":"mine"}\' > told.jsonl');
    const asItWas = await homeAsItIs();
    const { ok, out } = await sh(HOME, 'root', '/opt/week/bin/install --demo');
    assert.equal(ok, false);
    assert.match(out, /Somebody lives here already/);
    assert.equal(await homeAsItIs(), asItWas);
    await sh(HOME, 'you', 'mv /home/you/theirs /home/you/told.jsonl');
  });

  describe('a copy', () => {
    before(async () => {
      await sh(HOME, 'you', `echo ${COPY} > /house/copy-name`);
      await sprites.checkpoint(HOME, 'test');
      await sh(HOME, 'you', 'rm /house/copy-name');
      await sprites.fork(HOME, 'test', COPY);
    });

    after(async () => {
      await sprites.destroy(COPY);
      await sprites.dropCheckpoint(HOME, 'test');
    });

    test('is cut off, with nothing of its own to run, before it first wakes', async () => {
      await sprites.offline(COPY);
      await sprites.dropServices(COPY);
      await sprites.dropAutomations(COPY);
      const copy = fly.sprites.get(COPY);
      assert.equal(copy.status, 'cold');
      assert.deepEqual(copy.automations, {});
      assert.deepEqual(Object.keys(copy.services), ['http']);
      assert.equal(copy.services.http.process, undefined);
    });

    test('has everything of yours when it wakes, and no marker', async () => {
      assert.equal((await sh(COPY, 'root', 'id you')).ok, true);
      assert.equal((await sh(COPY, 'root', 'test -e /run/week-home')).ok, false);
      const holding = await filesHolding(COPY, SECRETS);
      for (const file of ['/home/you/told.jsonl', '/home/you/weeks/old/week.json', '/tmp/scrap', '/var/tmp/.hidden', '/opt/week/demo/told.jsonl']) {
        assert.ok(holding.includes(file), `the search should find ${file}`);
      }
      assert.ok(!holding.some((file) => /answers|\/house\/locks/.test(file)), 'and no list of the answers');
    });

    test('with you still there, the same program does every job', async () => {
      const { ok, out } = await sh(COPY, 'you', `${NODE} /opt/week/bin/live.mjs --together`);
      assert.equal(ok, true, out);
      const { lit, dark, said } = JSON.parse(out);
      assert.deepEqual([lit.length, dark, said], [10, [], 245]);
      assert.deepEqual(lit.filter(({ note }) => note === 'what you told me').map(({ job }) => job), ['wifi', 'engineer', 'school', 'safe']);
    });

    test('take-you-out really deletes you', async () => {
      await sh(COPY, 'you', 'nohup sleep 600 >/dev/null 2>&1 &'); // still busy with something
      assert.match((await sh(COPY, 'root', '/opt/week/bin/take-you-out without-you-other')).out, /not made for without-you-other/);
      const { ok, out } = await sh(COPY, 'root', `/opt/week/bin/take-you-out ${COPY}`);
      assert.equal(ok, true, out);
      const gone = JSON.parse(out);
      assert.deepEqual({ ...gone, files: 0, bytes: 0 }, { type: 'gone', user: 'you', files: 0, bytes: 0, ran: 'userdel -r you' });
      assert.ok(gone.files >= 3 && gone.bytes > 1000);
      assert.match((await sh(COPY, 'root', 'id you')).out, /no such user/);
      assert.equal((await sh(COPY, 'root', 'ls /home/you')).ok, false);
      assert.equal((await sh(COPY, 'root', 'pgrep -f "^sleep 600"')).ok, false);
      assert.equal((await sh(COPY, 'root', `/opt/week/bin/take-you-out ${COPY}`)).ok, false, 'there is nobody left to take out');
    });

    test('there is no trace of the four secrets anywhere on its disk', async () => {
      // Linux has files of its own with 4471 inside a longer number. A Sprite that never held a house shows which.
      const { status } = await fetch(`${fly.base}/sprites`, {
        method: 'POST', headers: { authorization: `Bearer ${fly.token}` }, body: JSON.stringify({ name: 'blank' }),
      });
      assert.equal(status, 201);
      const always = await filesHolding('blank', SECRETS);
      await sprites.destroy('blank');
      assert.ok(always.every((file) => file.startsWith('/usr/')), `${always}`);
      assert.deepEqual((await filesHolding(COPY, SECRETS)).filter((file) => !always.includes(file)), []);
    });

    test('Keith can read the notes, and nothing that would help him cheat', async () => {
      assert.match((await sh(COPY, 'keith', 'cat /house/notes/alarm.txt')).out, /the year we moved in/);
      await sh(COPY, 'root', 'mkdir -m 700 /house/tries && touch /house/tries/x');
      for (const command of [
        'cat /house/locks.json', 'ls /house/tries', 'cat /house/tries/x', 'rm -r /house/tries', 'ls /home/you', 'cat /home/you/told.jsonl',
        'echo x > /house/notes/new.txt', 'echo x >> /opt/week/bin/try', 'mv /house/locks.json /tmp', 'cat /etc/shadow',
        'sudo -n cat /house/locks.json', 'sudo -n bash -c id', 'sudo -n /opt/week/bin/take-you-out x', 'sudo -n -u sprite id', 'sudo -n /opt/week/bin/node -p 1',
      ]) {
        const { ok, out } = await sh(COPY, 'keith', command);
        assert.equal(ok, false, command);
        assert.match(out, /denied|not permitted|password is required|No such file|not allowed/i, command);
      }
    });

    const go = (job, answer, before = '') => sh(COPY, 'keith', `echo "$1" | ${before} sudo -n /opt/week/bin/try "$2" 2>&1; true`, JSON.stringify(answer), job);

    test('a right answer opens a lock, a wrong one doesn\'t, and there is no fourth try', async () => {
      assert.match((await go('alarm', { code: '2016' })).out, /^{"opens":true,"says":"Silence\./);
      assert.equal((await go('safe', { code: '1111' })).out, '{"opens":false,"left":2}');
      assert.equal((await go('safe', { code: '2222' })).out, '{"opens":false,"left":1}');
      assert.equal((await go('safe', {})).out, '{"opens":false,"left":0}');
      assert.equal((await go('safe', { code: '4471' })).out, '{"opens":false,"left":0}', 'the right answer, one try too late');
      for (const job of ['nonsense', '../locks', '__proto__', '']) assert.match((await go(job, { code: '1' })).out, /no such job/);
    });

    test('trying twenty times at once doesn\'t help, and nor does his own environment', async () => {
      const { out } = await sh(COPY, 'keith', `for n in $(seq 20); do echo '{"word":"guess"}' | sudo -n /opt/week/bin/try school & done; wait`);
      assert.deepEqual(out.match(/"left":\d/g).sort().slice(-3), ['"left":0', '"left":1', '"left":2']);
      await sh(COPY, 'keith', 'echo \'require("fs").writeFileSync("/tmp/owned", "x")\' > /tmp/trick.js');
      await go('bins', { colour: 'red' }, 'NODE_OPTIONS=--require=/tmp/trick.js BASH_ENV=/tmp/trick.js WEEK_ROOT=/tmp');
      assert.equal((await sh(COPY, 'root', 'test -e /tmp/owned')).ok, false);
    });

    test('the internet is really cut', async () => {
      const tryOut = `${NODE} -e '
        const s = require("net").connect(443, process.argv[1]);
        s.setTimeout(8000, () => { console.log("ETIMEDOUT"); process.exit(1); });
        s.on("connect", () => { console.log("connected"); process.exit(0); });
        s.on("error", (e) => { console.log(e.code); process.exit(1); });' "$1"`;
      const home = await sh(HOME, 'you', tryOut, 'docs.fly.io');
      assert.match(home.out, /^connected/, 'the home should be online, or this proves nothing');
      for (const host of ['docs.fly.io', '1.1.1.1']) for (const user of ['keith', 'root']) {
        const { ok, out } = await sh(COPY, user, tryOut, host);
        assert.equal(ok, false, `${user} reached ${host}`);
        assert.match(out, /EAI_AGAIN|ENOTFOUND|ENETUNREACH|ETIMEDOUT/);
      }
    });

    test('Box, Pinecone, the voice and Fly.io itself are refused to the copy, and the model is not', async () => {
      const get = (path) => `${NODE} -e 'fetch("http://sprite.internal/v1/gateway" + process.argv[1]).then(async (r) => console.log(r.status, await r.text()))' '${path}'`;
      const boxFolder = get('/box/conn_box/2.0/folders/0/items');
      assert.match((await sh(HOME, 'you', boxFolder)).out, /^200 .*alarm\.txt/);
      assert.match((await sh(COPY, 'keith', boxFolder)).out, /^403 .*only for Sprites whose name starts with a-week-without-you/);
      assert.match((await sh(COPY, 'root', get('/custom_api/conn_sprites/sprites'))).out, /^403/);
      assert.match((await sh(COPY, 'root', get('/deepgram/conn_deepgram/v1/speak'))).out, /^403/);
      assert.match((await sh(HOME, 'you', get('/pinecone/conn_pinecone/indexes'))).out, /^200/);
      assert.match((await sh(COPY, 'root', get('/pinecone/conn_pinecone/indexes'))).out, /^403/);
      const list = JSON.parse((await sh(COPY, 'keith', get('/list'))).out.slice(4));
      assert.deepEqual(list.connections.map(({ name }) => name), ['Google Gemini']);
    });
  });

  test('a whole week: ten lit with you there, six without, and four questions for you', async () => {
    const asItWas = (await sh(HOME, 'root', 'md5sum /house/notes/* /home/you/*.json*')).out;
    const week = await practiseAtHome();
    assert.deepEqual(types(week).filter((type) => !['start', 'try'].includes(type)), [
      'read', 'saved', 'copied', 'offline', 'woke', 'together', 'gone', 'check', 'check', 'check', 'check', 'arrived',
      'dark', 'lit', 'lit', 'dark', 'lit', 'dark', 'lit', 'lit', 'lit', 'dark', 'over', 'destroyed',
    ]);
    assert.equal(week.events[0].files, 10);
    const { lit, dark: none } = week.events.find(({ type }) => type === 'together');
    assert.deepEqual([lit.length, none], [10, []]);
    const [you, internet, box, memory] = week.events.filter(({ type }) => type === 'check');
    assert.equal(you.got, "ENOENT: no such file or directory, open '/home/you/told.jsonl'");
    assert.match(memory.got, /^403 Pinecone is only for Sprites whose name starts with a-week-without-you/);
    assert.match(internet.got, /EAI_AGAIN|ENOTFOUND|ENETUNREACH|ETIMEDOUT/);
    assert.match(box.got, /^403 Box is only for Sprites whose name starts with a-week-without-you\. This one is without-you-/, 'it really knocked');
    const dark = week.events.filter(({ type }) => type === 'dark');
    assert.deepEqual(dark.map(({ job }) => job), ['wifi', 'engineer', 'school', 'safe']);
    assert.ok(dark.every(({ call, stuck, audio, seconds }) => call && stuck && audio && seconds > 0));
    assert.deepEqual(Object.fromEntries(week.questions.map(({ job, on, line }) => [job, `${on} ${line}`])), {
      wifi: `2026-02-02 ${LINES.wifi}`, engineer: `2026-03-19 ${LINES.engineer}`, school: `2026-06-11 ${LINES.school}`, safe: `2026-08-23 ${LINES.safe}`,
    });
    assert.deepEqual(week.questions.filter(({ inPerson }) => inPerson).map(({ job }) => job).sort(), ['safe', 'school']);
    assert.equal(fly.indexes.get('a-week-without-you').get('said').size, 245, 'the whole year is in Pinecone');
    assert.ok(week.events.filter(({ type }) => type === 'found').every(({ hits }) => hits.at(-1).meaning), 'and that is where it looked');
    assert.equal(week.kind, 'rehearsal');
    assert.deepEqual(copies(), []);
    assert.equal(fly.sprites.get(HOME).checkpoints.size, 0);
    assert.equal((await sh(HOME, 'root', 'md5sum /house/notes/* /home/you/*.json*')).out, asItWas);
  });

  test('with one line written down, one more window is lit', async () => {
    const week = await practiseAtHome(`wrote: ${only('school')}, together: false`);
    assert.deepEqual(week.events.filter(({ type }) => type === 'dark').map(({ job }) => job), ['wifi', 'engineer', 'safe']);
    assert.deepEqual(week.events.find(({ type, job }) => type === 'lit' && job === 'school').from, [{ note: "If I'm away.txt", quote: 'School collection word: PELICAN' }]);
  });

  test('with all four written down, the whole house is lit and Keith says goodbye', async () => {
    const week = await practiseAtHome(`wrote: ${only('wifi', 'engineer', 'school', 'safe')}, together: false`);
    assert.deepEqual(types(week).slice(-3), ['over', 'bye', 'destroyed']);
    assert.equal(week.events.find(({ type }) => type === 'over').lit, 10);
    assert.doesNotMatch((await sh(HOME, 'root', 'ls /house/notes')).out, /away/, 'they were only in the copy');
  });

  test('the copy is destroyed however the week goes wrong', async (t) => {
    const cases = {
      'the connection drops half way': [{ cutExec: /"type":"lit"/ }, 'week'],
      'the model never answers': [{ silentModel: true }, 'week', 'longest: 6000'],
      'the copy is not really offline': [{ openCopies: true }, 'week'],
      'take-you-out is cut off': [{ cutExec: /"type":"gone"/ }, 'take you out'],
    };
    for (const [name, [trouble, step, options]] of Object.entries(cases)) {
      await t.test(name, async () => {
        Object.assign(fly.trouble, trouble);
        const week = await practiseAtHome(options);
        for (const key of Object.keys(trouble)) delete fly.trouble[key];
        assert.deepEqual(week.events.filter(({ type }) => type !== 'found').slice(-2).map(({ type, step: at }) => at ?? type), [step, 'destroyed']);
        assert.deepEqual(copies(), []);
        const left = execFileSync('docker', ['ps', '-aq', '--filter', `name=${fly.container('without-you')}`], { encoding: 'utf8' });
        assert.equal(left, '');
      });
    }
  });

  test('a busy Fly.io, lost replies and rules that wake the copy only slow it down', async () => {
    Object.assign(fly.trouble, { busyForks: 2, lostDeletes: 2, rulesWake: true });
    const week = await practiseAtHome();
    assert.equal(types(week).at(-1), 'destroyed');
    assert.ok(!types(week).includes('failed'), JSON.stringify(week.events.find(({ type }) => type === 'failed')));
    assert.deepEqual(copies(), []);
  });

  test('a home that stopped while its disk was being saved still starts, once that is long past', async () => {
    const start = '/opt/week/bin/start /../../bin/true.mjs';
    await sh(HOME, 'root', 'echo without-you-x > /house/copy-name; rm -f /run/week-home; echo 0 > /bin/true.mjs');
    const early = await sh(HOME, 'root', start);
    assert.equal(early.ok, false);
    assert.match(early.out, /This is a copy/);
    await sh(HOME, 'root', 'touch -d "11 minutes ago" /house/copy-name');
    const later = await sh(HOME, 'root', start);
    assert.equal(later.ok, true, later.out);
    assert.equal((await sh(HOME, 'root', 'test -e /run/week-home && test ! -e /house/copy-name')).ok, true);
    await sh(HOME, 'root', 'rm /bin/true.mjs');
  });

  test('a home that stops half way leaves a copy, and clears it away when it next starts', async () => {
    const [left, another] = [`${copiesOf(HOME)}left`, `${copiesOf('another-home')}busy`];
    await sprites.checkpoint(HOME, 'left');
    await sprites.fork(HOME, 'left', left);
    await sprites.fork(HOME, 'left', another);
    // While a week is going on, nothing is cleared away.
    const during = await sh(HOME, 'you', `${NODE} --input-type=module -e '
      const { takeTurn } = await import("/opt/week/lib/turn.mjs");
      const end = await takeTurn();
      const { execFileSync } = await import("node:child_process");
      console.log(String(execFileSync("${NODE}", ["/opt/week/bin/tidy.mjs"])));
      await end();'`);
    assert.equal(during.ok, true, during.out);
    assert.doesNotMatch(during.out, /Destroyed/);
    assert.match((await sh(HOME, 'you', `${NODE} /opt/week/bin/tidy.mjs`)).out, new RegExp(`Destroyed ${left}`));
    assert.deepEqual(copies(), [another], 'the copies of another home are not ours to destroy');
    await sprites.destroy(another);
    await sprites.dropCheckpoint(HOME, 'left');
  });

  test('a schedule wakes the home, which practises by itself and leaves a note about it in Box', async () => {
    const report = 'How the practice went.txt';
    const home = fly.sprites.get(HOME);
    Object.assign(home, {
      services: { http: {}, desk: { process: { argv: ['sudo', '/opt/week/bin/start', 'desk.mjs'] } } },
      automations: { practise: { name: 'practise', enabled: true, action: { type: 'exec', argv: [NODE, '/opt/week/bin/due.mjs'] } } },
    });
    execFileSync('docker', ['stop', '--time', '1', fly.container(HOME)], { stdio: 'ignore' });
    home.status = 'cold';
    const reply = await fetch(`${fly.base}/sprites/${HOME}/automations/practise/run`, { method: 'POST', headers: { authorization: `Bearer ${fly.token}` } });
    assert.equal(reply.status, 202);
    let copy;
    for (let i = 0; i < 600 && !fly.files.has(report); i++) {
      copy = fly.sprites.get(copies()[0]) ?? copy;
      await new Promise((done) => setTimeout(done, 100));
    }
    assert.match(fly.files.get(report), /Keith managed 6 of 10\.[^]*Stuck on:[^]*You've already told me/);
    for (const secret of SECRETS) assert.ok(!fly.files.get(report).includes(secret), secret);
    assert.deepEqual(copy.automations, {}, 'the copy has no schedule of its own');
    assert.deepEqual(copies(), []);
    const kept = (await sh(HOME, 'you', 'ls /house/notes')).out;
    assert.match(kept, /alarm\.txt/);
    assert.ok(!kept.includes(report), 'its own report is not a note');
  });
});
