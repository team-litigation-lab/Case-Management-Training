// @check browser — ↺ A trainer's Reset attempts gives a blocked trainee their graded attempts back on one activity (the 🏅 Scorecard's activity card): asked with a reason, the answer key seen said so, the best grade kept as the floor, every reset logged; a trainee can't write a reset themselves
// js/cm-attempt-reset.js, js/cm-ai-grader.js (applyReset), js/cm-grade-cards.js and worker-attempt-reset.js, in a real browser,
// as Mau on Day 3's main practical (d3m4-a1, Completing the Final Dual-Tab Net Sheet):
//   1. three graded attempts used (94, then two lower): a fourth is refused (nothing sent to the grader);
//   2. the trainer's 🏅 Scorecard → Mau's card → the activity's card: "3 of 3 graded attempts used", ↺ Reset attempts (not in
//      Trainee view); it asks first, says "Mau has seen the answer key for this activity.", wants a reason; reset with
//      "Pressed Submit early": written on trainee:<id>.aigReset, stamped by the Worker (who), and logged on the card;
//   3. Mau's page picks it up with its normal refresh (no reload): 0 attempts used, the best grade (94) kept, ↻ Check again
//      (3 left) and the reset in the activity's history; a lower grade then keeps 94, a higher one counts;
//   4. 🔑 I'm done blocks again; a second reset reopens it; both resets in the log;
//   5. on the Worker in its signed-in mode (no browser): a trainee's own write of aigReset is dropped, and can neither change
//      nor drop a trainer's; the trainer's is stamped by the Worker (its clock, the trainer signed in); a trainer's page writing
//      back a copy from before a reset keeps it.
// The AI is answered by the test (callAIJson), as in submit-whole.cjs: the test server has no AI key.
// Usage: node .github/scripts/attempt-reset.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const path = require('path');
const { pathToFileURL } = require('url');
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);
const ID = 'd3m4-a1';
const sleep = ms => new Promise(r => setTimeout(r, ms));
const parts = { 94: [33, 28, 19, 14], 60: [20, 18, 14, 8], 50: [18, 14, 12, 6], 98: [35, 30, 20, 13], 100: [35, 30, 20, 15] };

(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  try { await inBrowser(browser); } catch (e) { fail(`the browser part stopped: ${e && e.stack || e}`); }
  await browser.close();
  try { await onWorker(); } catch (e) { fail(`the Worker part stopped: ${e && e.stack || e}`); }
  if (failures.length) { console.error('✗ attempt-reset:\n  - ' + failures.join('\n  - ')); process.exit(1); }
  console.log('✓ attempt-reset: a trainer resets a blocked trainee\'s attempts on one activity from the Scorecard (asked with a reason, the answer key seen said so), the trainee can submit again with the best grade kept, every reset is logged, and a trainee can\'t write one');
})().catch(e => { console.error('✗ attempt-reset:', e); process.exit(1); });

