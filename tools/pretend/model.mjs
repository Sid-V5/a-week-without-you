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

// For each kind of job: how to find the answer (and the lines that lead to it), the line that is no
// help, and what to ask for.
const JOBS = [
  {
    when: /wifi|router/i,
    find: (notes) => look(notes, /wifi password: *(\S+)/i),
    stuck: /(?<=^wifi: ).*/i, need: "I don't. What is the wifi password?",
  },
  {
    when: /which colou?r bin/i,
    find(notes, job) {
      const tonight = dateIn(job);
      const lines = notes.flatMap(({ name, lines: all }) => all.map((quote) => ({ note: name, quote, found: quote.match(/^\w{3} .*\((\w+)\)/) })));
      return lines.find(({ quote, found }) => found && dateIn(quote) > tonight);
    },
    stuck: /\bbins?\b/i, need: 'Which bin is it?',
  },
  { when: /pressure do you/i, find: (notes) => look(notes, /needle says (\d+(?:\.\d+)?)/i), stuck: /boiler/i, need: 'What should the needle say?' },
  {
    when: /what number do you dial/i,
    find: (notes) => look(notes, /\bDave\b.*?(0\d[\d ]{8,}\d)/),
    stuck: /just ring \w+|a \w+ job/i, need: 'Which Dave? What is his number?',
  },
  { when: /how many tablets/i, find: (notes) => look(notes, /^(half|one|two|\d+) (?:a )?tablets?.*morning/i), stuck: /tablet/i, need: 'How many does she have?' },
  { when: /collection word/i, find: (notes) => look(notes, /collection word: *(\w+)/i), stuck: /you have it/i, need: "I don't have it. What is the word?" },
  {
    when: /alarm/i,
    find(notes) {
      const clue = look(notes, /the code is the year we moved in/i, /alarm/i);
      const keys = clue && look(notes, /keys: .*?(\d{4})/i);
      return keys && { ...keys, before: [clue] };
    },
    stuck: /the code is/i, need: 'Which year was that?',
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
    stuck: /laptop/i, need: 'What is the password?',
  },
  {
    when: /policy/i,
    find(notes, job) {
      const today = dateIn(job);
      const lines = notes.flatMap(({ name, lines: all }) => all.map((quote) => ({ note: name, quote, found: quote.match(/policy (\S+)\. cover from (.+) to (.+)\./i) })));
      return lines.find(({ found }) => found && dateIn(found[2]) <= today && today <= dateIn(found[3]));
    },
    stuck: /insur|policy/i, need: 'What is the policy number?',
  },
  { when: /safe/i, find: (notes) => look(notes, /^safe: *(\d+)/i), stuck: /(?<=^safe: ).*/i, need: 'Usual for whom? Which numbers?' },
];

const line = ({ note, quote }) => ({ note, quote });

function answerTo(prompt) {
  if (/^The week is over/.test(prompt)) return { call: "It's Keith. All done, and I never had to ring you once. I rather like it here." };
  const { notes, job, key } = readPrompt(prompt);
  const rule = JOBS.find(({ when }) => when.test(job));
  const found = /"can" is now false/.test(job) ? null : rule?.find(notes, job);
  if (found) return { from: [...(found.before ?? []), found].map(line), stuck: null, can: true, answer: { [key]: found.found[1] }, call: null };

  const stuck = rule && look(notes, rule.stuck);
  if (stuck) [stuck.quote] = stuck.found;
  const calls = prompt.match(/you rang: /g)?.length ?? 0;
  const hello = ["It's Keith.", 'Keith again.', "Me again, I'm afraid."][calls] ?? 'Sorry. Still me.';
  const says = stuck ? `The note says '${stuck.quote}'.` : "The notes don't mention this.";
  return { from: [], stuck: stuck && line(stuck), can: false, answer: null, call: `${hello} ${says} ${rule?.need ?? 'What do I do?'}` };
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
  const text = JSON.stringify(prompt.startsWith('{') ? deskReply(JSON.parse(prompt)) : answerTo(prompt));
  return { candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ text }] } }] };
}
