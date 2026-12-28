// Every picture on the page, drawn as SVG text. No image files.
// Things in a window are drawn around 0,0 in a space about 130 wide and 100 tall.

export const ink = {
  wall: '#7d2b3c', brick: '#6c2233', trim: '#f3ead9', lamp: '#ffcf5c', lampPale: '#ffe59a',
  brown: '#8c3f12', amber: '#d9821f', night: '#111a38', line: '#445489', snow: '#eaf2fc',
  shade: '#c9d9ee', note: '#fff3a3', ink: '#27325f', red: '#c8412f', green: '#2f7d6b',
};

const solid = (colour) => `fill="${colour}"`;
const outline = (colour) => `fill="none" stroke="${colour}" stroke-width="3.2" stroke-linejoin="round" stroke-linecap="round"`;

// Each picture twice: a warm one for a lit window and a thin drawing for a dark one.
const pictures = {
  router: [
    `<rect x="-40" y="14" width="80" height="26" rx="7" ${solid(ink.brown)}/><path d="M-26 14V-22M26 14V-22" fill="none" stroke="${ink.brown}" stroke-width="5" stroke-linecap="round"/><path d="M-13-6a18 18 0 0 1 26 0M-23-20a33 33 0 0 1 46 0" fill="none" stroke="${ink.amber}" stroke-width="5" stroke-linecap="round"/><path d="M-26 27h.1M-13 27h.1M0 27h.1" stroke="#5fd08a" stroke-width="7" stroke-linecap="round"/>`,
    `<rect x="-40" y="14" width="80" height="26" rx="7" ${outline(ink.line)}/><path d="M-26 14V-22M26 14V-22M-13-6a18 18 0 0 1 26 0M-23-20a33 33 0 0 1 46 0M-26 27h.1M-13 27h.1" ${outline(ink.line)}/>`,
  ],
  bin: [
    `<path d="M-27-22H27L21 42H-21z" fill="#2d6fc4"/><rect x="-33" y="-34" width="66" height="13" rx="5" fill="#1f56a0"/><circle cx="-14" cy="44" r="7" ${solid(ink.brown)}/><circle cx="14" cy="44" r="7" ${solid(ink.brown)}/><path d="M-8 4l8-13 8 13M10 10l-4 13H-7M-13 17l-4-10" fill="none" stroke="#fff" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`,
    `<path d="M-27-22H27L21 42H-21zM-33-34H33V-21H-33zM-12-8l3 36M12-8l-3 36" ${outline(ink.line)}/>`,
  ],
  boiler: [
    `<rect x="-36" y="-46" width="72" height="78" rx="8" ${solid(ink.brown)}/><path d="M-20 32v18M0 32v18M20 32v18" stroke="${ink.amber}" stroke-width="6"/><circle r="22" cy="-10" fill="#fff6dd"/><path d="M-15-1a17 17 0 1 1 30 0" fill="none" stroke="#3aa35b" stroke-width="5"/><path d="M0-10L9-21" stroke="${ink.ink}" stroke-width="4" stroke-linecap="round"/>`,
    `<rect x="-36" y="-46" width="72" height="78" rx="8" ${outline(ink.line)}/><circle r="20" cy="-10" ${outline(ink.line)}/><path d="M-20 32v14M0 32v14M20 32v14M0-10l-11 9" ${outline(ink.line)}/>`,
  ],
  phone: [
    `<path d="M-44-8q0-22 44-22t44 22l-6 10-18-4V-12q-20-5-40 0V-2l-18 4z" ${solid(ink.brown)}/><path d="M-30 40q2-26 18-32h24q16 6 18 32z" ${solid(ink.brown)}/><circle cy="24" r="9" fill="#fff6dd"/><path d="M-50-34l-8-8M50-34l8-8M-54-20h-9M54-20h9" stroke="${ink.amber}" stroke-width="5" stroke-linecap="round"/>`,
    `<path d="M-44-8q0-22 44-22t44 22l-6 10-18-4V-12q-20-5-40 0V-2l-18 4zM-30 40q2-26 18-32h24q16 6 18 32z" ${outline(ink.line)}/><circle cy="24" r="8" ${outline(ink.line)}/>`,
  ],
  cat: [
    `<path d="M-8 44q-32 0-28-30 3-20 18-28l-2-24 13 10q7-2 14 0l13-10-1 26q22 12 22 34 0 22-20 22z" ${solid(ink.brown)}/><path d="M34 40q24-4 16-28" fill="none" stroke="${ink.brown}" stroke-width="8" stroke-linecap="round"/><circle cx="-7" cy="-14" r="3" fill="${ink.lamp}"/><circle cx="9" cy="-14" r="3" fill="${ink.lamp}"/><path d="M-62 34h30l-5 12h-20z" ${solid(ink.amber)}/>`,
    `<path d="M-8 44q-32 0-28-30 3-20 18-28l-2-24 13 10q7-2 14 0l13-10-1 26q22 12 22 34 0 22-20 22zM34 40q24-4 16-28M-62 34h26l-5 12h-16z" ${outline(ink.line)}/>`,
  ],
  satchel: [
    `<path d="M-32 42V-6q0-28 32-28t32 28v48z" ${solid(ink.brown)}/><path d="M-12-33v-9q0-7 12-7t12 7v9" fill="none" stroke="${ink.brown}" stroke-width="6"/><path d="M-20 12h40v30h-40z" ${solid(ink.amber)}/><path d="M-32 10h64" stroke="#6d2f0c" stroke-width="4"/><path d="M-5 12h10v9H-5z" fill="#fff6dd"/>`,
    `<path d="M-30 42V-6q0-28 30-28t30 28v48zM-12-33v-9q0-7 12-7t12 7v9M-30 10h60M-18 10v14h36V10" ${outline(ink.line)}/>`,
  ],
  bell: [
    `<path d="M-34 24q10-10 10-30 0-28 24-28t24 28q0 20 10 30z" ${solid(ink.brown)}/><circle cy="31" r="8" ${solid(ink.brown)}/><path d="M-40 40L40-40" stroke="${ink.lampPale}" stroke-width="12"/><path d="M-40 40L40-40" stroke="${ink.amber}" stroke-width="6" stroke-linecap="round"/>`,
    `<path d="M-34 24q10-10 10-30 0-28 24-28t24 28q0 20 10 30z" ${outline(ink.line)}/><circle cy="31" r="7" ${outline(ink.line)}/><path d="M-46-22q-8 12-4 26M46-22q8 12 4 26" ${outline(ink.line)}/>`,
  ],
  laptop: [
    `<rect x="-40" y="-36" width="80" height="56" rx="6" ${solid(ink.brown)}/><rect x="-33" y="-29" width="66" height="42" rx="2" fill="#bfe6f5"/><path d="M-33 13l20-24 14 15 9-9 23 18z" fill="#3aa35b"/><circle cx="18" cy="-17" r="6" fill="#fff"/><path d="M-54 22H54l-6 10H-48z" ${solid(ink.amber)}/>`,
    `<rect x="-40" y="-36" width="80" height="56" rx="6" ${outline(ink.line)}/><path d="M-54 22H54l-6 10H-48zM-14-4v-6a14 14 0 0 1 28 0v6M-20-4h40v18h-40z" ${outline(ink.line)}/>`,
  ],
  pipe: [
    `<path d="M-62-36H-6q14 0 14 14V6" fill="none" stroke="${ink.brown}" stroke-width="17"/><path d="M-3 8H20" stroke="${ink.amber}" stroke-width="10" stroke-linecap="round"/><path d="M8 18q8 11 0 15-8-4 0-15zM-7 32q6 8 0 11-6-3 0-11zM25 34q6 9 0 12-7-3 0-12z" fill="#2d8fd0"/>`,
    `<path d="M-62-44H-6q22 0 22 22V6M-62-27H-6q5 0 5 5V6M-5 8H20M8 18q8 11 0 15-8-4 0-15zM-7 32q6 8 0 11-6-3 0-11zM25 34q6 9 0 12-7-3 0-12z" ${outline(ink.line)}/>`,
  ],
  safe: [
    `<rect x="-40" y="-40" width="80" height="78" rx="7" ${solid(ink.brown)}/><path d="M-28 38v8M28 38v8" stroke="${ink.brown}" stroke-width="8" stroke-linecap="round"/><circle r="19" cx="4" cy="-2" fill="#fff6dd"/><circle r="6" cx="4" cy="-2" ${solid(ink.amber)}/><path d="M4-19v7M4 8v7M-13-2h7M14-2h7" stroke="${ink.amber}" stroke-width="4" stroke-linecap="round"/><path d="M-40-20h-7M-40 18h-7" stroke="${ink.amber}" stroke-width="7" stroke-linecap="round"/>`,
    `<rect x="-40" y="-40" width="80" height="78" rx="7" ${outline(ink.line)}/><circle r="17" cx="4" cy="-2" ${outline(ink.line)}/><path d="M4-19v9M4 6v9M-13-2h9M12-2h9M-40-20h-7M-40 18h-7M-28 38v8M28 38v8" ${outline(ink.line)}/>`,
  ],
  key: [
    `<circle cx="-22" r="19" fill="none" stroke="${ink.brown}" stroke-width="11"/><path d="M-3 0H44M32 0v16M20 0v11" stroke="${ink.brown}" stroke-width="10" stroke-linecap="round"/>`,
    `<circle cx="-22" r="19" ${outline(ink.line)}/><path d="M-3 0H44M32 0v16M20 0v11" ${outline(ink.line)}/>`,
  ],
};
export const pictureNames = Object.keys(pictures);

