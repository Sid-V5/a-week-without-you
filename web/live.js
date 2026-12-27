// A new practice week, watched as it happens.

/** Hands out a live week's events one at a time, waiting for the next when there is none yet. */
export function watch(id) {
  const heard = [];
  const left = [];
  const waiting = [];
  let record;
  let over = false;
  const line = new EventSource(`api/live/${id}`);
  const end = () => { over = true; line.close(); while (waiting.length) waiting.shift()(); };
  line.onmessage = ({ data }) => {
    const event = JSON.parse(data);
    if (event.type === 'record') { // always the last one, even if the week failed
      record = event;
      end();
      return;
    }
    if (event.audio) event.file = `api/live/${id}/${event.audio}`;
    heard.push(event);
    if (waiting.length) waiting.shift()(event);
    else left.push(event);
  };
  line.onerror = () => { if (line.readyState === EventSource.CLOSED) end(); };
  return {
    next: () => (left.length ? Promise.resolve(left.shift()) : over ? Promise.resolve() : new Promise((ready) => waiting.push(ready))),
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
