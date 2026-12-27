# A Week Without You: how it is built

**In two sentences.** You'd love a week off, but would your house survive it? This agent copies its whole Sprite, takes you out of the copy, and lives a week there on the notes you left in Box; a window goes dark for every job only you knew how to do.

This file is the contract between the parts. If you need to change something here, change it here first and say so in your report.

## Ground rules

- Node 22 or newer, ES modules, **no packages at all**. Browser code is plain JavaScript, HTML, CSS and SVG with no build step.
- Small and readable. Judges will read it. Short functions, plain names, comments only where the reason isn't obvious.
- Words people see are plain British English: short sentences, no jargon, no exclamation marks from the program itself.
- **Code decides, never the model.** A window lights only when a lock opens and a real line of the notes was given for it.
- **Never pretend.** Anything recorded says when it was recorded. Anything that ran against stand-ins for Fly.io, Box, Gemini or Deepgram is marked `"kind": "rehearsal"`, and the page says so.
- No keys in files, logs, events or errors. Never.
- Never name an AI coding tool or model vendor's assistant in code, comments or docs.

## Who is who

| Name | What it is |
|---|---|
| the home | The Sprite the agent lives on, named `a-week-without-you`, label `week` |
| the copy | A fork of the home, named `without-you-XXXXXX`, alive for about two minutes |
| you | The person. Also **a real Linux user called `you`** on the home. Everything the agent knows from you is in `/home/you` |
| Keith | The stand-in: a Linux user made in the copy, an AI model that has only the notes |

The copy runs `userdel -r you`. That is the whole trick, so it has to be real.

## What is on the disk

```
/opt/week/                 this program, owned by root
/house/                    what a stand-in would find. Owned by `you` at home, by root in the copy
  notes/                   the Box folder as plain text files
  week.json                the jobs, with no answers
  locks.json               one lock per job. Mode 0600: Keith can't read it
  home.json                {"name":"a-week-without-you","model":"...","gateway":"...","gap":ms?}: no secrets
/home/you/                 mode 0700
  told.jsonl               everything you told the agent: {"id","on","said"}
  answers.json             the answer to each job, and where you told it
  settings.json            the Box folder's number
  weeks/ID/week.json       each practice week as recorded (format below)
  weeks/ID/calls/JOB.mp3   the voicemails
/run/week-home             marker in memory, made when the home starts. Memory isn't copied by a fork,
                           so a copy never has it. Made by bin/start. take-you-out refuses to run where it exists
```

Every path hangs off `WEEK_ROOT` (default `/`) so tests can use a folder.

`demo/` holds a made-up house: `notes/`, `week.json`, `told.jsonl`, `answers.json`. Ten jobs, four of which only you know.

## The jobs: `week.json`

`{ "standin": {"name","who","user"}, "jobs": [ {"id","at","icon","short","title","task","asks":[{"key","label","kind"}]} ] }`

`kind` says how an answer is tidied before it touches the lock:

| kind | tidied to |
|---|---|
| `exact` | trimmed, otherwise as typed |
| `word` | lower case, letters and digits only ("The blue bin" stays wrong; "Blue" is `blue`) |
| `number` | a plain decimal: "1.50 bar" → `1.5`, "half" and "½" and "1/2" → `0.5` |
| `phone` | digits only, `+44` or `0044` → `0` |
| `code` | upper case, letters and digits only |
| `time` | `HH:MM`, 24 hours: "3:15 pm" → `15:15` |

## The answers: `answers.json` (only in `/home/you`)

`{ JOB: {"answer":{KEY:VALUE}, "says":"what happens when it goes right", "told":"t3"?, "line":"what the agent would write in the notes"?} }`

`told` and `line` are there only for things you told the agent and never wrote down.

## Locks: `lib/locks.mjs`

A lock is a sealed sentence. `scrypt(tidied answers, salt)` makes the key, AES-256-GCM seals `says` with it. The right answer opens it and gives the sentence. A wrong one gives nothing. Nobody in the copy can tell what the right answer was, root included, except by trying.

- `tidy(kind, value) → string` (throws nothing; nonsense becomes `""`)
- `lock(asks, answer, says) → {salt, iv, tag, sealed}` (base64)
- `open(asks, lock, answer) → string | null`
- `lockUp(week, answers) → locks.json`, with fresh salts on every practice

`bin/try JOB` runs as root through sudo. It reads `{"KEY":"VALUE"}` on stdin, allows **three tries per job** (counted in a root-only folder, `/house/tries`), prints one line of JSON and exits 0 or 1:
`{"opens":true,"says":"..."}`, `{"opens":false,"left":2}`, `{"opens":false,"left":0}`.

