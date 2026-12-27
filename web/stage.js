// Draws the street and acts out a week, one event at a time.
import { cutLine, street, sticky, tag, you } from './art.js';
import { beats, sounds, speak } from './sound.js';
import { inWords, marked, moment, seconds } from './words.js';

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
    this.slowly();
    this.draw();
  }

  // Waiting, and skipping the wait

  slowly() {
    this.fast = false;
    this.hurried = new Promise((resolve) => { this.hurry = () => { this.fast = true; resolve(); }; });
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

  clean({ lights = true } = {}) {
    for (const window of this.picture.querySelectorAll('.window')) window.setAttribute('class', lights ? 'window' : 'window dark asleep');
    for (const paper of this.picture.querySelectorAll('.sticky, .tag')) paper.replaceChildren();
    $('.stamps').replaceChildren();
    $('.tape').classList.remove('on');
    this.calls.replaceChildren();
    this.chat.hidden = true;
    this.calls.hidden = false;
    this.body.remove('without', 'cutting', 'toss', 'leaving', 'gone', 'arriving');
    this.clock(new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' }), new Date().toTimeString().slice(0, 5));
    this.say('');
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
   * `source.next()` gives the next event, or undefined when the week is over. In the second week `kept`
   * lists the windows you want left alone, and everything you've already seen goes faster.
   * Gives false if the week stopped early.
   */
  async play(source, { kept } = {}) {
    const quick = Boolean(kept);
    const lit = [];
    let count = 0;
    let day;
    let stopped;
    for (let event; (event = await source.next()); ) {
      if (event.type === 'saved') this.say('Everything is saved. Now for the copy.');
      else if (event.type === 'offline') this.say("The copy can't reach the internet. Waking it up.");
      else if (event.type === 'copied') await this.copied(event, quick);
      else if (event.type === 'gone') await this.gone(event, quick);
      else if (event.type === 'check') await this.check(event, quick);
      else if (event.type === 'arrived') await this.arrived(quick);
      else if (event.type === 'start') {
        const job = this.jobs.find(({ id }) => id === event.job);
        if (moment(job.at).weekday !== day) await this.newDay();
        day = moment(job.at).weekday;
        await this.start(job, quick);
      } else if (event.type === 'lit') { lit.push(event.job); await this.lit(event, count++, quick); }
      else if (event.type === 'dark') { await (kept?.includes(event.job) ? this.leaveShut(event.job) : this.dark(event)); count++; }
      else if (event.type === 'over') await (quick ? this.total(lit, kept) : this.over(event));
      else if (event.type === 'bye') await this.bye(event);
      else if (event.type === 'failed') this.say(stopped = event.error);
      else if (event.type === 'destroyed' && stopped) this.say(`${stopped} The copy has been deleted.`);
    }
    return !stopped;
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
    this.say(`Copying the whole computer. ${seconds(event.took)} seconds.`);
    await sweep;
    await this.wait(quick ? 150 : 1000);
  }

  async gone(event, quick) {
    const tape = $('.tape');
    this.say(`Taking you out of the copy. ${event.files} files gone.`);
    if (!this.fast && !calm) await this.cut(quick ? 700 : 2000);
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
    await this.wait(quick ? 200 : 1250);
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
    await this.wait(quick ? 160 : 900);
  }

  async arrived(quick) {
    const { name, who } = this.week.standin;
    this.say(`${name}, ${who}, moves in. All he has is your notes.`);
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
    this.clock(`${weekday} ${date}`, clock);
    this.say(`${part}. ${job.title}.`);
    this.window(job.id).classList.add('busy');
    this.sound('pop');
    await this.wait(quick ? 320 : 720);
  }

  async lit(event, count, quick) {
    const window = this.window(event.job);
    $('.tag', window).innerHTML = tag(event.from[0].note);
    window.setAttribute('class', 'window done glad busy');
    this.sound('note', count);
    this.say(event.says);
    await this.wait(quick ? 900 : 1750);
    window.classList.remove('busy', 'glad');
  }

  async leaveShut(job) {
    this.keep(job);
    this.sound('dark');
    this.say("That one is nobody's business but yours.");
    await this.wait(900);
  }

  async dark(event) {
    const window = this.window(event.job);
    const { text, note } = marked(event.call ?? '', event.stuck?.quote);
    const words = note ?? event.stuck?.quote;
    window.classList.remove('busy');
    window.classList.add('flicker');
    this.sound('dark');
    await this.wait(380);
    window.setAttribute('class', 'window dark stuck');
    if (words) {
      const paper = $('.sticky', window);
      paper.innerHTML = sticky(words, Number(paper.dataset.tilt));
      this.sound('slap');
      this.say(`${event.stuck.note} says “${words}”`);
    } else this.say('Nothing in the notes about this one.');
    if (event.call) await this.missedCall(event, text);
    window.classList.remove('stuck');
    await this.wait(120);
  }

  async missedCall(event, words) {
    await this.wait(250);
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
    this.say(dark ? `${lit} of ${all} jobs done. The other ${inWords(dark)} ${dark === 1 ? 'was' : 'were'} only in your head.` : `${all} of ${all}. Every light is on.`);
    await this.wait(dark ? 2600 : 900);
  }

  /** The end of the second week: how many are lit now, and what became of the others. */
  async total(lit, kept) {
    const all = this.jobs.length;
    const secret = kept.filter((job) => !lit.includes(job)).length;
    const stuck = all - lit.length - secret;
    if (lit.length === all) this.sound('finish');
    let rest = 'Every light is on.';
    if (secret) rest = `The other ${secret === 1 ? 'one is' : `${inWords(secret)} are`} nobody's business but yours.`;
    if (stuck) rest = `${this.week.standin.name} still got stuck on ${inWords(stuck)}.`;
    this.say(`${lit.length} of ${all}. ${rest}`);
    await this.wait(1900);
  }

  async bye(event) {
    this.say(`${this.week.standin.name} left one last message.`);
    await this.missedCall(event, [event.call]);
  }

  /** You said yes: the old words come off the window and the new line goes on. */
  rewrite(job, line) {
    const window = this.window(job);
    const paper = $('.sticky', window);
    window.classList.add('rewritten');
    paper.innerHTML = sticky(line, -Number(paper.dataset.tilt) / 2, true);
  }

  /** You said no: the curtains close, and nobody asks again. */
  keep(job) {
    this.window(job).setAttribute('class', 'window dark private');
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

  /** The second week: the windows come on one by one, and the ten of them play a tune. */
  async lights(events, kept) {
    const beat = 455;
    let i = 0;
    for (const event of events) {
      const job = this.jobs.find(({ id }) => id === event.job);
      const window = this.window(event.job);
      const { weekday, clock, date } = moment(job.at);
      this.clock(`${weekday} ${date}`, clock);
      if (kept.includes(event.job)) {
        window.setAttribute('class', 'window dark private');
        this.sound('dark');
      } else {
        $('.tag', window).innerHTML = tag(event.from[0].note);
        window.setAttribute('class', 'window done glad');
        this.sound('note', i);
        this.say(event.says);
      }
      await this.wait(beats[i++ % beats.length] * beat);
    }
  }
}
