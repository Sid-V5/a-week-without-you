import { face } from './art.js';
import { begin, replay, status, watch } from './live.js';
import { printReceipt } from './receipt.js';
import { snow } from './snow.js';
import { prepare, setSound, sounds, wake } from './sound.js';
import { Stage } from './stage.js';
import { backBy, dayAndTime, inWords, listed, startsBig, startsSmall } from './words.js';
import { yourHouse } from './yours.js';

const $ = (selector) => document.querySelector(selector);
const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' });
const body = document.body.classList;

// A phone on its side is too low for the picture: let it show a wider page, smaller.
const sideways = matchMedia('(orientation: landscape) and (pointer: coarse) and (max-device-height: 540px)');
const fit = () => { $('meta[name="viewport"]').content = sideways.matches ? 'width=1280' : 'width=device-width, initial-scale=1'; };
sideways.addEventListener('change', fit);
fit();

async function recorded(name) {
  const answer = await fetch(`recorded/${name}/week.json`);
  if (!answer.ok) throw new Error(`There is no recorded week called ${name}.`);
  const week = await answer.json();
  for (const event of week.events) if (event.audio) event.file = `recorded/${name}/${event.audio}`;
  return week;
}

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
function farewell({ wrote, told }) {
  const open = stage.open();
  const mine = open.filter(({ id }) => told.includes(id));
  const jobs = listed(open.map(({ title }) => startsSmall(title)));
  const back = open.length && dayAndTime(backBy(open));
  const [go, but] = !open.length ? ['Off you go, then.', `${name} can do the whole week from your notes.`]
    : mine.length === open.length ? [`You can go, once you've told ${name} ${inWords(mine.length)} ${mine.length === 1 ? 'thing' : 'things'}.`, `How to ${jobs}. If you forget, be back by ${back}.`]
      : [`You can go until ${back}.`, `${name} still can't ${jobs}.`];
  $('#go-then').textContent = go;
  $('#before-you-go').textContent = but;
  const was = dayAndTime(backBy(first.jobs.filter(({ id }) => first.events.some(({ type, job }) => type === 'dark' && job === id))));
  $('#before-that').textContent = wrote.length && was !== back ? `Before you saved ${wrote.length === 1 ? 'that line' : `those ${inWords(wrote.length)} lines`}, it was ${was}.` : '';
  // It did say that it wouldn't leave those lying about.
  const secrets = first.questions.filter(({ job, inPerson }) => inPerson && wrote.includes(job)).map(({ line }) => `the ${startsSmall(line.split(':')[0])}`);
  $('#mind').textContent = secrets.length ? `Mind who can open that Box folder: ${listed(secrets)} ${secrets.length === 1 ? 'is' : 'are'} in it now.` : '';
}

/** Runs a week from start to end. A live one is watched as it happens; the recorded one is replayed. */
async function start({ live = false } = {}) {
  wake();
  $('#live-problem').textContent = '';
  let source = replay(first);
  if (live) {
    try {
      source = watch(await begin());
    } catch (error) {
      $('#live-problem').textContent = error instanceof TypeError ? 'The live week could not start. The recorded one still works.' : error.message;
      return;
    }
  } else ready(first);
  stage.slowly();
  stage.clean();
  stage.told = [];
  stage.dated(live ? Date.now() : first.started, live);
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
  if (answers.wrote.length) {
    const after = await secondWeek(answers, live);
    if (!after) return brokeOff();
    printReceipt($('#receipt'), { ...week, jobs: first.jobs }, { told: answers.told, ...after });
  }
  await stage.wait(700);
  body.remove('playing-week');
  farewell(answers);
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
const now = await status();
if (now?.live.left > 0) $('#live').hidden = false;
if (now?.notes.left > 0) {
  $('#yours').hidden = false;
  $('#write').hidden = false;
  yourHouse($('#note'));
} else {
  $('#next').textContent = 'See how it works';
  $('#next').href = '#proof';
}
