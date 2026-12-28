// A pretend Fly.io, for rehearsing without an account. It answers the same calls as the real one, on
// real Linux: a Sprite is a container, a checkpoint is `docker commit`, a fork is a new container
// from it, and "deny everything" is a network with no way out. Inside a Sprite the gateway is at
// http://sprite.internal, as it is on Fly.io, and it knows who is calling by where the call is from.
//
// Every reply carries `x-pretend`, so a week that ran against this can never pass for a real one.
import { randomBytes } from 'node:crypto';
import { createServer } from 'node:http';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { listFor, makeConnectors, whyNot } from './connectors.mjs';
import { docker, dockerExec, dockerWith } from './docker.mjs';

const IMAGE = 'week-pretend';
const HERE = dirname(fileURLToPath(import.meta.url));
const HTTP = { endpoint: { port: 8080, protocol: 'http' } }; // every Sprite has this service

class Refusal extends Error {
  constructor(status, code, message = code) {
    super(message);
    Object.assign(this, { status, code });
  }
}

const body = (code, message) => ({ error: { code, message, details: {}, request_id: 'pretend' } });

/**
 * Starts it. `files` is the Box folder (name → text). `keys` are for services that should be the real
 * ones, as makeConnectors takes them.
 * `trouble` is for tests, and can be changed as they go:
 *   { busyForks, lostDeletes: how many to spoil, cutExec: a pattern, silentModel, openCopies, rulesWake }
 */
