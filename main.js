import { face } from './art.js';
import { begin, replay, status, watch } from './live.js';
import { printReceipt } from './receipt.js';
import { allSubsets, FOUR, ladderOf, runKey, summarizeRun } from './sixteen.js';
import { snow } from './snow.js';
import { prepare, setSound, sounds, speak, wake } from './sound.js';
import { Stage } from './stage.js';
import { backBy, dayAndTime, inWords, listed, moment, startsBig, startsSmall } from './words.js';
import { yourHouse } from './yours.js';

const $ = (selector) => document.querySelector(selector);
const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' });
const body = document.body.classList;

// A phone on its side is too low for the picture: let it show a wider page, smaller.
const sideways = matchMedia('(orientation: landscape) and (pointer: coarse) and (max-device-height: 540px)');
const fit = () => { $('meta[name="viewport"]').content = sideways.matches ? 'width=1280' : 'width=device-width, initial-scale=1'; };
sideways.addEventListener('change', fit);
fit();

const cache = new Map();
async function recorded(name) {
  if (cache.has(name)) return cache.get(name);
  const answer = await fetch(`recorded/${name}/week.json`);
  if (!answer.ok) throw new Error(`There is no recorded week called ${name}.`);
  const week = await answer.json();
  for (const event of week.events) if (event.audio) event.file = `recorded/${name}/${event.audio}`;
  cache.set(name, week);
  return week;
}

// Start checking Sprite status immediately in parallel with loading `first` so live controls appear right away.
const statusPromise = status();
const first = await recorded('first');
const { name } = first.standin;
const stage = new Stage(first);
stage.clean();
$('#face').innerHTML = face;
const day = new Date(first.started).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
$('#made').textContent = first.kind === 'real'
  ? `The family is made up. The copy is real: you'll see the one made on ${day}, with the voicemails it left.`
  : `The family is made up, and this is a rehearsal from ${day}.`;
printReceipt($('#receipt'), first);
snow($('#snow'));

// Hide unfilled CODE-ADDRESS placeholder until make-public.sh sets the real repository URL.
for (const link of document.querySelectorAll('a[href*="CODE-ADDRESS"]')) link.hidden = true;

// ---------------------------------------------------------------- the 16 recorded weeks explorer

