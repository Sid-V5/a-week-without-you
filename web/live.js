// Where a week's events come from: one that was recorded, or one that is going on now. Either way
// next() hands them out one at a time, and found(job) waits for what the search came up with for a dark
// window. That is asked for by itself because the search and Keith's week go on at the same time.

const foundFor = (events, job) => events.find((event) => event.type === 'found' && event.job === job);

/** A finished week. */
export function replay(week, events = week.events) {
  const left = events.filter(({ type }) => type !== 'found');
  return { next: async () => left.shift(), found: async (job) => foundFor(week.events, job), week: () => week };
}

/** A new week, watched as it happens. */
export function watch(id) {
  const heard = [];
  const left = [];
  const waiting = [];
  let searches = [];
  let record;
  let over = false;
  const line = new EventSource(`api/live/${id}`);
  const settle = () => { searches = searches.filter((settled) => !settled()); };
  const end = () => { over = true; line.close(); while (waiting.length) waiting.shift()(); settle(); };
  line.onmessage = ({ data }) => {
    const event = JSON.parse(data);
    if (event.type === 'record') { // always the last one, even if the week failed
      record = event;
      end();
      return;
    }
    if (event.audio) event.file = `api/live/${id}/${event.audio}`;
    heard.push(event);
    if (event.type === 'found') settle();
    else if (waiting.length) waiting.shift()(event);
    else left.push(event);
  };
  line.onerror = () => { if (line.readyState === EventSource.CLOSED) end(); };
  return {
    next: () => (left.length ? Promise.resolve(left.shift()) : over ? Promise.resolve() : new Promise((ready) => waiting.push(ready))),
    found: (job) => new Promise((ready) => {
      searches.push(() => {
        const event = foundFor(heard, job);
        if (event || over) ready(event);
        return Boolean(event || over);
      });
      settle();
    }),
    /** The whole week, once it is over. */
    week: () => record && { ...record, events: heard },
  };
}

export async function status() {
  try {
    const answer = await fetch('api/status', { signal: AbortSignal.timeout(6000) });
    return answer.ok ? await answer.json() : null;
  } catch {
    return null; // The page is being served as plain files, so only the recorded weeks are on.
  }
}

const alike = (some, others) => [...some].sort().join() === [...others].sort().join();

/** Starts a week, or joins the one that is running if Keith knows the same things there. Gives its id. */
export async function begin({ wrote = [], told = [] } = {}) {
  const answer = await fetch('api/live', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wrote, told }) });
  const reply = await answer.json();
  if (answer.ok) return reply.id;
  if (answer.status === 409) {
    if (alike(reply.wrote, wrote) && alike(reply.told, told)) return reply.running;
    throw new Error("Somebody else's week is on right now. Try again in a minute, or watch the recorded one.");
  }
  throw new Error(answer.status === 429 ? 'That was the last live week for today. The recorded one still works.' : reply.error ?? 'The live week could not start.');
}
