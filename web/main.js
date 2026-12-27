import { begin, status, watch } from './live.js';
import { printReceipt } from './receipt.js';
import { snow } from './snow.js';
import { prepare, setSound, sounds, wake } from './sound.js';
import { Stage } from './stage.js';
import { inWords, moment } from './words.js';
import { yourHouse } from './yours.js';

const $ = (selector) => document.querySelector(selector);
const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' });
const body = document.body.classList;

async function recorded(name) {
  const week = await (await fetch(`recorded/${name}/week.json`)).json();
  for (const event of week.events) if (event.audio) event.file = `recorded/${name}/${event.audio}`;
  return week;
}

const [first, second] = await Promise.all([recorded('first'), recorded('second')]);
const stage = new Stage(first);
stage.clean();
const day = new Date(first.started).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
$('#made').textContent = first.kind === 'real'
  ? `The family is made up. The copy is real: you'll see the one made on ${day}, with the voicemails it left.`
  : `The family is made up, and this is a rehearsal from ${day}.`;
printReceipt($('#receipt'), first);
snow($('#snow'));

/** A finished week, handed out one event at a time. */
function replay(events) {
  const left = [...events];
  return { next: async () => left.shift() };
}

/** The agent says something on your phone, with buttons if it needs an answer. */
function ask({ text, quote, slip, choices }) {
  const bubble = make('p', 'bubble', text);
  if (quote) bubble.append(' ', make('q', '', `“${quote}”`));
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
    $('.chat').replaceChildren(...parts);
    buttons.firstChild.focus({ preventScroll: true });
  });
}

/** Asks about each dark window that you did tell the agent about. Gives back the ones you keep to yourself. */
async function questions(list) {
  const kept = [];
  stage.phone.classList.add('asking');
  stage.calls.hidden = true;
  stage.chat.hidden = false;
  for (const { job, on, said, line } of list) {
    const window = stage.window(job);
    window.classList.add('asked');
    const title = stage.jobs.find(({ id }) => id === job).short;
    const yes = await ask({ text: `About the ${title}. You told me on ${moment(on).date}:`, quote: said, slip: line, choices: [['Write it in the notes', true], ['Keep it to myself', false]] });
    window.classList.remove('asked');
    if (yes) { sounds.write(); stage.rewrite(job, line); } else { kept.push(job); sounds.pop(); stage.keep(job); }
  }
  const sorted = list.length - kept.length;
  const words = inWords(sorted);
  await ask({
    text: sorted ? `Done. ${sorted === list.length ? 'All of it is' : `${words[0].toUpperCase()}${words.slice(1)} of them ${sorted === 1 ? 'is' : 'are'}`} written down now. Shall we see if it helps?` : 'All right, my lips are sealed. Shall we see how it goes?',
    choices: [['Send Keith back in', true]],
  });
  stage.phone.classList.remove('asking');
  return kept;
}

/** Throws the old copy away before a new one is made. */
async function toss() {
  stage.slowly();
  body.add('toss', 'playing-week');
  sounds.print();
  await stage.wait(560);
  body.remove('print');
}

const farewell = (kept) => (kept.length
  ? `${10 - kept.length} of 10. The other ${kept.length === 1 ? 'one is' : `${inWords(kept.length)} are`} nobody's business but yours.`
  : '10 of 10. Every light is on.');

async function secondWeek(kept) {
  await toss();
  stage.clean({ lights: false });
  stage.dated(second.started);
  const opening = second.events.filter(({ type }) => ['copied', 'gone', 'check', 'arrived'].includes(type));
  await stage.play(replay(opening), { quick: true });
  await stage.lights(second.events.filter(({ type }) => type === 'lit'), kept);
  if (!kept.length) stage.sound('finish');
  stage.say(farewell(kept));
  await stage.wait(1900);
  const bye = second.events.find(({ type }) => type === 'bye');
  if (bye && !kept.length) await stage.bye(bye);
  await stage.wait(700);
}

/** Runs a week from start to end. A live one is watched as it happens; the recorded one is replayed. */
async function start({ live = false } = {}) {
  wake();
  $('#live-problem').textContent = '';
  let source = replay(first.events);
  if (live) {
    try {
      source = watch((await begin()).id);
    } catch (error) {
      $('#live-problem').textContent = error instanceof TypeError ? 'The live week could not start. The recorded one still works.' : error.message;
      return;
    }
  }
  for (const { file } of [...(live ? [] : first.events), ...second.events]) if (file) prepare(file);
  stage.slowly();
  stage.clean();
  stage.dated(live ? Date.now() : first.started, live);
  body.add('playing-week');
  if (live) stage.say('Saving this computer as it is right now.');
  scrollTo({ top: 0, behavior: 'smooth' });
  const finished = await stage.play(source);
  body.remove('playing-week');
  if (!finished) return;
  stage.slowly();
  const dark = new Set([...document.querySelectorAll('.picture .window.dark')].map((window) => window.dataset.job));
  const kept = await questions(first.questions.filter(({ job }) => dark.has(job)));
  await secondWeek(kept);
  body.remove('playing-week');
  await stage.leave();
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
