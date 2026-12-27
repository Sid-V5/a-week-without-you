// The little of Docker that the pretend Fly.io needs.
import { execFile, spawn } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** Runs `docker ...` and gives what it printed. */
export async function docker(...args) {
  const { stdout } = await run('docker', args, { maxBuffer: 64 * 1024 * 1024 });
  return stdout.trim();
}

/** The same with bytes on stdin. */
export function dockerWith(input, ...args) {
  return new Promise((done, fail) => {
    const child = spawn('docker', args, { stdio: ['pipe', 'ignore', 'pipe'] });
    let err = '';
    child.stderr.on('data', (data) => { err += data; });
    child.on('error', fail);
    child.on('close', (code) => (code === 0 ? done() : fail(new Error(err.trim()))));
    child.stdin.on('error', () => {});
    child.stdin.end(input);
  });
}

/** Runs a command in a container and hands over its output as it comes. Gives the exit code. */
export function dockerExec(container, { user, argv, env = {}, dir }, onOutput) {
  const flags = [
    '--user', user,
    ...(dir ? ['--workdir', dir] : []),
    ...Object.entries(env).flatMap(([key, value]) => ['--env', `${key}=${value}`]),
  ];
  return new Promise((done, fail) => {
    const child = spawn('docker', ['exec', ...flags, container, ...argv], { stdio: ['ignore', 'pipe', 'pipe'] });
    for (const type of ['stdout', 'stderr']) {
      child[type].setEncoding('utf8').on('data', (data) => onOutput({ type, data }));
    }
    child.on('error', fail);
    child.on('close', done);
  });
}
