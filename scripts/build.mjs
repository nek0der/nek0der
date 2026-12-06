// プロフィールの README に載せる SVG を dist/ に書き出す。依存パッケージは使わない。
//
// 文字は glyphs.json の形をパスとして埋め込む。README の画像は外部フォントを読めないため。
// glyphs.json は Bricolage Grotesque、Inter、JetBrains Mono（いずれも SIL Open Font License 1.1）から作った。
//
// 使い方:
//   GITHUB_TOKEN=... node scripts/build.mjs        GitHub から草と weir の数字を取る
//   node scripts/build.mjs data.json               保存した GraphQL の応答を使う
import fs from 'node:fs';

const LOGIN = 'nek0der';
const root = new URL('../', import.meta.url);
const dist = new URL('dist/', root);
fs.mkdirSync(dist, { recursive: true });
const FONTS = JSON.parse(fs.readFileSync(new URL('scripts/glyphs.json', root), 'utf8'));
const asset = (name, type) => `data:${type};base64,${fs.readFileSync(new URL(`assets/${name}`, root)).toString('base64')}`;

const QUERY = `query {
  user(login: "${LOGIN}") { contributionsCollection { contributionCalendar { totalContributions weeks { contributionDays { date contributionCount contributionLevel } } } } }
  repository(owner: "${LOGIN}", name: "weir") { stargazerCount latestRelease { tagName } }
}`;

async function loadData() {
  if (process.argv[2]) return JSON.parse(fs.readFileSync(process.argv[2], 'utf8')).data;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: QUERY }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GitHub GraphQL: ${res.status} ${JSON.stringify(json.errors ?? json)}`);
  return json.data;
}

/** 文字列をパスに変える。x と y は書き始めの位置とベースライン。 */
function text(str, { font = 'body', size, x = 0, y, fill, tracking = 0, anchor = 'start' }) {
  const f = FONTS[font];
  const s = size / f.upm;
  const glyphs = [...str].map((ch) => f.glyphs[ch] ?? f.glyphs['?']);
  const width = glyphs.reduce((w, g) => w + g.a * s + tracking, -tracking);
  let cx = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
  const parts = glyphs.map((g) => {
    const p = g.d ? `<path transform="translate(${cx.toFixed(2)} ${y}) scale(${s.toFixed(5)} ${(-s).toFixed(5)})" d="${g.d}"/>` : '';
    cx += g.a * s + tracking;
    return p;
  });
  return { svg: `<g fill="${fill}">${parts.join('')}</g>`, width };
}

const THEMES = {
  light: { bg: '#fffaf1', ink: '#121212', muted: '#6b6b6b', empty: '#f1e8da', dark: false },
  dark: { bg: '#17171c', ink: '#f6f3ec', muted: '#a3a09a', empty: '#26262d', dark: true },
};
const MARK = '#ffe27a';
const PASTELS = ['#f7a6c8', '#9fe2c8', '#a9d2ff', '#ffe27a', '#cbb8ff', '#ffbf94'];
const LEVELS = { FIRST_QUARTILE: '#f9c2d7', SECOND_QUARTILE: '#f491b8', THIRD_QUARTILE: '#ec5f96', FOURTH_QUARTILE: '#d93a78' };
/** ダークの背景で黒ネコの輪郭を見せるための縁取り。 */
const OUTLINE = '<filter id="o" x="-10%" y="-10%" width="120%" height="120%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.6" result="d"/><feFlood flood-color="#6a6a76"/><feComposite in2="d" operator="in" result="e"/><feMerge><feMergeNode in="e"/><feMergeNode in="SourceGraphic"/></feMerge></filter>';
const CAT_HEAD = 'M60 102C33 102 13 88 13 65C13 50 15 32 17 20C17.8 15 22.5 13.5 26 16.5C34 23 41 30 47 37C55 34.5 65 34.5 73 37C79 30 86 23 94 16.5C97.5 13.5 102.2 15 103 20C105 32 107 50 107 65C107 88 87 102 60 102Z';

const svg = (w, h, body, label) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img" aria-label="${label}">${body}</svg>\n`;
const card = (w, h, fill, rx = 24, y = 0) => `<rect y="${y}" width="${w}" height="${h - y}" rx="${rx}" fill="${fill}"/>`;

