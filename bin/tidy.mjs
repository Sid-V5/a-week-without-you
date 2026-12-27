// Destroys any copy that a stopped week left behind. Runs whenever the home starts.
import { homeKit } from '../lib/live.mjs';
import { tidyUp } from '../lib/practice.mjs';

const { sprites, name: home } = await homeKit();
if (sprites) for (const name of await tidyUp({ sprites, home })) console.log(`Destroyed ${name}, which was left behind.`);
