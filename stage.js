// Draws the street and acts out a week, one event at a time.
import { cutLine, folder, padlock, sticky, street, tag, you, yourTag } from './art.js';
import { beats, sounds, speak } from './sound.js';
import { backBy, gist, inWords, marked, moment, seconds, startsBig, startsSmall } from './words.js';

const $ = (selector, root = document) => root.querySelector(selector);
const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' });
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const upright = matchMedia('(max-width: 760px), (max-width: 1100px) and (orientation: portrait)');
const YOURS = 'what you told me'; // where an answer came from, when it wasn't in a note
const FIRST = 'First, the same jobs with you still there.';
const doors = { you: 'No you', internet: 'No internet', box: 'No Box', memory: 'No Pinecone' };

export class Stage {
  constructor(week) {
    this.week = week;
    this.jobs = week.jobs.map((job) => ({ ...job, label: `${moment(job.at).weekday}: ${job.short}` }));
    this.body = document.body.classList;
    this.phone = $('.phone');
    this.calls = $('.calls');
    this.chat = $('.chat');
    this.caption = $('.caption');
    this.lines = $('.lines');
    this.typed = $('.typed');
    this.box = $('.box');
    $('.box-folder').innerHTML = folder;
    this.told = []; // the jobs you'll tell him about yourself
    this.slowly();
    this.draw();
  }

  job(id) {
    return this.jobs.find((job) => job.id === id);
  }

  // Waiting, and skipping the wait

  slowly() {
    this.fast = false;
    this.hurried = new Promise((resolve) => { this.hurry = () => { this.fast = true; this.hush(); resolve(); }; });
  }

  wait(ms) {
    return this.fast ? undefined : Promise.race([new Promise((done) => setTimeout(done, ms)), this.hurried]);
  }

  sound(name, ...rest) {
    if (!this.fast) sounds[name](...rest);
  }

  move(element, frames, options) {
    return this.fast || calm ? undefined : Promise.race([element.animate(frames, { fill: 'none', ...options }).finished, this.hurried]);
  }

  say(text) {
    this.caption.classList.remove('heard');
    this.caption.textContent = text;
  }

  // Drawing

  draw() {
    const narrow = upright.matches;
    const columns = narrow ? 3 : 5;
    const art = street(this.jobs.map((job) => ({ ...job, label: narrow ? job.short : job.label })), columns);
    const box = `viewBox="0 0 ${art.width} ${art.height}"`;
    const [x, y, size] = art.person;
    $('.picture').innerHTML = `<svg class="street" ${box} role="img" aria-label="A house in the snow with ${this.jobs.length} windows, one for each job.">${art.svg}</svg>
      <div class="stamps" aria-hidden="true"></div><div class="tape" aria-hidden="true"></div><p class="printed"></p><p class="verdict" hidden></p>
      <svg class="doll" ${box} aria-hidden="true"><g transform="translate(${x} ${y}) scale(${size})"><g class="doll-cut"><path d="${cutLine}" fill="#fff" stroke="#fff" stroke-width="9" stroke-linejoin="round"/>${you}</g></g></svg>`;
    // The small picture of the real house uses the same drawing, so its parts need names of their own.
    $('.real-picture').innerHTML = `<svg class="street" ${box}>${art.svg.replaceAll(/(id="|url\(#)(\w)/g, '$1real-$2')}</svg>`;
    this.picture = $('.picture');
  }

  window(job) {
    return $(`.window[data-job="${job}"]`, this.picture);
  }

  /** The jobs that are still dark (excluding jobs Keith never answered, which weren't tested). */
  open() {
    return this.jobs.filter(({ id }) => {
      const cls = this.window(id).classList;
      return cls.contains('dark') && !cls.contains('untested');
    });
  }

