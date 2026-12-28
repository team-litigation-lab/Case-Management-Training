// @check browser — The 🗺 slide map opens a Skill Activity the trainee has already worked, and the slide Next goes to, even past the furthest slide reached; the rest stay locked
// A trainee who did a Day 2 activity from the Practice Lab (or 🧪 Practice, or a tool) still saw its slides 🔒 "Reach this
// slide first" in the slide map, because the map only opened slides up to the furthest one reached (js/cm-slide-map-done.js).
//   · the activity's slides open, marked ✓, and a click goes to that slide;
//   · a slide past the furthest reached that isn't a worked activity stays locked;
//   · the furthest slide reached isn't moved by opening the map.
// Usage: node .github/scripts/slide-map-worked.cjs [base-url]
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const failures = [], fail = m => failures.push(m);
  page.on('pageerror', e => fail(`page error: ${e.message}`));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  await signIn(page, 'Map', 'Worked', 'B100926');
  await page.evaluate(() => { const kt = document.getElementById('ktLogin'); if (kt) kt.remove(); });
  const r = await page.evaluate(async () => {
    const d = DAYS.find(x => x.cf && x.cf.n === 2), slides = buildDaySlides(d);
    const isAct = i => { const sl = slides[i], l = sl && sl.type === 'topic' && d.lessons[sl.lessonIndex]; return l && l.cf.block.kind === 'activity' ? l.cf.block.id : ''; };
    const plan = slides.findIndex(sl => sl.type === 'actionPlan');
    const acts = [...new Set(slides.map((_, i) => i > plan ? isAct(i) : '').filter(Boolean))];
    const worked = acts[acts.length - 1], other = slides.findIndex((_, i) => i > plan + 1 && isAct(i) && isAct(i) !== worked);
    state.isAdmin = false; state.view = 'day'; state.dayId = d.id; state.dayViewMode = 'slides'; render();
    await new Promise(r => setTimeout(r, 300));
    state.lessonSlide = plan; state.maxSlideReached = plan;
    const real = cmCaseFlow.actDone; cmCaseFlow.actDone = id => id === worked;   // the trainee worked that one activity (from the Practice Lab)
    openSlideMap(); await new Promise(r => setTimeout(r, 80));
    const btn = i => [...document.querySelectorAll('#slideMap button.sm-item')].find(b => Number((b.querySelector('.sm-n') || {}).textContent) === i + 1);
    const wi = slides.findIndex((_, i) => isAct(i) === worked);
    const out = { plan, worked, other, wi, workedOpen: !!btn(wi) && !btn(wi).disabled, otherOpen: other >= 0 && !!btn(other) && !btn(other).disabled,
      nextOpen: !!btn(plan + 1) && !btn(plan + 1).disabled, beyond: slides.findIndex((_, i) => i > plan + 1 && !isAct(i)), lock: btn(wi) && btn(wi).querySelector('.sm-lock') ? btn(wi).querySelector('.sm-lock').textContent : '', max: state.maxSlideReached };
    if (btn(wi) && !btn(wi).disabled) btn(wi).click();
    await new Promise(r => setTimeout(r, 300));
    out.beyondOpen = out.beyond >= 0 && !!btn(out.beyond) && !btn(out.beyond).disabled; out.at = state.lessonSlide; out.mapClosed = !document.getElementById('slideMap');
    cmCaseFlow.actDone = real;
    return out;
  });
  if (!r.worked || r.wi < 0) fail(`Day 2 has no Skill Activity after the Action Plan to test with: ${JSON.stringify(r)}`);
  else {
    if (!r.workedOpen) fail(`a worked activity's slide (${r.wi + 1}, ${r.worked}) is still locked in the slide map`);
    if (r.lock !== '✓') fail(`a worked activity's slide should be marked ✓ in the map (it shows "${r.lock}")`);
    if (r.other >= 0 && r.otherOpen) fail(`an activity not worked (slide ${r.other + 1}) opened in the slide map: it should stay locked until reached`);
    if (!r.nextOpen) fail(`the slide right after the furthest reached (${r.plan + 2}, where Next goes) is locked in the map`);
    if (r.beyondOpen) fail(`a slide further on that isn't worked (${r.beyond + 1}) opened in the map`);
    if (r.max !== r.plan) fail(`opening the map moved the furthest slide reached (${r.plan} → ${r.max})`);
    if (r.at !== r.wi || !r.mapClosed) fail(`clicking the worked activity should go to its slide ${r.wi + 1} and close the map (at ${r.at + 1}, map closed: ${r.mapClosed})`);
  }
  await browser.close();
  if (failures.length) { console.error('FAIL slide-map-worked:\n  ' + failures.join('\n  ')); process.exit(1); }
  console.log(`OK: a worked Skill Activity opens in the 🗺 slide map past the furthest slide reached (Day 2, ${r.worked}); one not worked stays locked.`);
})().catch(e => { console.error(e); process.exit(1); });
