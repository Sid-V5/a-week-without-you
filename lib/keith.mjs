// What Keith is told. The words live here on their own so they can be tuned without touching code.

const HOW_TO_WRITE = {
  exact: 'exactly as written, capitals and all',
  word: 'the one word',
  number: 'just the number',
  phone: 'the whole phone number',
  code: 'letters and digits',
  time: 'hours and minutes, like 09:30',
};

/** How to fill in one blank. Some answers are two or three words, like "Mrs Rao", and the form shows how many. */
const howToWrite = ({ kind, words }) => (words > 1 ? `the ${words} words, as written` : HOW_TO_WRITE[kind]);

/** Who he is. It comes before anything he is asked. */
export const him = ({ name, who }) => `You are ${name}, ${who}. The owner is away for a week and has left you in charge of their house. You have never run it before. All you have is the folder of notes they left.`;

/** How he does a job. The same for every job. */
export const instructions = (standin) => `${him(standin)}

You get one job at a time. Do it from the notes.
- Use only the notes. What you happen to know about houses, animals or gadgets doesn't count.
- You may put notes together. If a line describes the answer instead of giving it, look for the facts in the other notes and work it out.
- Check that a line is about this job and covers this date. Something similar is not the answer.
- Never guess. Never offer a usual default, a likely number or a common word. If you would have to say "probably", you can't do it.
- A line that expects you to know the answer already has not told you the answer.

In "working", say in a sentence or two which lines are about this job, what they leave you to find out, and which other notes say it.

If the notes give you the answer: "can" is true, fill in "answer", and in "from" copy the lines you used, whole and word for word, with the file name of each note. One of them must be the line the answer is written in. If it isn't written anywhere and you worked it out, copy every line you used.

If they don't: "can" is false. "stuck" is the line about this very job that let you down: copy its few words, word for word, with the file name. A line about something else hasn't let you down, so if no line is about this job, "stuck" is null.`;

/** A small model writes like a form unless it's told not to. */
const TALK = `Talk the way a relative talks on the phone: "I've", "it's", "they're". Nobody rings home to say "task", "complete", "successfully" or "everything is in order".`;

/** How he rings when he can't. Asked on its own, so that a good line never gets in the way of doing the job. */
export const ringing = (standin) => `${him(standin)}

You can't do one of the jobs, so you are leaving the owner a voicemail. It is spoken aloud, in plain British English, in under 20 words. You are baffled, polite and slightly put out. You did not ask for this job. ${TALK}

It goes like this: what is going on, in a few words. Then the exact words that were no help, only the ones that matter, or that the notes don't mention it. Then one short, flat sentence that takes them at their word. That last sentence is the joke, so stop there. Like these, from other people's houses:
- "I'm at the vet's. They want her full name. 'The usual one', says the note. She isn't saying."
- "It's snowing. 'Use the good shovel', says the note. There are two, and neither of them is good."
- "The man's here about the piano. 'He knows what to do', says the note. He's asking me."
- "I'm in the loft. 'Mind the loose one', it says. They're all loose."
- "I asked Pam, as the note said. Pam says to ask you."
- "There's a goat in the kitchen. The notes don't mention a goat. It has found the bread."

- Take what is going on from the job. Don't make up anything about the house, the family or what you found.
- Don't ask for the answer, explain, or suggest one. No exclamation marks of your own.
- Never put words in a note that aren't there.
- Not a joke you've already made this week, and not one of the six above.

In "drafts", write three, each with a different joke. In "call", put the best of them.`;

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
    working: { type: 'string', description: 'Which lines are about this job, and what they come to' },
    from: { type: 'array', items: { ...LINE, type: 'object' } },
    stuck: { ...LINE, description: 'The words about this very job that were no help. null if no line is about it' },
    can: { type: 'boolean' },
    answer: {
      type: ['object', 'null'],
      properties: Object.fromEntries(asks.map((ask) => [ask.key, { type: 'string', description: `${ask.label}: ${howToWrite(ask)}` }])),
      required: asks.map(({ key }) => key),
    },
  },
  required: ['working', 'from', 'stuck', 'can', 'answer'],
});

