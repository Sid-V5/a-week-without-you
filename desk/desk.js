// The desk page. Everything shown is set as text, never as HTML.
import { street, tag } from './art.js';

const byId = (id) => document.getElementById(id);
const upright = matchMedia('(max-width: 760px), (max-width: 1100px) and (orientation: portrait)');

function make(name, className, text) {
  const element = document.createElement(name);
  if (className) element.className = className;
  if (text !== undefined) element.textContent = text;
  return element;
}

async function call(path, body) {
  const reply = await fetch(path, body && {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  const data = await reply.json();
  if (!reply.ok) throw new Error(data.error);
  return data;
}

function log(mine, text, sources = [], follow = true) {
  const item = make('li', `bubble ${mine ? 'mine' : 'agent'}`, text);
  for (const { where, quote } of sources) item.append(make('q', 'source', `${where}: “${quote}”`));
  byId('log').append(item);
  if (follow) item.scrollIntoView({ block: 'nearest' });
}
const failed = () => log(false, 'Something went wrong. Try again.');

const when = (at) => new Date(`${at}:00Z`).toLocaleString('en-GB', { weekday: 'long', hour: '2-digit', minute: '2-digit', timeZone: 'UTC' });

/** Two buttons under a slip of paper, the one it would press first. Whichever is pressed, the agent says what it did. */
function choices(path, [[likely, value], [other, otherValue]], body) {
  const pair = make('div', 'choices');
  const button = (label, className, choice) => {
    const element = make('button', className, label);
    element.type = 'button';
    element.onclick = async () => {
      const buttons = pair.querySelectorAll('button');
      for (const one of buttons) one.disabled = true;
      problem.textContent = '';
      const result = await call(path, body(choice)).catch(() => null);
      if (result?.ok) {
        log(false, result.message);
        await refresh();
        return;
      }
      problem.textContent = result?.message ?? "The desk didn't answer. Try again in a moment.";
      for (const one of buttons) one.disabled = false;
    };
    return element;
  };
  const problem = make('p', 'problem');
  problem.setAttribute('role', 'alert');
  pair.append(button(likely, 'big', value), button(other, 'quiet', otherValue), problem);
  return pair;
}

let playing = null;

/** A button that plays one of his voicemails, and stops it. Only one of them at a time. */
function playButton(file) {
  const button = make('button', 'play', 'Play');
  button.type = 'button';
  const stop = () => {
    playing?.sound.pause();
    if (playing) playing.button.textContent = 'Play';
    playing = null;
  };
  button.onclick = async () => {
    const mine = playing?.button === button;
    stop();
    if (mine) return;
    const sound = new Audio(file);
    playing = { sound, button };
    button.textContent = 'Stop';
    sound.onended = stop;
    await sound.play().catch(() => { if (playing?.sound === sound) stop(); });
  };
  return button;
}

/** A voicemail, and what you once said that would have helped him. */
function callSlip({ week, job, title, call, audio, about }, question) {
  const slip = make('article', 'missed');
  const message = make('blockquote', '', call);
  if (audio) message.append(playButton(`api/calls/${week}/${job}.mp3`));
  slip.append(make('h3', '', title), message);
  if (about) slip.append(make('p', 'about', about));
  if (!question) return slip;
  const { onWords, said, line, inPerson } = question;
  const save = [inPerson ? 'Save it to my Box folder anyway' : 'Save it to my Box folder', true];
  const tell = ["I'll tell him myself", false];
  slip.append(
    make('p', 'question-said', `You told me on ${onWords}: “${said}”${inPerson ? " I wouldn't leave that one lying about." : ''}`),
    make('p', 'slip', line),
    choices('api/question', inPerson ? [tell, save] : [save, tell], (write) => ({ week, job, write })),
  );
  return slip;
}

function offerSlip({ id, job, answer, source }) {
  const slip = make('article', 'offer');
  const answers = job.asks.map(({ key, label }) => `${label}: ${answer[key]}`).join(', ');
  slip.append(
    make('h3', '', `${job.title}, ${when(job.at)}`),
    make('p', '', job.task),
    make('p', 'slip', answers),
    make('p', 'offer-source', `${source.told ? 'From what you told me' : `From ${source.note}`}: “${source.quote}”`),
    choices('api/offer', [['Add it', true], ['Leave it out', false]], (accept) => ({ id, accept })),
  );
  return slip;
}

/**
 * The house as it stands: windows from the last practice, or from the one going on now.
 * Before the first practice every light is on. After that, a job Keith hasn't come to yet is dark, with nothing on it.
 */
function drawHouse(jobs, windows) {
  const place = byId('house');
  const plan = JSON.stringify([jobs.map(({ id }) => id), upright.matches]);
  if (place.dataset.plan !== plan) {
    place.dataset.plan = plan;
    const art = street(jobs.map((job) => ({ ...job, label: upright.matches ? job.short : `${when(job.at).split(' ')[0]}: ${job.short}` })), upright.matches ? 3 : 5, upright.matches ? 1 : 2);
    place.innerHTML = `<svg class="street" viewBox="0 0 ${art.width} ${art.height}" role="img" aria-label="Your house, with a window for each job">${art.svg}</svg>`;
  }
  for (const window of place.querySelectorAll('.window')) {
    const { state, note } = windows?.[window.dataset.job] ?? { state: windows ? 'waiting' : 'home' };
    window.setAttribute('class', `window ${{ home: '', lit: 'done', told: 'dark told', waiting: 'dark', dark: 'dark', untested: 'dark', busy: 'dark busy' }[state] ?? 'dark'}`);
    window.querySelector('.tag').innerHTML = note ? tag(note) : ''; // art.js escapes it
  }
}

const asked = new Set();
let waiting = null; // the question it's waiting for you to answer

/** While it knows little about the house it asks, one thing at a time, and never the same thing twice. */
function askNext({ ask, offers, jobs }) {
  const next = ask.find((question) => !asked.has(question));
  byId('skip').hidden = !next;
  if (waiting || offers.length || !next) return;
  const first = !asked.size;
  asked.add(next);
  waiting = next;
  log(false, first && !jobs.length ? `I don't know this house yet. I'll ask, and you answer in your own words. ${next}` : next, [], !first);
}

let watching = false;
async function watch(jobs) {
  if (watching) return;
  watching = true;
  let practice = { running: true };
  while (practice.running) {
    await new Promise((done) => setTimeout(done, 1200));
    practice = await call('api/practise').catch(() => practice);
    if (practice.lines) showPractice(practice, jobs);
  }
  watching = false;
  await refresh();
}

function showPractice(practice, jobs) {
  byId('practise').disabled = practice.running;
  byId('doing').textContent = practice.lines.at(-1) ?? '';
  if (practice.running) drawHouse(jobs, practice.windows);
}

function lastWords(last) {
  if (!last) return 'We haven\'t had a practice week yet.';
  const day = new Date(last.started).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });
  return `Last practice: ${day}. ${last.verdict}`;
}

