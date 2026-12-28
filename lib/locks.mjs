// A lock is a sealed sentence. The right answer makes the key that opens it, and a wrong one gives
// nothing. Nobody who holds a lock can tell what its answer was, except by trying. That goes for the
// agent too: it has all you ever said, but nothing that says which of it opens which lock.
import { createCipheriv, createDecipheriv, randomBytes, scrypt } from 'node:crypto';
import { promisify } from 'node:util';

const stretch = promisify(scrypt);
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }; // about a tenth of a second a try

const lettersAndDigits = (text) => text.replace(/[^\p{L}\p{N}]/gu, '');

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve',
  'thirteen', 'fourteen', 'fifteen', 'sixteen', 'seventeen', 'eighteen', 'nineteen', 'twenty'];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];
const PARTS = { '½': 0.5, '¼': 0.25, '¾': 0.75 };

/** "1.50 bar" → "1.5", "half a tablet" → "0.5", "two and a half" → "2.5". "1 or 2" is no answer. */
function number(text) {
  const plain = text.toLowerCase()
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/\b(three|3)\s*[- ]?\s*quarters\b/g, '¾')
    .replace(/\b(?:an?\s+|one\s+)?half\b/g, '½')
    .replace(/\b(?:an?\s+|one\s+)?quarter\b/g, '¼')
    .replace(new RegExp(`\\b(${TENS.slice(2).join('|')})(?:[ -](${WORDS.slice(1, 10).join('|')}))?\\b`, 'g'), (_, ten, one) => TENS.indexOf(ten) * 10 + (one ? WORDS.indexOf(one) : 0))
    .replace(new RegExp(`\\b(${WORDS.join('|')})\\b`, 'g'), (word) => WORDS.indexOf(word));
  if (/[\d½¼¾]\s*(?:-|–|\bto\b|\bor\b)\s*[\d½¼¾]/.test(plain)) return '';
  const found = plain.match(/(-?\d+)\s+(\d+)\s*\/\s*(\d+)|(-?\d+)\s*\/\s*(\d+)|(\d+)?\s*(?:and\s*)?([½¼¾])|-?\d*\.?\d+/);
  if (!found) return '';
  const [all, whole, top, bottom, top2, bottom2, before, part] = found;
  const value = part ? Number(before ?? 0) + PARTS[part]
    : bottom ? Number(whole) + top / bottom
    : bottom2 ? top2 / bottom2
    : Number(all);
  return Number.isFinite(value) ? String(Number(value.toFixed(6))) : '';
}

function phone(text) {
  const digits = text.replace(/\(0\)/g, '').replace(/\D/g, '');
  return text.trim().startsWith('+44') || digits.startsWith('0044') ? digits.replace(/^(00)?440?/, '0') : digits;
}

function time(text) {
  const found = text.toLowerCase().trim().match(/^(\d{1,2})(?:[:.h ]?(\d{2}))?\s*(?:([ap])\.?\s*m\.?)?$/);
  if (!found || (!found[2] && !found[3])) return '';
  let hours = Number(found[1]);
  const minutes = Number(found[2] ?? 0);
  if (found[3]) {
    if (hours < 1 || hours > 12) return '';
    hours = (hours % 12) + (found[3] === 'p' ? 12 : 0);
  }
  if (hours > 23 || minutes > 59) return '';
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
}

const TIDY = {
  exact: (text) => text.trim(),
  word: (text) => lettersAndDigits(text.replace(/^\s*(?:the|an?)\s+/i, '')).toLowerCase(),
  code: (text) => lettersAndDigits(text).toUpperCase(),
  number, phone, time,
};

/** One answer, tidied so that two ways of writing the same thing match. Nonsense becomes "". */
export function tidy(kind, value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return Object.hasOwn(TIDY, kind) ? TIDY[kind](String(value).normalize('NFC')) : '';
}

