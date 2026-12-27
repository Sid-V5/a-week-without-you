import { face } from './art.js';
import { begin, status, watch } from './live.js';
import { printReceipt } from './receipt.js';
import { snow } from './snow.js';
import { prepare, setSound, sounds, wake } from './sound.js';
import { Stage } from './stage.js';
import { inWords, listed, moment, startsBig, startsSmall } from './words.js';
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
  const week = await (await fetch(`recorded/${name}/week.json`)).json();
  for (const event of week.events) if (event.audio) event.file = `recorded/${name}/${event.audio}`;
  return week;
}

const [first, second] = await Promise.all([recorded('first'), recorded('second')]);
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

/** A finished week, handed out one event at a time. */
function replay(week, events = week.events) {
  const left = [...events];
  return { next: async () => left.shift(), week: () => week };
}

/** The agent says something on your phone, with buttons for the answer. The likely one comes first. */
function ask({ text, quote, after = '', slip, choices }) {
  const bubble = make('p', 'bubble', text);
  if (quote) bubble.append(' ', make('q', '', `“${quote}”`), after);
  const parts = [bubble];
  if (slip) parts.push(make('p', 'slip', slip));
  return new Promise((answer) => {
    const buttons = make('div', 'choices');
    choices.forEach(([label, value], i) => {
      const button = make('button', i ? 'quiet' : 'big', label);
      button.type = 'button';
      button.onclick = () => answer(value);
      buttons.append(button);
    });
    parts.push(buttons);
    const chat = $('.chat');
    chat.replaceChildren(...parts);
    chat.scrollTop = chat.scrollHeight;
    buttons.firstChild.focus({ preventScroll: true });
  });
}

function whatNow(wrote, told) {
  const lines = (n) => `${inWords(n)} ${n === 1 ? 'line is' : 'lines are'}`;
  if (!wrote.length) return `Then nothing gets written down. Shall we see how ${name} gets on once you've told him?`;
  const saved = `${startsBig(lines(wrote.length))} in your Box folder now.`;
  return told.length ? `${saved} The other ${told.length === 1 ? 'one is' : `${inWords(told.length)} are`} yours to tell him. Shall we see if it helps?` : `${saved} Shall we see if it helps?`;
}

/** Asks about each dark window that you did tell the agent about: save the line in Box, or tell Keith yourself? */
async function questions(list) {
  const [wrote, told] = [[], []];
  const [save, tell] = [['Save it to my Box folder', true], ["I'll tell him myself", false]];
  stage.phone.classList.add('asking');
  stage.calls.hidden = true;
  stage.chat.hidden = false;
  for (const { job, on, said, line, inPerson } of list) {
    const window = stage.window(job);
    window.classList.add('asked');
    const yes = await ask({
      text: `About the ${stage.job(job).short}. You told me on ${moment(on).date}:`, quote: said, slip: line,
      after: inPerson ? " I wouldn't leave that one lying about." : '',
      choices: inPerson ? [tell, ['Save it anyway', true]] : [save, tell],
    });
    window.classList.remove('asked');
    (yes ? wrote : told).push(job);
    if (yes) await stage.file(job, line, $('.chat .slip'), wrote.length);
    else stage.keep(job);
  }
  await ask({ text: whatNow(wrote, told), choices: [[`Send ${name} back in`, true]] });
  stage.phone.classList.remove('asking');
  return { wrote, told };
}

/** Throws the old copy away before a new one is made. */
async function toss() {
  stage.slowly();
  body.add('toss', 'playing-week');
  sounds.print();
  await stage.wait(560);
  body.remove('print');
}

/** The week after you have answered: a live one if the first was live and the Sprite can do another. */
async function secondWeek({ wrote, told }, live) {
  await toss();
  stage.clean();
  const id = live && await begin({ wrote, told }).catch(() => null);
  if (id) {
    stage.dated(Date.now(), true);
    return stage.play(watch(id), { wrote, told });
  }
  if (live) {
    stage.say("There's no room for another live week just now, so this one is from earlier.");
    await stage.wait(2400);
  }
  stage.dated(second.started);
  const act = (...types) => stage.play(replay(second, second.events.filter(({ type }) => types.includes(type))), { wrote, told });
  await act('read', 'copied', 'gone', 'check', 'arrived');
  await stage.lights(second.events.filter(({ type }) => type === 'lit'), ({ job, from }) => (wrote.includes(job) ? "If I'm away.txt" : from[0].note));
  await act('over', 'bye');
  return true;
}

/** The last words before you go: what you said you'd tell him yourself. */
function beforeYouGo(told) {
  const jobs = told.map((job) => startsSmall(stage.job(job).title));
  $('#before-you-go').textContent = jobs.length ? `Before you go, tell ${name} how to ${listed(jobs)}.` : `${name} has everything he needs.`;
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
  }
  for (const { audio, file } of [...(live ? [] : first.events), ...second.events]) if (audio) prepare(file);
  stage.slowly();
  stage.clean();
  stage.dated(live ? Date.now() : first.started, live);
  body.add('playing-week');
  document.body.dataset.scene = 'reading';
  stage.say(live ? 'Asking Box for your notes.' : '');
  scrollTo({ top: 0, behavior: 'smooth' });
  if (!await stage.play(source)) return brokeOff();
  const week = source.week() ?? first;
  printReceipt($('#receipt'), week);
  body.remove('playing-week');
  stage.slowly();
  const dark = new Set([...document.querySelectorAll('.picture .window.dark')].map((window) => window.dataset.job));
  const asked = week.questions.filter(({ job }) => dark.has(job));
  let told = [];
  if (asked.length) {
    const answers = await questions(asked);
    told = answers.told;
    if (!await secondWeek(answers, live)) return brokeOff();
    await stage.wait(700);
    body.remove('playing-week');
  }
  beforeYouGo(told);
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
  stage.phone.classList.add('asking');
  stage.calls.hidden = true;
  stage.chat.hidden = false;
  await ask({ text: 'Sorry, that live week broke off. The recorded one always gets to Sunday.', choices: [['Watch the recorded week', true]] });
  stage.phone.classList.remove('asking');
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
  yourHouse($('#note'));
} else {
  $('#next').textContent = 'See how it works';
  $('#next').href = '#proof';
}
