# A Week Without You

![A snowy house at night with ten windows, some of them dark. Outside, a hole in the snow in the shape of a person.](web/share.png)

You'd love a week off, but would your house survive it?

This agent copies its whole [Sprite](https://sprites.dev), takes you out of the copy, and lives a week there on the notes you left in Box. A window goes dark for every job only you knew how to do.

**[See it happen](https://DEMO-ADDRESS)** (a minute, with sound) · **[The video](https://VIDEO-ADDRESS)**

## What happens

1. **All year you tell it things.** The new wifi password. Dave the boiler man's number. The word the school asks for at the gate. It helps you run the house.
2. **Now and then it practises.** It saves its own disk and forks itself. Now there are two of it, and both of them know you.
3. **It takes you out of the copy.** You are a real Linux user there, called `you`, and everything you ever said is in your home folder. The copy runs `userdel -r you`.
4. **Keith moves in.** Keith, your brother-in-law, is a new user with nothing but your notes. He has ten jobs to do before Sunday, and when he's stuck he leaves you a voicemail.
5. **You get a house with some dark windows.** Each one shows the useless thing you wrote. *"You know this one!"*
6. **It asks.** *"You told me on 19 March: Dave, 0114 496 0143. Write it down?"* Say yes and it goes in your Box folder, where the people who'll need it can find it. Say no and that window stays dark, because it's nobody's business but yours.

The copy is destroyed every time, whatever happened in it.

## Why it has to be a Sprite

The usual way to test whether other people could cope is to ask an AI to imagine you're gone. This doesn't imagine anything. The computer that knows you is copied, and then you're deleted from it.

| What has to be true | What makes it true |
|---|---|
| The copy is the same computer, down to the last file | **Checkpoint and fork** |
| You're really gone from it | You're a Linux user, so `userdel -r you` takes everything with you. The week stops if `id you` still finds anyone |
| It can never run at home by mistake | A fork copies the disk but not the memory. The home keeps a marker in memory, and `take-you-out` refuses to run where it finds one |
| The copy has never been online, not even for a second | A fork starts asleep. Its **network rules** are set to refuse everything before it first wakes |
| The copy can't look things up in your Box | The Box **connector** only answers Sprites whose name starts `a-week-without-you`. The copy is called `without-you-` and six random letters |
| There's no key in it to find | The model that plays Keith is reached through a connector too, which adds the key outside the Sprite |
| It practises again every few months without being asked | An **automation** wakes the home. It holds a week, leaves you a note in Box about where Keith got stuck, and goes back to sleep |

It tries the internet and your Box from inside the copy at the start of every week, and prints what it got. If either one answers, the week stops.

## Code decides, not the model

A language model is happy to tell you everything went fine, so nobody asks it.

- **Every job is a lock.** Before each practice the right answer is turned into a key (scrypt), and one sentence is sealed with it (AES-256-GCM). *"Connected. The telly, the doorbell and Jonah all come back to life."* You only read that sentence if the lock opened.
- **Keith gets three tries.** He's allowed one thing as root: [`bin/try`](bin/try).
- **He has to point at the line.** No real line from your notes, no go at the lock. That rules out lucky guesses, and things a model happens to know about boilers.
- **The quote on a dark window is really in your notes.** If he makes one up, it's dropped.

What the model does do is read your notes the way a tired brother-in-law would, and complain about them.

The parts worth reading: [`bin/take-you-out`](bin/take-you-out) (49 lines), [`lib/practice.mjs`](lib/practice.mjs) (one week, start to end) and [`lib/standin.mjs`](lib/standin.mjs) (Keith).

## What it can't tell you

- It can only test a job whose answer is something you could write down: a word, a number, a code, a time. It can't tell you whether Keith can bleed a radiator.
- Keith is an AI model reading notes. A real brother-in-law may be better at guessing, or worse at reading.
- Your notes go to Google's Gemini when Keith reads them, and so does what you say at your desk. His voicemails go to Deepgram to be spoken. Nothing else leaves the Sprite.
- The family on the public page is made up. Your own house stays on your private desk, at an address Fly.io only opens for you.

## Try it without signing up for anything

With Docker and Node 22 or newer, as root (it needs port 80):

```bash
npm run rehearse
```

This plays both weeks on a small pretend Fly.io: every Sprite is a container, a fork is a real copy of its disk, the network is really cut, and `userdel` really runs. A short script stands in for the model. Weeks made this way are marked as rehearsals, on the page too.

```bash
npm test
```

There are no packages to install, here or anywhere else in the project.

## Set it up for your own house

You need a Fly.io account, a Box folder with your notes in it as `.txt` files, and keys for Google Gemini and Deepgram, which you can both start using for free. `ORG` is the name of your Fly.io organization.

1. **Make the Sprite.** Its name and its label decide what it may use.

   ```bash
   fly sprites create -o ORG a-week-without-you --label week --skip-console
   ```

2. **Connect four things** in the Fly.io dashboard, and choose which Sprites may use each:

   | Connector | Who may use it |
   |---|---|
   | Box | names that start `a-week-without-you` |
   | Deepgram | names that start `a-week-without-you` |
   | Fly.io's own API, as a custom connector for `https://api.sprites.dev/v1` | names that start `a-week-without-you` |
   | Google Gemini | the label `week`, so that Keith can think inside the copy |

3. **Move in.** In a shell on the Sprite, get the code and run the installer, which makes the user called `you`. The number is the one at the end of your Box folder's address. Add `--demo` to start with the made-up family.

   ```bash
   sudo git clone https://CODE-ADDRESS /opt/week
   ```

   ```bash
   sudo /opt/week/bin/install --box 123456789
   ```

4. **Start it**, in the same shell: first the public page, then your desk.

   ```bash
   sprite-env service register http --port 8080 --protocol http -- sudo /opt/week/bin/start server.mjs
   ```

   ```bash
   sprite-env service register desk --port 8081 --protocol http -- sudo /opt/week/bin/start desk.mjs
   ```

5. **Open your desk**, tell it about your house, and press *Practise a week now*.
6. **Have it practise by itself**, here at nine in the morning on the 27th of March, June, September and December:

   ```bash
   fly sprites automations create -o ORG a-week-without-you practise \
     --cron '0 9 27 3,6,9,12 *' --timezone Europe/London \
     --exec -- /opt/week/bin/node /opt/week/bin/due.mjs
   ```

## What's where

| | |
|---|---|
| `bin/` | what runs as root, at start-up or on a schedule: `install`, `start`, `take-you-out`, `try`, `due.mjs` |
| `lib/` | the agent: the practice week, the locks, Keith, the desk, Fly.io, Box, Gemini, Deepgram |
| `server.mjs`, `web/` | the public page |
| `desk.mjs`, `desk/` | your private desk |
| `demo/` | the made-up family, their notes and what they told the agent |
| `tools/pretend/` | the pretend Fly.io for rehearsals |
| `SPEC.md` | how the parts fit together |
| `test/` | the tests |

Made for Fly.io's Hack-mas, December 2026. [MIT licence](LICENSE).
