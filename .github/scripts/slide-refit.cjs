// @check browser — A slide scaled down while something on it was briefly taller is fitted again once that settles (js/cm-slide-refit.js), and a slide that really is long keeps its size
// A slide is fitted to its screen once, as it is drawn (js/cm-updates.js fitSlideZoom). Anything briefly taller on the card at
// that moment used to leave the slide scaled down for good, its type under 16px (slide-type.cjs, now and then, on a busy
// machine). On Day 2's activity card (d2m2-a2): a block put on the card scales the slide down; once it is gone the slide is
// back at the size it had; while it stays, the slide stays scaled down (nothing loops).
// Usage: node .github/scripts/slide-refit.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const failures = [];
  page.on('pageerror', e => failures.push(`page error: ${e.message}`));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  await signIn(page, 'Slide', 'Refit', 'B100926');
  const r = await page.evaluate(async () => {
    const sleep = ms => new Promise(res => setTimeout(res, ms));
    state.isAdmin = true; { const kt = document.getElementById('ktLogin'); if (kt) kt.remove(); }
    const want = 'd2m2-a2', d = DAYS.find(x => x.cf && x.lessons.some(l => l.cf && l.cf.block.id === want));
    if (!d) return { err: `no Case Flow day has ${want}` };
    goto('day', d.id); state.dayViewMode = 'slides'; render(); await sleep(40);
    const slides = buildDaySlides(d), i = slides.findIndex(s => s.type === 'topic' && d.lessons[s.lessonIndex].cf && d.lessons[s.lessonIndex].cf.block.id === want);
    cmCaseFlow.clearModes(); state.lessonSlide = i; state.slidePage = 0; render(); await sleep(300);
    const z = () => Math.min(1.5, ...[...document.querySelectorAll('#lessonSlideWrap [style*="zoom"]')].map(n => Number(n.style.zoom) || 1));
    const main = document.querySelector('#lessonSlideWrap .ctl-main');
    if (!main) return { err: `${want}'s card has no .ctl-main` };
    const before = z();
    const tall = document.createElement('div'); tall.style.height = '260px'; main.appendChild(tall);
    paginateLessonSlide(); await sleep(60); const withBlock = z();
    await sleep(300); const stays = z();
    // the refit runs in the ResizeObserver, at the browser's next rendering frame, which a busy machine (CI) can put well
    // past a fixed 80ms: wait for frames, up to a second, for the size to come back; the same size is still required
    const frame = () => new Promise(res => requestAnimationFrame(() => res()));
    tall.remove(); for (let t = Date.now(); Date.now() - t < 1000 && z() !== before;) { await frame(); await sleep(10); }
    const after = z();
    return { before, withBlock, stays, after };
  });
  if (r.err) failures.push(r.err);
  else {
    if (!(r.withBlock < 1)) failures.push(`a block that makes the card too long should scale the slide down (zoom ${r.withBlock})`);
    if (r.stays !== r.withBlock) failures.push(`while the block stays, the slide should keep its size (${r.withBlock} → ${r.stays})`);
    if (Math.abs(r.after - r.before) > 0.001) failures.push(`once the block is gone the slide should be back at its size: ${r.before} before, ${r.after} after`);
  }
  await browser.close();
  if (failures.length) { console.error(failures.join('\n')); process.exit(1); }
  console.log(`A slide scaled down while its card was briefly too long is fitted again: zoom ${r.before} → ${r.withBlock} with the block (kept while it stays) → ${r.after} once it is gone.`);
})();
