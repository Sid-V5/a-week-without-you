// A scripted model, so the whole thing can be rehearsed with no key. It has no answers in it. It
// looks for them in the notes it is sent, and rings when they aren't there.

/** The notes and the job, read back out of the prompt. */
function readPrompt(prompt) {
  const folder = prompt.match(/^(=== [\s\S]*?)\n\n=== end of the notes ===/m)?.[1] ?? '';
  const notes = folder.split(/^=== (?=.+ ===$)/m).filter(Boolean).map((part) => {
    const [head, ...lines] = part.split('\n');
    return { name: head.replace(/ ===$/, ''), lines };
  });
  return { notes, job: prompt.split('\nThe job now: ')[1] ?? '', key: prompt.match(/^Fill in: (\w+)/m)?.[1] };
}

/** The first line matching `pattern`, in a note whose name matches `where`. */
function look(notes, pattern, where = /./) {
  for (const { name, lines } of notes.filter((note) => where.test(note.name))) {
    for (const line of lines) {
      const found = line.match(pattern);
      if (found) return { note: name, quote: line.trim(), found };
    }
  }
  return null;
}

const dateIn = (text) => Date.parse(`${text.match(/\d{1,2} [A-Z][a-z]+ \d{4}/)?.[0]} UTC`);

/** The first thing found, whichever way it was written. */
const either = (notes, ...patterns) => patterns.reduce((found, pattern) => found ?? look(notes, pattern), null);

