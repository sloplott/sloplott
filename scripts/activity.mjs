// activity.mjs - draws images/activity-{light,dark}.svg from the public contribution calendar
import { readFileSync, writeFileSync } from 'node:fs';

const WEEKS = 26, W = 648, A = 15, B = 6.4, MAX = 62;
const glyphs = JSON.parse(readFileSync(new URL('glyphs.json', import.meta.url)));
const themes = {
  light: { fg: '#1f2328', mut: '#59636e', levels: ['#e4e8ec', '#a9d3ba', '#6fb78d', '#439a6b', '#2b7a50'] },
  dark: { fg: '#f0f6fc', mut: '#9198a1', levels: ['#2d333b', '#29543d', '#357a55', '#469c6d', '#62c58c'] },
};

async function load() {
  if (process.env.SAMPLE) return JSON.parse(readFileSync(process.env.SAMPLE));
  const to = new Date(), from = new Date(to - WEEKS * 7 * 864e5);
  const query = `query($login:String!,$from:DateTime!,$to:DateTime!){user(login:$login){contributionsCollection(from:$from,to:$to){contributionCalendar{weeks{contributionDays{date weekday contributionCount}}}}}}`;
  const res = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: { authorization: `Bearer ${process.env.GITHUB_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ query, variables: { login: process.env.LOGIN, from, to } }),
  });
  const json = await res.json();
  if (!res.ok || json.errors) throw new Error(`GraphQL ${res.status}: ${JSON.stringify(json.errors ?? json)}`);
  return json.data.user.contributionsCollection.contributionCalendar.weeks;
}

const width = (s, size, w) => [...s].reduce((n, c) => n + glyphs[w][c][0], 0) * size / 100;
function text(s, x, y, size, fill, w = 400, anchor = 'start') {
  if (anchor === 'end') x -= width(s, size, w);
  let out = '';
  for (const c of s) {
    const [adv, d] = glyphs[w][c];
    if (d) out += `<path transform="translate(${x.toFixed(1)} ${y}) scale(${size / 100})" d="${d}"/>`;
    x += adv * size / 100;
  }
  return `<g fill="${fill}">${out}</g>`;
}

const shade = (hex, k) => '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * k).toString(16).padStart(2, '0')).join('');

function draw(weeks, t) {
  const days = weeks.flatMap((w) => w.contributionDays);
  const total = days.reduce((n, d) => n + d.contributionCount, 0);
  const max = Math.max(1, ...days.map((d) => d.contributionCount));
  let run = 0, best = 0;
  for (const d of days) { run = d.contributionCount ? run + 1 : 0; best = Math.max(best, run); }
  const byDay = Array(7).fill(0);
  for (const d of days) byDay[d.weekday] += d.contributionCount;
  const names = ['domingo', 'segunda', 'terça', 'quarta', 'quinta', 'sexta', 'sábado'];
  const n = weeks.length, x0 = (W - (n + 7) * A) / 2 + 7 * A, y0 = 74, H = Math.ceil(y0 + (n + 7) * B + 14);
  const p = (...q) => q.map((v) => v.map((z) => z.toFixed(1)).join(',')).join(' ');
  let cubes = '';
  weeks.forEach((week, i) => {
    let g = '';
    for (const d of week.contributionDays) {
      const c = d.contributionCount, r = Math.sqrt(c / max), lv = c ? Math.min(4, 1 + Math.floor(r * 3.99)) : 0;
      const h = c ? 6 + r * (MAX - 6) : 2, k = d.weekday, G = 0.9;
      const x = x0 + (i - k) * A, y = y0 + (i + k) * B, a = A * G, b = B * G, col = t.levels[lv];
      g += `<polygon fill="${shade(col, 0.62)}" points="${p([x - a, y + b - h], [x, y + 2 * b - h], [x, y + 2 * b], [x - a, y + b])}"/>`
        + `<polygon fill="${shade(col, 0.8)}" points="${p([x + a, y + b - h], [x, y + 2 * b - h], [x, y + 2 * b], [x + a, y + b])}"/>`
        + `<polygon fill="${col}" points="${p([x, y - h], [x + a, y + b - h], [x, y + 2 * b - h], [x - a, y + b - h])}"/>`;
    }
    cubes += `<g class="e" style="animation-delay:${(i * 0.05).toFixed(2)}s"><g class="v" style="animation-delay:${(2 + i * 0.09).toFixed(2)}s">${g}</g></g>`;
  });
  const css = '.e{animation:e .6s cubic-bezier(.2,.7,.2,1) both}@keyframes e{from{opacity:0;transform:translateY(-22px)}}'
    + '.v{animation:v 8s ease-in-out infinite}@keyframes v{0%,10%,100%{transform:none}5%{transform:translateY(-6px)}}'
    + '@media (prefers-reduced-motion:reduce){*{animation:none!important}}';
  const R = W - 4;
  const stats = text(String(total), R, 44, 50, t.fg, 600, 'end') + text('contribuições em 6 meses', R, 68, 20, t.mut, 400, 'end')
    + text(best === 1 ? '1 dia' : `${best} dias`, 4, H - 62, 30, t.fg, 600) + text('maior sequência', 4, H - 40, 18, t.mut)
    + (total ? text(`mais ativo: ${names[byDay.indexOf(Math.max(...byDay))]}`, 4, H - 16, 18, t.mut) : '');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" role="img"><title>${total} contribuições em 6 meses</title><style>${css}</style>${cubes}${stats}</svg>\n`;
}

const weeks = await load();
for (const [name, t] of Object.entries(themes)) writeFileSync(new URL(`../images/activity-${name}.svg`, import.meta.url), draw(weeks, t));