async function inBrowser(browser){
  // ---------- the trainee: Mau ----------
  const tc = await browser.newContext({ viewport: { width: 1366, height: 768 } });
  await tc.addInitScript(() => { window.EAPA_POLL = { live: 1000, labReset: 1000 }; });   // (the record is read every second, not every minute)
  const tp = await tc.newPage();
  tp.on('pageerror', e => fail(`trainee page error: ${e.message}`));
  tp.on('dialog', d => { fail(`a browser dialog opened on the trainee's page: "${d.message()}"`); d.dismiss().catch(() => {}); });
  await tp.goto(BASE, { waitUntil: 'load' }); await sleep(800);
  const last = 'Reset' + String(Date.now()).slice(-6).replace(/\d/g, d => 'abcdefghij'[d]);
  await signIn(tp, 'Mau', last, 'B100926');
  const tid = await tp.evaluate(() => state.traineeId);
  const get = (key) => tp.evaluate(async (key) => { const r = await fetch('/api/storage/get', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }).then(r => r.json()); return r.value ? JSON.parse(r.value) : null; }, key);
  await tp.evaluate(async (key) => { const r = await fetch('/api/storage/get', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }).then(r => r.json());
    const rec = JSON.parse(r.value || '{}'); rec.approved = true;
    await fetch('/api/storage/set', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value: JSON.stringify(rec) }) }); }, 'trainee:' + tid);
  if (!(await tp.evaluate(() => !!window.cmAttemptReset && !!(window.CMAIGrader && CMAIGrader.applyReset)))) fail('js/cm-attempt-reset.js (and CMAIGrader.applyReset) should be loaded');

  await tp.evaluate((parts) => {
    window.__sent = []; window.__parts = parts; window.__now = 94;
    window.callAIJson = async (...a) => { window.__sent.push(JSON.stringify(a)); const p = window.__parts[window.__now];
      return { accuracyScore: p[0], presenceScore: p[1], riskScore: p[2], efficiencyScore: p[3], strengths: ['You worked the Lien Tracker.'], blindspots: ['Tie out both tabs.'], growthSuggestions: ['Check each line.'] }; };
  }, parts);
  const rec = () => tp.evaluate((id) => JSON.parse(JSON.stringify(CMAIGrader.all().blocks[id] || {})), ID);
  // a complete hand-in of the whole activity (📤 Submit for grading with every task done), graded as `score`
  const handIn = async (score) => {
    const before = await tp.evaluate(() => window.__sent.length), t0 = (await rec()).tries || 0;
    await tp.evaluate(([id, s]) => { window.__now = s; CMAIGrader.handIn(id, { open: [] }); }, [ID, score]);
    await tp.waitForFunction(([id, t0]) => (CMAIGrader.all().blocks[id] || {}).tries > t0, [ID, t0], { timeout: 8000 }).catch(() => {});
    await sleep(400);
    return { sent: (await tp.evaluate(() => window.__sent.length)) - before, r: await rec() };
  };
  const blocked = async (why) => {
    const before = await tp.evaluate(() => window.__sent.length);
    await tp.evaluate(([id]) => { window.__now = 100; CMAIGrader.handIn(id, { open: [] }); }, [ID]); await sleep(800);
    const r = await rec(), sent = (await tp.evaluate(() => window.__sent.length)) - before;
    if (sent || r.score === 100) fail(`${why}: another hand-in should be refused (sent ${sent}, score ${r.score})`);
  };

  // 1. three graded attempts: 94, then 60 and 50 (the best stays 94); a fourth is refused
  let h = await handIn(94);
  if (h.r.score !== 94 || h.r.tries !== 1) fail(`the first attempt should be graded 94 (attempt 1): ${JSON.stringify({ score: h.r.score, tries: h.r.tries })}`);
  await handIn(60); h = await handIn(50);
  if (h.r.tries !== 3 || h.r.score !== 94) fail(`after three attempts: 3 used, the best (94) kept: ${JSON.stringify({ score: h.r.score, tries: h.r.tries })}`);
  await blocked('with all 3 graded attempts used');
  await tp.evaluate(() => cloudSaveNow()); await sleep(500);

  // ---------- 2. the trainer: 🏅 Scorecard → Mau's card → the activity ----------
  const ac = await browser.newContext({ viewport: { width: 1440, height: 900 } }), ap = await ac.newPage();
  ap.on('pageerror', e => fail(`trainer page error: ${e.message}`));
  ap.on('dialog', d => { fail(`a browser dialog opened on the trainer's page: "${d.message()}"`); d.dismiss().catch(() => {}); });
  await ap.goto(BASE, { waitUntil: 'load' }); await sleep(1000);
  const SEL = `.gc-card[data-block="${ID}"]`;
  const openCard = async () => {
    await ap.evaluate(() => { const k = document.getElementById('ktLogin'); if (k) k.remove(); state.isAdmin = true; state.adminPreview = false; state.adminData = null; cmScorecard.refresh(); goto('scorecard'); });
    await ap.waitForFunction(() => !!document.querySelector('#scx-scores table td.gs-name'), null, { timeout: 30000 }).catch(() => {});
    await ap.evaluate((tid) => cmScorecard.pick(tid), tid); await sleep(800);
    await ap.waitForSelector(`${SEL} .ar-row`, { timeout: 15000 }).catch(() => {});
    return ap.evaluate((sel) => { const c = document.querySelector(sel), row = c && c.querySelector('.ar-row'); if (!row) return null;
      return { text: row.textContent.replace(/\s+/g, ' '), btn: !!row.querySelector('.ar-btn'), wait: !!row.querySelector('.ar-wait'), log: [...row.querySelectorAll('.ar-log li')].map(x => x.textContent) }; }, SEL);
  };
  let card = await openCard();
  if (!card) { fail(`the trainer's Scorecard card for Mau has no ↺ Reset attempts on the activity's card (${SEL})`); return; }
  if (!card.btn || !/3 of 3 graded attempts used/.test(card.text) || !/has seen the answer key/.test(card.text)) fail(`the activity's card should say 3 of 3 used, the key seen, with ↺ Reset attempts: ${JSON.stringify(card)}`);
  // not in Trainee view
  const preview = await ap.evaluate((sel) => { state.adminPreview = true; render(); const n = document.querySelectorAll('.ar-btn, .ar-row').length; state.adminPreview = false; render(); return n; }, SEL);
  if (preview) fail(`↺ Reset attempts should be hidden in Trainee view: ${preview} shown`);
  await ap.evaluate((tid) => cmScorecard.pick(tid), tid); await sleep(500);

  const reset = async (reason) => {
    await ap.click(`${SEL} .ar-btn`); await sleep(300);
    const dlg = await ap.evaluate(() => { const d = document.querySelector('#ar-dlg [role=dialog]'); return d ? d.textContent.replace(/\s+/g, ' ') : null; });
    if (!dlg) { fail('↺ Reset attempts should ask first (no confirm opened)'); return null; }
    const n0 = ((await get('trainee:' + tid)) || {}).aigReset;
    await ap.click('#ar-dlg .ar-go'); await sleep(500);
    const err = await ap.evaluate(() => (document.querySelector('#ar-dlg .ar-err') || {}).textContent || '');
    if (!/Say why/.test(err) || JSON.stringify(((await get('trainee:' + tid)) || {}).aigReset) !== JSON.stringify(n0)) fail(`a reset without a reason should be refused, nothing written: "${err}"`);
    await ap.fill('#ar-reason', reason); await ap.click('#ar-dlg .ar-go');
    await ap.waitForFunction(() => !document.getElementById('ar-dlg'), null, { timeout: 10000 }).catch(() => fail('the confirm should close once the reset is written'));
    await sleep(400);
    return dlg;
  };
  const dlg = await reset('Pressed Submit early');
  if (dlg && (!/Mau has seen the answer key for this activity\./.test(dlg) || !/used 3 of 3/.test(dlg) || !/94%/.test(dlg))) fail(`the confirm should say Mau has seen the answer key, the attempts used and the best grade kept: "${dlg.slice(0, 400)}"`);
  let srv = ((await get('trainee:' + tid)) || {}).aigReset || {};
  const r1 = srv[ID];
  if (!r1 || r1.reason !== 'Pressed Submit early' || r1.by !== 'Trainer (open mode)' || !r1.keyed || r1.tries !== 3 || r1.best !== 94 || (r1.log || []).length !== 1)
    fail(`the reset should be on the trainee's record, stamped by the Worker (who), with the reason, the key seen, the attempts and the best grade: ${JSON.stringify(r1)}`);
  card = await ap.evaluate((sel) => { const row = document.querySelector(sel + ' .ar-row'); return row ? { log: [...row.querySelectorAll('.ar-log li')].map(x => x.textContent), wait: !!row.querySelector('.ar-wait') } : null; }, SEL);
  if (!card || card.log.length !== 1 || !/Pressed Submit early/.test(card.log[0]) || !/by Trainer \(open mode\)/.test(card.log[0]) || !/had seen the answer key/.test(card.log[0])) fail(`the activity's card should log the reset (when, who, why): ${JSON.stringify(card)}`);

  // ---------- 3. Mau's page picks it up (its normal refresh), and can submit again ----------
  await tp.waitForFunction((id) => { const r = CMAIGrader.all().blocks[id] || {}; return r.tries === 0; }, ID, { timeout: 15000 }).catch(() => {});
  let r = await rec();
  if (r.tries !== 0 || r.done || r.score !== 94) fail(`after the reset Mau's page should show 0 attempts used and the best grade (94) kept: ${JSON.stringify({ tries: r.tries, done: r.done, score: r.score })}`);
  if (!Array.isArray(r.resets) || r.resets.length !== 1 || r.resets[0].reason !== 'Pressed Submit early' || r.resets[0].tries !== 3) fail(`the reset should be in the activity's attempt history: ${JSON.stringify(r.resets)}`);
  const slide = await tp.evaluate((id) => { const d = document.createElement('div'); d.innerHTML = CMAIGrader.view(id); return { again: /Check again \(3 left\)/.test(d.textContent), key: !!d.querySelector('.aig-key'), hist: (d.querySelector('.aig-resets') || {}).textContent || '' }; }, ID);
  if (!slide.again || slide.key || !/reset your attempts/.test(slide.hist) || !/Pressed Submit early/.test(slide.hist)) fail(`Mau's grader slide should offer ↻ Check again (3 left), hide the answer key again and show the reset: ${JSON.stringify(slide)}`);
  h = await handIn(60);
  if (h.sent !== 1 || h.r.tries !== 1 || h.r.score !== 94 || !h.r.last || h.r.last.score !== 60) fail(`after the reset a lower grade (60) should be graded, attempt 1, the best (94) kept as the floor: ${JSON.stringify({ sent: h.sent, tries: h.r.tries, score: h.r.score, last: h.r.last && h.r.last.score })}`);
  h = await handIn(98);
  if (h.r.score !== 98 || h.r.tries !== 2) fail(`a higher grade after the reset should count (98, attempt 2): ${JSON.stringify({ score: h.r.score, tries: h.r.tries })}`);
  await sleep(1500);
  r = await rec();
  if ((r.resets || []).length !== 1 || r.tries !== 2) fail(`the same reset should be applied once, not again on the next refresh: ${JSON.stringify({ resets: (r.resets || []).length, tries: r.tries })}`);

  // ---------- 4. 🔑 I'm done blocks again; a second reset reopens it ----------
  await tp.evaluate((id) => CMAIGrader.finish(id), ID); await sleep(400);
  await blocked('after 🔑 I\'m done');
  await tp.evaluate(() => cloudSaveNow()); await sleep(500);
  card = await openCard();
  if (!card || !card.btn || !/I'm done chosen/.test(card.text)) fail(`the card should offer ↺ Reset attempts again, saying I'm done was chosen: ${JSON.stringify(card)}`);
  else {
    const dlg2 = await reset('Second chance after the review');
    if (dlg2 && !/Mau has seen the answer key for this activity\./.test(dlg2)) fail(`after I'm done the confirm should say Mau has seen the answer key: "${dlg2.slice(0, 300)}"`);
  }
  srv = ((await get('trainee:' + tid)) || {}).aigReset || {};
  if (!srv[ID] || (srv[ID].log || []).length !== 2 || srv[ID].reason !== 'Second chance after the review') fail(`both resets should be in the record's log: ${JSON.stringify(srv[ID])}`);
  await tp.waitForFunction((id) => ((CMAIGrader.all().blocks[id] || {}).resets || []).length === 2, ID, { timeout: 15000 }).catch(() => {});
  r = await rec();
  if (r.done || r.tries !== 0 || r.score !== 98 || (r.resets || []).length !== 2) fail(`the second reset should clear I'm done and the attempts, the best (98) kept: ${JSON.stringify({ done: r.done, tries: r.tries, score: r.score, resets: (r.resets || []).length })}`);
  h = await handIn(50);
  if (h.sent !== 1 || h.r.score !== 98) fail(`after the second reset Mau can submit again, the best (98) kept: ${JSON.stringify({ sent: h.sent, score: h.r.score })}`);
}

