// A lock is a sealed sentence. The right answer makes the key that opens it, and a wrong one gives
// nothing. Nobody who holds a lock can tell what its answer was, except by trying.
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from 'node:crypto';

const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }; // about a tenth of a second a try

const lettersAndDigits = (text) => text.replace(/[^\p{L}\p{N}]/gu, '');

const WORDS = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];
const PARTS = { '½': 0.5, '¼': 0.25, '¾': 0.75 };

/** "1.50 bar" → "1.5", "half a tablet" → "0.5", "two and a half" → "2.5". "1 or 2" is no answer. */
function number(text) {
  const plain = text.toLowerCase()
    .replace(/(\d),(?=\d{3}\b)/g, '$1')
    .replace(/\b(three|3)\s*[- ]?\s*quarters\b/g, '¾')
    .replace(/\b(?:an?\s+|one\s+)?half\b/g, '½')
    .replace(/\b(?:an?\s+|one\s+)?quarter\b/g, '¼')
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
  word: (text) => lettersAndDigits(text).toLowerCase(),
  code: (text) => lettersAndDigits(text).toUpperCase(),
  number, phone, time,
};

/** One answer, tidied so that two ways of writing the same thing match. Nonsense becomes "". */
export function tidy(kind, value) {
  if (typeof value !== 'string' && typeof value !== 'number') return '';
  return Object.hasOwn(TIDY, kind) ? TIDY[kind](String(value).normalize('NFC')) : '';
}

/**
 * Is this answer in this text? Each run of up to six words is tidied the way the lock would tidy
 * it, so "1.50 bar" holds 1.5 and "KETTLE." holds kettle. An exact answer must be there as typed.
 */
export function holds(text, kind, answer) {
  const wanted = tidy(kind, answer);
  if (!wanted) return false;
  if (kind === 'exact') return text.includes(wanted);
  const words = text.split(/\s+/).filter(Boolean);
  return words.some((_, i) => [1, 2, 3, 4, 5, 6].some((n) => {
    const run = words.slice(i, i + n).join(' ').replace(/^[("'“‘]+|[.,;:!?)"'”’]+$/g, '');
    return tidy(kind, run) === wanted;
  }));
}

/** The key made from every answer the job asks for, or null if one of them is missing. */
function keyFrom(asks, answer, salt) {
  const tidied = asks.map(({ key, kind }) => tidy(kind, answer?.[key]));
  if (!tidied.length || tidied.includes('')) return null;
  return scryptSync(JSON.stringify(tidied), salt, 32, COST);
}

export function lock(asks, answer, says) {
  const salt = randomBytes(16);
  const iv = randomBytes(12);
  const key = keyFrom(asks, answer, salt);
  if (!key) throw new Error('There is no usable answer to lock this with');
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const sealed = Buffer.concat([cipher.update(says, 'utf8'), cipher.final()]);
  const text = (bytes) => bytes.toString('base64');
  return { salt: text(salt), iv: text(iv), tag: text(cipher.getAuthTag()), sealed: text(sealed) };
}

/** The sealed sentence if the answer is right, or null. */
export function open(asks, sealedUp, answer) {
  const bytes = (name) => Buffer.from(sealedUp[name], 'base64');
  const key = keyFrom(asks, answer, bytes('salt'));
  if (!key) return null;
  const decipher = createDecipheriv('aes-256-gcm', key, bytes('iv'), { authTagLength: 16 });
  decipher.setAuthTag(bytes('tag'));
  try {
    return Buffer.concat([decipher.update(bytes('sealed')), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** One lock for every job of the week, with fresh salts each time. */
export function lockUp({ jobs }, answers) {
  return Object.fromEntries(jobs.map(({ id, asks }) => {
    const known = answers[id];
    if (!known) throw new Error(`Nobody has said what the answer to "${id}" is`);
    return [id, lock(asks, known.answer, known.says)];
  }));
}