// For each kind of job: how to find the answer (and the lines that lead to it), the line that is no
// help, and what he says about it. Some answers are only in what you once told the agent.
const JOBS = [
  {
    when: /wifi|router/i,
    find: (notes) => either(notes, /wifi password: *(\S+)/i, /wifi password the same, ([^\s,]+)/i),
    stuck: /(?<=^wifi: ).*/i, call: (quote) => `It's Keith. The wifi note says '${quote}' I can promise you I don't.`,
  },
  {
    when: /which colou?r bin/i,
    find(notes, job) {
      const tonight = dateIn(job);
      const lines = notes.flatMap(({ name, lines: all }) => all.map((quote) => ({ note: name, quote, found: quote.match(/^\w{3} .*\((\w+)\)/) })));
      return lines.find(({ quote, found }) => found && dateIn(quote) > tonight);
    },
    stuck: /\bbins?\b/i, call: () => 'I have three bins and a torch. The leaflet stops before tonight.',
  },
  { when: /pressure do you/i, find: (notes) => look(notes, /needle says (\d+(?:\.\d+)?)/i), stuck: /boiler/i, call: () => "There's a grey lever and a needle. How far is far enough?" },
  {
    when: /what number do you dial/i,
    find: (notes) => either(notes, /engineer's number: *(0[\d ]+\d)/i, /\bdave\b.*boiler.*?(0\d[\d ]{8,}\d)/i),
    stuck: /that's a \w+ job/i, call: (quote) => `It's dropped again. '${quote}', says the note. I know three Daves, and one's a vet.`,
  },
  { when: /how many tablets/i, find: (notes) => look(notes, /^(half|one|two|\d+) (?:a )?tablets?.*morning/i), stuck: /tablet/i, call: () => 'She is looking at me, and I am looking at the tablets. How many?' },
  {
    when: /collection word/i,
    find: (notes) => either(notes, /collection word: *(\w+)/i, /hand mia over .* unless you say (\w+)/i),
    stuck: /you have it/i, call: (quote) => `I'm at the school office. They want the word. '${quote}', says the note. I haven't.`,
  },
  {
    when: /alarm/i,
    find(notes) {
      const clue = look(notes, /the code is the year we moved in/i, /alarm/i);
      const keys = clue && look(notes, /moving day: .*?(\d{4})/i);
      return keys && { ...keys, before: [clue] };
    },
    stuck: /the code is/i, call: () => 'The alarm would like a year. So would I.',
  },
  {
    when: /laptop/i,
    find(notes) {
      const clue = look(notes, /laptop: kids' initials/i);
      const children = notes.flatMap(({ name, lines }) => lines.filter((line) => /^[A-Z]\w+, born /.test(line)).map((quote) => ({ note: name, quote })));
      const cat = look(notes, /born: \w+ (\d{4})/i);
      if (!clue || !cat || !children.length) return null;
      children.sort((a, b) => dateIn(a.quote) - dateIn(b.quote));
      const initials = children.map(({ quote }) => quote[0].toLowerCase()).join('');
      return { ...cat, found: [null, initials + cat.found[1]], before: [clue, ...children] };
    },
    stuck: /laptop/i, call: () => 'The laptop wants initials and a birthday. I have one of each, and they are mine.',
  },
  {
    when: /policy/i,
    find(notes, job) {
      const today = dateIn(job);
      const lines = notes.flatMap(({ name, lines: all }) => all.map((quote) => ({ note: name, quote, found: quote.match(/policy (\S+)\. cover from (.+) to (.+)\./i) })));
      return lines.find(({ found }) => found && dateIn(found[2]) <= today && today <= dateIn(found[3]));
    },
    stuck: /insur|policy/i, call: () => 'The hall is wet and the insurer wants a number. I gave them mine.',
  },
  {
    when: /\bsafe\b/i,
    find: (notes) => either(notes, /^safe code: *(\d+)/i, /passports are back in the safe\D*(\d+)/i),
    stuck: /(?<=^safe: ).*/i, call: (quote) => `Passports. The safe wants '${quote}'. Usual for whom?`,
  },
];

const line = ({ note, quote }) => ({ note, quote });

/** Every job at once, while you're still there. */
function everyJob(prompt) {
  const { notes } = readPrompt(prompt);
  const jobs = prompt.split('\nThe jobs:\n')[1].trim().split('\n').flatMap((text) => {
    const found = JOBS.find(({ when }) => when.test(text))?.find(notes, text);
    return found ? [{
      job: text.match(/^[\w-]+/)[0], from: [...(found.before ?? []), found].map(line),
      form: [{ key: text.match(/Fill in: (\w+)/)[1], value: found.found[1] }],
    }] : [];
  });
  return { jobs };
}

/** The voicemail, asked for on its own: the job he can't do, and the words that let him down. */
function voicemail(prompt) {
  const [, job] = prompt.split("\nThe job you can't do: ");
  const quote = job.match(/^The words that let you down, in the note "[^"]*": "(.*)"$/m)?.[1];
  const rule = quote && JOBS.find(({ when }) => when.test(job));
  const call = rule ? rule.call(quote) : "The notes don't mention this. What do I do?";
  return { drafts: [call], call };
}

function answerTo(prompt) {
  if (/^The week is over/.test(prompt)) return { call: "It's Keith. All done, and I never had to ring you once. I rather like it here." };
  if (prompt.includes("\nThe job you can't do: ")) return voicemail(prompt);
  const { notes, job, key } = readPrompt(prompt);
  const rule = JOBS.find(({ when }) => when.test(job));
  const found = rule?.find(notes, job);
  if (found) return { working: 'It is in the notes.', from: [...(found.before ?? []), found].map(line), stuck: null, can: true, answer: { [key]: found.found[1] } };

  const stuck = rule && look(notes, rule.stuck);
  if (stuck) [stuck.quote] = stuck.found;
  return { working: 'It is not in the notes.', from: [], stuck: stuck && line(stuck), can: false, answer: null };
}

const wordsOf = (text) => new Set(text.toLowerCase().match(/[a-z]{4,}/g));

/** The desk. A question gets the line that shares most of its words; "the X is in the Y" makes a job. */
function deskReply({ message, told, notes }) {
  const lines = [
    ...told.map(({ id, said }) => ({ source: id, quote: said })),
    ...notes.flatMap(({ name, text }) => text.split('\n').filter((l) => l.trim()).map((l) => ({ source: name, quote: l.trim() }))),
  ];
  if (/^(what|where|when|who|how|which)\b|\?$/i.test(message.said)) {
    const asked = wordsOf(message.said);
    const shared = ({ quote }) => [...wordsOf(quote)].filter((word) => asked.has(word)).length;
    const [best] = lines.sort((a, b) => shared(b) - shared(a));
    return best && shared(best) ? { type: 'answer', reply: best.quote, from: [best] } : { type: 'unknown', reply: '', from: [] };
  }
  const [, thing, where] = message.said.match(/\bthe (?:\w+ )?(\w+) is (?:in|under|behind|on) the (?:\w+ )?(\w+)/i) ?? [];
  const offer = thing && {
    title: `Find the ${thing}`, short: thing, at: '2027-01-08T19:00', icon: 'pipe', says: `Keith finds the ${thing}.`,
    task: `You need the ${thing}, and quickly. Where do you look?`, asks: [{ label: 'Where', kind: 'word', answer: where }],
    line: message.said, source: message.id, quote: message.said,
  };
  return { type: 'noted', reply: '', from: [], ...(offer && { offer }) };
}

/** One generateContent reply. */
export function reply({ contents }) {
  const prompt = contents[0].parts[0].text;
  const say = prompt.startsWith('{') ? deskReply(JSON.parse(prompt)) : /\nThe jobs:\n/.test(prompt) ? everyJob(prompt) : answerTo(prompt);
  const text = JSON.stringify(say);
  return { candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text }] } }] };
}
