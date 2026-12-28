# A Week Without You

![A snowy house at night. Four of its ten windows are dark, each with a useless note on it. Outside there is a gap in the shape of a person.](web/share.png)

**Could Keith, your brother-in-law, run your house from your notes? He means well.**

This agent finds out. It copies its whole [Sprite](https://sprites.dev) and does the ten jobs a house needs in a week. Then it deletes you from the copy and has to do them all again, as Keith, with the notes from your Box folder and nothing else.

**With you there, it does 10 of 10. Without you, 6.** The other four were only in your head.

**[Watch it happen](https://DEMO-ADDRESS)** (about two minutes, with sound) · **[The video](https://VIDEO-ADDRESS)**

## One week, start to finish

1. **All year, you tell it things.** *"new router. kept the wifi password the same, marmalade-on-toast-41, so nobody has to change anything"*. It helps you run the house.
2. **Every few months it checks how the house would do without you.** It reads the notes in your Box folder, saves its own disk and forks itself. Now there are two of it, and both of them know you.
3. **The copy does the jobs while you're still in it.** You're a real Linux user there, called `you`, and everything you ever told the agent is in your home folder.
4. **It deletes you.** It runs `userdel -r you`, checks that you're gone, and tries every way back to you.
5. **Keith moves in.** He's a new user with the same notes and the same ten jobs. He shows you the lines he goes by. When they let him down, he leaves you a voicemail. *"The note says 'you know this one!' I don't."*
6. **At home, the agent looks for what he needed.** It still has you, so it searches everything you've ever told it, and tries what it finds on the job's lock.
7. **It asks you.** *"You, on 2 February…"* You can have the line saved in your Box folder, where whoever needs it will find it. Or you can tell Keith yourself, because the code to the safe shouldn't be lying about in a text file.
8. **Keith goes again**, in a fresh copy, with whatever you decided.

Every copy is destroyed, whatever happened in it. If the home itself stops half way, it clears up when it next starts.

## Why you have to be deleted

You could ask a model to pretend it doesn't know your wifi password. You'd never know how well it was pretending.

Here it's the same copy, the same notes, the same jobs and the same model, before and after. What happens in between is `userdel -r you`. After that there's nothing left to know, and no way to go and look it up.

| Sprites gives it | What that does here |
|---|---|
| **Checkpoint and fork** | The copy is the whole computer: the same files, the same programs, the same you |
| **Network rules** | They're set to refuse everything while the copy is still asleep |
| **Connectors** | Box and Pinecone only answer Sprites whose name starts `a-week-without-you`, and the copy's starts `without-you-`. Gemini answers both, so Keith can still think. The keys stay outside, so there's none in the copy to find |
| **Automations** | One wakes the home every three months. It holds a week, leaves a report in your Box folder, and goes back to sleep |

Before Keith starts, the copy looks for you, for the internet, for your Box and for Pinecone, and prints what it got. If any of them answers, the week stops.

The program that deletes you is [`bin/take-you-out`](bin/take-you-out), and it refuses to run at home. It checks two things: a marker the home keeps in memory, which a fork doesn't copy, and the copy's own name, which the home writes on its disk only for the moment it is saved.

## How you know Keith didn't cheat, or give up too soon

- **Every job is a lock.** When you agree to a job, its answer is made into a key (scrypt) and a sentence is sealed with it (AES-256-GCM). *"Connected. The telly, the doorbell and Jonah all come back to life."* You only get to read that if he opened the lock. The agent keeps the lock and not the answer, so there's no answer sheet to find, in the copy or at home.
- **He has three tries,** through the one program he may run as root: [`bin/try`](bin/try).
- **He shows his working.** Every line he says he read is checked against your notes, word for word. If the answer is written down somewhere, one of his lines has to have it in. If he worked it out, he needs at least two. He can still be right by luck, but he can't make up where he read it.
- **He reads your notes twice before he rings.** A small model can miss a line. This way a dark window is the notes' fault, and not his.
- **What he blames is really there.** If the line he complains about isn't in your notes, it isn't shown. A voicemail that quotes words your notes don't have is thrown away, and he has to think of another.

## A search that ends when a lock opens

*"Mia's waving at me through the glass and I'm not allowed to have her."* Somewhere in a year of messages is the line that would have helped: *"they won't hand mia over at pick-up unless you say PELICAN"*. The only word worth searching for that they share is Mia's name, and that's in 25 other lines.

Everything you tell the agent goes into a [Pinecone](https://www.pinecone.io) index, once for its words and once for its meaning. When Keith gets stuck it searches for three things at once: what he said, the job he's facing, and what the form asks for. A line counts for the best place it got in any of those lists. Then the agent tries what the lines say on the lock, likeliest first.

Most searches end with the closest match. This one ends with the line that works.

| 40 voicemails, 244 lines, four locks | The right line comes first | It's in the first five |
|---|---|---|
| One search by its words | 7 | 17 |
| One search by its meaning | 17 | 31 |
| One search by both, added up | 13 | 27 |
| **Three searches at once, until the lock opens** | **All 40 opened, in four tries at most** | |

The voicemails are in [`tools/voicemails.json`](tools/voicemails.json). An AI model wrote them from Keith's instructions and the notes, and wasn't told how the search works. You can repeat the test in your own Pinecone project, where it makes one small index:

```bash
PINECONE_API_KEY=your-key node tools/measure-search.mjs
```

It's a made-up year and four questions, so take it as a fair test of this house and not of yours. If Pinecone is down, the agent goes by words alone on its own disk.

The parts worth reading: [`bin/take-you-out`](bin/take-you-out), [`lib/practice.mjs`](lib/practice.mjs) (one week, start to end), [`lib/standin.mjs`](lib/standin.mjs) (Keith) and [`lib/lookback.mjs`](lib/lookback.mjs) (the search and the lock).

## What it can't tell you

- It can only test a job whose answer can be written down: a word, a number, a code, a time. It can't tell you whether Keith can bleed a radiator.
- Keith is an AI model reading notes. A real brother-in-law may be better at guessing, or worse at reading.
- Your notes go to Google's Gemini when they're read, and so does what you say at your desk. What you tell the agent is kept in your Pinecone index as well as on its own disk. Keith's voicemails go to Deepgram to be spoken.
- With a free Gemini key, [Google's terms](https://ai.google.dev/gemini-api/terms) let it use what you send to improve its products. For a real house, use a paid key or change the codes first. Keith gets stuck in the same places.
- The family on the public page is made up. Your own house stays on your private desk, at an address Fly.io only opens for you.

## Run it here, with no accounts

With Docker and Node 22 or newer, as root (it needs port 80):

```bash
npm run rehearse
```

This plays two weeks on a small pretend Fly.io: every Sprite is a container, a fork is a real copy of its disk, the network is really cut, and `userdel` really runs. A short script stands in for the model, and a simple word search for Pinecone. Weeks made this way are marked as rehearsals, on the page too.

The page plays a recorded first week, then the recorded week for whatever you answered. There are 16 ways to answer, so there are 17 weeks, and `node tools/pretend/rehearse.mjs --out DIR` records them all.

```bash
npm test
```

There are no packages to install, here or anywhere else in the project.

## Move it into your own house

You need a Fly.io account, a Box folder with your notes in it as `.txt` files, and keys for Google Gemini, Pinecone and Deepgram, which you can all start using for free. `ORG` is the name of your Fly.io organization.

1. **Make the Sprite.** Its name and its label decide what it may use.

   ```bash
   fly sprites create -o ORG a-week-without-you --label week --skip-console
   ```

2. **Connect five things** in the Fly.io dashboard, and choose which Sprites may use each:

   | Connector | Who may use it |
   |---|---|
   | Box | names that start `a-week-without-you` |
   | Pinecone, with a key that may create indexes | names that start `a-week-without-you` |
   | Deepgram | names that start `a-week-without-you` |
   | Fly.io's own API, as a custom connector for `https://api.sprites.dev/v1` | names that start `a-week-without-you` |
   | Google Gemini | the label `week`, so that Keith can think inside the copy |

3. **Move in.** In a shell on the Sprite, get the code and run the installer, which makes the user called `you`. The number is the one at the end of your Box folder's address.

   ```bash
   sudo git clone https://CODE-ADDRESS /opt/week
   ```

   ```bash
   sudo /opt/week/bin/install --box 123456789
   ```

   To start with the made-up family instead, add `--demo`, and put their notes in a new, empty Box folder:

   ```bash
   sudo -u you /opt/week/bin/node /opt/week/bin/fill-box.mjs
   ```

4. **Start it**, in the same shell: first the public page, then your desk.

   ```bash
   sprite-env service register http --port 8080 --protocol http -- sudo /opt/week/bin/start server.mjs
   ```

   ```bash
   sprite-env service register desk --port 8081 --protocol http -- sudo /opt/week/bin/start desk.mjs
   ```

5. **Open your desk.** It asks about your house, one thing at a time, and offers to make jobs of your answers. Once you've agreed to a few, press *Practise a week now*. Both pages start out private. Your desk should stay that way. The public page only ever shows the made-up family, and with them moved in you can open it to everyone:

   ```bash
   fly sprites config update -o ORG a-week-without-you --url-auth public
   ```

6. **Have it practise by itself**, here at nine in the morning on the 27th of March, June, September and December:

   ```bash
   fly sprites automations create -o ORG a-week-without-you practise \
     --cron '0 9 27 3,6,9,12 *' --timezone Europe/London \
     --exec -- /opt/week/bin/node /opt/week/bin/due.mjs
   ```

## Where things are

| | |
|---|---|
| `bin/` | what runs as root, at start-up or on a schedule: `install`, `start`, `take-you-out`, `try`, `due.mjs`. `record.mjs` records the weeks for the page |
| `lib/` | the agent: the practice week, the locks, Keith, the search, the desk, Fly.io, Box, Pinecone, Gemini, Deepgram |
| `server.mjs`, `web/` | the public page |
| `desk.mjs`, `desk/` | your private desk |
| `demo/` | the made-up family, their notes and what they told the agent |
| `tools/pretend/` | the pretend Fly.io for rehearsals |
| `tools/measure-search.mjs` | the test of the search |
| `SPEC.md` | how the parts fit together |
| `test/` | the tests |

Made for Fly.io's Hack-mas, December 2026. [MIT licence](LICENSE).
