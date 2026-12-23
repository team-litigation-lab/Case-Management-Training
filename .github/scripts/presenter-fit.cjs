// @check browser — 🖥 Presenter view fits one screen at 1366×768 and 1920×1080: the console, the live copy, Previous / Next and the notes all sit above the footer bar, the notes scrolling in their own box
// js/cm-updates.js's Presenter view: the notes were height:calc(100vh - 24px) under the day's header, so the console ran 200px
// past a 768px window and Previous / Next sat under the footer bar. As a trainer, Day 1's slide 4 in Presenter view: the
// page (main) doesn't scroll, the console (.pv) ends inside it, the slide picker row (.pv-nav) and the notes (.pv-cues) end
// inside the console, and the notes scroll in their own box when they are long.
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  for (const vp of [{ width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
    const ctx = await browser.newContext({ viewport: vp }); const page = await ctx.newPage();
    page.on('pageerror', (e) => fail(`${vp.width}: page error: ${e.message}`));
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(600);
    await signIn(page, 'Pia', 'Fit' + String(Date.now()).slice(-5).replace(/\d/g, (d) => 'abcdefghij'[d]), 'B100926');
    await page.evaluate(() => { document.querySelectorAll('#ktLogin, .kt-modal').forEach((o) => o.remove()); state.isAdmin = true; const d = DAYS.find((x) => x.cf && x.cf.n === 1); goto('day', d.id); state.dayViewMode = 'slides'; goToSlide(3); });
    await page.waitForTimeout(800);
    const pop = ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null);
    await page.evaluate(() => presenterStart()); await pop; await page.waitForTimeout(2500);
    const r = await page.evaluate(() => {
      const B = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom) }; };
      const pv = document.querySelector('.pv'), main = pv && pv.closest('main');
      return { pv: B('.pv'), nav: B('.pv-nav'), cues: B('.pv-cues'), main: main ? { bottom: Math.round(main.getBoundingClientRect().bottom), sh: main.scrollHeight, ch: main.clientHeight } : null,
        cuesScroll: (() => { const c = document.querySelector('.pv-cues'); return c ? getComputedStyle(c).overflowY : ''; })(), vh: innerHeight };
    });
    if (!r.pv || !r.main) fail(`${vp.width}×${vp.height}: Presenter view did not open`);
    else {
      if (r.main.sh > r.main.ch + 2) fail(`${vp.width}×${vp.height}: the page scrolls ${r.main.sh - r.main.ch}px under Presenter view: it doesn't fit one screen`);
      if (r.pv.bottom > r.main.bottom || r.pv.bottom > r.vh) fail(`${vp.width}×${vp.height}: the console ends at ${r.pv.bottom}px, past the page (${r.main.bottom}px)`);
      if (!r.nav || r.nav.bottom > r.pv.bottom) fail(`${vp.width}×${vp.height}: Previous / Next end at ${r.nav && r.nav.bottom}px, past the console (${r.pv.bottom}px): under the footer bar`);
      if (!r.cues || r.cues.bottom > r.pv.bottom) fail(`${vp.width}×${vp.height}: the notes end at ${r.cues && r.cues.bottom}px, past the console (${r.pv.bottom}px)`);
      if (!/auto|scroll/.test(r.cuesScroll)) fail(`${vp.width}×${vp.height}: the notes don't scroll in their own box (${r.cuesScroll})`);
    }
    await ctx.close();
  }
  await browser.close();
  if (failures.length) { console.error('Presenter view fit check FAILED:\n' + failures.map((f, i) => `${i + 1}. ${f}`).join('\n')); process.exit(1); }
  console.log('Presenter view fit check passed: at 1366×768 and 1920×1080 the console, Previous / Next and the notes sit above the footer bar');
})().catch((e) => { console.error(e); process.exit(1); });
