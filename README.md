# A Week Without You

![A snowy house at night. Four of its ten windows are dark, each with a useless note on it. Outside there is a gap in the shape of a person.](web/share.png)

**The family told its agent 244 things. It ran their week 16 times without them, and only four sentences were missing from their notes.**

This agent copies its whole [Sprite](https://sprites.dev) and does the ten jobs a house needs in a week. Then it runs `userdel -r you` on the copy, and leaves your brother-in-law Keith to run the house from your Box folder alone.

In these 16 recorded runs — one for every mix of the four lines Keith rang about — writing each line down moves the day you have to come home:

| Written down | You have to be back by (in these 16 runs) |
|---|---|
| Nothing more | Monday at 18:10 |
| The wifi | Tuesday at 19:30 |
| And the engineer | Thursday at 15:15 |
| And the school | Sunday at 09:00 |
| And the safe | not at all this week |

**With you there, all 10 jobs get done. Without you, 6, and you'd have to be back by Monday at 18:10.** Each mix ran once, and you can toggle all 16 combinations on the page.

**[Watch it happen](https://a-week-without-you-canti.sprites.app)** (about two minutes, with sound)

## One week, start to finish

1. **All year, you tell it things.** *"new router. kept the wifi password the same, marmalade-on-toast-41, so nobody has to change anything"*. It helps you run the house.
2. **Every few months it checks how the house would do without you.** It reads the notes in your Box folder, saves its own disk and forks itself. Now there are two of it, and both of them know you.
3. **The copy does the jobs while you're still in it.** You're a real Linux user there, called `you`, and everything you ever told the agent is in your home folder.
4. **It deletes you.** It runs `userdel -r you`, checks that you're gone, and tries every way back to you.
5. **Keith moves in.** He's a new user with the same notes and the same ten jobs. He shows you the lines he goes by. When they let him down, he leaves you a voicemail. *"The note says 'you know this one!' I don't."*
6. **At home, the agent looks for what he needed.** It still has you, so it searches everything you've ever told it, and tries what it finds on the job's lock.
7. **It asks you.** *"You, on 2 February…"* You can have the line saved in your Box folder, where whoever needs it will find it. Or you can tell Keith yourself, because the code to the safe shouldn't be lying about in a text file. Then I won't add it to your shared notes: it stays in your private history, which Keith never gets, and that window stays dark.
8. **Keith goes again**, in a fresh copy, with your better notes. Now you know how long you can be away: *"Be back by Thursday, 15:15, unless you've told him."*

At the end of every week, the agent destroys the copy and checks that it's gone, and clears leftover copies when the home next starts — though like any remote API call, cleanup is best-effort if the host is interrupted mid-run.

## Why you have to be deleted

You could ask a model to pretend it doesn't know your wifi password. You'd never know how well it was pretending.

Here it's the same computer, the same notes, the same jobs and the same model, before and after. What happens in between is [`bin/take-you-out`](bin/take-you-out). It runs `userdel -r you`, and it throws out every other file of yours and every part of the program Keith doesn't need. After that there's nothing left to know, and no way to go and look it up.

Keith even gets the better deal. With you there, the agent has to answer all ten jobs in one go, with a second go at what didn't open. He takes them one at a time and has three tries at each.

| Sprites gives it | What that does here |
|---|---|
| **Checkpoint and fork** | The copy is the whole computer: the same files, the same programs, the same you |
| **Network rules** | They're set to refuse everything while the copy is still asleep |
| **Connectors** | Box and Pinecone only answer Sprites whose name starts `a-week-without-you`, and the copy's starts `without-you-`. Gemini answers both, so Keith can still think. The keys stay outside, so there's none in the copy to find |
| **Automations** | One wakes the home every three months. It holds a week, leaves a report in your Box folder, and goes back to sleep |

Before Keith starts, the copy looks for you, knocks on the internet, on your Box and on Pinecone, and prints what it got. If any of them lets it in, the week stops. If one of them says nothing at all, the week tells you that too, because silence isn't a refusal.

The program that deletes you refuses to run at home. It checks two things: a marker the home keeps in memory, which a fork doesn't copy, and the copy's own name, which the home writes on its disk only for the moment it is saved.

## How you know Keith didn't cheat, or give up too soon

- **Every job is a lock.** When you agree to a job, its answer is made into a key (scrypt) and a sentence is sealed with it (AES-256-GCM). *"Connected. The telly, the doorbell and Jonah all come back to life."* You only get to read that if he opened the lock. The agent keeps the lock and not the answer, so there's no answer sheet for him to find. What he typed in earlier weeks is in your own folder, and goes when you do.
- **He has three tries,** through the one program he may run as root: [`bin/try`](bin/try).
- **He shows his working.** Every line he says he read is checked against your notes, word for word. If the answer is written down somewhere, one of his lines has to have it in. If he worked it out, he needs at least two real lines. He can still be right by luck, but he can't make up where he read it.
- **He reads your notes twice before he rings.** A small model can miss a line, so a second pass cuts down false alarms — though a dark window can still mean Keith got a job wrong rather than that the notes were missing it.
- **What he blames is really there.** If the line he complains about isn't in your notes, it isn't shown. A voicemail that quotes words your notes don't have is thrown away, and he has to think of another.

## A search that ends when a lock opens

*"Mia's waving at me through the glass and I'm not allowed to have her."* Somewhere in a year of messages is the line that would have helped: *"they won't hand mia over at pick-up unless you say PELICAN"*. The only word worth searching for that they share is Mia's name, and that's in 25 other lines. The form asks for a collection word, and the line that has *collection* in it is about ten pounds for somebody at work.

Everything you tell the agent goes into a [Pinecone](https://www.pinecone.io) index, once for its words and once for its meaning. When Keith gets stuck it searches for three things at once: what he said, the job he's facing, and what the form asks for. That makes six lists, and a line counts for the best place it got in any of them. Then the agent tries what the lines say on the lock, likeliest first.

Most searches end with the closest match. This one ends with the line that works.

Is it worth all that? Within three tries at each lock, the agent opens **31 of 40** locks without Pinecone and **39 of 40** with it (and the 40th on the fourth try). Here are all 40 voicemails about four of the jobs, looked up among 244 lines in six ways. After the search every way gets the same: its first fifteen lines, tried on the same lock in the same order.

| The lock is open | At the first try | Within three | Within ten | School voicemails, within ten tries |
|---|---|---|---|---|
| The agent without Pinecone | 30 | 31 | 31 | 1 of 10 |
| **The agent (with Pinecone)** | 26 | **39** | **40** | **10 of 10** |
| One search, by its words | 15 | 21 | 28 | 2 of 10 |
| One search, by its meaning | 23 | 29 | 34 | 10 of 10 |
| One search, both added up | 21 | 28 | 33 | 5 of 10 |
| The agent's three searches, all added up | 25 | 30 | 30 | 0 of 10 |

The top two rows are the fair comparison: without Pinecone the agent goes by words alone on its own disk — plenty for the wifi, and only once in ten within ten tries at the school gate. Adding six ranked lists together buries a line only one query can see: nobody "collects" Mia. Taking each line's best rank across all six lists keeps that signal alive.

The voicemails are in [`tools/voicemails.json`](tools/voicemails.json). An AI model wrote them from Keith's instructions and the notes, and wasn't told how the search works. You can repeat the test in your own Pinecone project, where it makes one small index:

```bash
PINECONE_API_KEY=your-key node tools/measure-search.mjs
```

It's a made-up year and only four locks, so it tells you about this house and not about yours.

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

The page plays a recorded first week, then the recorded week for whatever you saved. There are four lines to save or not, which makes 15 second weeks. (If you save nothing, there's nothing new to practise.) `node tools/pretend/rehearse.mjs --out DIR` records them all.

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

2. **Connect four things** in the Fly.io dashboard, and choose which Sprites may use each:

   | Connector | Who may use it |
   |---|---|
   | Box | names that start `a-week-without-you` |
   | Pinecone, with a key that may create indexes | names that start `a-week-without-you` |
   | Deepgram | names that start `a-week-without-you` |
   | Google Gemini | the label `week`, so that Keith can think inside the copy |

3. **Move in.** In a shell on the Sprite, get the code and run the installer, which makes the user called `you`. The number is the one at the end of your Box folder's address.

   ```bash
   sudo git clone https://github.com/Sid-V5/a-week-without-you /opt/week
   ```

   ```bash
   sudo /opt/week/bin/install --box 123456789
   ```

   To start with the made-up family instead, add `--demo`, and put their notes in a new, empty Box folder:

   ```bash
   sudo -u you /opt/week/bin/node /opt/week/bin/fill-box.mjs
   ```

4. **Give it a key to Fly.io**, so that it can copy itself. Fly.io refuses connectors that lead to its own API, so this one lives in your folder, which is deleted from the copy before Keith arrives. Make it at `fly.io/dashboard/ORG/sprites/tokens`, then paste it, press Enter and then Ctrl+D:

   ```bash
   sudo -u you sh -c 'umask 077; cat > /home/you/sprites-token'
   ```

5. **Start it**, in the same shell: first the public page, then your desk.

   ```bash
   sprite-env service register http --port 8080 --protocol http -- sudo /opt/week/bin/start server.mjs
   ```

   ```bash
   sprite-env service register desk --port 8081 --protocol http -- sudo /opt/week/bin/start desk.mjs
   ```

6. **Open your desk.** It asks about your house, one thing at a time, and offers to make jobs of your answers. Once you've agreed to a few, press *Practise a week now*. Both pages start out private. Your desk should stay that way. The public page only ever shows the made-up family, and with them moved in you can open it to everyone:

   ```bash
   fly sprites config update -o ORG a-week-without-you --url-auth public
   ```

7. **Have it practise by itself**, here at nine in the morning on the 27th of March, June, September and December:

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