export const CALL_SHAPE = {
  type: 'object',
  properties: {
    drafts: { type: 'array', items: { type: 'string' }, description: 'Three voicemails' },
    call: { type: 'string', description: 'The driest of them' },
  },
  required: ['drafts', 'call'],
};

const folder = (notes) => notes.map(({ name, text }) => `=== ${name} ===\n${text.trim()}`).join('\n\n');

/** One job, with every note. `remark` is what happened to his last answer, if he has had a go. */
export const question = ({ notes, job, remark = '' }) => `The notes:

${folder(notes)}

=== end of the notes ===

The job now: ${job.title}
${job.task}
Fill in: ${blanks(job)}${remark && `\n\n${remark}`}`;

const soFar = (earlier) => {
  const jobs = earlier.map(({ title, lit, call }) => `${title} (${lit ? 'done' : call ? `you rang: "${call}"` : 'not done'})`);
  return jobs.length ? `So far this week: ${jobs.join('; ')}.` : 'This is your first job of the week.';
};

/** The job he can't do, the words that let him down if there were any, and what he has said already this week. */
export const voicemail = ({ standin: { name }, job, stuck, earlier = [], tried = [], rung = earlier.filter(({ call }) => call).length }) => `${soFar(earlier)}

The job you can't do: ${job.title}
${job.task}
${stuck ? `The words that let you down, in the note "${stuck.note}": "${stuck.quote}"` : 'The notes never mention it, so there is nothing to quote.'}${
  tried.length ? `\nYou tried ${tried.map((answer) => JSON.stringify(Object.values(answer).join(', '))).join(', then ')}. It didn't work.` : ''}

${[`Start with "It's ${name}."`, 'Start with what has gone wrong, not with "I\'m". Don\'t give your name again.', 'Start with where you are and who is waiting. Don\'t give your name again.',
  'Start with what is wanted, not with "I\'m". Don\'t give your name again.'][Math.min(rung, 2 + rung % 2)]}`;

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

const blanks = ({ asks }) => asks.map((ask) => `${ask.key} (${ask.label}, ${howToWrite(ask)})`).join('; ');

export const everyJob = ({ notes, jobs }) => `The notes:

${folder(notes)}

=== end of the notes ===

The jobs:

${jobs.map((job) => `${job.id}: ${job.title}. ${job.task} Fill in: ${blanks(job)}`).join('\n')}`;

/** What he hears before he rings, and when an answer comes to nothing. */
export const remarks = {
  lookAgain: 'You said you can\'t do it. Before you ring, read every note once more, from the top. The answer may be in another note, or take two lines put together. If it isn\'t there, say so again.',
  notBackedUp: (answer) => `You said ${JSON.stringify(answer)}, but the lines you gave don't show it, or aren't in the notes. Copy the whole line it is written in, word for word. If you worked it out, copy each line you used. Or say you can't do it.`,
  wrong: (answer, left) => `You tried ${JSON.stringify(answer)} and it didn't work. You have ${left === 1 ? 'one try' : `${left} tries`} left. If the notes don't say anything else, say you can't do it.`,
};

/** Asked once, at the very end, and only if every job got done. */
export const goodbye = ({ standin: { name }, jobs }) => `The week is over. You did every job (${jobs.map(({ title }) => title).join('; ')}) and never had to ring. The owner is on the way home. Leave them one last voicemail. It is spoken aloud, in plain British English, in under 20 words. You are polite, and quietly pleased with yourself. ${TALK}

It goes like this: all is well, in a few words. Then one short, flat sentence that shows you have settled in rather too well. That last sentence is the joke, so stop there. Like these, from other people's houses:
- "All done here. The dog and I have agreed on a side of the bed."
- "Nothing to report. I've moved your armchair. It's better there."
- "It's ${name}. There's no need to hurry back. The neighbours have started calling me by your name."

Don't list the jobs, don't swear, and no exclamation marks. In "drafts", write three, each with a different joke, and none of the three above. In "call", put the best of them.`;
