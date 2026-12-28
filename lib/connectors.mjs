// What this Sprite may call. The gateway adds the credential, so no key is ever held or sent here.
export const GATEWAY = 'http://sprite.internal/v1/gateway';

// A short name we ask for, and how to tell which connector that is.
const KNOWN = {
  box: { exact: ['box'] },
  gemini: { part: ['gemini'] },
  deepgram: { part: ['deepgram'] },
  pinecone: { part: ['pinecone'], url: '.pinecone.io' },
  sprites: { exact: ['sprites', 'spritesapi', 'flysprites', 'flyspritesapi', 'flyioapi'], url: 'api.sprites.dev' },
};

const RANK = { connected: 3, restricted: 2, available: 1 };

const plain = (text) => String(text ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * The only place that knows what the gateway's list looks like. Not every field name is written
 * down, so each one is looked for under the likely names.
 */
export function readList(list, gateway = GATEWAY) {
  return ['connected', 'restricted', 'available'].flatMap((state) => {
    const entries = state === 'connected' ? list?.connections : list?.[state];
    return (Array.isArray(entries) ? entries : []).filter(Boolean).map((entry) => {
      const e = typeof entry === 'string' ? { provider: entry } : entry;
      const id = e.id ?? e.connection_id;
      const built = e.provider && id ? `${gateway}/${e.provider}/${id}` : null;
      const url = state === 'connected' ? e.gateway_base_url || e.base_url || built : null;
      return {
        state,
        names: [e.provider, e.name, e.display_name, e.slug, e.provider_info?.name].map(plain).filter(Boolean),
        address: String(e.base_api_url ?? e.provider_info?.base_api_url ?? ''),
        custom: plain(e.provider).includes('custom'),
        base: url ? new URL(url, gateway).href.replace(/\/+$/, '') : null,
        why: String(e.access_reason ?? e.reason ?? e.why ?? e.next_step ?? e.setup_url ?? '').slice(0, 300),
      };
    });
  });
}

function matches(entry, name) {
  const known = KNOWN[name] ?? { exact: [plain(name)] };
  return entry.names.some((n) => known.exact?.includes(n) || known.part?.some((part) => n.includes(part)))
    || (!!known.url && entry.address.includes(known.url));
}

/**
 * find('box') → { state: 'connected'|'restricted'|'available'|'none', base, why, custom? }. A custom connector
 * comes before Fly.io's own for the same service: somebody made it because they needed it. Never throws.
 */
export async function find(name, { gateway = process.env.WEEK_GATEWAY || GATEWAY, timeout = 5000 } = {}) {
  const root = gateway.replace(/\/+$/, '');
  let entries;
  try {
    const reply = await fetch(`${root}/list`, { signal: AbortSignal.timeout(timeout), redirect: 'error' });
    if (!reply.ok) return { state: 'none', base: null, why: `The gateway answered ${reply.status}.` };
    entries = readList(await reply.json(), root);
  } catch {
    return { state: 'none', base: null, why: 'The gateway did not answer.' };
  }
  const [best] = entries.filter((e) => matches(e, name)).sort((a, b) => RANK[b.state] - RANK[a.state] || b.custom - a.custom);
  if (!best) return { state: 'none', base: null, why: '' };
  if (best.state === 'connected' && !best.base) return { state: 'none', base: null, why: 'The gateway gave no address.' };
  return { state: best.state, base: best.base, why: best.why, ...(best.custom && { custom: true }) };
}