  /** Every light on, and nothing on the walls. */
  clean() {
    for (const window of this.picture.querySelectorAll('.window')) window.setAttribute('class', 'window');
    for (const paper of this.picture.querySelectorAll('.sticky, .tag')) paper.replaceChildren();
    $('.stamps').replaceChildren();
    $('.tape').classList.remove('on');
    $('.verdict').hidden = true;
    this.calls.replaceChildren();
    this.talk(false);
    this.body.remove('without', 'cutting', 'toss', 'leaving', 'gone', 'arriving');
    this.clock(new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), new Date().toTimeString().slice(0, 5));
    this.weekday = undefined;
    this.hush();
    this.wipe();
    this.say('');
  }

  /** Takes the last job's lines and answer off the edge of the picture. */
  wipe() {
    this.lines.replaceChildren();
    this.typed.hidden = true;
  }

  /** What the Box folder says underneath. */
  label(...lines) {
    $('.box-label').replaceChildren(...lines.map((line) => make('span', '', line)));
  }

  /** Your phone shows either Keith's calls or your agent talking to you. */
  talk(on) {
    this.phone.classList.toggle('asking', on);
    this.calls.hidden = on;
    this.chat.hidden = !on;
    this.chat.replaceChildren();
  }

  /** Something new in the talk, which stays scrolled to the end. What has gone up fades out at the top. */
  add(...parts) {
    this.chat.append(...parts);
    this.chat.scrollTop = this.chat.scrollHeight;
    this.chat.classList.toggle('more', this.chat.scrollTop > 1);
  }

  /** Your phone shows the real time until the practice week begins. */
  clock(day, time) {
    const shown = upright.matches
      ? String(day).replace(/^(\w{3})\w+\s+(\d+)\s+(\w{3})\w*$/, '$1 $2 $3')
      : day;
    $('.phone-day').textContent = shown;
    $('.phone-clock').textContent = time;
  }

  // Acting out the events

  /** The date in the corner of the print, as on an old photograph: when this week really ran. */
  dated(started, live) {
    const time = new Date(started);
    $('.printed').textContent = `${live ? 'live ' : ''}${time.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} ${time.toTimeString().slice(0, 5)}`;
  }

  /**
   * `source.next()` gives the next event, or undefined when the week is over. `stuck` is called after each
   * of Keith's voicemails, and the week waits for it. `quick` is for the week after, when everything you've
   * already seen goes faster. Gives false if the week stopped early.
   */
  async play(source, { quick = false, stuck } = {}) {
    let count = 0;
    let known = false; // you've seen him do one, so only the surprising ones are shown in full from then on
    let brief = false;
    let stopped;
    for (let event; (event = await source.next()); ) {
      switch (event.type) {
        case 'read': await this.read(event, quick); break;
        case 'written': await this.written(event); break;
        case 'saved': this.say('Everything is saved. Now for the copy.'); break;
        case 'copied': await this.copied(event, quick); break;
        case 'offline': this.say("The copy can't reach the internet. Waking it up."); break;
        case 'woke': if (!quick) this.say(FIRST); break;
        case 'together': await this.together(event); break;
        case 'gone': await this.gone(event, quick); break;
        case 'check': await this.check(event, quick); break;
        case 'arrived': await this.arrived(quick); break;
        case 'start': await this.start(this.job(event.job), quick, known); break;
        case 'try':
          if (this.told.includes(event.job)) break; // he can't know it yet
          brief = known && event.opens && event.left === 2 && event.from.length < 3; // right first time, and nothing to work out
          if (!brief) await this.tried(event, quick);
          break;
        case 'lit': await this.lit(event, count++, quick, brief); known = !quick; break;
        case 'dark': await this.dark(event); if (event.call) await stuck?.(event); count++; break;
        case 'over': await (quick ? this.total() : this.over(event)); break;
        case 'bye': await this.bye(event); break;
        case 'failed': this.hush(); this.wipe(); this.say(stopped = event.error); break;
        case 'destroyed': if (stopped) this.say(`${stopped} The copy has been deleted.`); break;
        default:
      }
    }
    return !stopped;
  }

  /** Your notes come out of your Box folder, one for each window. */
  async read({ files }, quick) {
    if (!files) this.say("Box didn't answer, so these are the notes it read last.");
    else if (quick) this.say(`The same ${inWords(files)} notes again, from your Box folder.`);
    else {
      this.say(`${startsBig(inWords(files))} notes, from your Box folder.`);
      this.label(`${files} notes`);
    }
    if (!quick) await this.wait(250);
    this.fly(Math.min(files ?? this.jobs.length, this.jobs.length), quick);
    await this.wait(quick ? 1100 : 1500);
  }

  /** The second time round, the lines you agreed to are in Box too. */
  async written({ file, lines }) {
    const yours = `your ${lines.length === 1 ? 'new line' : `${inWords(lines.length)} new lines`}`;
    this.say(file ? `And one more: ${file}, with ${yours}.` : `Box couldn't save ${yours}, so only the copy will have ${lines.length === 1 ? 'it' : 'them'}.`);
    this.sound('write');
    await this.wait(1300);
  }

  fly(sheets, quick) {
    if (this.fast || calm) return;
    const from = $('svg', this.box).getBoundingClientRect();
    const windows = [...this.picture.querySelectorAll('.window .light')];
    for (let i = 0; i < sheets; i++) {
      const to = windows[i].getBoundingClientRect();
      const sheet = make('i', 'flying');
      Object.assign(sheet.style, { left: `${from.left + from.width / 2 - 13}px`, top: `${from.top + from.height * 0.2}px` });
      document.body.append(sheet);
      const [x, y] = [to.left + to.width / 2 - from.left - from.width / 2, to.top + to.height / 2 - from.top - from.height * 0.2];
      const delay = i * (quick ? 45 : 95);
      setTimeout(() => this.sound('sheet'), delay);
      const flight = sheet.animate([
        { transform: 'none', opacity: 1 },
        { transform: `translate(${x * 0.45}px, ${y * 0.5 - 90}px) rotate(${i % 2 ? 200 : -160}deg)`, opacity: 1, offset: 0.5 },
        { transform: `translate(${x}px, ${y}px) rotate(${i % 2 ? 350 : -370}deg) scale(.6)`, opacity: 1 },
      ], { duration: quick ? 480 : 720, delay, easing: 'ease-in-out' });
      flight.finished.finally(() => sheet.remove());
    }
  }

  async copied(event, quick) {
    const sheet = $('.sheet');
    const real = $('.real');
    this.sound('scan');
    const sweep = this.move($('.scan'), [{ transform: 'translateX(-30vw)', opacity: 1 }, { transform: 'translateX(105vw)', opacity: 1 }], { duration: quick ? 650 : 1000, easing: 'ease-in-out' });
    await this.wait(quick ? 330 : 520);
    const from = $('.street', sheet).getBoundingClientRect();
    this.body.add('print', 'with-phone');
    document.body.dataset.scene = 'week';
    this.sound('print');
    if (!quick) {
      const to = $('.street', real).getBoundingClientRect();
      this.move(real, [{ transform: `translate(${from.left - to.left}px, ${from.top - to.top}px) scale(${from.width / to.width})`, opacity: 1 }, { transform: 'none', opacity: 1 }], { duration: 900, easing: 'cubic-bezier(.5, 0, .2, 1)' });
    }
    this.move(sheet, [{ scale: 0.96 }, { scale: 1.05 }, { scale: 1 }], { duration: 700, easing: 'ease-out' });
    this.say(`Now there are two. The copy took ${seconds(event.took)} seconds.`);
    await sweep;
    await this.wait(quick ? 150 : 950);
  }

  /** The jobs with you still there. What you've told the agent counts as well as your notes, and it shows. */
  async together({ lit, dark, skipped }) {
    this.compared = !skipped;
    if (skipped) {
      this.say("The part with you still there didn't work this time.");
      return this.wait(1800);
    }
    this.say(FIRST);
    await this.wait(450);
    for (const [i, { job, note }] of lit.entries()) {
      const window = this.window(job);
      $('.tag', window).innerHTML = note === YOURS ? yourTag : tag(note);
      window.setAttribute('class', 'window done glad');
      this.sound('tick', i);
      await this.wait(105);
    }
    this.say(`With you there, it does ${lit.length} of ${lit.length + dark.length}.`);
    await this.wait(1200);
  }

  /** You are cut out of the picture, and the house turns out to have been running on you. */
  async gone(event, quick) {
    const tape = $('.tape');
    this.say(quick ? 'Deleting you from the copy.' : this.compared ? 'Now the same again without you.' : 'Now without you.');
    if (!this.fast && !calm) await this.cut(quick ? 600 : 1400);
    this.body.remove('cutting');
    this.body.add('without');
    this.move($('.doll-cut'), [
      { transform: 'none', opacity: 1 },
      { transform: 'translate(-26px, -46px) rotate(-7deg)', opacity: 1, offset: 0.35, easing: 'ease-in' },
      { transform: 'translate(-330px, 640px) rotate(-52deg)', opacity: 1 },
    ], { duration: quick ? 700 : 1150, easing: 'ease-out' });
    tape.textContent = event.ran;
    tape.classList.add('on');
    this.sound('tape');
    await this.wait(quick ? 150 : 450);
    for (const window of this.picture.querySelectorAll('.window')) window.setAttribute('class', 'window dark');
    this.sound('power');
    this.say('Everything you ever told it is gone.');
    await this.wait(quick ? 250 : 1350);
  }

  /** The scissors go round the line, and the dots appear behind them. */
  cut(length) {
    const path = $('.hole path', this.picture);
    const reveal = $('.cut', this.picture);
    const scissors = $('.scissors', this.picture);
    const whole = path.getTotalLength();
    this.body.add('cutting');
    let snip = 0;
    return new Promise((done) => {
      const began = performance.now();
      const step = (time) => {
        const part = this.fast ? 1 : Math.min(1, Math.max(0, (time - began) / length));
        const here = path.getPointAtLength(part * whole);
        const ahead = path.getPointAtLength(Math.min(whole, part * whole + 6));
        reveal.setAttribute('stroke-dashoffset', String(1.02 * (1 - part)));
        scissors.setAttribute('transform', `translate(${here.x} ${here.y}) rotate(${(Math.atan2(ahead.y - here.y, ahead.x - here.x) * 180) / Math.PI})`);
        if (time - began > snip * 250) { snip++; this.sound('snip'); }
        if (part < 1) requestAnimationFrame(step);
        else { reveal.setAttribute('stroke-dashoffset', '0'); done(); }
      };
      requestAnimationFrame(step);
    });
  }

  async check(event, quick) {
    if (!event.refused) return;
    this.sound('stamp');
    $('.stamps').append(make('span', 'stamp', doors[event.what]));
    this.say('It tries every way back to you.');
    await this.wait(quick ? 110 : 400);
  }

  async arrived(quick) {
    const { name } = this.week.standin;
    this.say(quick ? `${name} moves back in.` : `${name} moves in, with your notes and nothing else.`);
    const keith = $('.keith-arrives', this.picture);
    const time = quick ? 900 : 1700;
    const steps = 9;
    const frames = Array.from({ length: steps + 1 }, (_, i) => ({ transform: `translate(${(keith.dataset.far * (i - steps)) / steps}px, ${i % 2 ? -9 : 0}px) rotate(${i % 2 ? 2 : -2}deg)` }));
    for (let i = 1; i < 7 && !this.fast; i++) setTimeout(() => this.sound('step'), (i * time) / steps);
    this.body.add('arriving');
    await this.move(keith, frames, { duration: time });
    this.body.remove('arriving');
  }

  async newDay() {
    this.move($('.daylight', this.picture), [{ opacity: 0 }, { opacity: 0.55 }, { opacity: 0 }], { duration: 620 });
    await this.wait(260);
  }

  async start(job, quick, known) {
    const { weekday, clock, date, part } = moment(job.at);
    this.wipe();
    if (weekday !== this.weekday) await this.newDay();
    this.weekday = weekday;
    this.clock(upright.matches ? `${weekday.slice(0, 3)} ${date.replace(/(\w{3})\w+$/, '$1')}` : `${weekday} ${date}`, clock);
    this.say(`${part}. ${job.title}.`);
    this.window(job.id).classList.add('busy');
    this.sound('pop');
    if (job.icon === 'bell') this.ring();
    await this.wait(quick ? 320 : known ? 620 : 850);
  }

  /** The burglar alarm goes on until somebody does something about it. */
  ring() {
    if (this.fast) return;
    this.sound('alarm');
    this.ringing = setInterval(() => this.sound('alarm'), 520);
  }

  hush() {
    clearInterval(this.ringing);
  }

  /** The lines he found, what he types, and whether the lock opens. */
  async tried({ job, from, answer, opens, left }, quick) {
    const { asks } = this.job(job);
    const value = asks.map(({ key }) => answer[key]).join(', ');
    const lines = from.map(({ note, quote }) => ({ note, ...gist(quote, value, from.length > 2 ? 40 : 75) }))
      .filter(({ text }, i, all) => all.findIndex((line) => line.text === text) === i).slice(0, 4);
    this.wipe();
    this.say(`He reads ${lines.map(({ text }) => `“${text}”`).join(' and ')}. He types ${value}.`);
    this.caption.classList.add('heard'); // the same thing is drawn beside it
    this.lines.dataset.many = lines.length;
    for (const line of lines) {
      this.lines.append(this.slip(line));
      this.sound('slap');
      const words = line.text.split(/\s+/).length;
      await this.wait(quick ? 130 : Math.min(1500, Math.max(650, words * (lines.length > 1 ? 170 : 130))));
    }
    await this.type(asks[0].label, value, quick);
    this.typed.classList.add(opens ? 'open' : 'wrong');
    this.sound(opens ? 'unlock' : 'wrong');
    if (!opens) $('small', this.typed).textContent = left ? `Wrong. ${startsBig(inWords(left))} ${left === 1 ? 'try' : 'tries'} left` : 'Wrong. No tries left';
    await this.wait(opens ? 280 : 1300);
  }

  /** One line of a note, with the part that gave him the answer underlined. */
  slip({ note, text, mark }) {
    const paper = make('p', 'line');
    paper.append(make('b', '', note), text.slice(0, mark?.[0] ?? text.length));
    if (mark) paper.append(make('mark', '', text.slice(...mark)), text.slice(mark[1]));
    return paper;
  }

  async type(label, value, quick) {
    this.typed.className = 'typed';
    this.typed.hidden = false;
    this.typed.innerHTML = `<small></small><b></b>${padlock}`;
    $('small', this.typed).textContent = label;
    const screen = $('b', this.typed);
    screen.dataset.value = value; // holds the place, so the box doesn't grow with every letter
    for (let i = 1; i <= value.length && !quick && !this.fast; i++) {
      screen.textContent = value.slice(0, i);
      this.sound('key');
      await this.wait(Math.min(110, 900 / value.length));
    }
    screen.textContent = value;
    await this.wait(quick ? 60 : 220);
  }

  async lit(event, count, quick, brief) {
    const window = this.window(event.job);
    this.hush();
    this.lines.replaceChildren();
    this.light(window, event);
    window.classList.add('glad', 'busy');
    this.sound('note', count);
    if (!brief) this.say(event.says);
    await this.wait(brief ? 700 : quick ? 900 : 1900);
    window.classList.remove('busy', 'glad');
  }

  light(window, { from }) {
    $('.tag', window).innerHTML = tag(from[0].note);
    window.setAttribute('class', 'window done');
  }

  async dark(event) {
    if (this.told.includes(event.job)) return this.yours(event);
    const window = this.window(event.job);
    const { text, note } = marked(event.call ?? '', event.stuck?.quote);
    const words = note ?? event.stuck?.quote;
    const paper = $('.sticky', window);
    this.hush();
    this.wipe();
    window.setAttribute('class', event.why === 'no answer' ? 'window dark untested' : 'window dark stuck');
    paper.innerHTML = sticky(words ?? '?', Number(paper.dataset.tilt));
    this.sound('dark');
    this.say(words ? `${event.stuck.note} says “${words}”` : event.call ? 'Nothing in the notes about this one.' : 'Keith never answered about this one.');
    if (event.call) await this.missedCall(event, text);
    window.classList.remove('stuck');
    await this.wait(120);
  }

  /** He rang about this one again, and you know why: you'll tell him yourself. The curtains stay closed. */
  async yours({ job, call, seconds }) {
    this.hush();
    this.wipe();
    this.window(job).setAttribute('class', 'window dark told');
    this.sound('dark');
    if (call) this.calls.prepend(this.missed(seconds));
    this.say('Still dark. That one is yours to tell him.');
    await this.wait(900);
  }

  /** A call on the phone: who rang, and how long the message is. */
  missed(length = 5) {
    const item = make('li', 'call');
    const top = make('div', 'call-top');
    const wave = make('span', 'wave');
    wave.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 4; i++) wave.append(make('i', ''));
    top.append(make('strong', '', this.week.standin.name), wave, make('span', '', `0:${String(Math.round(length)).padStart(2, '0')}`));
    item.append(top);
    return item;
  }

  async missedCall(event, words) {
    await this.wait(450);
    this.phone.classList.add('buzz');
    this.sound('buzz');
    const item = this.missed(event.seconds);
    item.classList.add('playing');
    const text = make('p', '');
    text.append(...words);
    item.append(text);
    this.calls.prepend(item);
    await this.wait(450);
    this.phone.classList.remove('buzz');
    if (event.audio && !this.fast) {
      this.sound('beep');
      await this.wait(220);
      if (!this.fast) await speak(event.file ?? event.audio, event.seconds, this.hurried);
    } else await this.wait(4200);
    item.classList.remove('playing');
  }

  /**
   * The copy never knew, but this is the home, and you're still here: did you ever say? Your phone shows the
   * likeliest things you've said, each tried on the job's own lock.
   */
  async lookBack({ among, hits, line, pinecone, failed }, again) {
    const pace = again ? 0.7 : 1;
    this.wipe();
    this.say(`At home, where you still exist, it searches the ${among} things you've told it${pinecone ? ', with Pinecone' : ''}.`);
    this.talk(true);
    this.add(make('p', 'bubble', 'Did you ever tell me that?'));
    await this.wait(800 * pace);
    const right = hits.find(({ opens }) => opens);
    const wrong = hits.filter((hit) => hit !== right);
    for (const hit of wrong.slice(0, 2)) await this.tryOut(hit, pace, pinecone);
    if (wrong.length > 2) this.add(make('p', 'others', `And ${wrong.length - 2} more that didn't open it.`));
    if (right) await this.tryOut(right, pace, pinecone);
    if (line) return;
    this.add(make('p', 'bubble', failed ? "Sorry, I couldn't look just now." : "I can't find it in anything you've told me."));
    await this.wait(2200);
  }

  /** One thing you said, and what the lock makes of it. */
  async tryOut({ on, said, tried, opens, words, meaning }, pace, pinecone) {
    const card = make('p', 'spoken');
    const quote = make('q', '');
    const [from, to] = this.where(said, opens ?? tried[0]);
    quote.append('“', said.slice(0, from), make('mark', '', said.slice(from, to)), said.slice(to), '”');
    card.append(make('small', '', `You, on ${moment(on).date}`), quote);
    if (opens && pinecone && words && meaning) {
      const rank = words > meaning
        ? `Pinecone: #${words} by keywords → #${meaning} by meaning · lock opened`
        : `Pinecone hybrid search (#${meaning} by meaning) · lock opened`;
      card.append(make('span', 'rank-badge', rank));
    }
    card.insertAdjacentHTML('beforeend', padlock);
    this.add(card);
    this.sound('sheet');
    await this.wait(950 * pace);
    card.classList.add(opens ? 'open' : 'wrong');
    this.sound(opens ? 'unlock' : 'wrong');
    this.say(opens ? 'That opens the lock.' : `“${tried[0]}” doesn't open the lock.`);
    await this.wait((opens ? 550 : 750) * pace);
  }

  /** Where in the line the thing it tried is. */
  where(said, tried) {
    const from = said.toLowerCase().indexOf(tried.toLowerCase());
    return from < 0 ? [0, 0] : [from, from + tried.length];
  }

  /** The end of the first week: how many lights are on, and the first thing you'd have to come home for. */
  async over({ lit, dark, unanswered }) {
    const [first] = this.open();
    this.wipe();
    this.say([
      `Without you, ${lit} of ${lit + dark}.`,
      first && `On ${moment(first.at).weekday} he can't ${startsSmall(first.title)}.`,
      unanswered && `${startsBig(inWords(unanswered))} of them he never answered about.`,
    ].filter(Boolean).join(' '));
    await this.wait(900);
    this.stampIt();
    await this.wait(2600);
  }

  /** The end of the second week: how many come on from your notes alone, and what becomes of the others. */
  async total() {
    const open = this.open();
    const all = this.jobs.length;
    const { name } = this.week.standin;
    const mine = open.filter(({ id }) => this.told.includes(id)).length;
    const stuck = open.length - mine;
    this.wipe();
    this.say([
      open.length ? `${all - open.length} of ${all} from your notes alone.` : `All ${inWords(all)}, from your notes alone.`,
      mine && `${stuck ? startsBig(inWords(mine)) : `The other ${mine === 1 ? 'one' : inWords(mine)}`} ${mine === 1 ? 'is' : 'are'} yours to tell him.`,
      stuck && `${name} still got stuck on ${inWords(stuck)}.`,
    ].filter(Boolean).join(' '));
    await this.wait(900);
    if (open.length) this.stampIt(!stuck);
    else {
      this.stampIt();
      this.sound('finish');
    }
    await this.wait(2800);
  }

  /** The answer, stamped across the picture: when you have to be back. `unless` you've told him by then. */
  stampIt(unless) {
    const at = backBy(this.open());
    const stamp = $('.verdict');
    const { weekday, clock } = at ? moment(at) : {};
    stamp.replaceChildren(
      make('span', '', at ? 'Be back by ' : 'Be back '), make('b', '', at ? `${weekday}, ${clock}` : 'whenever you like'),
      ...(at && unless ? [make('span', '', " unless you've told him")] : []),
    );
    stamp.classList.toggle('free', !at);
    stamp.hidden = false;
    this.sound('stamp');
  }

  async bye(event) {
    this.say(`${this.week.standin.name} left one last message.`);
    await this.missedCall(event, [event.call]);
  }

  /** You said yes: the line goes up into your Box folder, and onto the window it was missing from. */
  async file(job, line, slip, count) {
    this.say(`That goes in your Box folder: “${line}”`);
    const paper = $('.sticky', this.window(job));
    const [from, to] = [slip, $('svg', this.box)].map((element) => element.getBoundingClientRect());
    const flying = slip.cloneNode(true);
    flying.classList.add('lifted');
    Object.assign(flying.style, { left: `${from.left}px`, top: `${from.top}px`, width: `${from.width}px` });
    document.body.append(flying);
    slip.style.visibility = 'hidden';
    this.sound('write');
    paper.innerHTML = sticky(line, -Number(paper.dataset.tilt) / 2, true);
    await this.move(flying, [
      { transform: 'rotate(-1deg)' },
      { transform: `translate(${to.left + to.width / 2 - from.left - from.width / 2}px, ${to.top + 8 - from.top - from.height / 2}px) rotate(5deg) scale(.24)` },
    ], { duration: 560, easing: 'cubic-bezier(.5, -.1, .6, 1)' });
    flying.remove();
    this.sound('sheet');
    this.box.classList.add('full');
    this.label("If I'm away.txt", count === 1 ? '1 line' : `${count} lines`);
    this.move(this.box, [{ scale: 1 }, { scale: 1.16 }, { scale: 1 }], { duration: 260 });
    this.talk(false);
    await this.wait(900);
  }

  /** You'll tell him this one yourself, so the curtains close and nothing is written down. */
  async keep(job) {
    this.told.push(job);
    this.say(`That one stays between you and ${this.week.standin.name}.`);
    this.sound('pop');
    this.window(job).setAttribute('class', 'window dark told');
    this.talk(false);
    await this.wait(900);
  }

  /** Off you go. What he can't do yet is still dark. */
  async leave() {
    const open = this.open();
    this.slowly();
    this.body.add('toss');
    this.sound('print');
    await this.wait(520);
    this.body.remove('print', 'with-phone');
    this.clean();
    for (const { id } of open) this.window(id).setAttribute('class', `window dark${this.told.includes(id) ? ' told' : ''}`);
    this.body.add('leaving');
    document.body.dataset.scene = 'outro';
    await this.wait(700);
    const [street, you] = [$('.street', this.picture), $('.you-walk', this.picture)];
    const scale = street.getBoundingClientRect().width / street.viewBox.baseVal.width;
    const steps = 18;
    const distance = (innerWidth - you.getBoundingClientRect().left) / scale + 20; // past your own windows, and away
    const frames = Array.from({ length: steps + 1 }, (_, i) => ({ transform: `translate(${(distance * i) / steps}px, ${i % 2 ? -9 : 0}px) rotate(${i % 2 ? -2 : 2}deg)` }));
    for (let i = 1; i < steps - 3; i++) setTimeout(() => this.sound('step'), (i * 4600) / steps);
    await this.move(you, frames, { duration: 4600 });
    this.body.add('gone');
  }

  /** The second week: the lights come on one by one, and the ten of them play a tune. A dark one is a gap in it. */
  async lights(events) {
    const beat = 455;
    for (const [i, event] of events.entries()) {
      const { weekday, clock, date } = moment(this.job(event.job).at);
      this.clock(`${weekday} ${date}`, clock);
      if (event.type === 'dark') {
        await this.dark(event);
        continue;
      }
      const window = this.window(event.job);
      this.light(window, event);
      window.classList.add('glad');
      this.sound('note', i);
      this.say(event.says);
      await this.wait(beats[i % beats.length] * beat);
    }
  }
}
