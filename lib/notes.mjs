// Your Box folder, and this Sprite's own copy of it. The agent reads every note there and writes two
// files of its own. It never changes a note of yours.
import { mkdir, readdir, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

/** The lines you told it to write down. */
export const AWAY = "If I'm away.txt";
/** What you'll tell the stand-in yourself. It is only ever written in a copy, never at home or in Box. */
export const TOLD = 'Told in person.txt';
/** How the last practice went. */
export const REPORT = 'How the practice went.txt';

const NOTE = /^[^./\\][^/\\]{0,100}\.(txt|md)$/i;
const MOST = 60;

/**
 * Brings the folder down as plain text files, all but the names in `except`. Nothing here is removed
 * unless the rest arrived. Gives how many notes there are, and which were too long or too many.
 */
export async function bringNotes({ paths, box, boxFolder }, { except = [] } = {}) {
  const found = (await box.list(boxFolder)).filter(({ type, name }) => type === 'file' && NOTE.test(name) && name !== REPORT);
  const files = [];
  const skipped = found.slice(MOST).map(({ name }) => name);
  for (const { id, name } of found.slice(0, MOST).filter((file) => !except.includes(file.name))) {
    try {
      files.push({ name, text: await box.read(id) });
    } catch (error) {
      if (error.status !== 'too big') throw error;
      skipped.push(name);
    }
  }
  if (!files.length) return { files: 0, skipped }; // more likely the wrong folder than an empty house
  await mkdir(paths.notes, { recursive: true });
  for (const { name, text } of files) await writeFile(join(paths.notes, name), text, { flush: true });
  for (const name of await readdir(paths.notes)) {
    if (NOTE.test(name) && !files.some((file) => file.name === name)) await rm(join(paths.notes, name), { force: true });
  }
  return { files: files.length, skipped };
}

/** How every practice begins: the folder is read again. Without Box, it uses the notes it read last. */
export async function readAgain(kit, tell, options) {
  if (!kit.box) return;
  const read = await bringNotes(kit, options).catch(() => null);
  tell(read ? { type: 'read', files: read.files, ...(read.skipped.length && { skipped: read.skipped }) } : { type: 'read', files: null });
}

/** Adds one line to "If I'm away.txt" in Box, keeping everything that is there, even what was added a moment ago. */
export async function writeDown({ paths, box, boxFolder }, line) {
  const text = await box.write(boxFolder, AWAY, (old) => (old.split('\n').some((l) => l.trim() === line)
    ? null
    : `${old}${old && !old.endsWith('\n') ? '\n' : ''}${line}\n`));
  if (text === null) return;
  await mkdir(paths.notes, { recursive: true });
  await writeFile(join(paths.notes, AWAY), text);
}
