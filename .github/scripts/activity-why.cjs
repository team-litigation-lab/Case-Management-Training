// @check browser — 🎯 Why this activity: every practical activity's Your Task in the 🧪 Practice Lab carries its rationale card (why it matters, the risk if skipped, what it builds), between 📂 Your Case and ✅ What to do, bold and at least 16px
// js/cm-activity-why.js. Every Case Flow block of kind "activity" that isn't retired has an entry (no more, no fewer), and on its
// 🧪 Practice Lab page the Your Task shows the card with its three lines, after 📂 Your Case and before the steps, every piece of
// its text bold (700+) and at least 16px, with no sideways scroll at 1366×768.
// Usage: node .github/scripts/activity-why.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  page.on('pageerror', e => fail(`page error: ${e.message}`));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  const last = 'Why' + String(Date.now()).slice(-6).replace(/\d/g, d => 'abcdefghij'[d]);
  await signIn(page, 'Dana', last, 'B100926');

  const ids = await page.evaluate(() => {
    const out = []; (window.CM_CASE_FLOW.days || []).forEach(d => (d.modules || []).forEach(m => (m.blocks || []).forEach(b => { if (b.kind === 'activity' && !b.retired) out.push(b.id); })));
    return { acts: out, why: window.CMActivityWhy ? CMActivityWhy.ids() : null };
  });
  if (!ids.why) { fail('js/cm-activity-why.js did not load (no CMActivityWhy)'); }
  else {
    const no = ids.acts.filter(id => !ids.why.includes(id)), extra = ids.why.filter(id => !ids.acts.includes(id));
    if (no.length) fail(`practical activities with no 🎯 Why this activity: ${no.join(', ')}`);
    if (extra.length) fail(`rationales for no active activity (retired or renamed): ${extra.join(', ')}`);
  }

  let shown = 0;
  for (const id of ids.acts) {
    // a later day's activity opens as a trainer presents it (a new trainee's later days are still locked)
    const ok = await page.evaluate((id) => { state.isAdmin = !/^d1/.test(id); try { return cmTaskLab.openView(id, 'task'); } catch (e) { return false; } }, id);
    if (!ok) { fail(`${id}: its Your Task did not open in the 🧪 Practice Lab`); continue; }
    await page.waitForTimeout(250);
    const r = await page.evaluate((id) => {
      const task = document.querySelector('#app .ctl-page .cfx-task1'), c = task && task.querySelector(`.cfx-rat[data-why="${id}"]`);
      if (!c) return { card: false };
      const yc = task.querySelector('.cfx-yc'), steps = task.querySelector('.cfx-steps');
      const small = [...c.querySelectorAll('p, dt, dd')].filter(e => e.getClientRects().length).map(e => { const s = getComputedStyle(e); return [e.textContent.trim().slice(0, 30), parseFloat(s.fontSize), Number(s.fontWeight)]; }).filter(x => x[1] < 16 || x[2] < 700);
      return { card: true, rows: c.querySelectorAll('dd').length, filled: [...c.querySelectorAll('dd')].every(d => d.textContent.trim().length > 20),
        afterCase: !yc || yc.nextElementSibling === c, beforeSteps: !steps || (c.compareDocumentPosition(steps) & Node.DOCUMENT_POSITION_FOLLOWING) > 0,
        small, sideways: document.documentElement.scrollWidth - innerWidth };
    }, id);
    if (!r.card) { fail(`${id}: no 🎯 Why this activity card on its Your Task`); continue; }
    shown++;
    if (r.rows !== 3 || !r.filled) fail(`${id}: the card should have its three lines filled (why it matters, the risk, what it builds)`);
    if (!r.afterCase || !r.beforeSteps) fail(`${id}: the card should sit after 📂 Your Case and before ✅ What to do`);
    if (r.small.length) fail(`${id}: text under bold 16px on the card: ${JSON.stringify(r.small.slice(0, 3))}`);
    if (r.sideways > 1) fail(`${id}: the page scrolls sideways by ${r.sideways}px`);
  }

  await browser.close();
  if (failures.length) { console.error('✗ activity-why\n  ' + failures.join('\n  ')); process.exit(1); }
  console.log(`✓ activity-why: 🎯 Why this activity on all ${shown} practical activities' Your Task, after 📂 Your Case, bold 16px`);
})().catch(e => { console.error('✗ activity-why: ' + e.message); process.exit(1); });
