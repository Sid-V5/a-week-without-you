// Where everything lives on the disk, and the few ways it is read and written.
// WEEK_ROOT moves the whole house into a folder, which is how the tests run.
import { mkdir, readFile, readdir, rename, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';

export function paths(root = process.env.WEEK_ROOT || '/') {
  const at = (...parts) => join(root, ...parts);
  return {
    root,
    notes: at('house/notes'),
    week: at('house/week.json'),
    locks: at('house/locks.json'),
    home: at('house/home.json'),
    copyName: at('house/copy-name'),
    you: at('home/you'),
    told: at('home/you/told.jsonl'),
    settings: at('home/you/settings.json'),
    weeks: at('home/you/weeks'),
    token: at('home/you/sprites-token'),
    marker: at('run/week-home'),
  };
}

export async function readJson(file, fallback) {
  try {
    return JSON.parse(await readFile(file, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT' && fallback !== undefined) return fallback;
    throw error;
  }
}

/** Writes next to the file and then moves it into place, so a crash never leaves half a file. */
export async function writeJson(file, value, mode = 0o644) {
  await mkdir(dirname(file), { recursive: true });
  const part = `${file}.${process.pid}.part`;
  await writeFile(part, JSON.stringify(value, null, 2) + '\n', { mode, flush: true });
  await rename(part, file);
}

/** Every text file in the notes folder, as [{ name, text }], in a steady order. */
export async function readNotes(dir) {
  const names = (await readdir(dir)).filter((name) => !name.startsWith('.')).sort();
  return Promise.all(names.map(async (name) => ({ name, text: await readFile(join(dir, name), 'utf8') })));
}

/** Everything you told the agent, oldest first: [{ id, on, said, asked? }]. A damaged line is left out. */
export async function readTold(file) {
  let text;
  try {
    text = await readFile(file, 'utf8');
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
  return text.split('\n').flatMap((line) => {
    try {
      const item = JSON.parse(line);
      return typeof item?.said === 'string' ? [item] : [];
    } catch {
      return [];
    }
  });
}

/** "The neighbour has it" says nothing by itself, so it goes with what the agent had `asked`. */
export const inFull = ({ said, asked }) => (asked ? `${asked} ${said}` : said);

/** The line each earlier week found for a job in what you'd said: { JOB: line }. The latest one counts. */
export async function linesFound(paths) {
  const ids = await readdir(paths.weeks).catch(() => []);
  const weeks = await Promise.all(ids.map((id) => readJson(join(paths.weeks, id, 'week.json'), null).catch(() => null)));
  return Object.fromEntries(weeks.filter(Boolean).sort((a, b) => String(a.started).localeCompare(String(b.started)))
    .flatMap(({ questions }) => questions ?? []).map(({ job, line }) => [job, line]));
}

/** Spaces squashed and capitals ignored. */
export const flat = (text) => String(text ?? '').replace(/\s+/g, ' ').trim().toLowerCase();

/** Is this quote really in that note? */
export function reallySays(notes, { note, quote } = {}) {
  const wanted = flat(quote);
  return wanted.length > 2 && notes.some(({ name, text }) => flat(name) === flat(note) && flat(text).includes(wanted));
}