/** Splits words over the few lines that fit a sticky note, and says how big the writing can be. */
function wrap(words) {
  const pieces = [...words.matchAll(/(\s*)([^\s-]+-?|-)/g)].map(([, gap, text]) => [gap && ' ', text]);
  for (const [wide, size, most] of [[10, 25, 3], [12, 22, 3], [15, 19, 3], [17, 17, 4]]) {
    const lines = [''];
    for (const [gap, text] of pieces) {
      const longer = lines.at(-1) + (lines.at(-1) && gap) + text;
      if (longer.length <= wide || !lines.at(-1)) lines[lines.length - 1] = longer;
      else lines.push(text);
    }
    if (lines.length <= most && lines.every((line) => line.length <= wide + 2)) return { lines, size };
  }
  const short = `${words.slice(0, 44).replace(/\s+\S*$/, '')}…`;
  return short.length < words.length ? wrap(short) : { lines: [short.slice(0, 17)], size: 17 };
}

const safeText = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function sticky(words, tilt, fresh = false) {
  const { lines, size } = wrap(words);
  const height = Math.max(58, 26 + lines.length * size * 1.02);
  const width = Math.min(134, Math.max(...lines.map((line) => line.length)) * size * 0.46 + 26);
  const top = -height / 2 + size * 0.9 + 9;
  return `<g transform="rotate(${tilt})"><rect x="${-width / 2 + 3}" y="${-height / 2 + 5}" width="${width}" height="${height}" fill="#0a1030" opacity=".45"/>
    <rect x="${-width / 2}" y="${-height / 2}" width="${width}" height="${height}" fill="${fresh ? '#fff' : ink.note}"/>
    <rect x="-19" y="${-height / 2 - 8}" width="38" height="15" fill="#fff" opacity=".55"/>
    ${lines.map((line, i) => `<text class="hand" y="${top + i * size * 1.02}" text-anchor="middle" font-size="${size}" fill="${ink.ink}">${safeText(line)}</text>`).join('')}</g>`;
}

