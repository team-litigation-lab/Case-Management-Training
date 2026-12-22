// @check node — Each Case Flow day's narrated video has the day's drawn lesson slides too (the lessons no Canva page teaches), in teaching order, each with its picture, its narration and its start
// A lesson that no deck page stands in for (it is in no build/videoslide/dayN.json `lessons`) keeps its own drawn slide
// (js/cm-case-flow.js `lean`). Its day's video teaches it as well: build/videoslide/dayN.json `video.drawn` lists every
// such lesson taught on Case Flow Day N (CF.sequence), once and in teaching order, each
//   · after a page of the deck that is in the video (`after`), at a start time between that page's and the next slide's;
//   · with its picture (decks/dayN/drawn/NN-<lesson>.webp, 1600×900, as the slides window draws the slide);
//   · with its narration: the slide's `narration` in build/case-flow/scripts/dN.json, spoken prose that Presenter view
//     shows as the slide's script (the captions say it word for word: narration-captions.cjs).
// Usage: node .github/scripts/video-drawn.cjs
const fs = require('fs');
const path = require('path');
const ROOT = process.cwd();
global.window = {};
require(path.join(ROOT, 'js/cm-case-flow-data.js'));
const CF = window.CM_CASE_FLOW, fail = [];
const STORED = {}; CF.days.forEach(d => d.modules.forEach(m => m.blocks.forEach(b => { STORED[b.id] = b; })));
const SCRIPTS = {};
for (const f of fs.readdirSync(path.join(ROOT, 'build/case-flow/scripts')).filter(x => /^d\d+\.json$/.test(x))) Object.assign(SCRIPTS, JSON.parse(fs.readFileSync(path.join(ROOT, 'build/case-flow/scripts', f), 'utf8')));
const specs = {};
for (const n of [1, 2, 3, 4, 5]) specs[n] = JSON.parse(fs.readFileSync(path.join(ROOT, `build/videoslide/day${n}.json`), 'utf8'));
const decked = new Set(Object.values(specs).flatMap(s => Object.keys(s.lessons || {})));
const webpSize = (f) => { const b = fs.readFileSync(f); if (b.toString('ascii', 0, 4) !== 'RIFF' || b.toString('ascii', 8, 12) !== 'WEBP') return null;
  const k = b.toString('ascii', 12, 16);
  if (k === 'VP8X') return [1 + b.readUIntLE(24, 3), 1 + b.readUIntLE(27, 3)];
  if (k === 'VP8 ') return [b.readUInt16LE(26) & 0x3fff, b.readUInt16LE(28) & 0x3fff];
  if (k === 'VP8L') { const v = b.readUInt32LE(21); return [1 + (v & 0x3fff), 1 + ((v >> 14) & 0x3fff)]; }
  return null; };
let total = 0;
for (const day of CF.sequence) {
  const n = day.n, spec = specs[n]; if (!spec || !spec.video) continue;
  const want = day.phases.flatMap(p => p.blocks).filter(id => STORED[id] && STORED[id].kind === 'lesson' && !STORED[id].retired && !decked.has(id));
  const drawn = spec.video.drawn || [];
  const got = drawn.map(x => x.lesson);
  if (got.join(' ') !== want.join(' ')) fail.push(`day${n}.json video.drawn should be the day's drawn lessons in teaching order: want [${want.join(', ')}], has [${got.join(', ')}]`);
  const starts = spec.slides.map((s, i) => ({ t: spec.video.starts[i], page: s.page }));
  drawn.forEach((x, i) => {
    total++;
    const at = starts.findIndex(s => s.page === x.after);
    if (at < 0) return fail.push(`day${n}.json video.drawn ${x.lesson}: follows page ${x.after}, which is not in the video`);
    const lo = i && drawn[i - 1].after === x.after ? drawn[i - 1].start : starts[at].t, hi = at + 1 < starts.length ? starts[at + 1].t : Infinity;
    if (!(typeof x.start === 'number' && x.start > lo && x.start < hi)) fail.push(`day${n}.json video.drawn ${x.lesson}: its start ${x.start} should fall after ${lo}s and before ${hi}s (record the video: make_video.py prints the starts)`);
    const img = path.join(ROOT, String(x.img || '').replace(/^\//, ''));
    if (!new RegExp(`^/decks/day${n}/drawn/\\d{2}-${x.lesson}\\.webp$`).test(x.img || '')) fail.push(`day${n}.json video.drawn ${x.lesson}: its picture should be /decks/day${n}/drawn/NN-${x.lesson}.webp: ${x.img}`);
    else if (!fs.existsSync(img)) fail.push(`${x.img} is missing`);
    else { const wh = webpSize(img); if (!wh || wh[0] !== 1600 || wh[1] !== 900) fail.push(`${x.img} should be 1600×900, as the deck pages: ${wh}`); }
    const sc = (SCRIPTS[x.lesson] || {})[x.view || 'rules'] || {};
    if (!sc.narration) fail.push(`build/case-flow/scripts: ${x.lesson}.${x.view || 'rules'} has no narration for the Day ${n} video`);
    else if (/^\s*•/m.test(sc.narration)) fail.push(`${x.lesson}.${x.view || 'rules'}.narration should be spoken prose, not talking points`);
  });
  const dir = path.join(ROOT, `decks/day${n}/drawn`);
  if (fs.existsSync(dir)) fs.readdirSync(dir).forEach(f => { if (!drawn.some(x => path.basename(x.img || '') === f)) fail.push(`decks/day${n}/drawn/${f} is in no video (video.drawn)`); });
}
for (const [id, c] of Object.entries(SCRIPTS)) for (const [v, x] of Object.entries(c)) if (x && x.narration && !Object.values(specs).some(s => ((s.video || {}).drawn || []).some(y => y.lesson === id && (y.view || 'rules') === v))) fail.push(`${id}.${v} has a narration, but no day's video.drawn plays it`);
if (fail.length) { console.log(`✗ drawn slides in the videos (${fail.length}):\n  ` + fail.join('\n  ')); process.exit(1); }
console.log(`🎬 The narrated videos teach the ${total} drawn lesson slides too, each in teaching order after its day's deck pages, with its picture and its narration (Presenter view's script).`);
