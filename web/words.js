// Small helpers that turn a recorded week into plain words.
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const numbers = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

export const inWords = (n) => numbers[n] ?? String(n);
export const startsBig = (words) => words[0].toUpperCase() + words.slice(1);
export const startsSmall = (words) => words[0].toLowerCase() + words.slice(1);
/** "a, b and c" */
export const listed = (things) => [things.slice(0, -1).join(', '), things.at(-1)].filter(Boolean).join(' and ');

/** "2027-01-04T18:10" is the house's own clock, so it is read as written and never shifted. */
export function moment(at) {
  const [date, time = ''] = at.split('T');
  const [year, month, day] = date.split('-').map(Number);
  const hour = Number(time.slice(0, 2));
  const weekday = days[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  const part = hour < 5 ? 'in the middle of the night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  return { weekday, clock: time.slice(0, 5), date: `${day} ${months[month - 1]}`, year, part: hour < 5 ? `${weekday}, ${part}` : `${weekday} ${part}` };
}

/** "Thursday at 15:15" */
export const dayAndTime = (at) => `${moment(at).weekday} at ${moment(at).clock}`;
/** When you have to be back if nobody can do these jobs: at the first of them. */
export const backBy = (jobs) => jobs.map(({ at }) => at).sort()[0];

/** The words of the note that Keith repeats in his message, as they are written in the note. Not across a full stop or into his quotation marks: "No wifi. 'You know this one', it says." */
export function sharedWords(call, quote) {
  const split = (text) => [...String(text).matchAll(/[\p{L}\p{N}]+(?:['’][\p{L}\p{N}]+)*/gu)].map((m) => ({ word: m[0].toLowerCase().replace('’', "'"), from: m.index, to: m.index + m[0].length }));
  const said = split(call);
  const written = split(quote);
  const goesOn = (n) => said[n] && !/[.!?]|\s['‘"“]/.test(call.slice(said[n - 1].to, said[n].from));
  let best = { length: 0 };
  for (let i = 0; i < said.length; i++) {
    for (let j = 0; j < written.length; j++) {
      let length = 0;
      while (said[i + length]?.word === written[j + length]?.word && written[j + length] && (!length || goesOn(i + length))) length++;
      if (length > best.length) best = { length, i, j };
    }
  }
  if (best.length < 2) return null;
  const end = written[best.j + best.length - 1].to;
  return {
    note: quote.slice(written[best.j].from, end + (/^[!?.]/.test(quote.slice(end)) ? 1 : 0)),
    call: [said[best.i].from, said[best.i + best.length - 1].to],
  };
}

/** Keith's message with the words he read off your note marked, ready to put on the page. */
export function marked(call, quote) {
  const shared = quote ? sharedWords(call, quote) : null;
  if (!shared) return { text: [call] };
  const [from, to] = shared.call;
  const mark = Object.assign(document.createElement('mark'), { textContent: call.slice(from, to) });
  return { text: [call.slice(0, from), mark, call.slice(to)], note: shared.note };
}

const escaped = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Where the answer is in a line, or at least four letters of it in a row: "spring 2019" for "mj2019". Gives [from, to]. */
function answerIn(line, answer) {
  const whole = new RegExp(`(?<![\\p{L}\\p{N}])${answer === '0.5' ? '(?:half|½|0\\.5)' : escaped(answer)}(?![\\p{L}\\p{N}])`, 'iu').exec(line);
  if (whole) return [whole.index, whole.index + whole[0].length];
  for (let length = answer.length - 1; length > 3; length--) {
    for (let i = 0; i + length <= answer.length; i++) {
      const at = line.toLowerCase().indexOf(answer.slice(i, i + length).toLowerCase());
      if (at >= 0) return [at, at + length];
    }
  }
  return null;
}

/** The part of a line worth showing: all of it if it's short enough, or else the sentence with the answer in it. */
export function gist(quote, answer, most = 75) {
  let text = quote.trim();
  if (text.length > most) {
    const sentences = text.split(/(?<=[.!?])\s+/);
    text = sentences.find((sentence) => answerIn(sentence, answer)) ?? sentences[0];
  }
  return { text, mark: answerIn(text, answer) };
}

export const seconds = (ms) => (ms / 1000).toFixed(1);
/** 1st, 2nd, 3rd, 11th */
export const nth = (n) => n + (Math.floor(n / 10) % 10 === 1 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