export async function startPretend({ files = new Map(), keys, trouble = {}, log = () => {} } = {}) {
  const run = `week-${randomBytes(3).toString('hex')}`;
  const token = `pretend-${randomBytes(12).toString('hex')}`;
  const sprites = new Map();
  const container = (name) => `${run}-${name}`;

  await docker('build', '-q', '-t', IMAGE, HERE);
  const nets = { open: `${run}-open`, cut: `${run}-cut` };
  await docker('network', 'create', '--label', `week=${run}`, nets.open);
  await docker('network', 'create', '--label', `week=${run}`, '--internal', nets.cut);
  const address = await docker('network', 'inspect', nets.cut, '--format', '{{(index .IPAM.Config 0).Gateway}}');

  const isCut = ({ policy }) => policy.rules.some(({ domain, action }) => domain === '*' && action === 'deny');
  const netFor = (sprite) => (isCut(sprite) && !trouble.openCopies ? nets.cut : nets.open);

  /** A container that exists and is asleep. /run is memory, as it is on a Sprite. */
  const makeContainer = (sprite, image) => docker(
    'create', '--name', container(sprite.name), '--hostname', sprite.name, '--label', `week=${run}`, '--init',
    '--tmpfs', '/run', '--cap-drop', 'NET_RAW', '--network', netFor(sprite), '--add-host', `sprite.internal:${address}`, image,
  );

  function find(name) {
    const sprite = sprites.get(name);
    if (!sprite) throw new Refusal(404, 'not_found', `There is no Sprite called ${name}`);
    return sprite;
  }

  /** Wakes a Sprite and starts its services, unless it is awake already. */
  async function wake(sprite) {
    if (sprite.status === 'running') return;
    await docker('start', container(sprite.name));
    sprite.status = 'running';
    for (const { process } of Object.values(sprite.services)) {
      if (process) await docker('exec', '--detach', '--user', 'sprite', container(sprite.name), ...process.argv);
    }
  }

  async function stop(sprite) {
    if (sprite.status !== 'running') return;
    await docker('stop', '--time', '1', container(sprite.name));
    sprite.status = 'cold';
  }

  async function setPolicy(sprite, policy) {
    const before = netFor(sprite);
    const wasAwake = sprite.status === 'running';
    sprite.policy = policy;
    if (netFor(sprite) === before) return;
    await stop(sprite);
    await docker('network', 'disconnect', before, container(sprite.name));
    await docker('network', 'connect', netFor(sprite), container(sprite.name));
    if (wasAwake || trouble.rulesWake) await wake(sprite); // the first rules restart a Sprite that is awake
  }

  const view = ({ name, labels, status, created_at }) => ({ name, labels, status, created_at, url: `http://${name}.pretend/` });
  const copyOf = (value) => structuredClone(value);

  async function create({ name, labels = [], services = {} }, extra = {}) {
    if (sprites.has(name)) throw new Refusal(409, 'already_exists');
    const sprite = {
      name, labels, services: { http: HTTP, ...services }, automations: {}, policy: { rules: [] }, checkpoints: new Map(),
      status: 'cold', created_at: new Date().toISOString(), ...extra,
    };
    sprites.set(name, sprite);
    await makeContainer(sprite, extra.image ?? IMAGE);
    return sprite;
  }

  async function checkpoint(sprite, id) {
    if (sprite.checkpoints.has(id)) throw new Refusal(409, 'checkpoint_already_exists');
    const image = `${run}:${sprite.name}-${id}`;
    await docker('commit', container(sprite.name), image);
    sprite.checkpoints.set(id, { image, services: copyOf(sprite.services), automations: copyOf(sprite.automations) });
  }

  async function fork(sprite, { id, new_sprite_name: name }) {
    if (trouble.busyForks > 0) {
      trouble.busyForks--;
      throw new Refusal(409, 'fork_source_busy');
    }
    const saved = sprite.checkpoints.get(id);
    if (!saved) throw new Refusal(404, 'not_found', `There is no checkpoint called ${id}`);
    return create({ name, labels: [...sprite.labels], services: copyOf(saved.services) }, {
      image: saved.image, automations: copyOf(saved.automations), policy: copyOf(sprite.policy),
    });
  }

  async function dropCheckpoint(sprite, id) {
    const saved = sprite.checkpoints.get(id);
    if (!saved) throw new Refusal(404, 'not_found');
    await docker('rmi', saved.image);
    sprite.checkpoints.delete(id);
  }

  async function destroy(sprite) {
    await docker('rm', '--force', '--volumes', container(sprite.name));
    sprites.delete(sprite.name);
    for (const id of [...sprite.checkpoints.keys()]) await dropCheckpoint(sprite, id).catch(() => {});
  }

  /** Runs a command and streams what it prints, one JSON object a line. */
  async function exec(sprite, { argv, command, user = 'sprite', env, dir, timeout_ms: limit = 30_000 }, res) {
    if (argv?.some((part) => typeof part !== 'string')) throw new Refusal(400, 'invalid_request', 'argv takes strings');
    const timed = ['timeout', '--signal', 'KILL', String(limit / 1000), ...(argv ?? ['/bin/sh', '-lc', command])];
    await wake(sprite);
    res.writeHead(200, { 'content-type': 'application/x-ndjson' });
    const send = (event) => res.write(`${JSON.stringify(event)}\n`);
    send({ type: 'exec_status', name: sprite.name, status: 'accepted', argv });
    const began = Date.now();
    const code = await dockerExec(container(sprite.name), { user, argv: timed, env, dir }, (event) => {
      if (trouble.cutExec?.test(event.data)) res.destroy();
      else send(event);
    });
    if (code === 137 && Date.now() - began >= limit) send({ type: 'error', ...body('exec_timeout', 'The command ran past its timeout') });
    else send({ type: 'exec', name: sprite.name, exit_status: code });
    res.end();
  }

  /** The Sprites API. Gives [status, body, lines?], or writes to `res` itself and gives nothing. */
  async function api({ method, path, bytes, res }) {
    const url = new URL(path, 'http://pretend');
    const [, name, part = '', item, now = ''] = url.pathname.match(/^\/sprites(?:\/([^/]+)(?:\/(checkpoints?|fork|exec|services|automations|policy\/network|fs\/write|keep-awake)(?:\/([^/]+)(\/run)?)?)?)?$/) ?? [];
    const json = () => (bytes.length ? JSON.parse(bytes) : {});
    const call = `${method} ${name ? 'sprite' : 'sprites'}${part && `/${part}`}${item ? `/item${now}` : ''}`;
    if (call === 'GET sprites') {
      const wanted = [...sprites.values()].filter((sprite) => sprite.name.startsWith(url.searchParams.get('prefix') ?? ''));
      return [200, { sprites: wanted.map(view), has_more: false }];
    }
    if (call === 'POST sprites') {
      const sprite = await create(json());
      await wake(sprite);
      return [201, view(sprite)];
    }
    const sprite = find(name);
    log(`${call} ${name}`);
    switch (call) {
      case 'GET sprite': return [200, view(sprite)];
      case 'DELETE sprite':
        if (trouble.lostDeletes > 0) {
          trouble.lostDeletes--;
          return void res.destroy();
        }
        await destroy(sprite);
        return [204];
      case 'POST sprite/checkpoint':
        await checkpoint(sprite, json().id);
        return [200, { type: 'info', data: `  ID: ${json().id}` }, 'lines'];
      case 'DELETE sprite/checkpoints/item':
        await dropCheckpoint(sprite, item);
        return [204];
      case 'POST sprite/fork': {
        const copy = await fork(sprite, json());
        return [200, { type: 'fork', sprite_name: copy.name, sprite: view(copy) }, 'lines'];
      }
      case 'POST sprite/exec': return exec(sprite, json(), res);
      case 'POST sprite/policy/network':
        await setPolicy(sprite, json());
        return [200, sprite.policy];
      case 'GET sprite/services': return [200, { data: sprite.services }];
      case 'PUT sprite/services':
        if (!json().services.http) throw new Refusal(409, 'default_service_required');
        sprite.services = json().services;
        return [200, { type: 'sprite', ref: name, ...view(sprite) }, 'lines'];
      case 'PUT sprite/services/item':
        sprite.services[item] = json();
        if (sprite.status === 'running') await docker('exec', '--detach', '--user', 'sprite', container(name), ...json().process.argv);
        return [200, { type: 'sprite', ref: name, ...view(sprite) }, 'lines'];
      case 'GET sprite/automations': return [200, { data: Object.values(sprite.automations) }];
      case 'PUT sprite/automations/item':
        sprite.automations[item] = { name: item, enabled: true, ...json() };
        return [200, { data: sprite.automations[item] }];
      case 'POST sprite/automations/item/run': {
        const { argv } = sprite.automations[item].action;
        await wake(sprite);
        await docker('exec', '--detach', '--user', 'sprite', container(name), ...argv);
        return [202, { data: sprite.automations[item] }];
      }
      case 'DELETE sprite/automations/item':
        delete sprite.automations[item];
        return [204];
      case 'PUT sprite/fs/write':
        await wake(sprite);
        await dockerWith(bytes, 'exec', '-i', '--user', 'root', container(name), 'sh', '-c', 'cat > "$1"', 'sh', url.searchParams.get('path'));
        return [200, {}];
      case 'POST sprite/keep-awake': return [200, { auto_idle: true, idle_timeout_ms: 30_000, keep_awake_until_ms: Date.now() + json().duration_ms, max_keep_awake_ms: 3_600_000 }];
      default: throw new Refusal(404, 'not_found', `The pretend Fly.io has no ${method} ${path}`);
    }
  }

  const indexes = new Map(); // Pinecone's
  const connectors = makeConnectors({ files, indexes, sprites: api, keys });

  /** Which Sprite is calling? Only the network can say, so a Sprite can't pretend to be another. */
  async function whoIs(ip) {
    for (const sprite of sprites.values()) {
      const ips = await docker('inspect', container(sprite.name), '--format', '{{range .NetworkSettings.Networks}}{{.IPAddress}} {{end}}').catch(() => '');
      if (ips.split(' ').includes(ip)) return sprite;
    }
    return null;
  }

  async function gateway(request, ip) {
    const sprite = await whoIs(ip);
    if (!sprite) throw new Refusal(401, 'unauthorized', 'Only a running Sprite can use the gateway');
    if (request.path === '/list') return [200, listFor(sprite, connectors)];
    const [, id, rest] = request.path.match(/^\/[^/]+\/([^/]+)(\/.*)$/) ?? [];
    const connector = connectors.find((one) => one.id === id);
    if (!connector) throw new Refusal(404, 'not_found');
    const why = whyNot(connector, sprite);
    if (why) throw new Refusal(403, 'forbidden', why);
    if (connector.provider === 'gemini' && trouble.silentModel) return undefined; // never answers
    const answer = await connector.answer({ ...request, path: rest, body: request.bytes });
    if (!answer || Array.isArray(answer)) return answer;
    request.res.writeHead(answer.status, answer.headers);
    return void request.res.end(answer.body);
  }

  async function handle(req, res) {
    res.setHeader('x-pretend', 'yes');
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const request = { method: req.method, headers: req.headers, bytes: Buffer.concat(chunks), res };
    const path = req.url.replace(/^\/v1/, '');
    const answer = path.startsWith('/gateway/')
      ? await gateway({ ...request, path: path.slice('/gateway'.length) }, req.socket.remoteAddress)
      : await outside({ ...request, path });
    if (!answer) return;
    const [status, value, lines] = answer;
    res.writeHead(status, { 'content-type': lines ? 'application/x-ndjson' : 'application/json' });
    res.end(value && JSON.stringify(value) + (lines ? '\n' : ''));
  }

  function outside(request) {
    if (request.headers.authorization !== `Bearer ${token}`) throw new Refusal(401, 'unauthorized', 'The token is missing or wrong');
    return api(request);
  }

  const server = createServer((req, res) => {
    handle(req, res).catch((error) => {
      if (!(error instanceof Refusal)) log(`error: ${error.message}`);
      if (res.headersSent) return res.destroy();
      res.writeHead(error.status ?? 500, { 'content-type': 'application/json' });
      res.end(JSON.stringify(body(error.code ?? 'internal', error.message)));
    });
  });
  await new Promise((done, fail) => server.once('error', fail).listen(80, address, done));

  return {
    base: `http://${address}/v1`,
    token,
    trouble,
    files,
    indexes,
    sprites,
    connectors,
    container,
    /** Leaves nothing behind: containers, checkpoints and networks all go. */
    async stop() {
      server.closeAllConnections();
      await new Promise((done) => server.close(done));
      for (const sprite of [...sprites.values()]) await destroy(sprite).catch(() => {});
      for (const net of Object.values(nets)) await docker('network', 'rm', net).catch(() => {});
    },
  };
}
