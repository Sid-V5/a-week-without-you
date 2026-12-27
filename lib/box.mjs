// The Box folder: list it, read a file, and write one file. base is the Box connector's address,
// so ordinary calls go to 2.0/... and uploads to upload/files/..., as the gateway has them.
const LIMIT = 256 * 1024; // notes are short text; anything bigger is not a note

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const id = (value) => encodeURIComponent(String(value));

export class BoxError extends Error {
  constructor(status, body) {
    super(`Box did not do that (${status || 'no reply'})`);
    this.status = status;
    this.body = body;
  }
}

export function createBox({ base, headers = {}, tries = 4, timeout = 20000, backoff = 1000 }) {
  const root = base.replace(/\/+$/, '');

  async function call(path, { method = 'GET', form } = {}) {
    for (let attempt = 0; ; attempt++) {
      const reply = await fetch(`${root}/${path}`, { method, headers, body: form, signal: AbortSignal.timeout(timeout) })
        .catch(() => null);
      // 202 with no file yet means Box is still preparing the download.
      const later = reply?.status === 202;
      if (reply?.ok && !later) return reply;
      const passing = later || reply?.status === 429 || (method === 'GET' && (!reply || reply.status >= 500));
      if (!passing || attempt + 1 >= tries) throw new BoxError(reply?.status, await reply?.json().catch(() => null));
      const asked = Number.parseFloat(reply?.headers.get('retry-after'));
      await sleep(Number.isFinite(asked) ? Math.min(asked, 20) * 1000 : backoff * 2 ** attempt);
    }
  }

  /** Everything in a folder, as [{ id, name, type, size }]. */
  async function list(folder) {
    const all = [];
    for (;;) {
      const page = await (await call(`2.0/folders/${id(folder)}/items?fields=name,size&limit=500&offset=${all.length}`)).json();
      const entries = page.entries ?? [];
      all.push(...entries);
      if (!entries.length || all.length >= (page.total_count ?? all.length) || all.length >= 2000) return all;
    }
  }

  /** The text of one file, by its id. */
  async function read(file) {
    const reply = await call(`2.0/files/${id(file)}/content`);
    const chunks = [];
    let size = 0;
    for await (const chunk of reply.body) {
      size += chunk.length;
      if (size > LIMIT) throw new BoxError('too big');
      chunks.push(chunk);
    }
    return Buffer.concat(chunks).toString('utf8');
  }

  // Box wants the description of the file before the file itself.
  function upload(path, attributes, name, text) {
    const form = new FormData();
    form.append('attributes', JSON.stringify(attributes));
    form.append('file', new Blob([text], { type: 'text/plain' }), name);
    return call(path, { method: 'POST', form });
  }

  const newVersion = (file, name, text) => upload(`upload/files/${id(file)}/content`, { name }, name, text);

  /** Makes the file, or a new version of it if that name is already there. */
  async function write(folder, name, text) {
    const old = (await list(folder)).find((entry) => entry.type === 'file' && entry.name === name);
    if (old) return void await newVersion(old.id, name, text);
    try {
      await upload('upload/files/content', { name, parent: { id: String(folder) } }, name, text);
    } catch (error) {
      const clash = [error.body?.context_info?.conflicts].flat()[0]?.id;
      if (error.status !== 409 || !clash) throw error;
      await newVersion(clash, name, text);
    }
  }

  return { list, read, write };
}