## Keith's week: `lib/standin.mjs`, run by `bin/live.mjs` as Linux user `keith` in the copy

`liveTheWeek({ week, notes, think, tryLock, emit })`. `notes` is `[{name, text}]`. No file or network access inside this function, so tests can drive it.

For each job in order: ask the model once with all the notes, the job, its form, and one line on how earlier jobs went. The model answers in JSON:

`{ "can": true|false, "answer": {KEY: VALUE}|null, "from": [{"note","quote"}], "call": "..."|null, "stuck": {"note","quote"}|null }`

- `can` true: check every quote in `from` is really in that note (compare with spaces squashed and case ignored). No good quote: no go at the lock; he is told so, and the second time he has to ring. Otherwise try the lock. Opens: **lit**. Wrong: tell the model it didn't open and how many tries are left, and ask again.
- `can` false, or no tries left, or still no good quote: **dark**, with Keith's voicemail `call` and the line that let him down, `stuck`. If `stuck` isn't really in the notes, drop it; never show an invented quote.
- A model that fails or answers rubbish gets asked once more, then the job is dark with `"why":"no answer"` and no call. Never invent a call.

The instructions to the model live in `lib/keith.mjs`, on their own, so they can be tuned.

## Events

The copy prints one JSON object per line. The home adds its own, stamps every event with `at` (milliseconds since the week started), keeps them in order and saves them.

