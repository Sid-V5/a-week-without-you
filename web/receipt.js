// The till receipt: what the program really did, with the times it really took.
import { moment, seconds } from './words.js';

const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' });
const size = (bytes) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`);

function lines(week) {
  const of = (type) => week.events.filter((event) => event.type === type);
  const [read, saved, copied, offline, woke, gone, over, destroyed] = ['read', 'saved', 'copied', 'offline', 'woke', 'gone', 'over', 'destroyed'].map((type) => of(type)[0]);
  const time = (event) => event && `${seconds(event.took)} s`;
  const wrong = of('try').filter(({ opens }) => !opens).length;
  return [
    read?.files && ['Read your notes in Box', `${read.files} files`],
    saved && ['Saved its own disk', time(saved)],
    copied && ['Copied the whole computer', time(copied), copied.name],
    offline && ['Cut the copy off, still asleep', time(offline)],
    woke && ['Woke the copy', time(woke)],
    gone && [`Ran ${gone.ran}`, `${gone.files} files`, `${size(gone.bytes)} of you, deleted`],
    ...of('check').map(({ what, refused, got }) => [what === 'internet' ? 'Tried the internet' : 'Tried your Box', refused ? 'refused' : 'got in', got]),
    ['Asked the model', `${week.asked} times`, week.model],
    over && ['Locks opened', `${over.lit} of ${over.lit + over.dark}`, wrong ? `${wrong} wrong ${wrong === 1 ? 'try' : 'tries'}` : 'No wrong tries'],
    destroyed && ['Destroyed the copy', time(destroyed)],
  ].filter(Boolean);
}

export function printReceipt(paper, week) {
  const { clock } = moment(new Date(week.started).toISOString());
  const day = new Date(week.started).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  const list = make('dl', '');
  const row = (label, value, said, className = '') => {
    const line = make('div', `row ${className}`);
    const name = make('dt', '', label);
    if (said) name.append(make('span', 'said', said));
    line.append(name, make('dd', '', value));
    list.append(line);
  };
  for (const line of lines(week)) row(...line);
  row('The whole week', `${seconds(new Date(week.ended) - new Date(week.started))} s`, '', 'total');
  paper.replaceChildren(
    make('h2', '', 'What really happened'),
    make('p', 'when', `${day}, ${clock} UTC${week.kind === 'real' ? '' : '. A rehearsal, on a pretend Fly.io'}`),
    list,
  );
}