/** Every run of up to `most` words, without the punctuation round it. */
function runs(text, most) {
  const words = text.split(/\s+/).filter(Boolean);
  return words.flatMap((_, i) => words.slice(i, i + most)
    .map((_, n) => words.slice(i, i + n + 1).join(' ').replace(/^[("'“‘]+|[.,;:!?)"'”’]+$/g, '')));
}

/**
 * Is this answer in this text? Each run of up to six words is tidied the way the lock would tidy
 * it, so "1.50 bar" holds 1.5 and "KETTLE." holds kettle. An exact answer must be there as typed.
 */
export function holds(text, kind, answer) {
  const wanted = tidy(kind, answer);
  if (!wanted) return false;
  return kind === 'exact' ? text.includes(wanted) : runs(text, 6).some((run) => tidy(kind, run) === wanted);
}

const LONGEST = { exact: 1, word: 3, code: 1, number: 3, phone: 6, time: 2 }; // in words
const SMALL = new Set(`a an the and or but if so then not no is are was were be been it its it's he she they we you i he's she's
  they're there there's my our your his her their this that which who of in on at to by for from with under behind near next until`.split(/\s+/));

/**
 * Everything in a line that might be the answer to a question of this kind, likeliest first: what has a
 * digit in it, then what is in capitals, then the longer words, then two or three words together, like "Mrs Rao".
 * Only the lock can say which it is.
 */
export function readings(text, kind) {
  const together = (run) => kind === 'word' && run.includes(' ');
  const quoted = kind === 'exact' ? [...text.matchAll(/["“]([^"”]{3,60})["”]/g)].map(([, inside]) => inside) : [];
  const all = [...quoted, ...runs(text, LONGEST[kind] ?? 1)].filter((run) => {
    if (together(run) && [run.split(' ')[0], run.split(' ').at(-1)].some((end) => SMALL.has(end.toLowerCase()))) return false;
    if (kind === 'phone') return tidy(kind, run).length > 6 && /^[+(]?\d[\d ()-]*$/.test(run);
    if (kind === 'code') return /\d/.test(run) || /^[A-Z]{3,}$/.test(run);
    return tidy(kind, run).length > (kind === 'exact' || kind === 'word' ? 2 : 0);
  });
  const long = kind === 'number' || kind === 'time' ? -1 : 1; // "half" says as much as "half a tablet"
  const likely = (run) => (together(run) ? -1000 : 0) + (/\d/.test(run) ? 200 : /^[^a-z]+$/.test(run) ? 100 : 0) + long * run.length;
  const seen = new Set();
  return all.sort((a, b) => likely(b) - likely(a)).filter((run) => !seen.has(tidy(kind, run)) && seen.add(tidy(kind, run)));
}

/** The key made from every answer the job asks for, or null if one of them is missing. */
async function keyFrom(asks, answer, salt) {
  const tidied = asks.map(({ key, kind }) => tidy(kind, answer?.[key]));
  if (!tidied.length || tidied.includes('')) return null;
  return stretch(JSON.stringify(tidied), salt, 32, COST);
}

export async function lock(asks, answer, says) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = await keyFrom(asks, answer, salt);
  if (!key) throw new Error('There is no usable answer to lock this with');
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const sealed = Buffer.concat([cipher.update(says, 'utf8'), cipher.final()]);
  const text = (bytes) => bytes.toString('base64');
  return { salt: text(salt), iv: text(iv), tag: text(cipher.getAuthTag()), sealed: text(sealed) };
}

/** The sealed sentence if the answer is right, or null. */
export async function open(asks, sealedUp, answer) {
  const bytes = (name) => Buffer.from(sealedUp[name], 'base64');
  const key = await keyFrom(asks, answer, bytes('salt'));
  if (!key) return null;
  const decipher = createDecipheriv('aes-256-gcm', key, bytes('iv'), { authTagLength: 16 });
  decipher.setAuthTag(bytes('tag'));
  try {
    return Buffer.concat([decipher.update(bytes('sealed')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}