| type | fields |
|---|---|
| `saved` | `id` (the week's own id), `took` |
| `copied` | `name`, `took` |
| `offline` | `took` (network rules are set while the copy is still asleep, so it has never been online) |
| `woke` | `took` |
| `gone` | `user:"you"`, `files`, `bytes`, `ran:"userdel -r you"` (sent only after `id you` fails) |
| `check` | `what:"internet"\|"box"`, `refused:true\|false`, `got` (the real error or reason, shortened) |
| `arrived` | `user:"keith"` |
| `start` | `job` |
| `try` | `job`, `answer`, `opens`, `left` |
| `lit` | `job`, `says`, `from:[{note,quote}]` |
| `dark` | `job`, `why:"called"\|"locked out"\|"no answer"`, `call`, `stuck:{note,quote}?`, `audio:"calls/wifi.mp3"?`, `seconds?` |
| `over` | `lit`, `dark` (the copy also sends `asked`, which goes in the recorded week) |
| `bye` | `call`, `audio?`, `seconds?`: Keith's last message, only when nothing went dark |
| `destroyed` | `name`, `took` |
| `failed` | `step`, `error` (plain words, no secrets) |

## A recorded week: `week.json` in `weeks/ID/`

`{ "id", "kind":"real"|"rehearsal", "started", "ended", "home", "copy", "model", "voice", "asked": number of model calls, "standin", "jobs", "wrote": [JOB...], "events": [...], "questions": [...] }`

`wrote` lists the jobs whose `line` was added to the notes for this week. `questions` is worked out at home afterwards, one per dark job that you did tell the agent about: `{ "job", "on", "said", "line" }`.

## Running a practice week: `lib/practice.mjs`

`practise({ paths, sprites, voice, wrote=[], emit, copyName, longest }) → recorded week`, also when the week failed: look for a `failed` event. `tidyUp({ sprites })` destroys left-over copies. `bin/practise.mjs [JOB...]` runs one week from a command line, as `you`. `bin/start PROGRAM`, as root, is how a service starts `server.mjs` or `desk.mjs`: it makes the marker, tidies up and becomes `you`.

1. Lock the jobs up with fresh salts. If `wrote` names jobs, their lines go in the copy's notes as `If I'm away.txt`.
2. Save (checkpoint) the home, fork it, and while the copy is still asleep: remove its services and its automations, then set its network rules to deny everything. (Fly.io doesn't let the `http` service be deleted, so it stays with nothing to run.)
3. `exec` as root: `/opt/week/bin/take-you-out COPY_NAME`. It refuses if `/run/week-home` exists or the name is the home's. It stops anything of yours, counts and deletes with `userdel -r you`, checks `id you` fails, gives `/house` to root, removes every part of the program Keith doesn't need (the rest holds past weeks and the made-up house's answers), makes the user `keith`, and allows him one thing through sudo: `/opt/week/bin/try`.
4. As `keith`: `node /opt/week/bin/live.mjs`, through `runuser`, because Fly.io's `exec` may only know users that are in the image. It stops the week if the internet or Box is not refused, passing its lines on as they come.
5. For each `dark` with a call, and for `bye`, make the voicemail at home before passing the event on.
6. **Always** destroy the copy, whatever happened, then delete the checkpoint. When the home starts it also destroys any left-over `without-you-*` older than 15 minutes.

The whole thing must finish inside five minutes.

## Talking to Fly.io: `lib/sprites.mjs`

`createSprites({ base, token? })` with `checkpoint(name,id)`, `dropCheckpoint(name,id)`, `fork(name,id,newName)`, `offline(name)`, `dropServices(name)`, `dropAutomations(name)`, `exec(name, argv, {user, timeout, onLine})` (rejects unless the command ends with 0), `destroy(name)`, `list(prefix)`, `stayAwake(name, ms)`. `pretend` is true once a reply came from `tools/pretend`.

`base` is one of:
1. a **custom API connector** for `https://api.sprites.dev/v1` (preferred): the home holds no key, and the connector's rules let only the home use it, so the copy can't copy itself;
2. `https://api.sprites.dev/v1` with a scoped token in `/home/you/sprites-token` (goes with `userdel -r you`).

Header `Sprites-Api-Version: 2026-12-01`. Slow calls answer 200 and then one JSON object per line, which can still carry an error. Retry `409 fork_source_busy`, `429` and `503` with a short wait.

## Connectors: `lib/connectors.mjs`

`find(name) → { state:"connected"|"restricted"|"available"|"none", base, why }` from `http://sprite.internal/v1/gateway/list` (or `WEEK_GATEWAY`). No key is ever sent; the gateway adds it.

| Connector | Used by | Who may use it |
|---|---|---|
| Box | the home reads the notes folder and writes one file of its own, `If I'm away.txt` | Sprites whose name starts `a-week-without-you` |
| Google Gemini | Keith in the copy, and the agent at home | Sprites with the label `week` |
| Deepgram | the home makes Keith's voicemails | Sprites whose name starts `a-week-without-you` |
| Fly.io's own API (custom) | the home copies itself | Sprites whose name starts `a-week-without-you` |

- `lib/think.mjs`: `createThinker({base, headers, model, gap}) → think({system, prompt, schema, max}) → object`. Gemini `generateContent` with a JSON schema. Keeps to 15 calls a minute, waits and retries on 429 and 5xx, counts calls.
- `lib/voice.mjs`: `createVoice({base, headers, voice}) → speak(text) → {mp3, seconds}`. Deepgram text to speech.
- `lib/box.mjs`: `createBox({base}) → {list(folder), read(file), write(folder, name, text)}`. Upload goes to `upload/files/content` with `attributes` before `file`; a new version of an existing file to `upload/files/ID/content`.

## The public page: `server.mjs`, service `http`, port 8080

Serves `web/` and:

| Call | Gives |
|---|---|
| `GET /api/status` | `{ live: {left, running: ID\|null}, notes: {left} }` |
| `GET /recorded/first/week.json`, `/recorded/second/week.json` and their `calls/*.mp3` | the two recorded weeks (files under `web/recorded/`, so the page also works as plain files with no server) |
| `POST /api/live {"wrote":[]}` | starts a practice of the made-up house: `{id}`, or `409 {running:ID, wrote}`, or `429 {left:0}` |
| `GET /api/live/ID` | server-sent events: everything so far, then live. The last one is `record`: `{kind, started, ended, model, asked, wrote, questions}` |
| `GET /api/live/ID/calls/JOB.mp3` | a voicemail |
| `POST /api/note {"task","note"}` | Keith has one go at a visitor's own note: `{can, answer, call, stuck}`. Nothing is saved |

Limits: one live week at a time, 20 a day, 120 notes a day, note at most 600 characters. The public page only ever shows the made-up house.

## Your private desk: `desk.mjs`, service `desk`, port 8081

Fly.io keeps this address private to you. You tell the agent things, ask it things, agree the list of jobs, start a practice week, and answer its questions afterwards ("You told me on 19 March: Dave, 0114 496 0143. Write it down?"). **Yes** writes the line to `If I'm away.txt` in Box. **No** leaves the window dark on purpose.

After each practice it writes `How the practice went.txt` in the same Box folder: how many windows were lit, where Keith got stuck and why, and how many of the answers it was once told. It never repeats an answer there, and it never gives that file to Keith.

A schedule runs `bin/due.mjs`, which asks the desk to start a week and ends at once, because Fly.io may refuse to save a Sprite while a command is still running in it.

## Rehearsing without accounts: `tools/pretend/`

A pretend Fly.io on Docker, answering the same calls: a Sprite is a container, a fork is `docker commit` and a new container, network rules are a network with no way out, and `sprite.internal` is a small server with the same access rules. `npm run rehearse` runs the whole thing on real Linux users and files. Its weeks are marked `rehearsal`.