/** ふちからのぞくネコ。まばたきをして、黒目が左右に動く。 */
function peekCat(t, x, y, scale) {
  const blink = (from, to) => `<animate attributeName="ry" values="${from};${from};${to};${from};${from}" keyTimes="0;.9;.94;.98;1" dur="4.2s" repeatCount="indefinite"/>`;
  const eye = (cx) =>
    `<ellipse cx="${cx}" cy="62" rx="8" ry="9.5" fill="${MARK}">${blink(9.5, 0.8)}</ellipse>` +
    `<ellipse cx="${cx}" cy="62" rx="3" ry="7" fill="#121212">${blink(7, 0.6)}<animateTransform attributeName="transform" type="translate" values="0 0;-3 0;-3 0;3 0;3 0;0 0" keyTimes="0;.15;.4;.55;.8;1" dur="6s" repeatCount="indefinite"/></ellipse>`;
  return `<g transform="translate(${x} ${y}) scale(${scale})"${t.dark ? ' filter="url(#o)"' : ''}><path fill="#121212" d="${CAT_HEAD}"/>${eye(41)}${eye(79)}` +
    `<g fill="#121212" stroke="${t.bg}" stroke-width="3"><rect x="23" y="80" width="25" height="21" rx="10.5"/><rect x="72" y="80" width="25" height="21" rx="10.5"/></g>` +
    `<path d="M31.5 94v5M39.5 94v5M80.5 94v5M88.5 94v5" stroke="${t.bg}" stroke-width="2" stroke-linecap="round"/></g>`;
}

function header(mode) {
  const t = THEMES[mode];
  const W = 840, H = 300;
  const title = text(LOGIN, { font: 'display', size: 92, x: 56, y: 150, fill: t.ink, tracking: -3 });
  const a = text('Small apps for ', { font: 'bold', size: 27, x: 58, y: 206, fill: t.ink });
  const b = text('everyday life.', { font: 'bold', size: 27, x: 58 + a.width, y: 206, fill: t.ink });
  const sub = text('iOS apps and open-source tools, made by one developer.', { size: 17, x: 58, y: 244, fill: t.muted });
  const mark = t.dark
    ? `<rect x="${58 + a.width}" y="212" width="${b.width - 4}" height="5" rx="2.5" fill="${MARK}"/>`
    : `<rect x="${58 + a.width - 4}" y="197" width="${b.width + 6}" height="12" rx="3" fill="${MARK}"/>`;
  const dots = [
    [560, 64, 9, 0, 3.4, -8], [622, 40, 6, 2, 4.1, 7], [700, 70, 11, 3, 3.8, -9], [772, 46, 7, 1, 4.6, 8],
    [790, 120, 9, 4, 3.6, -7], [530, 132, 6, 5, 4.3, 8], [604, 112, 5, 1, 3.2, -6], [452, 52, 5, 4, 4.8, 6],
  ].map(([x, y, r, c, dur, dy], i) =>
    `<circle cx="${x}" cy="${y}" r="${r}" fill="${PASTELS[c]}"><animateTransform attributeName="transform" type="translate" values="0 0;0 ${dy};0 0" dur="${dur}s" begin="${(i * 0.37).toFixed(2)}s" repeatCount="indefinite" calcMode="spline" keySplines=".45 0 .55 1;.45 0 .55 1"/></circle>`).join('');
  const body = `<defs><clipPath id="c"><rect width="${W}" height="${H}" rx="28"/></clipPath>${t.dark ? OUTLINE : ''}</defs>` +
    `<g clip-path="url(#c)">${card(W, H, t.bg, 0)}${mark}${dots}${title.svg}${a.svg}${b.svg}${sub.svg}${peekCat(t, 604, 152, 1.45)}</g>`;
  return svg(W, H, body, `${LOGIN} — Small apps for everyday life.`);
}