async function buildSixteen() {
  const runs = new Map([['first', first]]);
  const selected = new Set();
  const toggles = $('#sixteen-toggles');
  const presets = $('#sixteen-presets');
  const dayOut = $('#sixteen-day');
  const metaOut = $('#sixteen-meta');
  const winOut = $('#sixteen-windows');
  const tableBody = $('#sixteen-table');
  const noteOut = $('#sixteen-note');
  const receiptBtn = $('#sixteen-receipt');
  const pineconeBar = $('#sixteen-pinecone');

  const questionByJob = new Map((first.questions ?? []).map((q) => [q.job, q]));
  const jobById = new Map((first.jobs ?? []).map((j) => [j.id, j]));
  const foundByJob = new Map((first.events ?? []).filter((e) => e.type === 'found').map((e) => [e.job, e]));
  const callByJob = new Map((first.events ?? []).filter((e) => e.type === 'dark' && e.audio).map((e) => [e.job, e]));

  // Surface the real Pinecone school-lock rank contrast straight from first/week.json.
  const schoolHit = foundByJob.get('school')?.hits?.find((h) => h.opens);
  if (pineconeBar && schoolHit?.words && schoolHit?.meaning) {
    pineconeBar.innerHTML = '';
    const lead = make('strong', '', `Pinecone hybrid proof (244 memories): `);
    pineconeBar.append(
      lead,
      `for Mia's school pickup word (PELICAN), keyword search ranked the right memory #${schoolHit.words} while Pinecone semantic search ranked it #${schoolHit.meaning} — verified by cryptographic lock. On 40 test voicemails: 39/40 opened within 3 tries with Pinecone vs 31/40 without (10/10 vs 1/10 at school).`,
    );
    pineconeBar.hidden = false;
  }

  let stopCall = null;
  let playingBtn = null;

  const inputs = new Map();
  for (const id of FOUR) {
    const job = jobById.get(id);
    const q = questionByJob.get(id);
    const label = make('label', 'toggle-card');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.value = id;
    inputs.set(id, input);
    const when = job ? dayAndTime(job.at) : '';
    const line = q?.line ?? job?.title ?? id;
    const head = make('span', 'toggle-head');
    head.append(make('strong', '', job?.short ? `The ${job.short}` : id), make('em', '', when));
    const quote = make('span', 'toggle-line', line);
    const inner = make('span', 'toggle-copy');
    inner.append(head, quote);
    const metaRow = make('span', 'toggle-meta-row');
    if (q?.inPerson) metaRow.append(make('small', 'toggle-secret', 'Sensitive — you may rather tell him in person'));
    const callEvent = callByJob.get(id);
    if (callEvent?.file) {
      const playBtn = make('button', 'hear-call', "▶ Hear Keith's call");
      playBtn.type = 'button';
      playBtn.onclick = async (event) => {
        event.preventDefault();
        event.stopPropagation();
        wake();
        const wasSame = playingBtn === playBtn;
        stopCall?.();
        if (wasSame) return;
        let finish;
        const done = new Promise((resolve) => { finish = resolve; });
        stopCall = () => { finish(); playBtn.classList.remove('playing'); playBtn.textContent = "▶ Hear Keith's call"; playingBtn = null; stopCall = null; };
        playingBtn = playBtn;
        playBtn.classList.add('playing');
        playBtn.textContent = '■ Stop call';
        await speak(callEvent.file, callEvent.seconds ?? 5, done);
        if (playingBtn === playBtn) stopCall?.();
      };
      metaRow.append(playBtn);
    }
    if (metaRow.childNodes.length) inner.append(metaRow);
    label.append(input, inner);
    input.onchange = () => {
      if (input.checked) selected.add(id);
      else selected.delete(id);
      render();
    };
    toggles.append(label);
  }

  let activeWeek = first;
  let ladder = [];
  function render() {
    const key = runKey([...selected]);
    const week = runs.get(key) ?? first;
    activeWeek = week;
    const sum = summarizeRun(week);
    dayOut.textContent = sum.free ? 'Not at all this week' : sum.backText;
    dayOut.classList.toggle('free', sum.free);
    const kindWord = sum.kind === 'real' ? 'Real Sprite run' : 'Rehearsal run';
    const parts = [
      `${sum.lit.length} of ${sum.total} jobs done from notes`,
      sum.wrote.length ? `${sum.wrote.length} of 4 missing lines added` : 'no missing lines added',
      kindWord,
    ];
    metaOut.textContent = parts.join(' · ');
    noteOut.textContent = `Each mix ran once${sum.model ? ` (${sum.model})` : ''}.`;

    winOut.replaceChildren(...(week.jobs ?? []).map((job) => {
      const lit = sum.lit.includes(job.id);
      const untested = sum.unanswered.includes(job.id);
      const li = make('li', `mini-win ${lit ? 'lit' : untested ? 'untested' : 'dark'}`);
      li.append(make('span', 'mini-day', moment(job.at).weekday.slice(0, 3)), make('b', '', job.short));
      li.title = `${dayAndTime(job.at)} — ${job.title}: ${lit ? 'done' : untested ? 'not tested' : 'stuck'}`;
      return li;
    }));

    if (ladder.length) {
      tableBody.replaceChildren(...ladder.map((row) => {
        const tr = document.createElement('tr');
        if (row.key === key) tr.className = 'active';
        tr.append(make('td', '', row.label), make('td', '', row.free ? 'Not at all this week' : row.backText));
        return tr;
      }));
      [...presets.children].forEach((btn, i) => btn.classList.toggle('active', ladder[i].key === key));
    }
  }

  receiptBtn.onclick = () => {
    const paper = $('#receipt');
    if (activeWeek === first) printReceipt(paper, first, null, { backLink: true });
    else {
      const missingCount = FOUR.filter((id) => !activeWeek.wrote?.includes(id)).length;
      printReceipt(paper, first, { told: [], unselectedCount: missingCount, ...activeWeek }, { backLink: true });
    }
    paper.classList.remove('flash');
    void paper.offsetWidth;
    paper.classList.add('flash');
    paper.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Paint initial state immediately from `first` so controls are visible on first frame, then load the 15 mixes in parallel.
  render();
  await Promise.all(allSubsets(FOUR).slice(1).map(async (subset) => {
    const key = runKey(subset);
    const week = await recorded(key).catch(() => recorded(key)).catch(() => null);
    if (week) runs.set(key, week);
  }));
  if (runs.size >= 16) {
    ladder = ladderOf(runs);
    presets.replaceChildren(...ladder.map((step) => {
      const btn = make('button', 'preset-btn', step.label);
      btn.type = 'button';
      btn.onclick = () => {
        selected.clear();
        for (const id of step.wrote) selected.add(id);
        for (const [id, input] of inputs) input.checked = selected.has(id);
        render();
      };
      return btn;
    }));
  }
  render();
}
buildSixteen();

/** Your agent asks something on your phone, with buttons for the answer. The likely one comes first. */
async function ask(parts, choices) {
  body.add('answering');
  const buttons = make('div', 'choices');
  const answer = await new Promise((done) => {
    choices.forEach(([label, value], i) => {
      const button = make('button', i ? 'quiet' : 'big', label);
      button.type = 'button';
      button.onclick = () => done(value);
      buttons.append(button);
    });
    stage.add(...parts, buttons);
    buttons.firstChild.focus({ preventScroll: true });
  });
  buttons.remove();
  body.remove('answering');
  return answer;
}

const bubble = (text) => make('p', 'bubble', text);

/** Keith is stuck, and you're still here. If you did once tell your agent, you choose: save it in Box, or tell him yourself? */
async function didYouSay(found, answers) {
  if (!found) return;
  await stage.lookBack(found, answers.wrote.length + answers.told.length);
  const { job, line, inPerson } = found;
  if (line) {
    const [save, tell] = [['Save it to my Box folder', true], ["I'll tell him myself", false]];
    const slip = make('p', 'slip', line);
    const window = stage.window(job);
    window.classList.add('asked');
    const yes = await ask(
      [bubble(inPerson ? "Shall I write it down? I wouldn't leave that one lying about." : `Shall I write it down for ${name}?`), slip],
      inPerson ? [tell, ['Save it anyway', true]] : [save, tell],
    );
    window.classList.remove('asked');
    stage.slowly();
    (yes ? answers.wrote : answers.told).push(job);
    await (yes ? stage.file(job, line, slip, answers.wrote.length) : stage.keep(job));
  }
  stage.talk(false);
}

function whatNow({ wrote, told }) {
  if (!wrote.length) return "Then there's nothing new in your notes, and nothing new to practise.";
  return [
    `${startsBig(inWords(wrote.length))} ${wrote.length === 1 ? 'line goes' : 'lines go'} in your Box folder.`,
    told.length && `The other ${told.length === 1 ? 'one is' : `${inWords(told.length)} are`} yours to tell him.`,
    'Shall we see how far he gets now?',
  ].filter(Boolean).join(' ');
}

/** Fetches a week's voicemails early. */
const ready = (week) => { for (const { audio, file } of week.events) if (audio) prepare(file); };

/** The recorded week for the lines you saved. There is one for every set of them. */
async function weekFor({ wrote }) {
  const which = [...wrote].sort().join('_');
  for (;;) {
    try {
      const week = await recorded(`second/${which}`);
      ready(week);
      return week;
    } catch {
      stage.talk(true);
      await ask([bubble("That week didn't load.")], [['Try again', true]]);
      stage.talk(false);
    }
  }
}

/** Throws the old copy away before a new one is made. */
async function toss() {
  stage.slowly();
  body.add('toss', 'playing-week');
  sounds.print();
  await stage.wait(560);
  body.remove('print');
}

/** The week after you have answered: a live one if the first was live and the Sprite can do another. Gives the week, or nothing if it broke off. */
async function secondWeek(answers, live) {
  const waiting = live ? null : await weekFor(answers);
  await toss();
  stage.clean();
  const id = live && await begin(answers).catch(() => null);
  if (id) {
    stage.dated(Date.now(), true);
    const source = watch(id);
    return await stage.play(source, { quick: true }) && source.week();
  }
  if (live) {
    stage.say("There's no room for another live week just now, so this one is from earlier.");
    await stage.wait(2400);
  }
  const week = waiting ?? await weekFor(answers);
  stage.dated(week.started);
  const act = (...types) => stage.play(replay(week, week.events.filter(({ type }) => types.includes(type))), { quick: true });
  await act('read', 'written', 'copied', 'gone', 'check', 'arrived');
  await stage.lights(week.events.filter(({ type }) => type === 'lit' || type === 'dark'));
  await act('over', 'bye');
  return week;
}

/** The last words before you go: whether you can, and what he still doesn't know. */
function farewell({ wrote, told }, firstRun, secondRun) {
  const open = stage.open();
  const mine = open.filter(({ id }) => told.includes(id));
  const jobs = listed(open.map(({ title }) => startsSmall(title)));
  const back = open.length && dayAndTime(backBy(open));
  const [go, but] = !open.length ? ['Off you go, then.', `${name} can do the whole week from your notes.`]
    : mine.length === open.length ? [`You can go, once you've told ${name} ${inWords(mine.length)} ${mine.length === 1 ? 'thing' : 'things'}.`, `How to ${jobs}. If you forget, be back by ${back}.`]
      : [`You can go until ${back}.`, `${name} still can't ${jobs}.`];
  $('#go-then').textContent = go;
  $('#before-you-go').textContent = but;

  const base = firstRun ?? first;
  const firstDark = (base.jobs ?? first.jobs).filter(({ id }) => (base.events ?? []).some(({ type, job, why }) => type === 'dark' && job === id && why !== 'no answer'));
  const was = firstDark.length && dayAndTime(backBy(firstDark));
  const written = secondRun?.events?.find(({ type }) => type === 'written');
  const savedInBox = !written || written.file !== null;
  $('#before-that').textContent = wrote.length && was && was !== back
    ? `Before ${savedInBox ? 'you saved' : 'adding'} ${wrote.length === 1 ? 'that line' : `those ${inWords(wrote.length)} lines`}, it was ${was}.`
    : '';
  // Never claim a line is in Box if saving to Box failed.
  const questions = base.questions?.length ? base.questions : first.questions;
  const secrets = questions.filter(({ job, inPerson }) => inPerson && wrote.includes(job)).map(({ line }) => `the ${startsSmall(line.split(':')[0])}`);
  $('#mind').textContent = !savedInBox && wrote.length
    ? "Box didn't save those lines just now, so they were only tested in the copy's notes."
    : secrets.length ? `Mind who can open that Box folder: ${listed(secrets)} ${secrets.length === 1 ? 'is' : 'are'} in it now.` : '';
}

let starting = false;
/** Runs a week from start to end. A live one is watched as it happens; the recorded one is replayed. */
async function start({ live = false } = {}) {
  if (starting) return;
  starting = true;
  wake();
  $('#live-problem').textContent = '';
  let source = replay(first);
  if (live) {
    $('#go').disabled = true;
    $('#live').disabled = true;
    $('#live-problem').textContent = 'Starting a real Sprite copy…';
    try {
      source = watch(await begin());
      $('#live-problem').textContent = '';
    } catch (error) {
      $('#live-problem').textContent = error instanceof TypeError ? 'The live week could not start. The recorded one still works.' : error.message;
      $('#go').disabled = false;
      $('#live').disabled = false;
      starting = false;
      return;
    }
    $('#go').disabled = false;
    $('#live').disabled = false;
  } else ready(first);
  starting = false;
  stage.slowly();
  stage.clean();
  stage.told = [];
  stage.dated(live ? Date.now() : first.started, live);
  body.remove('with-phone', 'print', 'toss');
  body.add('playing-week');
  document.body.dataset.scene = 'reading';
  stage.say(live ? 'Asking Box for your notes.' : '');
  scrollTo({ top: 0, behavior: 'smooth' });
  const answers = { wrote: [], told: [] };
  const fine = await stage.play(source, { stuck: async ({ job }) => didYouSay(await source.found(job), answers) });
  if (!fine) return brokeOff();
  const week = source.week() ?? first;
  printReceipt($('#receipt'), { ...week, jobs: first.jobs });
  if (answers.wrote.length + answers.told.length) {
    stage.talk(true);
    await ask([bubble(whatNow(answers))], [[answers.wrote.length ? `Send ${name} back in` : 'So, can I go?', true]]);
  }
  let after = null;
  if (answers.wrote.length) {
    after = await secondWeek(answers, live);
    if (!after) return brokeOff();
    printReceipt($('#receipt'), { ...week, jobs: first.jobs }, { told: answers.told, ...after });
  }
  await stage.wait(700);
  body.remove('playing-week');
  farewell(answers, week, after);
  await stage.leave();
}

/** A live week stopped early. The page has said so, and the recorded one is always there. */
async function brokeOff() {
  body.remove('playing-week');
  if (!body.contains('print')) {
    document.body.dataset.scene = 'home';
    body.remove('with-phone');
    $('#live-problem').textContent = 'That live week stopped early. The recorded one still works.';
    return;
  }
  stage.talk(true);
  await ask([bubble('Sorry, that live week broke off. The recorded one always gets to Sunday.')], [['Watch the recorded week', true]]);
  await toss();
  body.remove('with-phone');
  start();
}

$('#go').onclick = () => start();
$('#again').onclick = () => start();
$('#live').onclick = () => start({ live: true });
$('#skip').onclick = () => stage.hurry();
$('#sound').onclick = ({ currentTarget: button }) => {
  const on = button.getAttribute('aria-pressed') !== 'true';
  button.setAttribute('aria-pressed', String(on));
  button.textContent = on ? 'Sound is on' : 'Sound is off';
  wake();
  setSound(on);
};

// The parts that need the Sprite awake appear only if it answers.
const now = await statusPromise;
if (now?.live.left > 0) $('#live').hidden = false;
if (now?.notes.left > 0) {
  $('#yours').hidden = false;
  $('#write').hidden = false;
  yourHouse($('#note'));
}
