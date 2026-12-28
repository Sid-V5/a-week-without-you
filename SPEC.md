# A Week Without You: how it is built

**In two sentences.** Could Keith, your brother-in-law, run your house from your notes? This agent copies its whole Sprite and does a week's jobs in the copy with you still there, then deletes you from it and leaves Keith to do them, with the notes from your Box folder and nothing else. A window goes dark for every job the notes don't cover, Pinecone helps the agent find where you once said, and the first dark window is the day you have to be back.

This file is the contract between the parts.

## Ground rules

- Node 22 or newer, ES modules, **no packages at all**. Browser code is plain JavaScript, HTML, CSS and SVG with no build step.
- Small and readable. Judges will read it. Short functions, plain names, comments only where the reason isn't obvious.
- Words people see are plain British English: short sentences, no jargon, no exclamation marks from the program itself.
- **A window lights only when a lock opens** and real lines of the notes back the answer up. The model only proposes.
- **Never pretend.** Anything recorded says when it was recorded. Anything that ran against stand-ins for Fly.io, Box, Pinecone, Gemini or Deepgram is marked `"kind": "rehearsal"`, and the page says so.
- No keys in files, logs, events or errors. Never.

## Who is who

| Name | What it is |
|---|---|
| the home | The Sprite the agent lives on, named `a-week-without-you`, label `week` |
| the copy | A fork of the home, named `without-you-HHHH-XXXXXX`, alive for a few minutes. `HHHH` comes from the home's name, so two homes never clear away each other's copies |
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
  copy-name                the copy's name. At home it exists only while the disk is being saved
/home/you/                 mode 0700
  told.jsonl               everything you told the agent: {"id","on","said"}, with the question it had "asked" if this was the answer. Pinecone has a copy, for searching
  settings.json            the Box folder's number
  weeks/ID/week.json       each practice week as recorded (format below)
  weeks/ID/replies.json    what you answered on your desk: { JOB: "written" | "kept" }
  weeks/ID/calls/JOB.mp3   the voicemails
/run/week-home             marker in memory, made when the home starts. Memory isn't copied by a fork,
                           so a copy never has it. Made by bin/start. take-you-out refuses to run where it exists,
                           and where /house/copy-name is not the name it was called with