/** 文字が打たれていくターミナル。等幅なので1文字ずつ見える幅を広げる。 */
function terminal(mode) {
  const t = THEMES[mode];
  const W = 840, H = 282;
  const bg = '#1b1b21';
  const size = 16, lineH = 27, x0 = 34, y0 = 86;
  const cw = (FONTS.mono.glyphs.a.a * size) / FONTS.mono.upm;
  const lines = [
    { cmd: 'whoami' }, { out: [[LOGIN, '#f6f3ec'], [' · small apps for everyday life', '#a3a09a']] },
    { cmd: 'ls ~/apps' }, { out: [['CaffLog   ', '#ffbf94'], ['HabitDot   ', '#f7a6c8'], ['weir', '#a9d2ff']] },
    { cmd: 'cat stack.txt' }, { out: [['Swift · SwiftUI · Flutter', '#9fe2c8']] },
  ];
  const DUR = 16, typeStep = 0.09;
  let time = 0.6, body = '', clips = '';
  lines.forEach((line, i) => {
    const y = y0 + i * lineH;
    if (line.cmd) {
      const prompt = text('$ ', { font: 'mono', size, x: x0, y, fill: MARK });
      const cmd = text(line.cmd, { font: 'mono', size, x: x0 + prompt.width, y, fill: '#f6f3ec' });
      const n = line.cmd.length;
      const widths = [...Array(n + 1)].map((_, k) => (k * cw).toFixed(1));
      const times = widths.map((_, k) => ((time + k * typeStep) / DUR).toFixed(4));
      clips += `<clipPath id="t${i}"><rect x="${x0 + prompt.width}" y="${y - 20}" height="28" width="0"><animate attributeName="width" values="0;${widths.join(';')};${widths.at(-1)};0" keyTimes="0;${times.join(';')};.97;1" calcMode="discrete" dur="${DUR}s" repeatCount="indefinite"/></rect></clipPath>`;
      body += `<g opacity="0">${prompt.svg}<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;${(time / DUR).toFixed(4)};.97;1" calcMode="discrete" dur="${DUR}s" repeatCount="indefinite"/></g><g clip-path="url(#t${i})">${cmd.svg}</g>`;
      time += n * typeStep + 0.45;
    } else {
      let x = x0;
      const parts = line.out.map(([s, fill]) => { const r = text(s, { font: 'mono', size, x, y, fill }); x += r.width; return r.svg; }).join('');
      body += `<g opacity="0">${parts}<animate attributeName="opacity" values="0;1;1;0" keyTimes="0;${(time / DUR).toFixed(4)};.97;1" calcMode="discrete" dur="${DUR}s" repeatCount="indefinite"/></g>`;
      time += 0.7;
    }
  });
  const yEnd = y0 + lines.length * lineH;
  const prompt = text('$ ', { font: 'mono', size, x: x0, y: yEnd, fill: MARK });
  body += `<g opacity="0">${prompt.svg}<rect x="${x0 + prompt.width}" y="${yEnd - 15}" width="${(cw * 0.6).toFixed(1)}" height="19" rx="1.5" fill="#f6f3ec"><animate attributeName="opacity" values="1;0;1" dur="1s" repeatCount="indefinite" calcMode="discrete"/></rect><animate attributeName="opacity" values="0;1;1;0" keyTimes="0;${(time / DUR).toFixed(4)};.97;1" calcMode="discrete" dur="${DUR}s" repeatCount="indefinite"/></g>`;
  const lights = ['#f7a6c8', '#ffe27a', '#9fe2c8'].map((c, i) => `<circle cx="${34 + i * 22}" cy="34" r="7" fill="${c}"/>`).join('');
  const titleBar = text('~ nek0der', { font: 'mono', size: 13, x: W / 2, y: 39, fill: '#7d7a84', anchor: 'middle' });
  return svg(W, H, `<defs>${clips}</defs>${card(W, H, bg)}${t.dark ? `<rect x=".5" y=".5" width="${W - 1}" height="${H - 1}" rx="23.5" fill="none" stroke="#2e2e36"/>` : ''}${lights}${titleBar.svg}${body}`, `Terminal: whoami → ${LOGIN}. Apps: CaffLog, HabitDot, weir. Stack: Swift, SwiftUI, Flutter.`);
}

