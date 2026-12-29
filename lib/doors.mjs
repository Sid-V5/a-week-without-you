// Can the copy still get out? It really knocks, at the internet and at the very addresses the home uses for
// Box and Pinecone, and passes on whatever comes back. Each gives { type: 'check', what, refused, got }, where
// refused is null if nobody answered: being slow or busy is not a refusal.

const PATIENCE = 5000;

/** Knocks, and once more if that settles nothing. read gives [refused, got] for whatever comes back. */
async function knock(what, url, read, patience, ask = fetch) {
  let refused = null;
  let got;
  for (let go = 0; go < 2 && refused === null; go++) {
    try {
      [refused, got] = await read(await ask(url, { redirect: 'manual', signal: AbortSignal.timeout(patience) }));
    } catch (error) {
      // A connection that is turned away fails at once, with a code. Any timeout or abort is silence, never a refusal.
      const code = error.cause?.code ?? error.code;
      const timedOut = error.name === 'TimeoutError' || error.name === 'AbortError' || /TIME.?OUT|ABORT/i.test(String(code ?? ''));
      [refused, got] = code && !timedOut ? [true, code] : [null, 'no answer'];
    }
  }
  return { type: 'check', what, refused, got: String(got).replace(/\s+/g, ' ').trim().slice(0, 160) };
}

/** Whatever answers without Fly.io's own refusal is out there. */
export const checkInternet = (url = 'http://fly.io', patience = PATIENCE, ask = fetch) => knock('internet', url, (reply) => {
  const denied = reply.headers.get('x-sprite-egress-error');
  return denied ? [true, denied] : [false, `answered ${reply.status}`];
}, patience, ask);

/** Box or Pinecone, as the home would ask them. */
export const checkConnector = (what, url, patience = PATIENCE, ask = fetch) => knock(what, url, async (reply) => {
  const text = await reply.text();
  if (reply.ok) return [false, `answered ${reply.status}`];
  let why = '';
  try {
    const { error, message } = JSON.parse(text);
    why = error?.message ?? message ?? error ?? '';
  } catch { /* not every refusal is JSON */ }
  const busy = reply.status >= 500 || reply.status === 429 || reply.status === 408;
  return [busy ? null : true, `${reply.status} ${typeof why === 'string' ? why : ''}`];
}, patience, ask);
