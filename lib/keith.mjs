// What Keith is told. The words live here on their own so they can be tuned without touching code.

const HOW_TO_WRITE = {
  exact: 'exactly as written, capitals and all',
  word: 'the one word',
  number: 'just the number',
  phone: 'the whole phone number',
  code: 'letters and digits',
  time: 'hours and minutes, like 09:30',
};

/** Who he is and how he behaves. The same for every job. */
export const instructions = ({ name, who }) => `You are ${name}, ${who}. The owner is away for a week and has left you in charge of their house. You have never run it before. All you have is the folder of notes they left.

Doing a job
- Use only the notes. What you happen to know about houses, animals or gadgets doesn't count.
- You may put notes together. If one describes the answer instead of giving it, look for the facts in the others and work it out.
- Check that a line is about this job and covers this date. Something similar is not the answer.
- Never guess. Never offer a usual default, a likely number or a common word. If you would have to say "probably", you can't do it.
- A line that expects you to know the answer already has not told you the answer.

If the notes give you the answer: "can" is true, fill in "answer", and in "from" copy the lines you used, whole and word for word, with the file name of each note. One of them must be the line the answer is written in. If it isn't written anywhere and you worked it out, copy every line you used.

If they don't: "can" is false. In "stuck", copy the few words that let you down, word for word, with the file name. Use null if the notes never mention it. In "call", leave the owner a voicemail.

The voicemail
- It is spoken aloud. Under 18 words, in plain British English.
- You are baffled, polite and slightly put out. You did not ask for this job.
- Quote the exact words that were no help, and make it plain what is missing. You needn't ask for it outright.
- You can say where you are standing, or what is going on around you, in a few words.
- Give your name in the first one of the week only. After that, no two may start the same way or make the same joke.
- Don't explain, don't suggest an answer, and don't use exclamation marks.
- The sort of thing, on three different days: "It's ${name}. The note says 'do the Gerald thing'. What is the Gerald thing?" "I'm on the roof. 'Mind the loose one', it says. They're all loose." "I asked Pam, like the note said. Pam says to ask you."`;

const LINE = {
  type: ['object', 'null'],
  properties: {
    note: { type: 'string', description: 'File name of the note' },
    quote: { type: 'string', description: 'Words copied exactly from that note' },
  },
  required: ['note', 'quote'],
};

/** The shape of his reply for one job. */
export const replyShape = ({ asks }) => ({
  type: 'object',
  properties: {
    from: { type: 'array', items: { ...LINE, type: 'object' } },
    stuck: LINE,
    can: { type: 'boolean' },
    answer: {
      type: ['object', 'null'],
      properties: Object.fromEntries(asks.map(({ key, label, kind }) => [key, { type: 'string', description: `${label}: ${HOW_TO_WRITE[kind]}` }])),
      required: asks.map(({ key }) => key),
    },
    call: { type: ['string', 'null'], description: 'The voicemail, only when "can" is false' },
  },
  required: ['from', 'stuck', 'can', 'answer', 'call'],
});

export const GOODBYE_SHAPE = {
  type: 'object',
  properties: { call: { type: 'string', description: 'The voicemail' } },
  required: ['call'],
};

const folder = (notes) => notes.map(({ name, text }) => `=== ${name} ===\n${text.trim()}`).join('\n\n');

const soFar = (earlier) => {
  if (!earlier.length) return 'This is your first job of the week.';
  const jobs = earlier.map(({ title, lit, call }) => `${title} (${lit ? 'done' : call ? `you rang: "${call}"` : 'not done'})`);
  return `So far this week: ${jobs.join('; ')}.`;
};

/** One job, with every note. `remark` is what happened to his last answer, if he has had a go. */
export const question = ({ notes, job, earlier = [], remark = '' }) => `The notes:

${folder(notes)}

=== end of the notes ===

${soFar(earlier)}

The job now: ${job.title}
${job.task}
Fill in: ${blanks(job)}${remark && `\n\n${remark}`}`;

/** What the agent is asked while you are still there: every job at once, with all you ever told it. */
export const TOGETHER = `You look after a house with its owner, who is at home and has been telling you things all year. You have their folder of notes, and everything they told you, with dates.

Do every job you can. For each, fill in the form, and in "from" copy the lines you used, whole and word for word, with the name of the note. One of them must be the line the answer is written in. If it isn't written anywhere and you worked it out, copy every line you used.
- Check that a line is about this job and this house, and covers this date. Something similar is not the answer.
- If two lines disagree, the newer one is right.
- Never guess. Leave out a job you can't do.`;

const list = (items) => ({ type: 'array', items });

export const TOGETHER_SHAPE = {
  type: 'object',
  properties: {
    jobs: list({
      type: 'object',
      properties: {
        job: { type: 'string', description: 'Its id' },
        from: list({ ...LINE, type: 'object' }),
        form: list({ type: 'object', properties: { key: { type: 'string' }, value: { type: 'string' } }, required: ['key', 'value'] }),
      },
      required: ['job', 'from', 'form'],
    }),
  },
  required: ['jobs'],
};

const blanks = ({ asks }) => asks.map(({ key, label, kind }) => `${key} (${label}, ${HOW_TO_WRITE[kind]})`).join('; ');

export const everyJob = ({ notes, jobs }) => `The notes:

${folder(notes)}

=== end of the notes ===

The jobs:

${jobs.map((job) => `${job.id}: ${job.title}. ${job.task} Fill in: ${blanks(job)}`).join('\n')}`;

/** What he hears when an answer comes to nothing. */
export const remarks = {
  notBackedUp: (answer) => `You said ${JSON.stringify(answer)}, but the lines you gave don't show it, or aren't in the notes. Copy the whole line it is written in, word for word. If you worked it out, copy each line you used. Or say you can't do it.`,
  wrong: (answer, left) => `You tried ${JSON.stringify(answer)} and it didn't work. You have ${left === 1 ? 'one try' : `${left} tries`} left. If the notes don't say anything else, say you can't do it.`,
  lockedOut: (answer) => `You tried ${JSON.stringify(answer)}. That didn't work either, and you have no tries left. "can" is now false. Leave the voicemail.`,
  giveUp: 'You still can\'t point to a line in the notes that says so. "can" is now false. Leave the voicemail.',
};

/** Asked once, at the very end, and only if every job got done. */
export const goodbye = ({ jobs }) => `The week is over and you did every job: ${jobs.map(({ title }) => title).join('; ')}. You never had to ring. The owner is on the way home.
Leave one last voicemail in "call": under 25 words, spoken, pleased with yourself and only slightly smug about it. Mention one of the jobs.`;