async function refresh() {
  const state = await call('api/desk').catch(() => null);
  if (!state) {
    byId('unplugged').textContent = 'I can\'t read the desk just now.';
    return;
  }
  const off = [!state.connected.think && 'Gemini', !state.connected.box && 'Box', !state.connected.sprites && 'Fly.io'].filter(Boolean);
  byId('unplugged').textContent = off.length ? `Not connected: ${off.join(', ')}.` : '';
  byId('last').textContent = lastWords(state.last);
  drawHouse(state.jobs, state.practice.running ? state.practice.windows : state.last?.windows);
  const drawCall = (missed) => callSlip(missed, state.questions.find(({ job }) => job === missed.job));
  for (const [name, list, draw] of [['call', state.calls, drawCall], ['offer', state.offers, offerSlip]]) {
    byId(`${name}s`).hidden = !list.length;
    byId(`${name}-list`).replaceChildren(...list.map(draw));
  }
  byId('jobs').replaceChildren(...state.jobs.map(({ at, title }) => {
    const item = make('li', 'job');
    item.append(make('time', '', when(at)), make('span', '', title));
    return item;
  }));
  if (!state.jobs.length) byId('jobs').append(make('li', '', 'Nothing yet. Every job you add is a window in the house.'));
  showPractice(state.practice, state.jobs);
  if (state.practice.running) watch(state.jobs);
  else askNext(state);
}

byId('say').onsubmit = async (event) => {
  event.preventDefault();
  const box = byId('said');
  const said = box.value.trim();
  if (!said) return;
  const send = event.target.querySelector('button');
  send.disabled = true;
  send.textContent = 'Thinking';
  log(true, said);
  try {
    const result = await call('api/say', { said, asked: waiting });
    box.value = '';
    waiting = null;
    log(false, result.offer ? `${result.reply} Shall Keith practise it?` : result.reply, result.from);
    await refresh();
    if (result.offer) byId('offers').scrollIntoView({ block: 'nearest' });
  } catch {
    failed();
  }
  send.disabled = false;
  send.textContent = 'Send';
};
byId('said').onkeydown = (event) => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    byId('say').requestSubmit();
  }
};

byId('skip').onclick = () => {
  waiting = null;
  return refresh();
};

byId('practise').onclick = async () => {
  byId('practise').disabled = true;
  const result = await call('api/practise', {}).catch(() => null);
  if (!result) failed();
  else if (!result.ok) log(false, result.message);
  await refresh();
};

refresh();
