// Draws the street and acts out a week, one event at a time.
import { cutLine, folder, padlock, sticky, street, tag, you } from './art.js';
import { beats, sounds, speak } from './sound.js';
import { gist, inWords, marked, moment, seconds, startsBig } from './words.js';

const $ = (selector, root = document) => root.querySelector(selector);
const make = (tag, className, text) => Object.assign(document.createElement(tag), { className, textContent: text ?? '' });
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const upright = matchMedia('(max-width: 760px), (max-width: 1100px) and (orientation: portrait)');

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
    this.told = [];
    this.pace = 1;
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
      <div class="stamps" aria-hidden="true"></div><div class="tape" aria-hidden="true"></div><p class="printed"></p>
      <svg class="doll" ${box} aria-hidden="true"><g transform="translate(${x} ${y}) scale(${size})"><g class="doll-cut"><path d="${cutLine}" fill="#fff" stroke="#fff" stroke-width="9" stroke-linejoin="round"/>${you}</g></g></svg>`;
    // The small picture of the real house uses the same drawing, so its parts need names of their own.
    $('.real-picture').innerHTML = `<svg class="street" ${box}>${art.svg.replaceAll(/(id="|url\(#)(\w)/g, '$1real-$2')}</svg>`;
    this.picture = $('.picture');
  }

  window(job) {
    return $(`.window[data-job="${job}"]`, this.picture);
  }

  /** Every light on, and nothing on the walls. */
  clean() {
    for (const window of this.picture.querySelectorAll('.window')) window.setAttribute('class', 'window');
    for (const paper of this.picture.querySelectorAll('.sticky, .tag')) paper.replaceChildren();
    $('.stamps').replaceChildren();
    $('.tape').classList.remove('on');
    this.calls.replaceChildren();
    this.chat.hidden = true;
    this.calls.hidden = false;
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

  /** Your phone shows the real time until the practice week begins. */
  clock(day, time) {
    $('.phone-day').textContent = day;
    $('.phone-clock').textContent = time;
  }

  // Acting out the events

  /** The date in the corner of the print, as on an old photograph: when this week really ran. */
  dated(started, live) {
    const time = new Date(started);
    $('.printed').textContent = `${live ? 'live ' : ''}${time.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })} ${time.toTimeString().slice(0, 5)}`;
  }

  /**
   * `source.next()` gives the next event, or undefined when the week is over. In the second week `told`
   * lists the jobs you'll tell Keith about yourself, `wrote` the ones you saved a line for, and everything
   * you've already seen goes faster. Gives false if the week stopped early.
   */
  async play(source, { wrote = [], told } = {}) {
    const quick = Boolean(told);
    this.told = told ?? [];
    this.pace = 1;
    let count = 0;
    let stopped;
    for (let event; (event = await source.next()); ) {
      switch (event.type) {
        case 'read': await this.read(event, wrote.length, quick); break;
        case 'written': await this.written(event); break;
        case 'saved': this.say('Everything is saved. Now for the copy.'); break;
        case 'copied': await this.copied(event, quick); break;
        case 'offline': this.say("The copy can't reach the internet. Waking it up."); break;
        case 'gone': await this.gone(event, quick); break;
        case 'check': await this.check(event, quick); break;
        case 'arrived': await this.arrived(quick); break;
        case 'start': await this.start(this.job(event.job), quick); break;
        case 'try': await this.tried(event, quick); break;
        case 'lit': await this.lit(event, count++, quick); if (count > 1) this.pace = 0.6; break; // by now you know how it goes
        case 'dark': await this.dark(event); count++; break;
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
  async read({ files }, added, quick) {
    if (!files) this.say("Box didn't answer, so these are the notes it read last.");
    else if (quick) this.say(added ? 'Your notes again, and this time the new lines are in.' : 'Your notes again, just as they were.');
    else {
      this.say(`${startsBig(inWords(files))} notes, from your Box folder.`);
      this.label(`${files} notes`);
    }
    if (!quick) await this.wait(450);
    this.fly(Math.min(files ?? this.jobs.length, this.jobs.length), quick);
    await this.wait(quick ? 1100 : 2000);
  }

  /** In a live week, the lines you agreed to have just been saved in Box. */
  async written({ file }) {
    this.say(`Box has saved ${file}.`);
    await this.wait(800);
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
    await this.wait(quick ? 150 : 1150);
  }

  /** You are cut out of the picture, and the house turns out to have been running on you. */
  async gone(event, quick) {
    const tape = $('.tape');
    this.say('Deleting you from the copy.');
    if (!this.fast && !calm) await this.cut(quick ? 600 : 1900);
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
    await this.wait(quick ? 150 : 700);
    for (const window of this.picture.querySelectorAll('.window')) window.setAttribute('class', 'window dark');
    this.sound('power');
    this.say('Everything you ever told it is gone, and the lights with it.');
    await this.wait(quick ? 250 : 1700);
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
    $('.stamps').append(make('span', 'stamp', event.what === 'internet' ? 'No internet' : 'No Box'));
    this.say("The copy can't go online, and it can't open your Box.");
    await this.wait(quick ? 160 : 800);
  }

  async arrived(quick) {
    const { name, who } = this.week.standin;
    this.say(quick ? `${name} moves back in.` : `${name}, ${who}, moves in. He has your notes and nothing else.`);
    const keith = $('.keith-arrives', this.picture);
    const time = quick ? 900 : 1900;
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

  async start(job, quick) {
    const { weekday, clock, date, part } = moment(job.at);
    this.wipe();
    if (weekday !== this.weekday) await this.newDay();
    this.weekday = weekday;
    this.clock(`${weekday} ${date}`, clock);
    this.say(`${part}. ${job.title}.`);
    this.window(job.id).classList.add('busy');
    this.sound('pop');
    if (job.icon === 'bell') this.ring();
    await this.wait((quick ? 320 : 850) * this.pace);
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

  /** The lines he found, what he types, and whether the lock opens. What you told him yourself stays between you. */
  async tried({ job, from, answer, opens, left }, quick) {
    const { asks } = this.job(job);
    const secret = this.told.includes(job);
    const value = asks.map(({ key }) => answer[key]).join(', ');
    const lines = secret ? [] : from.map(({ note, quote }) => ({ note, ...gist(quote, value, from.length > 2 ? 40 : 75) }))
      .filter(({ text }, i, all) => all.findIndex((line) => line.text === text) === i).slice(0, 4);
    this.wipe();
    this.say(secret ? 'You told him this one yourself.' : `He reads ${lines.map(({ text }) => `“${text}”`).join(' and ')}. He types ${value}.`);
    this.caption.classList.add('heard'); // the same thing is drawn beside it
    this.lines.dataset.many = lines.length;
    for (const line of lines) {
      this.lines.append(this.slip(line));
      this.sound('slap');
      const words = line.text.split(/\s+/).length;
      await this.wait(quick ? 130 : Math.min(1500, Math.max(650, words * (lines.length > 1 ? 170 : 130))));
    }
    await this.type(asks[0].label, secret ? value.replace(/./g, '•') : value, quick);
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

  async lit(event, count, quick) {
    const window = this.window(event.job);
    this.hush();
    this.lines.replaceChildren();
    this.light(window, event);
    window.classList.add('glad', 'busy');
    this.sound('note', count);
    this.say(event.says);
    await this.wait((quick ? 900 : 2000) * this.pace);
    window.classList.remove('busy', 'glad');
  }

  /** A light comes on. For what you told him yourself the curtains are drawn. */
  light(window, { job, from }, note = from[0].note) {
    if (this.told.includes(job)) {
      window.setAttribute('class', 'window told');
      return;
    }
    $('.tag', window).innerHTML = tag(note);
    window.setAttribute('class', 'window done');
  }

  async dark(event) {
    const window = this.window(event.job);
    const { text, note } = marked(event.call ?? '', event.stuck?.quote);
    const words = note ?? event.stuck?.quote;
    const paper = $('.sticky', window);
    this.hush();
    this.wipe();
    window.setAttribute('class', 'window dark stuck');
    paper.innerHTML = sticky(words ?? '?', Number(paper.dataset.tilt));
    this.sound('dark');
    this.say(words ? `${event.stuck.note} says “${words}”` : 'Nothing in the notes about this one.');
    if (event.call) await this.missedCall(event, text);
    window.classList.remove('stuck');
    await this.wait(120);
  }

  async missedCall(event, words) {
    await this.wait(550);
    this.phone.classList.add('buzz');
    this.sound('buzz');
    const item = make('li', 'call playing');
    const top = make('div', 'call-top');
    top.append(make('strong', '', this.week.standin.name));
    const wave = make('span', 'wave');
    wave.setAttribute('aria-hidden', 'true');
    for (let i = 0; i < 4; i++) wave.append(make('i', ''));
    top.append(wave, make('span', '', `0:${String(Math.round(event.seconds ?? 5)).padStart(2, '0')}`));
    const text = make('p', '');
    text.append(...words);
    item.append(top, text);
    this.calls.prepend(item);
    await this.wait(520);
    this.phone.classList.remove('buzz');
    if (event.audio && !this.fast) {
      this.sound('beep');
      await this.wait(220);
      if (!this.fast) await speak(event.file ?? event.audio, event.seconds, this.hurried);
    } else await this.wait(4200);
    item.classList.remove('playing');
  }

  async over({ lit, dark }) {
    const all = lit + dark;
    this.wipe();
    this.say(dark ? `${lit} of ${all}. The other ${inWords(dark)} ${dark === 1 ? 'was' : 'were'} only in your head.` : `${all} of ${all}. Every light is on.`);
    await this.wait(dark ? 2600 : 900);
  }

  /** The end of the second week: how many lights are on, and what's left for you to do. */
  async total() {
    const all = this.jobs.length;
    const stuck = this.picture.querySelectorAll('.window.dark').length;
    const { name } = this.week.standin;
    let rest = 'Every light is on.';
    if (this.told.length) rest = `${startsBig(inWords(this.told.length))} of those you'll tell ${name} yourself.`;
    if (stuck) rest = `${name} still got stuck on ${inWords(stuck)}.`;
    else this.sound('finish');
    this.wipe();
    this.say(`${all - stuck} of ${all}. ${rest}`);
    await this.wait(2300);
  }

  async bye(event) {
    this.say(`${this.week.standin.name} left one last message.`);
    await this.missedCall(event, [event.call]);
  }

  /** You said yes: the line goes up into your Box folder, and onto the window it was missing from. */
  async file(job, line, slip, count) {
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
  }

  /** You'll tell him this one yourself, so the curtains close and nothing is written down. */
  keep(job) {
    this.sound('pop');
    this.window(job).setAttribute('class', 'window dark told');
  }

  /** Every light is on, so you can go. */
  async leave() {
    this.slowly();
    this.body.add('toss');
    this.sound('print');
    await this.wait(520);
    this.body.remove('print', 'with-phone');
    this.clean();
    this.body.add('leaving');
    document.body.dataset.scene = 'outro';
    await this.wait(700);
    const far = $('.sheet').getBoundingClientRect();
    const scale = $('.street', this.picture).getBoundingClientRect().width / $('.street', this.picture).viewBox.baseVal.width;
    const steps = 18;
    const distance = -(far.left / scale + 330);
    const frames = Array.from({ length: steps + 1 }, (_, i) => ({ transform: `translate(${(distance * i) / steps}px, ${i % 2 ? -9 : 0}px) rotate(${i % 2 ? -2 : 2}deg)` }));
    for (let i = 1; i < steps - 3; i++) setTimeout(() => this.sound('step'), (i * 4600) / steps);
    await this.move($('.you-walk', this.picture), frames, { duration: 4600 });
    this.body.add('gone');
  }

  /** The second week: the lights come on one by one, and the ten of them play a tune. `noteOf` names each note. */
  async lights(events, noteOf) {
    const beat = 455;
    let i = 0;
    for (const event of events) {
      const window = this.window(event.job);
      const { weekday, clock, date } = moment(this.job(event.job).at);
      this.clock(`${weekday} ${date}`, clock);
      this.light(window, event, noteOf(event));
      window.classList.add('glad');
      this.sound('note', i);
      this.say(event.says);
      await this.wait(beats[i++ % beats.length] * beat);
    }
  }
}
