// Every sound except the voicemails is made here, on the spot.
let audio;
let out;
let on = true;

const now = () => audio.currentTime;

/** Browsers only allow sound after a press, so this is called from the buttons. */
export function wake() {
  if (!audio) {
    audio = new (window.AudioContext || window.webkitAudioContext)();
    out = audio.createGain();
    out.gain.value = on ? 1 : 0;
    out.connect(audio.destination);
  }
  if (audio.state !== 'running') audio.resume().catch(() => {});
}
export function setSound(value) {
  on = value;
  if (out) out.gain.value = on ? 1 : 0;
}

function tone(pitch, length, { type = 'sine', loud = 0.2, slide, at = 0 } = {}) {
  if (!audio) return;
  const start = now() + at;
  const note = audio.createOscillator();
  const volume = audio.createGain();
  note.type = type;
  note.frequency.setValueAtTime(pitch, start);
  if (slide) note.frequency.exponentialRampToValueAtTime(slide, start + length);
  volume.gain.setValueAtTime(0.0001, start);
  volume.gain.exponentialRampToValueAtTime(loud, start + 0.012);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
  note.connect(volume).connect(out);
  note.start(start);
  note.stop(start + length + 0.05);
}

function hiss(length, { from = 2000, to = from, loud = 0.2, at = 0, narrow = 1 } = {}) {
  if (!audio) return;
  const start = now() + at;
  const buffer = audio.createBuffer(1, Math.ceil(audio.sampleRate * length), audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = audio.createBufferSource();
  noise.buffer = buffer;
  const filter = audio.createBiquadFilter();
  filter.type = 'bandpass';
  filter.Q.value = narrow;
  filter.frequency.setValueAtTime(from, start);
  filter.frequency.exponentialRampToValueAtTime(to, start + length);
  const volume = audio.createGain();
  volume.gain.setValueAtTime(loud, start);
  volume.gain.exponentialRampToValueAtTime(0.0001, start + length);
  noise.connect(filter).connect(volume).connect(out);
  noise.start(start);
}

function bell(pitch, at = 0) {
  tone(pitch, 1.3, { loud: 0.16, at });
  tone(pitch * 2.01, 0.7, { loud: 0.06, at });
  tone(pitch * 5.4, 0.16, { loud: 0.03, at });
}

// Ten windows, ten notes, and one more to finish on. A dark window leaves a gap in the tune.
const [C, D, E, G] = [523.25, 587.33, 659.25, 783.99];
export const tune = [E, E, E, E, E, E, E, G, C, D, E];
export const beats = [1, 1, 2, 1, 1, 2, 1, 1, 1.5, 0.5];

export const sounds = {
  scan() { tone(90, 1, { type: 'sawtooth', loud: 0.035, slide: 190 }); hiss(1, { from: 500, to: 3200, loud: 0.05, narrow: 3 }); },
  print() { hiss(0.28, { from: 900, to: 2600, loud: 0.12 }); },
  snip() { hiss(0.05, { from: 5200, loud: 0.22 }); hiss(0.06, { from: 3400, loud: 0.2, at: 0.075 }); },
  sheet() { hiss(0.05, { from: 3100, loud: 0.09 }); },
  key() { hiss(0.02, { from: 2600, loud: 0.16 }); tone(1150, 0.025, { type: 'triangle', loud: 0.05 }); },
  unlock() { hiss(0.03, { from: 1500, loud: 0.3 }); tone(420, 0.05, { type: 'triangle', loud: 0.18 }); hiss(0.04, { from: 2300, loud: 0.26, at: 0.09 }); tone(640, 0.07, { type: 'triangle', loud: 0.16, at: 0.09 }); },
  wrong() { for (const at of [0, 0.16]) tone(170, 0.11, { type: 'square', loud: 0.09, at }); },
  power() { tone(190, 0.9, { type: 'triangle', loud: 0.3, slide: 34 }); hiss(0.08, { from: 900, loud: 0.3 }); },
  alarm() { tone(1180, 0.2, { type: 'square', loud: 0.032 }); tone(890, 0.2, { type: 'square', loud: 0.032, at: 0.24 }); },
  tape() { hiss(0.4, { from: 1500, to: 2600, loud: 0.05, narrow: 4 }); },
  stamp() { tone(120, 0.16, { loud: 0.4, slide: 55 }); hiss(0.07, { from: 700, loud: 0.2 }); },
  pop() { tone(330, 0.09, { loud: 0.07, slide: 520 }); },
  note(i) { bell(tune[i % tune.length]); },
  tick(i) { tone(392 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19, 21][i % 10] / 12), 0.16, { type: 'triangle', loud: 0.12 }); },
  finish() { bell(tune[10]); bell(C, 0.02); bell(G, 0.04); },
  dark() { tone(210, 0.42, { type: 'triangle', loud: 0.28, slide: 48 }); hiss(0.05, { from: 1300, loud: 0.18 }); },
  slap() { hiss(0.07, { from: 1700, loud: 0.26 }); },
  buzz() { for (const at of [0, 0.42]) for (let i = 0; i < 8; i++) tone(155, 0.032, { type: 'square', loud: 0.055, at: at + i * 0.04 }); },
  beep() { tone(1000, 0.2, { loud: 0.07 }); },
  step() { hiss(0.09, { from: 900, to: 1700, loud: 0.09, narrow: 0.7 }); },
  write() { for (let i = 0; i < 7; i++) hiss(0.05, { from: 3000 + (i % 3) * 700, loud: 0.05, at: i * 0.075 }); },
};

const voicemails = new Map();
/** Fetches a voicemail early, so there is no gap when Keith rings. */
export function prepare(file) {
  if (!voicemails.has(file)) voicemails.set(file, fetch(file).then((answer) => (answer.ok ? answer.arrayBuffer() : Promise.reject(new Error('missing')))).then((data) => audio.decodeAudioData(data)).catch(() => null));
  return voicemails.get(file);
}

/** Plays a voicemail down a telephone line. Resolves when it ends, or after its known length if it can't play. */
export async function speak(file, seconds, stopped) {
  const recording = await Promise.race([prepare(file), new Promise((done) => setTimeout(done, 2500))]);
  await new Promise((done) => {
    let message;
    const finish = () => { clearTimeout(timer); message?.stop(); done(); };
    const timer = setTimeout(finish, (seconds + 0.6) * 1000);
    stopped.then(finish);
    if (!recording || audio.state !== 'running') return;
    message = audio.createBufferSource();
    message.buffer = recording;
    const low = audio.createBiquadFilter();
    const high = audio.createBiquadFilter();
    const volume = audio.createGain();
    Object.assign(low, { type: 'highpass' }).frequency.value = 280;
    Object.assign(high, { type: 'lowpass' }).frequency.value = 3900;
    volume.gain.value = 1.35;
    message.connect(low).connect(high).connect(volume).connect(out);
    message.onended = finish;
    message.start();
  });
}