// ---------- 5. on the Worker in its signed-in mode: a trainee can't write a reset ----------
async function onWorker(){
  const worker = (await import(pathToFileURL(path.join(__dirname, '../../worker.js')).href)).default;
  const store = new Map();
  const env = { MASTER_ADMIN_PASSWORD: 'ci-pass', SESSION_SECRET: 'ci-secret', PORTAL_ONLY: 'off',
    LSH_KV: { get: async (k) => store.has(k) ? store.get(k) : null, put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k), list: async ({ prefix = '' } = {}) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) } };
  const api = async (p, body, token) => { const res = await worker.fetch(new Request('http://x' + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body) }), env, { waitUntil() { } });
    return { status: res.status, body: await res.json().catch(() => null) }; };
  const t = (await api('/api/auth/trainee', { name: 'Mau Forge', batch: 'B100926' })).body;
  const admin = (await api('/api/auth/admin', { passphrase: 'ci-pass' })).body.token;
  if (!t || !t.token || !admin) { fail('the Worker part could not sign in a trainee and a trainer'); return; }
  const key = 'trainee:' + t.id;
  const read = async () => { const r = await api('/api/storage/get', { key }, admin); return r.body && r.body.value ? JSON.parse(r.body.value) : null; };
  const write = (rec, tok = t.token) => api('/api/storage/set', { key, value: JSON.stringify(rec) }, tok);
  const base = { id: t.id, name: 'Mau Forge', batch: 'B100926' };
  const forged = { [ID]: { at: new Date().toISOString(), by: 'Trainer Ana', reason: 'forged', log: [{ at: new Date().toISOString(), by: 'Trainer Ana', reason: 'forged' }] } };
  await write(base);
  await write(Object.assign({}, base, { aigReset: forged }));
  let rec = await read();
  if (rec && rec.aigReset) fail(`a trainee's own write of aigReset should be dropped: ${JSON.stringify(rec.aigReset)}`);
  // the trainer's reset: stamped by the Worker
  const cur = await read();
  const sent = { at: '2001-01-01T00:00:00.000Z', by: 'Somebody else', reason: 'Pressed Submit early', keyed: true, tries: 3, best: 94 };
  await write(Object.assign({}, cur, { aigReset: { [ID]: Object.assign({}, sent, { log: [sent] }) } }), admin);
  rec = await read();
  const a = rec && rec.aigReset && rec.aigReset[ID];
  if (!a || a.by !== 'Trainer (admin password)' || a.at === sent.at || Date.parse(a.at) < Date.now() - 60000 || a.reason !== 'Pressed Submit early' || (a.log || []).length !== 1) fail(`a trainer's reset should be kept, stamped by the Worker (its clock, the trainer signed in): ${JSON.stringify(a)}`);
  const kept = JSON.stringify(rec.aigReset);
  // the trainee's later writes: without it, with it changed, with it emptied: the trainer's stays as it was
  await write(Object.assign({}, base, { note: 1 }));
  await write(Object.assign({}, base, { aigReset: { [ID]: Object.assign({}, a, { log: (a.log || []).concat([{ at: new Date().toISOString(), by: 'me', reason: 'again' }]) }) } }));
  await write(Object.assign({}, base, { aigReset: {} }));
  rec = await read();
  if (JSON.stringify(rec.aigReset) !== kept) fail(`a trainee's writes should neither change nor drop a trainer's reset: ${JSON.stringify(rec.aigReset)}`);
  // a trainer's page writing back a copy from before the reset keeps it
  await write(Object.assign({}, cur, { approved: true }), admin);
  rec = await read();
  if (JSON.stringify(rec.aigReset) !== kept || rec.approved !== true) fail(`a trainer's write of a copy from before the reset should keep it: ${JSON.stringify(rec.aigReset)}`);
}