/** Your Box folder, with a few notes looking out of it. The last sheet is the one the agent adds. */
export const folder = `<svg viewBox="0 0 132 108" role="img" aria-label="Your Box folder"><path d="M6 28q0-8 8-8h28l12 11h64q8 0 8 8v56H6z" fill="#17498c"/>
  <path d="M20 14h44v56H20z" fill="#dfe8f7" transform="rotate(-5 42 42)"/><path d="M62 10h44v60H62z" fill="${ink.note}" transform="rotate(4 84 40)"/><path d="M40 6h46v64H40z" fill="#fff"/><path d="M48 16h30M48 23h24" stroke="#a9bcd9" stroke-width="3" stroke-linecap="round"/>
  <g class="new-sheet"><path d="M24 0h84v60H24z" fill="#fff" stroke="#a9bcd9" stroke-width="1.5"/><text x="66" y="17" text-anchor="middle" font-size="12.5" fill="${ink.ink}">If I'm away.txt</text><path d="M34 25h58" stroke="#a9bcd9" stroke-width="3" stroke-linecap="round"/></g>
  <path d="M2 48q0-8 8-8h112q8 0 8 8l-4 48q-1 8-9 8H15q-8 0-9-8z" fill="#2d6fc4"/><text x="66" y="84" text-anchor="middle" font-size="32" fill="#fff" class="box-name">Box</text></svg>`;