```

Every path hangs off `WEEK_ROOT` (default `/`) so tests can use a folder.

`demo/` holds a made-up house: `notes/`, `week.json`, `locks.json`, `told.jsonl` (244 lines, a year of them). Ten jobs, four of which only you know. Its answers are in `test/answers.json`, for the tests and for `tools/lock-demo.mjs`; the installer deletes that file on a Sprite.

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

A job may also have `"inPerson": true`, for the ones the agent wouldn't leave lying about, such as the code to the safe: there it suggests telling Keith yourself. What you'd rather tell him is written down nowhere, not even in a copy: he can't know it until you have, so that window stays dark.

**There is no answer sheet.** When you agree to a job on your desk, its answer goes into a lock and is not kept. Afterwards nobody can look up what is right, the agent included: it can only try.

## Locks: `lib/locks.mjs`

A lock is a sealed sentence. `scrypt(tidied answers, salt)` makes the key, AES-256-GCM seals `says` with it. The right answer opens it and gives the sentence. A wrong one gives nothing. A try takes 50 to 100 ms on purpose.

- `tidy(kind, value) → string` (throws nothing; nonsense becomes `""`)
- `lock(asks, answer, says) → {salt, iv, tag, sealed}` (base64)
- `open(asks, lock, answer) → string | null`
- `holds(text, kind, answer) → boolean`: is this answer in this text?
- `readings(text, kind) → [string]`: everything in a line that might be the answer to this kind of question, likeliest first

`bin/try JOB` runs as root through sudo. It reads `{"KEY":"VALUE"}` on stdin, allows **three tries per job** (counted in a root-only folder, `/house/tries`), prints one line of JSON and exits 0 or 1:
`{"opens":true,"says":"..."}`, `{"opens":false,"left":2}`, `{"opens":false,"left":0}`.

## With you there: `together()` in `lib/standin.mjs`, run by `bin/live.mjs --together` as Linux user `you` in the copy

One question to the model for all ten jobs, with the notes and everything you've told the agent (read from `/home/you/told.jsonl`, as one more note called `what you told me`), and a second for any whose lock didn't open. The rule about real lines is the same as Keith's. It takes 40 seconds at most; if the model is busy it is left out, and Keith's week still counts. Then `bin/take-you-out` runs, and the same program starts again as `keith`. It looks in the same places, and `/home/you` isn't there any more.

## Keith's week: `liveTheWeek()` in `lib/standin.mjs`, run by `bin/live.mjs` as Linux user `keith` in the copy

`liveTheWeek({ week, notes, think, tryLock, emit })`. `notes` is `[{name, text}]`. No file or network access inside this function, so tests can drive it.

For each job in order: ask the model with all the notes, the job and its form. The model answers in JSON:

`{ "working": "...", "can": true|false, "answer": {KEY: VALUE}|null, "from": [{"note","quote"}], "stuck": {"note","quote"}|null }`

`working` comes first so that a small model thinks before it answers. It is never shown or kept.

- `can` true: keep the quotes in `from` that are really in that note (compare with spaces squashed and case ignored). If the answer is written in the notes, one of them must have it in. If it isn't, he worked it out, and needs at least two. Without that, no go at the lock; he is told so, and the second time he rings. Otherwise try the lock. Opens: **lit**. Wrong: tell the model it didn't open and how many tries are left, and ask again. After the third he rings, and the line that misled him is the one that let him down.
- `can` false: the first time, he is asked to read every note once more before he rings, so that a dark window is the notes' fault and not his. Then he rings, and `stuck` is the line that let him down. If `stuck` isn't really in the notes, drop it; never show an invented quote.
- Ringing is a question of its own, so that a good line never gets in the way of doing the job: the job, the words that let him down and what he has said so far this week. The answer is `{ "drafts": ["...", "...", "..."], "call": "..." }`. If `call` quotes words that aren't in the notes, or ends on a joke he has made before, one of the drafts that doesn't is used instead. If they all make something up he is asked once more, and after that he only says that he can't tell. The job is then **dark**, with that voicemail.
- A model that fails or answers rubbish gets asked once more, then the job is dark with `"why":"no answer"` and no call. Never invent a call.

The instructions to the model live in `lib/keith.mjs`, on their own, so they can be tuned.

## Events

The copy prints one JSON object per line. The home adds its own, stamps every event with `at` (milliseconds since the week started), keeps them in order and saves them.

| type | fields |
|---|---|
| `read` | `files` (how many notes came from Box, or `null` if it couldn't be read), `skipped?` |
| `written` | `file`, `lines:[LINE...]`: what was saved in Box because you said so (public page only). `file` is `null` if Box didn't save it |
| `saved` | `id` (the week's own id), `took` |
| `copied` | `name`, `took` |
| `offline` | `took` (network rules set, services and automations removed, all while the copy is still asleep) |
| `woke` | `took` |
| `together` | `lit:[{job, note}]`, `dark:[JOB...]`, `said`: how many things you'd told the agent. Only in a first week. `skipped:true` and nothing else if it didn't finish |
| `gone` | `user:"you"`, `files`, `bytes`, `ran:"userdel -r you"` (sent only after `id you` fails) |
| `check` | `what:"you"\|"internet"\|"box"\|"memory"`, `refused:true\|false\|null`, `got` (the real error or reason, shortened). `memory` is Pinecone. `null` is no answer, or a busy one, and that settles nothing |
| `arrived` | `user:"keith"` |
| `start` | `job` |
| `try` | `job`, `from:[{note,quote}]`, `answer`, `opens`, `left` |
| `lit` | `job`, `says`, `from:[{note,quote}]` |
| `dark` | `job`, `why:"called"\|"locked out"\|"no answer"`, `call`, `stuck:{note,quote}?`, `audio:"calls/wifi.mp3"?`, `seconds?` |
| `found` | `job`, `among` (how many lines were searched), `pinecone:true\|false`, `failed?` (the search itself went wrong), `hits:[{on, said, words, meaning, tried:[...], opens}]`, and if a lock opened `on`, `said`, `line`, `inPerson?`. From the home |
| `over` | `lit`, `dark`, `unanswered?`: how many of the dark ones the model never answered (the copy also sends `asked`, which goes in the recorded week) |
| `bye` | `call`, `audio?`, `seconds?`: Keith's last message, only when nothing went dark |
| `destroyed` | `name`, `took` |
| `failed` | `step`, `error` (plain words, no secrets) |

They come in this order. Between `arrived` and `over`, each job has a `start`, any number of `try`, and then a `lit` or a `dark`. Each `dark` is followed by a `found` when the home has finished looking, which can be as late as after `destroyed`: Keith doesn't wait for it.

## A recorded week: `week.json` in `weeks/ID/`

`{ "id", "kind":"real"|"rehearsal", "started", "ended", "home", "copy", "model", "voice", "asked": number of model calls, "standin", "jobs", "wrote": [JOB...], "events": [...], "questions": [...] }`

`model` is the one that answered, or both, if the spare had to help out (see `lib/think.mjs`). `wrote` lists the jobs whose `line` you let the agent write down before this week. `questions` has one for each `found` whose lock opened: `{ "job", "on", "said", "line", "inPerson"? }`.

`web/recorded/` is what the public page plays when nobody asks for a live week: `first/`, and `second/NAME/` for every choice of lines to save after it, so no week on the page is made up. `NAME` is the jobs you saved in Box, in alphabetical order with `_` between them. If you save nothing there is no second week: Keith would only get stuck in the same places. `bin/record.mjs --out DIR` makes them all, on the home, with the made-up house moved in. It can be stopped and started again.

## Running a practice week: `lib/practice.mjs`

`practise({ paths, sprites, voice, box, memory, before, wrote={}, together=true, emit, copyName, longest }) → recorded week`. `wrote` is `{ JOB: LINE }`. It gives a recorded week also when the week failed: look for a `failed` event. Only one can run at a time on a home (`lib/turn.mjs`). `tidyUp({ sprites, home })` destroys copies that a stopped week left behind. `bin/practise.mjs [JOB...]` runs one week from a command line, as `you`, with the lines an earlier week found for those jobs. `bin/start PROGRAM`, as root, is how a service starts `server.mjs` or `desk.mjs`: it makes the marker, tidies up and becomes `you`.

1. Destroy anything an earlier week left behind. Send Pinecone whatever you've said since last time. Read the notes again from Box (`before`).
2. Write the copy's name on the disk, save (checkpoint) the home, wipe the name again, and fork the save. While the copy is still asleep: set its network rules to refuse everything, then remove its services and its automations. (Fly.io doesn't let the `http` service be deleted, so it stays with nothing to run, and `bin/start` won't start anything on a disk that has a copy's name on it.)
3. As `you`, in the copy: `node /opt/week/bin/live.mjs --together`.
4. `exec` as root: `/opt/week/bin/take-you-out COPY_NAME`. It refuses if `/run/week-home` exists, if the name isn't the one on this disk, or if it is the home's. It stops anything of yours, gives `/house` to root, counts and deletes with `userdel -r you`, checks that `id you` fails and `/home/you` is gone, removes every part of the program Keith doesn't need (the rest has the recorded weeks and the made-up year in it), makes the user `keith`, and allows him one thing through sudo: `/opt/week/bin/try`.
5. Add to the copy's `If I'm away.txt` any line you wanted written down that Box hasn't got yet.
6. As `keith`: `node /opt/week/bin/live.mjs`, through `runuser`, because Fly.io's `exec` may only know users that are in the image. It looks for what you said, and knocks on the internet, on Box and on Pinecone (`lib/doors.mjs`), and the week stops if any of them lets it in. One that is slow or busy gets a second knock. Its lines are passed on as they come.
7. For each `dark` with a call, and for `bye`, make the voicemail at home before passing the event on. One that takes longer than 15 seconds is left as text.
8. For each `dark`, look back (below) while Keith carries on.
9. **Always** destroy the copy, whatever happened, then delete the checkpoint.

