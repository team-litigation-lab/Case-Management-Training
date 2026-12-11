// @check browser — 🧪 Practice: a tile opens its activity in the Practice Lab (← Back to the Practice Lab · where you are · Return to Day N; the day's activities beside it, each with its status; 🧪 Every activity), and each activity's bar offers the tools it is worked in; two activities on one deck slide (1.20 & 1.21) keep every link
// js/cm-task-lab.js, as the LSH labs set their practice up. As a trainee on Day 1 (open), at 1366×768:
//   · on the 🧪 Practice page, a tile's OPEN → stays on the page and opens that activity in the Practice Lab (state.taskLab), not
//     its slide in the deck;
//   · the bar reads ← Back to the Practice Lab, "Practice Lab · Day N · Activity k of M ·", the activity's title, and Return to Day N;
//   · beside it, Day N's activities, the one open marked, each with its status (Not started, In progress or ✓ Done), and 🧪 Every
//     activity under them;
//   · ← Back to the Practice Lab (and 🧪 Every activity) go back to the 🧪 Practice page on that day; Return to Day N goes to the
//     activity's slide in the day's deck.
// Usage: node .github/scripts/practice-lab-page.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', e => fail(`page error: ${e.message}`));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  await signIn(page, 'Lab', 'Pagecheck', 'B100926');
  const sleep = (ms) => page.waitForTimeout(ms);
  const hub = () => page.evaluate(async () => { state.taskLab = null; state.cfPxDay = 1; goto('practice'); render(); await new Promise(r => setTimeout(r, 300));
    document.querySelectorAll('.overlay, .kt-modal').forEach(o => o.remove()); return document.querySelectorAll('.cf-px-tile:not(.locked)').length; });

  const tiles = await hub();
  if (!tiles) fail('the 🧪 Practice page shows no open activity on Day 1');
  else {
    const want = await page.evaluate(() => (document.querySelectorAll('.cf-px-tile:not(.locked) b')[1] || {}).textContent || '');
    await page.evaluate(() => document.querySelectorAll('.cf-px-tile:not(.locked)')[1].click()); await sleep(500);
    const s = await page.evaluate(() => { const p = document.querySelector('.ctl-page'), q = (x) => p && p.querySelector(x);
      return { view: state.view, lab: !!state.taskLab, page: !!p, back: (q('.ctl-crumbs .ctl-lab') || {}).textContent || '', ret: (q('.ctl-crumbs .ctl-back') || {}).textContent || '',
        crumb: (q('.ctl-crumbs .ctl-h small') || {}).textContent || '', title: (q('.ctl-crumbs .ctl-h b') || {}).textContent || '',
        items: p ? [...p.querySelectorAll('.ctl-side li button')].map(b => ({ on: b.classList.contains('on'), st: (b.querySelector('.ctl-st2') || {}).textContent || '' })) : [],
        every: !!q('.ctl-side .ctl-every'), card: !!q('#lessonSlideWrap .cf-card') }; });
    if (s.view !== 'practice' || !s.lab || !s.page) fail(`OPEN → on a tile should open the activity in the Practice Lab, on the 🧪 Practice page: ${JSON.stringify({ view: s.view, lab: s.lab, page: s.page })}`);
    else {
      if (!/← Back to the Practice Lab/.test(s.back)) fail(`the bar should start with ← Back to the Practice Lab: "${s.back}"`);
      if (!/^Return to Day 1$/.test(s.ret.trim())) fail(`the bar should end with Return to Day 1: "${s.ret}"`);
      if (!/Practice Lab · Day 1 · Activity 2 of \d+/.test(s.crumb)) fail(`the bar should say where you are (Practice Lab · Day 1 · Activity 2 of N): "${s.crumb}"`);
      if (!s.title || (want && s.title.indexOf(want.trim().slice(0, 20)) < 0)) fail(`the bar should carry the activity's title ("${want}"): "${s.title}"`);
      if (s.items.length < 2 || s.items.filter(x => x.on).length !== 1 || !s.items[1].on) fail(`Day 1's activities should be beside it, the one open marked: ${JSON.stringify(s.items)}`);
      if (s.items.some(x => !/^(Not started|In progress|✓ Done)$/.test(x.st))) fail(`each activity in the list should carry its status: ${JSON.stringify(s.items.map(x => x.st))}`);
      if (!s.every) fail('🧪 Every activity should be under the list');
      if (!s.card) fail("the activity's own Your Task should be on the page");
      await page.click('.ctl-crumbs .ctl-lab'); await sleep(400);
      const b = await page.evaluate(() => ({ view: state.view, lab: !!state.taskLab, day: state.cfPxDay, tiles: document.querySelectorAll('.cf-px-tile').length }));
      if (b.view !== 'practice' || b.lab || b.day !== 1 || !b.tiles) fail(`← Back to the Practice Lab should go back to the 🧪 Practice page on Day 1: ${JSON.stringify(b)}`);
      await page.evaluate(() => document.querySelectorAll('.cf-px-tile:not(.locked)')[1].click()); await sleep(400);
      await page.click('.ctl-crumbs .ctl-back'); await sleep(600);
      const r = await page.evaluate(() => ({ view: state.view, lab: !!state.taskLab }));
      if (r.view !== 'day' || r.lab) fail(`Return to Day 1 should go to the activity's slide in Day 1's deck: ${JSON.stringify(r)}`);
    }
  }

  // 🛠 in sync with the tools: on every day (as a trainer: every day open), each activity's bar has a button for each tool it
  // is worked in (its blockTools, beyond 🗂 LSH CaseWorX and 📁 Case Backup Files) that the day's 🛠 Tools row offers, and nothing else
  const sync = await page.evaluate(async () => { const sleep = t => new Promise(r => setTimeout(r, t)); state.isAdmin = true; const out = []; const T = window.cmCaseFlowTest;
    for (const d of DAYS.filter(x => x.cf)) {
      state.taskLab = null; state.cfPxDay = d.cf.n; goto('practice'); render(); await sleep(120);
      const row = new Set([...document.querySelectorAll('.cf-px-tools [data-tool]')].map(x => x.getAttribute('data-tool')));
      for (let li = 0; li < d.lessons.length; li++) { const b = d.lessons[li].cf.block; if (b.kind !== 'activity') continue;
        cmTaskLab.open(d.id, li); await sleep(120);
        const bar = [...document.querySelectorAll('.ctl-work .cfx-task-foot [data-tool]')].map(x => x.getAttribute('data-tool'));
        const want = T.blockTools(b).filter(id => id !== 'cms' && id !== 'drive' && row.has(id));
        const miss = want.filter(id => !bar.includes(id)), extra = bar.filter(id => !want.includes(id));
        if (miss.length || extra.length) out.push(`Day ${d.cf.n} ${b.id}: missing ${miss.join(',') || '-'}, extra ${extra.join(',') || '-'}`); } }
    state.isAdmin = false; return out; });
  if (sync.length) fail(`each activity's bar should offer the tools it is worked in, as the day's 🛠 Tools row does: ${sync.join(' | ')}`);

  // two activities on one deck slide (js/cm-task-lab.js PAIRS, 1.20 & 1.21): only the layout changed, every link still works
  const pair = await page.evaluate(async () => { const sleep = t => new Promise(r => setTimeout(r, t)); state.isAdmin = true; const out = [];
    for (const d of DAYS.filter(x => x.cf)) { const deck = buildDaySlides(d);
      for (let k = 0; k < deck.length; k++) { const sl = deck[k]; if (sl.type !== 'topic' || sl.pair == null) continue; const id = li => d.lessons[li].cf.block.id;
        if (deck.some((x, i) => i !== k && x.type === 'topic' && x.lessonIndex === sl.pair)) out.push(`${id(sl.pair)} still has a slide of its own`);
        for (const [n, li] of [[0, sl.lessonIndex], [1, sl.pair]]) {
          goto('day', d.id); state.dayViewMode = 'slides'; goToSlide(k); await sleep(250);
          const go = document.querySelectorAll('#lessonSlideWrap .ctl-half .ctl-go')[n]; if (!go) { out.push(`slide ${k + 1} has no ▶ Start for ${id(li)}`); continue; }
          go.click(); await sleep(300);
          if (!state.taskLab || state.taskLab.li !== li) out.push(`▶ Start ${n + 1} on slide ${k + 1} should open ${id(li)} in the Practice Lab`);
          const back = document.querySelector('.ctl-crumbs .ctl-back'); if (back) { back.click(); await sleep(400); }
          if (state.view !== 'day' || state.lessonSlide !== k) out.push(`Return to Day ${d.cf.n} from ${id(li)} should land on slide ${k + 1}: ${state.view} ${state.lessonSlide + 1}`); }
        // the Roadmap opens both, a place saved on the second's old slide comes back on the pair, and the title names both
        openRoadmap(); const shut = document.querySelectorAll('.rmx-topic:disabled').length; closeRoadmap(); if (shut) out.push(`the 🗺 Roadmap has ${shut} topic(s) a trainer can't open`);
        const keys = cmSlideKeys.keysOf(d), old = keys.slice(); old.splice(k + 1, 0, id(sl.pair) + ':task');
        if (cmSlideKeys.resolve(keys, cmSlideKeys.trail(old, k + 1)) !== k) out.push(`a place saved on ${id(sl.pair)}'s old slide should come back on slide ${k + 1}`);
        const t = daySlideTitle(d, sl); if (t.indexOf(d.lessons[sl.lessonIndex].h) < 0 || t.indexOf(d.lessons[sl.pair].h) < 0) out.push(`the slide's name should carry both activities: "${t}"`); } }
    state.isAdmin = false; return out; });
  if (pair.length) fail(`two activities on one slide: ${pair.join(' | ')}`);

  await browser.close();
  if (failures.length) { console.error(failures.length + ' problem(s):\n' + failures.map((f, i) => `${i + 1}. ${f}`).join('\n')); process.exit(1); }
  console.log('🧪 Practice: a tile opens its activity in the Practice Lab (← Back to the Practice Lab · Practice Lab · Day 1 · Activity 2 of N · its title · Return to Day 1), Day 1\'s activities beside it with their status and 🧪 Every activity; both ways out work; every activity\'s bar offers its tools, as the day\'s 🛠 Tools row does.');
  console.log('All good.');
})().catch(e => { console.error(e); process.exit(1); });