export const padlock = `<svg class="padlock" viewBox="0 0 26 32" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"><path class="shut" d="M7 16V9a6 6 0 0 1 12 0v7"/><path class="undone" d="M7 16V7a6 6 0 0 1 12 0v1.5"/></g><rect x="2" y="14" width="22" height="16" rx="3" fill="currentColor"/></svg>`;

// The stand-in's head, seen in whichever window he is busy with.
const keithHead = `<path d="M-34 62q0-34 34-34t34 34v20h-68z" fill="#4d7a3a"/><path d="M-9 26h18v12q-9 8-18 0z" fill="#d99f7a"/>
  <ellipse cy="4" rx="25" ry="28" fill="#e9b592"/><path d="M-25 2q-7-1-6 9t9 8M25 2q7-1 6 9t-9 8" fill="#e9b592"/>
  <path d="M-25-2q-3-10 3-16l3 17zM25-2q3-10-3-16l-3 17z" fill="#b5562a"/>
  <circle cx="-10" cy="3" r="8.5" fill="#fff" stroke="#2a2340" stroke-width="2.6"/><circle cx="10" cy="3" r="8.5" fill="#fff" stroke="#2a2340" stroke-width="2.6"/><path d="M-1.5 2h3" stroke="#2a2340" stroke-width="2.6"/>
  <g class="keith-eyes"><circle cx="-9" cy="4" r="2.7" fill="#2a2340"/><circle cx="11" cy="4" r="2.7" fill="#2a2340"/></g>
  <path d="M-14 20q6-8 14-3 8-5 14 3-7 5-14 1-7 4-14-1z" fill="#b5562a"/>`;

/** Keith, as you first meet him. */
export const face = `<svg viewBox="-46 -44 92 92" role="img" aria-label="Keith"><clipPath id="round"><circle r="44"/></clipPath><circle r="44" fill="#56639f"/><g clip-path="url(#round)"><g transform="translate(0 2)">${keithHead}</g></g></svg>`;

export const suitcase = `<path d="M-14-62v-10q0-7 7-7h14q7 0 7 7v10" fill="none" stroke="#5b3417" stroke-width="6"/><rect x="-38" y="-62" width="76" height="58" rx="8" fill="#b8702c"/><path d="M-22-62v58M22-62v58" stroke="#8c4d17" stroke-width="7"/><path d="M-6-44l12 12M6-44l-12 12" stroke="${ink.lampPale}" stroke-width="5" stroke-linecap="round"/>`;