The whole thing must finish inside four and a half minutes.

## Looking back: `lib/lookback.mjs` and `lib/memory.mjs`

`lookBack({ job, call, lock, told, memory }) → found`. It runs at home, where you still are.

1. **Three searches at once**: the job's title with Keith's voicemail, the title with what he's facing, and the labels on the form. Each one is a Pinecone document search with two clauses, one by words (`text`) and one by meaning (`embed`), 100 lines deep.
2. A line counts for **the best place it got** in any of those six lists, and the sum of its places settles a draw. Adding the lists up, which is usual, buries a line that only one of them can see.
3. Every line gives its `readings`. The lock is tried with the likeliest one from each of the best 15 lines, then with the next two of each, then with the rest, 120 tries at most. Answers of two or three plain words come last, because any line has a lot of those. The first that opens it is the answer, and its line is the one you once said.

These are the agent's own locks, so it isn't held to Keith's three tries. `tools/measure-search.mjs` puts this up against five other ways of ranking the same lines, over the voicemails in `tools/voicemails.json`. Every way gets the same tries at the same locks.

The index has the home's name, `a-week-without-you` unless you chose another, so two homes never share one. Its namespace is `said`: one string field with full text search and `llama-text-embed-v2` on it. The agent makes it the first time. It sends only the lines Pinecone hasn't got, and if you take something back it empties the namespace and starts again. If Pinecone can't be reached the search goes by words, on the home's own disk. If there is a custom connector with Pinecone in its name or its address, it is used before Fly.io's own, and leads straight to one index that has been made already.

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
| Box | the home reads the notes folder and writes two files of its own, `If I'm away.txt` and `How the practice went.txt` | Sprites whose name starts `a-week-without-you` |
| Pinecone | the home searches what you've told it | Sprites whose name starts `a-week-without-you` |
| Google Gemini | Keith in the copy, and the agent at home | Sprites with the label `week` |
| Deepgram | the home makes Keith's voicemails | Sprites whose name starts `a-week-without-you` |
| Fly.io's own API (custom) | the home copies itself | Sprites whose name starts `a-week-without-you` |

