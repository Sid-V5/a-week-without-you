// One practice at a time, whichever program asks for it. Holding a port is a lock that Linux lets go
// of by itself if the program dies, so a crash can't leave it shut.
import { createServer } from 'node:net';

const PORT = 8099;

const hold = (port) => new Promise((done, fail) => {
  const server = createServer((socket) => socket.destroy());
  server.once('error', (error) => (error.code === 'EADDRINUSE' ? done(null) : fail(error)));
  server.listen({ port, host: '127.0.0.1', exclusive: true }, () => done(() => new Promise((over) => server.close(over))));
});

/** Waits up to `wait` ms for a turn. Gives the function that ends it, or null if it never came. */
export async function takeTurn({ port = PORT, wait = 0 } = {}) {
  for (const until = Date.now() + wait; ;) {
    const end = await hold(port);
    if (end || Date.now() >= until) return end;
    await new Promise((done) => setTimeout(done, 200));
  }
}
