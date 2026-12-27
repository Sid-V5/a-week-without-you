// Small helpers that turn a recorded week into plain words.
const days = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const months = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const numbers = ['none', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

export const inWords = (n) => numbers[n] ?? String(n);

/** "2027-01-04T18:10" is the house's own clock, so it is read as written and never shifted. */
export function moment(at) {
  const [date, time = ''] = at.split('T');
  const [year, month, day] = date.split('-').map(Number);
  const hour = Number(time.slice(0, 2));
  const weekday = days[new Date(Date.UTC(year, month - 1, day)).getUTCDay()];
  const part = hour < 5 ? 'in the middle of the night' : hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  return { weekday, clock: time.slice(0, 5), date: `${day} ${months[month - 1]}`, year, part: hour < 5 ? `${weekday}, ${part}` : `${weekday} ${part}` };
}

/** The words of the note that Keith repeats in his message, as they are written in the note. */
function sharedWords(call, quote) {
  const split = (text) => [...String(text).matchAll(/[\p{L}\p{N}'’]+/gu)].map((m) => ({ word: m[0].toLowerCase().replace('’', "'"), from: m.index, to: m.index + m[0].length }));
  const said = split(call);
  const written = split(quote);
  let best = { length: 0 };
  for (let i = 0; i < said.length; i++) {
    for (let j = 0; j < written.length; j++) {
      let length = 0;
      while (said[i + length] && said[i + length].word === written[j + length]?.word) length++;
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

export const seconds = (ms) => (ms / 1000).toFixed(1);