function body({ coat, sleeve, scarf, legs, skin }) {
  return `<path d="M-15-86V-10M15-86V-10" stroke="${legs}" stroke-width="22"/>
    <path d="M-31 0q0-19 15-19h9V0zM7 0v-19h9q15 0 15 19z" fill="#4a2f1c"/>
    <circle cx="-57" cy="-82" r="11" fill="${skin}"/><circle cx="57" cy="-82" r="11" fill="${skin}"/>
    <path d="M-39-166q-17 32-18 72M39-166q17 32 18 72" fill="none" stroke="${sleeve}" stroke-width="24" stroke-linecap="round"/>
    <path d="M-43-178q43-20 86 0l7 104q-50 16-100 0z" fill="${coat}"/><path d="M0-180v110" stroke="${sleeve}" stroke-width="4"/><path d="M10-148h.1M10-120h.1M10-92h.1" stroke="${ink.trim}" stroke-width="8" stroke-linecap="round"/>
    <rect x="-29" y="-192" width="58" height="17" rx="8" fill="${scarf}"/><path d="M-30-182h19v44h-19z" fill="${scarf}"/>`;
}
const yourHead = `<circle cy="-213" r="30" fill="#c58a5c"/><path d="M-32-218q0-38 32-38t32 38z" fill="${ink.red}"/><rect x="-35" y="-228" width="70" height="15" rx="7" fill="${ink.trim}"/><circle cy="-260" r="11" fill="${ink.trim}"/>
    <path d="M-10-206h.1M10-206h.1" stroke="#2a2340" stroke-width="6" stroke-linecap="round"/><path d="M-8-197q8 7 16 0" fill="none" stroke="#2a2340" stroke-width="3" stroke-linecap="round"/>`;
export const you = body({ coat: ink.green, sleeve: '#256556', scarf: ink.lamp, legs: '#34427a', skin: '#c58a5c' }) + yourHead;
export const keith = `<g transform="translate(74 0) scale(.8)">${suitcase}</g>${body({ coat: '#c08a2b', sleeve: '#a37220', scarf: '#4d7a3a', legs: '#5a4636', skin: '#e9b592' })}<g transform="translate(0 -216) scale(1.12)"><clipPath id="no-neck"><rect x="-40" y="-40" width="80" height="74"/></clipPath><g clip-path="url(#no-neck)">${keithHead}</g></g>`;

// The line the scissors follow: right side from the top of the hat down to the boots, then the same mirrored.
const half = [['A14 14 0 0 1', [11, -249]], ['Q', [36, -244], [39, -217]], ['L', [39, -211]], ['Q', [38, -200], [33, -194]], ['L', [34, -182]], ['Q', [50, -184], [58, -164]], ['Q', [73, -130], [73, -88]], ['Q', [72, -67], [55, -68]], ['Q', [42, -62], [30, -61]], ['L', [30, -22]], ['Q', [36, -16], [35, 4]], ['L', [3, 4]], ['L', [3, -60]]];
function outlineOfYou() {
  const right = half.map(([kind, ...points]) => kind + ' ' + points.flat().join(' ')).join('');
  const flip = ([x, y]) => [-x, y];
  let left = 'L-3 -60';
  for (let i = half.length - 1; i > 0; i--) {
    const [kind, ...points] = half[i];
    const to = flip(half[i - 1].at(-1));
    left += kind === 'Q' ? `Q${[...flip(points[0]), ...to].join(' ')}` : `L${to.join(' ')}`;
  }
  return `M0 -274${right}${left}A14 14 0 0 1 0 -274z`;
}
export const cutLine = outlineOfYou();

