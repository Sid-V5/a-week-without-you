// A new practice week, watched as it happens.

/** Hands out a live week's events one at a time, waiting for the next when there is none yet. */
export function watch(id) {
  const events = [];
  const waiting = [];
  let over = false;
  const line = new EventSource(`api/live/${id}`);
  const push = (event) => (waiting.length ? waiting.shift()(event) : events.push(event));
  const end = () => { over = true; line.close(); while (waiting.length) waiting.shift()(); };
  line.onmessage = ({ data }) => {
    const event = JSON.parse(data);
    if (event.audio) event.file = `api/live/${id}/${event.audio}`;
    push(event);
    if (event.type === 'destroyed') end(); // even a week that failed ends with this
  };
  line.onerror = () => { if (line.readyState === EventSource.CLOSED) end(); };
  return { next: () => (events.length ? Promise.resolve(events.shift()) : over ? Promise.resolve() : new Promise((ready) => waiting.push(ready))) };
}

export async function status() {
  try {
    const answer = await fetch('api/status', { signal: AbortSignal.timeout(6000) });
    return answer.ok ? await answer.json() : null;
  } catch {
    return null; // The page is being served as plain files, so only the recorded weeks are on.
  }
}

/** Starts a week, or joins the one that is running. */
export async function begin(wrote = []) {
  const answer = await fetch('api/live', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wrote }) });
  const reply = await answer.json();
  if (answer.ok) return { id: reply.id };
  if (answer.status === 409) return { id: reply.running, joined: true };
  throw new Error(answer.status === 429 ? 'That was the last live week for today. The recorded one is just as real.' : reply.error ?? 'The live week could not start.');
}
