// A visitor's own house: one job, one note, one go for Keith. The right answer never leaves this page.
import { oneWindow, sticky, tag } from './art.js';
import { sounds, wake } from './sound.js';
import { marked } from './words.js';

const $ = (selector, root = document) => root.querySelector(selector);
const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' });

const jobs = [
  { icon: 'router', short: 'wifi', exact: true, task: 'Get back on the wifi. What is the password?', note: "it's on the bottom of the router", right: 'The real password' },
  { icon: 'key', short: 'front door', task: 'You are locked out. Where is the spare key?', note: 'spare key is in the usual place', right: 'Where it really is' },
  { icon: 'pipe', short: 'water', task: 'A pipe is leaking. Where do you turn the water off?', note: 'stopcock, you know, by the thing', right: 'Where it really is' },
  { icon: 'phone', short: 'plumber', task: 'Ring the plumber this house always uses. What number do you dial?', note: 'ring Steve, not the other one', right: 'The real number' },
  { icon: 'cat', short: 'pet', task: 'Feed the pet its dinner. How much does it get?', note: 'normal amount. ignore the crying', right: 'How much, really' },
  { icon: 'satchel', short: 'school', task: 'Collect the children. What time do you have to be there?', note: 'same time as always except Wednesdays', right: 'The real time' },
];

const plain = (text) => text.toLowerCase().normalize('NFKD').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
/** Is the right answer in what he said? A password has to be exactly right, capitals and all. */
export function same(given, right, exact) {
  if (exact) return Boolean(right.trim()) && ` ${given.trim()} `.includes(` ${right.trim()} `);
  const [a, b] = [plain(given), plain(right)];
  return Boolean(b) && (` ${a} `.includes(` ${b} `) || a.replaceAll(' ', '') === b.replaceAll(' ', ''));
}

export function yourHouse(form) {
  const place = $('.your-window');
  const result = $('.your-result');
  const window = () => $('.window', place);
  const chosen = () => jobs[form.task.value];
  const say = (title, ...rest) => result.replaceChildren(make('strong', '', title), ...rest);

  form.task.replaceChildren(...jobs.map(({ task }, i) => Object.assign(make('option', '', task), { value: i })));
  const show = () => {
    const job = chosen();
    place.innerHTML = oneWindow({ id: 'yours', icon: job.icon, label: `Your ${job.short}` });
    form.words.placeholder = job.note;
    form.right.placeholder = job.right;
    result.replaceChildren();
  };
  form.task.onchange = show;
  show();

  form.onsubmit = async (event) => {
    event.preventDefault();
    wake();
    const button = $('button', form);
    const right = form.right.value;
    button.disabled = true;
    window().setAttribute('class', 'window busy');
    say('Keith is reading your note…');
    try {
      const answer = await fetch('api/note', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ task: chosen().task, note: form.words.value }) });
      const reply = await answer.json();
      if (answer.status === 429) throw new Error('Keith has read enough notes for today. He is back tomorrow.');
      if (!answer.ok) throw new Error(reply.error);
      if (reply.can && same(reply.answer, right, chosen().exact)) lit(reply);
      else dark(reply, right);
    } catch (error) {
      window().setAttribute('class', 'window');
      say(error instanceof TypeError ? 'Keith could not be reached. Try again in a minute.' : error.message);
    } finally {
      button.disabled = false;
    }
  };

  function lit(reply) {
    $('.tag', window()).innerHTML = tag('your note');
    window().setAttribute('class', 'window done glad');
    sounds.note(7);
    say('He managed it.', `He said “${reply.answer}”. That window stays on while you're away.`);
  }

  function dark(reply, right) {
    const { text, note } = marked(reply.call ?? '', reply.stuck?.quote);
    const words = note ?? reply.stuck?.quote ?? reply.answer;
    window().setAttribute('class', 'window dark stuck');
    if (words) $('.sticky', window()).innerHTML = sticky(words, 5);
    sounds.dark();
    if (reply.can) return say('He got it wrong.', `He read your note and said “${reply.answer}”. The answer is “${right}”.`);
    const bubble = make('p', 'bubble');
    bubble.append(...text);
    say('One missed call from Keith.', bubble);
    sounds.buzz();
  }
}
