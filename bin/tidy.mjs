// Runs whenever the home starts. Destroys any copy that a stopped week left behind, and sends Pinecone
// whatever you've said that it hasn't got, so that it's all there by the time anybody looks.
import { readTold } from '../lib/house.mjs';
import { homeKit } from '../lib/live.mjs';
import { tidyUp } from '../lib/practice.mjs';

const { paths, sprites, memory, name: home } = await homeKit();
if (sprites) for (const name of await tidyUp({ sprites, home })) console.log(`Destroyed ${name}, which was left behind.`);
await memory?.keep(await readTold(paths.told)).catch(({ message }) => console.error(message));