function appCard(mode, app) {
  const t = THEMES[mode];
  const W = 412, H = 220;
  const icon = asset(app.icon, app.icon.endsWith('.png') ? 'image/png' : 'image/jpeg');
  const tagline = app.tagline.map((line, i) => text(line, { size: 16.5, x: 30, y: 140 + i * 24, fill: t.ink }).svg).join('');
  const body = `<defs><clipPath id="i"><rect x="30" y="30" width="66" height="66" rx="16"/></clipPath></defs>` +
    `${card(W, H, app.bg[mode])}<image href="${icon}" x="30" y="30" width="66" height="66" clip-path="url(#i)"/>` +
    `<rect x="30.5" y="30.5" width="65" height="65" rx="15.5" fill="none" stroke="${t.dark ? '#ffffff22' : '#0000000f'}"/>` +
    text(app.name, { font: 'display', size: 34, x: 112, y: 64, fill: t.ink, tracking: -0.8 }).svg +
    text(app.kind, { size: 14, x: 113, y: 88, fill: t.muted }).svg + tagline +
    text(app.meta, { font: 'bold', size: 13, x: 30, y: 196, fill: t.muted, tracking: 0.3 }).svg;
  return svg(W, H, body, `${app.name} — ${app.tagline.join(' ')}`);
}

/** 肉球の足あと。上向きの形を作り、angle で向きを変える。 */
function paw(x, y, angle, fill, opacity, begin, dur) {
  const toes = [[-4.2, -2.6], [-1.5, -4.9], [1.5, -4.9], [4.2, -2.6]].map(([tx, ty]) => `<circle cx="${tx}" cy="${ty}" r="1.7"/>`).join('');
  return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle})" fill="${fill}" opacity="0"><ellipse cx="0" cy="2.6" rx="4.3" ry="3.7"/>${toes}` +
    `<animate attributeName="opacity" values="0;0;${opacity};${opacity};0" keyTimes="0;${begin.toFixed(3)};${Math.min(begin + 0.04, 0.95).toFixed(3)};.92;1" dur="${dur}s" repeatCount="indefinite"/></g>`;
}

/** 1年分の草を、パステルのドットで描く。草の下を肉球の足あとが歩いて、今日のドットまで続く。 */
function contributions(mode, calendar) {
  const t = THEMES[mode];
  const W = 840, H = 246, top = 0;
  const step = 14.6, r = 5.3, gx = 34 + r, gy = top + 98;
  const days = calendar.weeks.flatMap((w, wi) => w.contributionDays.map((d) => ({ ...d, wi, di: new Date(`${d.date}T00:00:00Z`).getUTCDay() })));
  const last = days.at(-1);
  const dots = days.map((d) => {
    const fill = LEVELS[d.contributionLevel] ?? t.empty;
    const cx = (gx + d.wi * step).toFixed(1), cy = (gy + d.di * step).toFixed(1);
    const pulse = d === last ? `<animate attributeName="r" values="${r};${r + 1.6};${r}" dur="1.8s" repeatCount="indefinite"/>` : '';
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}">${pulse}</circle>`;
  }).join('');
  const months = [];
  calendar.weeks.forEach((w, wi) => {
    const first = w.contributionDays.find((d) => d.date.endsWith('-01') || (wi === 0 && d === w.contributionDays[0]));
    const day = w.contributionDays[0];
    const m = new Date(`${day.date}T00:00:00Z`);
    if (wi > 0 && m.getUTCDate() <= 7) months.push({ wi, label: m.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }) });
    else if (wi === 0 && first) months.push({ wi, label: m.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }) });
  });
  const monthLabels = months.filter((m, i) => i === 0 || m.wi - months[i - 1].wi >= 3)
    .map((m) => text(m.label, { size: 11.5, x: gx - r + m.wi * step, y: gy - 16, fill: t.muted }).svg).join('');
  const total = calendar.totalContributions.toLocaleString('en-US');
  const title = text(`${total} contributions`, { font: 'display', size: 26, x: 34, y: top + 50, fill: t.ink, tracking: -0.4 });
  const sub = text(' in the last year', { size: 16, x: 34 + title.width, y: top + 50, fill: t.muted });
  const legend = ['', ...Object.keys(LEVELS)].map((k, i) => `<circle cx="${W - 34 - r - (4 - i) * 14}" cy="${top + 44}" r="${r}" fill="${LEVELS[k] ?? t.empty}"/>`).join('') +
    text('Less', { size: 11.5, x: W - 34 - 2 * r - 4 * 14 - 8, y: top + 48, fill: t.muted, anchor: 'end' }).svg;
  // 足あとは草の下の帯を左から右へ歩き、今日の列の真下で上を向いて止まる。ドットには重ねない。
  const lastX = gx + last.wi * step;
  const bandY = gy + 6 * step + 28;
  const pawFill = t.dark ? '#d9d4cc' : '#121212';
  const steps = [];
  for (let k = 0; k < 11; k++) steps.push([lastX - 290 + k * 24, bandY + (k % 2 ? -5 : 5), 90]);
  steps.push([lastX - 14, bandY - 2, 40], [lastX, bandY - 6, 0]);
  const DUR = 9;
  const trail = steps.map(([x, y, angle], i) => paw(x, y, angle, pawFill, t.dark ? 0.7 : 0.8, (i * 0.42) / DUR, DUR)).join('');
  const body = `${card(W, H, t.bg)}${title.svg}${sub.svg}${legend}${monthLabels}${dots}${trail}`;
  return svg(W, H, body, `${total} contributions in the last year.`);
}