- `lib/think.mjs`: `createThinker({base, headers, model, gap}) → think({system, prompt, schema, max}) → object`. Gemini `generateContent` with a JSON schema. Keeps to 15 calls a minute, waits and retries on 429 and 5xx, counts calls. A free key gets 500 calls a day for each model. When the first model's are gone, `gemini-3.1-flash-lite` answers for the rest of the day in California.
- `lib/voice.mjs`: `createVoice({base, headers, voice}) → speak(text) → {mp3, seconds}`. Deepgram text to speech.
- `lib/box.mjs`: `createBox({base}) → {list(folder), read(file), write(folder, name, text)}`. Upload goes to `upload/files/content` with `attributes` before `file`; a new version of an existing file to `upload/files/ID/content`, with `if-match`, so that an edit made a moment ago is never lost.

## The public page: `server.mjs`, service `http`, port 8080

Serves `web/` and:

| Call | Gives |
|---|---|
| `GET /api/status` | `{ live: {left, running: ID\|null}, notes: {left} }` |
| `GET /recorded/first/week.json`, `/recorded/second/NAME/week.json` and their `calls/*.mp3` | the recorded weeks (files under `web/recorded/`, so the page also works as plain files with no server) |
| `POST /api/live {"wrote":[]}` | starts a practice of the made-up house: `{id}`, or `409 {running:ID, wrote}`, or `429 {left:0}` |
| `GET /api/live/ID` | server-sent events: everything so far, then live. The last one is `record`: `{kind, started, ended, model, asked, wrote, questions}`. `wrote` may only name jobs that a line was found for, in the recorded week or a live one. A second week leaves out the part with you there |
| `GET /api/live/ID/calls/JOB.mp3` | a voicemail |
| `POST /api/note {"task","note"}` | Keith has one go at a visitor's own note: `{can, answer, call, stuck}`. Nothing is saved |

Limits: one live week at a time, 12 a day and 3 for each visitor, 60 notes a day and 15 for each visitor, counted from midnight in California like Google's free calls. All of it together takes about 350 of the 500 calls a free key gets for its first model. When those and the spare's 500 are gone, whatever is waiting for the model stops at once and says so. A note can be 600 characters long. The public page only ever shows the made-up house: if anything on the disk or in the Box folder differs from what is in `demo/`, no live week starts.

## Your private desk: `desk.mjs`, service `desk`, port 8081

Fly.io keeps this address private to you. A new house is bare walls, and the agent asks what most stand-ins turn out to need, one question at a time, until it has enough. You tell it things, ask it things, agree the list of jobs, start a practice week, play Keith's voicemails, and answer the question that comes with each ("You told me on 19 March: Dave, 0114 496 0143. Write it down?"). **Save it to my Box folder** writes the line to `If I'm away.txt`. **I'll tell him myself** writes nothing, anywhere: the window stays dark in later practices, with its curtains drawn, and it isn't asked about again. At the top it says how far Keith got and when you'd have to be back, which is when the first dark job falls due.

"The neighbour has it" means nothing by itself, so an answer is kept, searched for and shown to the model together with the question that was asked.

The model offers a job for what you've said, and code decides whether it can be one: the answer has to be in your words, not in the question, and findable in that line by the same search that will look for it if Keith gets stuck. An offer with a fault goes back to the model once, with the reason. No day gets more than two jobs unless your words name the day.

After each practice it writes `How the practice went.txt` in the same Box folder: how many windows were lit, when you'd have to be back, where Keith got stuck and why, which jobs are yours to tell him, and which weren't really tested because he never got an answer from the model. It never repeats an answer there, and it never gives that file to Keith.

A schedule runs `bin/due.mjs`, which asks the desk to start a week and ends at once, because Fly.io may refuse to save a Sprite while a command is still running in it.

## Rehearsing without accounts: `tools/pretend/`

A pretend Fly.io on Docker, answering the same calls: a Sprite is a container, a fork is `docker commit` and a new container, network rules are a network with no way out, and `sprite.internal` is a small server with the same access rules. `npm run rehearse` runs the whole thing on real Linux users and files. Its weeks are marked `rehearsal`. A script stands in for the model and a word search for Pinecone, unless you give it the real thing: `PINECONE_API_KEY` (and `PINECONE_INDEX`), `DEEPGRAM_API_KEY`, `GEMINI_API_KEY`. With `--out DIR` it records all 16 weeks for the page.
