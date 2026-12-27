// What the schedule runs. It asks the desk to hold a practice week and is gone before the week begins,
// because Fly.io may not save a Sprite's disk while a command like this one is still running in it.
const desk = `http://127.0.0.1:${process.env.DESK_PORT || 8081}/api/practise`;

for (let i = 0; i < 60; i++) {
  const reply = await fetch(desk, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{}' }).catch(() => null);
  if (reply) {
    const { ok, message } = await reply.json();
    console.log(message);
    process.exit(ok ? 0 : 1);
  }
  await new Promise((done) => setTimeout(done, 1000)); // the Sprite has just woken, and the desk with it
}
console.error("The desk didn't answer.");
process.exit(1);