function footer(mode) {
  const t = THEMES[mode];
  const W = 840, H = 220;
  const cat = fs.readFileSync(new URL('assets/cat-sleep.svg', root), 'utf8')
    .replace(/^<svg[^>]*>/, '').replace('</svg>', '').replaceAll('stroke="#fff"', `stroke="${t.bg}"`);
  const z = (x, y, size, d) =>
    `<g opacity="0">${text('z', { font: 'display', size, x, y, fill: t.muted }).svg}<animate attributeName="opacity" values="0;1;0" dur="3.6s" begin="${d}s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="translate" values="0 6;6 -10" dur="3.6s" begin="${d}s" repeatCount="indefinite"/></g>`;
  const body = `${t.dark ? `<defs>${OUTLINE}</defs>` : ''}<g transform="translate(${W / 2 - 110} 66) scale(1.1)"${t.dark ? ' filter="url(#o)"' : ''}>${cat}</g>` +
    `${z(W / 2 - 62, 88, 18, 0)}${z(W / 2 - 46, 74, 24, 1.2)}${z(W / 2 - 26, 62, 30, 2.4)}` +
    text('Thanks for stopping by.', { font: 'bold', size: 15, x: W / 2, y: 208, fill: t.muted, anchor: 'middle' }).svg;
  return svg(W, H, body, 'A sleeping cat. Thanks for stopping by.');
}

const data = await loadData();
const weir = data.repository;
const CARDS = [
  { file: 'app-cafflog', name: 'CaffLog', icon: 'cafflog.jpg', kind: 'iOS · iPhone and iPad', tagline: ['Make caffeine work for you.', "See what's left in your body at bedtime."], meta: 'FREE ON THE APP STORE  ·  5 LANGUAGES', bg: { light: '#f7ecdf', dark: '#261e19' } },
  { file: 'app-habitdot', name: 'HabitDot', icon: 'habitdot.jpg', kind: 'iOS · iPhone and iPad', tagline: ['Connect your days, dot by dot.', 'A simple, colorful habit tracker.'], meta: 'FREE ON THE APP STORE  ·  EN / JA', bg: { light: '#fdebf2', dark: '#2a1a22' } },
  {
    file: 'oss-weir', name: 'weir', icon: 'weir.png', kind: 'macOS · Open source', tagline: ['A native Mac window for Claude Code', 'and Codex. See which one needs you.'],
    meta: [`★ ${weir.stargazerCount}`, weir.latestRelease?.tagName, 'SWIFT', 'MIT LICENSE'].filter(Boolean).join('  ·  '),
    bg: { light: '#eef0f6', dark: '#1d1f27' },
  },
];
const calendar = data.user.contributionsCollection.contributionCalendar;
for (const mode of ['light', 'dark']) {
  const write = (name, content) => fs.writeFileSync(new URL(`${name}-${mode}.svg`, dist), content);
  write('header', header(mode));
  write('terminal', terminal(mode));
  write('contributions', contributions(mode, calendar));
  write('footer', footer(mode));
  for (const c of CARDS) write(c.file, appCard(mode, c));
}
console.log(fs.readdirSync(dist).join('\n'));
