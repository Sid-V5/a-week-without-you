# A Week Without You

![A snowy house at night. Four of its ten windows are dark, each with a useless note on it. Outside there is a gap in the shape of a person.](web/share.png)

**Could Keith, your brother-in-law, run your house from your notes? He means well.**

This agent finds out. It copies its whole [Sprite](https://sprites.dev), deletes you from the copy, and leaves Keith there for a week with the notes from your Box folder. A window goes dark for every job only you knew how to do.

**[Watch it happen](https://DEMO-ADDRESS)** (under two minutes, with sound) · **[The video](https://VIDEO-ADDRESS)**

## One week, start to finish

1. **All year, you tell it things.** *"new router. kept the wifi password the same, marmalade-on-toast-41, so nobody has to change anything"*. It helps you run the house.
2. **Every few months it checks how the house would do without you.** It reads the notes in your Box folder, saves its own disk and forks itself. Now there are two of it, and both of them know you.
3. **It deletes you from the copy.** You're a real Linux user there, called `you`, and everything you ever told it is in your home folder. It runs `userdel -r you`.
4. **Keith moves in.** He's a new user with your notes and ten jobs to do before Sunday. He shows you the lines he goes by. When they let him down, he leaves you a voicemail. *"The note says 'you know this one!' I don't."*
5. **It asks you.** *"You told me on 2 February…"* You can have the line saved in your Box folder, where whoever needs it will find it. Or you can tell Keith yourself, because the code to the safe shouldn't be lying about in a text file.
6. **Keith goes again**, in a fresh copy, with whatever you decided.

Every copy is destroyed, whatever happened in it. If the home itself stops half way, it clears up when it next starts.

## Why you have to be deleted

You could ask a model to pretend it doesn't know your wifi password. You'd have to take its word for it.

Here there's nothing left to know. What you told it, the right answers and the past weeks are all off the disk before Keith gets in, and the copy has no way to go and look them up.

| Sprites gives it | What that does here |
|---|---|
| **Checkpoint and fork** | The copy is the whole computer: the same files, the same programs, the same you |
| **Network rules** | They're set to refuse everything while the copy is still asleep |
| **Connectors** | Box only answers Sprites whose name starts `a-week-without-you`, and the copy's starts `without-you-`. Gemini answers both, so Keith can still think. The keys stay outside, so there's none in the copy to find |
| **Automations** | One wakes the home every three months. It holds a week, leaves a report in your Box folder, and goes back to sleep |

Before Keith starts, the copy knocks on the internet and on your Box, and prints what it got. If either one lets it in, the week stops.

The program that deletes you is [`bin/take-you-out`](bin/take-you-out), and it refuses to run at home. It checks two things: a marker the home keeps in memory, which a fork doesn't copy, and the copy's own name, which the home writes on its disk only for the moment it is saved.

## How you know Keith didn't cheat

- **Every job is a lock.** Before each week, the right answer is made into a key (scrypt) and a sentence is sealed with it (AES-256-GCM). *"Connected. The telly, the doorbell and Jonah all come back to life."* You only get to read that if he opened the lock.
- **He has three tries,** through the one program he may run as root: [`bin/try`](bin/try).
- **He shows his working.** Every line he says he read is checked against your notes, word for word. If the answer is written down somewhere, one of his lines has to have it in. If he worked it out, he needs at least two. He can still be right by luck, but he can't make up where he read it.
- **What he blames is really there.** If the line he complains about isn't in your notes, it isn't shown.

The parts worth reading: [`bin/take-you-out`](bin/take-you-out), [`lib/practice.mjs`](lib/practice.mjs) (one week, start to end) and [`lib/standin.mjs`](lib/standin.mjs) (Keith).

## What it can't tell you

- It can only test a job whose answer can be written down: a word, a number, a code, a time. It can't tell you whether Keith can bleed a radiator.
- Keith is an AI model reading notes. A real brother-in-law may be better at guessing, or worse at reading.
- Your notes go to Google's Gemini when Keith reads them, and so does what you say at your desk. His voicemails go to Deepgram to be spoken.
- The family on the public page is made up. Your own house stays on your private desk, at an address Fly.io only opens for you.

## Run it here, with no accounts

With Docker and Node 22 or newer, as root (it needs port 80):

```bash
npm run rehearse
```

This plays both weeks on a small pretend Fly.io: every Sprite is a container, a fork is a real copy of its disk, the network is really cut, and `userdel` really runs. A short script stands in for the model. Weeks made this way are marked as rehearsals, on the page too.

```bash
npm test
```

There are no packages to install, here or anywhere else in the project.

## Move it into your own house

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

5. **Open your desk**, tell it about your house, and press *Practise a week now*. Both pages start out private. Your desk should stay that way. The public page only ever shows the made-up family, and with them moved in you can open it to everyone:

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
| `bin/` | what runs as root, at start-up or on a schedule: `install`, `start`, `take-you-out`, `try`, `due.mjs` |
| `lib/` | the agent: the practice week, the locks, Keith, the desk, Fly.io, Box, Gemini, Deepgram |
| `server.mjs`, `web/` | the public page |
| `desk.mjs`, `desk/` | your private desk |
| `demo/` | the made-up family, their notes and what they told the agent |
| `tools/pretend/` | the pretend Fly.io for rehearsals |
| `SPEC.md` | how the parts fit together |
| `test/` | the tests |

Made for Fly.io's Hack-mas, December 2026. [MIT licence](LICENSE).
