// The till receipt: what the program really did, with the times it really took. The second week goes on
// the end of it.
import { inWords, moment, nth, seconds } from './words.js';

const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' });
const size = (bytes) => (bytes >= 1e6 ? `${(bytes / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1e3))} KB`);
const time = (event) => event && `${seconds(event.took)} s`;
const doors = { you: 'Looked for you', internet: 'Tried the internet', box: 'Tried your Box', memory: 'Tried Pinecone' };

const all = (week, type) => week.events.filter((event) => event.type === type);
const one = (week, type) => all(week, type)[0];
const place = (n, how) => (n ? `${nth(n)} by ${how}` : `not found by ${how}`);

function search({ job, hits, line, pinecone, failed }, jobs) {
  const { short } = jobs.find(({ id }) => id === job);
  const right = hits.find(({ opens }) => opens);
  const tries = hits.reduce((sum, { tried }) => sum + tried.length, 0);
  const how = pinecone ? right && `${place(right.words, 'words')}, ${place(right.meaning, 'meaning')}` : 'by their words only, without Pinecone';
  return [`Searched for the ${short}`, failed ? "didn't work" : line ? `opened, ${nth(tries)} try` : 'nothing opened it', failed ? '' : how];
}

/** How the jobs went without you, with anything out of the ordinary. */
const without = ({ lit, dark, unanswered }, ...more) => ['Did the jobs without you', `${lit} of ${lit + dark}`, [...more, unanswered && `${unanswered} with no answer from Keith`].filter(Boolean).join(', ')];

function firstWeek(week, jobs) {
  const [read, saved, copied, offline, woke, together, gone, over, destroyed] = ['read', 'saved', 'copied', 'offline', 'woke', 'together', 'gone', 'over', 'destroyed'].map((type) => one(week, type));
  const wrong = all(week, 'try').filter(({ opens }) => !opens).length;
  return [
    read?.files && ['Read your notes in Box', `${read.files} files`],
    saved && ['Saved its own disk', time(saved)],
    copied && ['Copied the whole computer', time(copied), copied.name],
    offline && ['Cut the copy off, still asleep', time(offline)],
    woke && ['Woke the copy', time(woke)],
    together && ['Did the jobs with you there', together.skipped ? "didn't work" : `${together.lit.length} of ${together.lit.length + together.dark.length}`],
    gone && [`Ran ${gone.ran}`, `${gone.files} files`, `${size(gone.bytes)} of you, deleted`],
    ...all(week, 'check').map(({ what, refused, got }) => [doors[what], refused ? (what === 'you' ? 'gone' : 'refused') : refused === null ? 'no answer' : 'got in', got === 'no answer' ? '' : got]),
    over && without(over, wrong ? `${wrong} wrong ${wrong === 1 ? 'try' : 'tries'}` : 'No wrong tries'),
    ...all(week, 'found').map((found) => search(found, jobs)),
    ['Asked the model', `${week.asked} times`, week.model],
    destroyed && ['Destroyed the copy', time(destroyed)],
  ].filter(Boolean);
}

function weekAfter(week) {
  const [written, copied, gone, over, destroyed] = ['written', 'copied', 'gone', 'over', 'destroyed'].map((type) => one(week, type));
  const missingNote = week.unselectedCount
    ? `${inWords(week.unselectedCount)} still left out of notes`
    : week.told?.length && `${inWords(week.told.length)} ${week.told.length === 1 ? 'is' : 'are'} yours to tell him`;
  return [
    written && ['Saved in your Box folder', written.file ? `${written.lines.length} ${written.lines.length === 1 ? 'line' : 'lines'}` : "didn't work", written.file ?? "Only the copy's notes had them"],
    copied && ['Copied the whole computer', time(copied), copied.name],
    gone && [`Ran ${gone.ran}`, 'gone again'],
    over && without(over, missingNote),
    week.asked && ['Asked the model', `${week.asked} times`, week.model],
    destroyed && ['Destroyed the copy', time(destroyed)],
  ].filter(Boolean);
}

const day = (week) => new Date(week.started).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const clock = (week) => moment(new Date(week.started).toISOString()).clock;

export function printReceipt(paper, first, second, { backLink = false } = {}) {
  const list = (rows, week) => {
    const lines = make('dl', '');
    for (const [label, value, said, className = ''] of [...rows, ['The whole week', `${seconds(new Date(week.ended) - new Date(week.started))} s`, '', 'total']]) {
      const line = make('div', `row ${className}`);
      const name = make('dt', '', label);
      if (said) name.append(make('span', 'said', said));
      line.append(name, make('dd', '', value));
      lines.append(line);
    }
    return lines;
  };
  const rehearsal = first.kind === 'real' ? '' : '. A rehearsal, on a pretend Fly.io';
  paper.replaceChildren(
    make('h2', '', 'What really happened'),
    make('p', 'when', `${day(first)}, ${clock(first)} UTC${rehearsal}`),
    list(firstWeek(first, first.jobs), first),
  );
  if (second) paper.append(make('h3', '', 'And the week after'), make('p', 'when', `${day(second)}, ${clock(second)} UTC`), list(weekAfter(second), second));
  if (backLink) {
    const link = make('a', 'quiet-dark back-link', '↑ Back to all 16 runs');
    link.href = '#sixteen';
    paper.append(make('p', 'back-row', ''), link);
  }
}