export const scissors = `<g fill="none" stroke-linecap="round"><path d="M4 0L58-17M4 0L58 17" stroke="#f4f7ff" stroke-width="9"/><circle cx="-20" cy="-15" r="12" stroke="${ink.red}" stroke-width="8"/><circle cx="-20" cy="15" r="12" stroke="${ink.red}" stroke-width="8"/><path d="M-10-9L8 1M-10 9L8-1" stroke="${ink.red}" stroke-width="8"/><circle r="3" cx="5" fill="#8892b8"/></g>`;

const windowWidth = 146;
const windowHeight = 122;

function windowArt({ id, icon, label }, x, y, tilt) {
  const [warm, thin] = pictures[icon] ?? pictures.key;
  const w = windowWidth / 2;
  const h = windowHeight / 2;
  return `<g class="window" data-job="${id}" transform="translate(${x} ${y})">
    <ellipse class="halo" rx="140" ry="120" fill="url(#halo)"/>
    <g clip-path="url(#pane)">
      <rect x="${-w}" y="${-h}" width="${windowWidth}" height="${windowHeight}" fill="${ink.night}"/>
      <path d="M0 ${-h}V${h}M${-w} -27H${w}" stroke="#1c2850" stroke-width="5"/>
      <g transform="translate(0 9)">${thin}</g>
      <g class="light"><rect x="${-w}" y="${-h}" width="${windowWidth}" height="${windowHeight}" fill="url(#lamp)"/><path d="M0 ${-h}V${h}M${-w} -27H${w}" stroke="#f7b93e" stroke-width="5"/><g transform="translate(0 9)">${warm}</g></g>
      <g class="curtains"><path class="curtain-left" d="M${-w} ${-h}H4Q-6 0 3 ${h}H${-w}z" fill="#a03a50"/><path class="curtain-right" d="M${w} ${-h}H-4Q8 0 -3 ${h}H${w}z" fill="#8f3146"/></g>
      <g transform="translate(${-w + 36} ${h - 40}) scale(1.02)"><g class="keith">${keithHead}</g></g>
    </g>
    <rect x="${-w - 4}" y="${-h - 4}" width="${windowWidth + 8}" height="${windowHeight + 8}" fill="none" stroke="${ink.trim}" stroke-width="9"/>
    <path d="M${-w - 15} ${h + 11}q9-17 31-15 19-10 41-2 24-8 41 1 20-6 37 2 19-2 27 14z" fill="${ink.snow}"/>
    <g class="tag" transform="translate(0 ${h - 1})"></g>
    <text class="label" y="${h + 35}" text-anchor="middle" font-size="18">${safeText(label)}</text>
    <g transform="translate(${tilt > 0 ? 14 : 10} -18)"><g class="sticky" data-tilt="${tilt}"></g></g>
  </g>`;
}

/** The tab for a job that got done because you were there: the colour of your coat. */
export const yourTag = `<rect x="-27" y="-16" width="54" height="29" rx="4" fill="${ink.green}"/><text y="5" text-anchor="middle" font-size="18" font-weight="700" fill="#fff">you</text>`;

/** The little paper tab that says which note the answer came from. */
export function tag(name) {
  const text = name.length > 17 ? `${name.slice(0, 16)}…` : name;
  const width = text.length * 7.6 + 34;
  return `<rect x="${-width / 2}" y="-14" width="${width}" height="25" rx="4" fill="#fff"/><path d="M${-width / 2 + 9} -2l4 5 7-9" fill="none" stroke="#2f9a5d" stroke-width="3.4" stroke-linecap="round" stroke-linejoin="round"/><text x="${-width / 2 + 26}" y="4" font-size="13.5" fill="${ink.ink}">${safeText(text)}</text>`;
}

