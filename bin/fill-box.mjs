// Puts the made-up family's notes in the home's Box folder: fill-box.mjs, as you. Only for a demo.
// If there is anything else in the folder, it leaves everything as it is.
import { fileURLToPath } from 'node:url';
import { readNotes } from '../lib/house.mjs';
import { homeKit } from '../lib/live.mjs';
import { AWAY, REPORT } from '../lib/notes.mjs';

const stop = (why) => {
  console.error(why);
  process.exit(1);
};

const { box, boxFolder } = await homeKit();
if (!box) stop('Box is not connected here, or this home has no Box folder yet.');

const notes = await readNotes(fileURLToPath(new URL('../demo/notes', import.meta.url)));
const missing = new Set(notes);
for (const { id, type, name } of await box.list(boxFolder)) {
  if (name === AWAY || name === REPORT) continue; // the agent's own
  const note = notes.find((one) => one.name === name);
  if (type !== 'file' || !note || await box.read(id) !== note.text) stop(`"${name}" in that folder isn't one of the made-up notes, so nothing was put there.`);
  missing.delete(note);
}
for (const { name, text } of missing) await box.write(boxFolder, name, text);
console.log(`The folder has all ${notes.length} notes. ${missing.size} of them are new.`);