const shared = () => `<defs>
  <radialGradient id="lamp" cx=".5" cy=".55" r=".75"><stop offset="0" stop-color="#fff0b8"/><stop offset="1" stop-color="${ink.lamp}"/></radialGradient>
  <radialGradient id="halo"><stop offset="0" stop-color="${ink.lamp}" stop-opacity=".48"/><stop offset="1" stop-color="${ink.lamp}" stop-opacity="0"/></radialGradient>
  <linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#1a2350"/><stop offset="1" stop-color="#4a5796"/></linearGradient>
  <mask id="cut" maskUnits="userSpaceOnUse" x="-130" y="-320" width="260" height="360"><path class="cut" d="${cutLine}" fill="none" stroke="#fff" stroke-width="26" pathLength="1" stroke-dasharray="1.02" stroke-dashoffset="0"/></mask>
  <clipPath id="pane"><rect x="${-windowWidth / 2}" y="${-windowHeight / 2}" width="${windowWidth}" height="${windowHeight}"/></clipPath>
</defs>`;

function dice(seed) {
  let n = seed;
  return () => ((n = (n * 16807) % 2147483647) / 2147483647);
}

function eaves(left, right, top, edge) {
  const scallops = Math.round((right - left + 60) / 48);
  const step = (right - left + 60) / scallops;
  let path = `M${left - 30} ${edge}q-3-15 10-22L${left + 74} ${top + 11}q11-12 30-11H${right - 104}q19-1 30 11L${right + 20} ${edge - 22}q13 7 10 22`;
  for (let i = 0; i < scallops; i++) path += `q${(-step / 2).toFixed(1)} ${[25, 13, 32, 17, 23, 11][i % 6]} ${(-step).toFixed(1)} 0`;
  return `${path}z`;
}

/** The street: you outside, the house, and one window for every job. `columns` is 5 on a wide screen and 2 on a phone. */
export function street(jobs, columns, least = 1) {
  const roll = dice(5);
  const wide = columns > 3;
  const cell = wide ? 184 : 196;
  const rowHeight = wide ? 196 : 178;
  const rows = Math.max(least, Math.ceil(jobs.length / columns)); // a new house has walls before it has windows
  const left = wide ? 268 : 26;
  const right = left + cell * columns;
  const roof = wide ? 96 : 52;
  const wallTop = roof + 104;
  const ground = wallTop + 26 + rows * rowHeight + (wide ? 26 : 12);
  const width = right + (wide ? 36 : 26);
  const height = ground + (wide ? 62 : 58);
  // On a narrow screen the last two places have no window: you stand there, next to the door.
  const person = wide ? [132, ground + 18, 1.03] : [left + cell * 1.5, ground + 20, 0.72];
  const door = left + cell * 2.5;

  let bricks = '';
  for (let i = 0; i < rows * columns * (wide ? 7 : 5); i++) bricks += `<rect x="${(left + 8 + roll() * (right - left - 50)).toFixed(0)}" y="${wallTop + 14 + Math.floor(roll() * ((ground - wallTop - 30) / 14)) * 14}" width="30" height="10" rx="2"/>`;

  const windows = jobs.map((job, i) => windowArt(job, left + cell * ((i % columns) + 0.5), wallTop + 26 + windowHeight / 2 + 4 + Math.floor(i / columns) * rowHeight, [5, -4, 4, -5, -4, 5, -5, 4, -4, 4][i % 10])).join('');
  const chimney = right - (wide ? 190 : 150);
  const goesIn = wide ? left + 90 : door;

  return { width, height, person, svg: `${shared()}
    <clipPath id="outside"><rect x="-900" y="0" width="${900 + (wide ? left : door + 60)}" height="${height}"/></clipPath>
    <rect class="paper-sky" width="${width}" height="${height}" fill="url(#dusk)"/>
    <rect class="daylight" width="${width}" height="${height}" fill="#9cc7ee"/>
    <g class="paper-sky" fill="#fff">${Array.from({ length: 60 }, () => `<circle cx="${(roll() * width).toFixed(0)}" cy="${(roll() * ground).toFixed(0)}" r="${(1.2 + roll() * 2.6).toFixed(1)}" opacity="${(0.35 + roll() * 0.5).toFixed(2)}"/>`).join('')}</g>
    <path d="M-3000 ${ground - 20}H-500Q-180 ${ground - 30} ${width * 0.2} ${ground - 40}T${width * 0.62} ${ground - 38}T${width + 300} ${ground - 40}T${width + 3000} ${ground - 10}V${height + 2200}H-3000z" fill="${ink.shade}"/>
    <rect x="${chimney}" y="${roof - 46}" width="78" height="120" fill="${ink.brick}"/><path d="M${chimney - 11} ${roof - 42}q8-25 32-21 19-14 40 0 29-4 32 21z" fill="${ink.snow}"/>
    <rect x="${left}" y="${wallTop - 6}" width="${right - left}" height="${ground - wallTop + 34}" fill="${ink.wall}"/><g fill="${ink.brick}" opacity=".75">${bricks}</g>
    <path d="M${left - 26} ${wallTop + 4}L${left + 90} ${roof + 12}H${right - 90}L${right + 26} ${wallTop + 4}z" fill="#3a1c33"/>
    ${windows}
    <path d="${eaves(left, right, roof, wallTop)}" fill="${ink.snow}"/>
    <path d="M${left + 96} ${roof + 30}q${(right - left) * 0.3} -14 ${right - left - 190} 0" fill="none" stroke="${ink.shade}" stroke-width="7" stroke-linecap="round" opacity=".75"/>
    ${wide ? '' : `<path d="M${door - 52} ${ground + 20}v-126q0-50 52-50t52 50v126z" fill="${ink.green}" stroke="${ink.trim}" stroke-width="9"/><path d="M${door - 24} ${ground - 84}q0-34 24-34t24 34v18h-48z" fill="${ink.lamp}"/><circle cx="${door + 34}" cy="${ground - 38}" r="6" fill="${ink.lamp}"/>`}
    <path d="M-3000 ${ground + 30}H-600Q-260 ${ground + 26} 0 ${ground + 6}Q${width * 0.18} ${ground - 16} ${width * 0.36} ${ground + 6}T${width * 0.8} ${ground + 4}T${width + 260} ${ground + 12}T${width + 3000} ${ground + 30}V${height + 2200}H-3000z" fill="${ink.snow}"/>
    <g transform="translate(${person[0]} ${person[1]}) scale(${person[2]})">
      <g class="hole"><path d="${cutLine}" fill="#1a2350"/><path d="${cutLine}" fill="none" stroke="#fff" stroke-width="4.5" stroke-dasharray="11 8" mask="url(#cut)"/></g>
      <g class="you-walk"><g class="you"><ellipse rx="70" ry="9" fill="#9fb6d6" opacity=".55"/>${you}<text class="hand" y="36" text-anchor="middle" font-size="30" fill="${ink.ink}">you</text></g><g class="your-case" transform="translate(-92 0)">${suitcase}</g></g>
      <g class="scissors">${scissors}</g>
    </g>
    <g clip-path="url(#outside)"><g transform="translate(${goesIn} ${person[1] + 2})"><g class="keith-arrives" data-far="${goesIn + 110}"><g transform="scale(${person[2] * 0.96})">${keith}</g></g></g></g>` };
}

/** One window on its own bit of wall, for a visitor's own house. */
export const oneWindow = (job) => `<svg class="street one" viewBox="-104 -96 208 196" role="img" aria-label="One window of your house">
  <rect x="-104" y="-96" width="208" height="196" rx="10" fill="${ink.wall}"/>
  <g fill="${ink.brick}" opacity=".75"><rect x="-96" y="-88" width="30" height="10" rx="2"/><rect x="58" y="-88" width="30" height="10" rx="2"/><rect x="-60" y="84" width="30" height="10" rx="2"/><rect x="66" y="60" width="30" height="10" rx="2"/></g>
  ${windowArt(job, 0, -12, 5)}</svg>`;
