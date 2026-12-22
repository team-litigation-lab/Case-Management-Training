// @check browser-noarg — A Portal name with a comma, digit or bracket (or over 60 characters) signs in, opening Admin leaves trainee records as they are, and a missing AI key fails at once
// Trainees' names come from the LSH Training Portal, which takes any name ("Fay Smith, Jr", "Dee Smith2"). Checked in a
// browser against the Worker in its live, Portal-only mode (admin password + PORTAL_SSO_SECRET, in-memory KV):
//   1. a trainee who opens the program with a signed Portal ticket under such a name reaches the dashboard (the page's
//      typed-name check, submitLoginInner, used to refuse it after the Worker had approved them: stuck on the gate);
//   2. a trainer opening 🛡 Admin writes nothing back to those trainees' records (loadAdminLedger used to save
//      "Invalid name (<id>)" over the real name and blank the batch); the name is shown as it is, flagged on screen,
//      and a name with markup in it is drawn as text;
//   3. with no AI key on the Worker (its 500 "No AI key is configured"), an AI review fails at once with one request,
//      instead of retrying for ~25 seconds (callAIText).
// Usage: node .github/scripts/portal-names.cjs   (needs Playwright; serves the site itself on PORT, default any free port)
const { chromium } = require('playwright');
const http = require('http');
const fs = require('fs');
const path = require('path');
const { pathToFileURL } = require('url');
const { ticketFor } = require('./worker-harness.cjs');

const ROOT = path.join(__dirname, '../..');
const failures = []; const fail = (m) => failures.push(m);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.pdf': 'application/pdf' };

(async () => {
    const worker = (await import(pathToFileURL(path.join(ROOT, 'worker.js')).href)).default;
    const store = new Map();
    const env = {
        MASTER_ADMIN_PASSWORD: 'ci-pass', SESSION_SECRET: 'ci-secret', PORTAL_SSO_SECRET: 'portal-secret-shared-with-the-portal',
        LSH_KV: {
            get: async (k) => store.has(k) ? store.get(k) : null, put: async (k, v) => { store.set(k, String(v)); }, delete: async (k) => { store.delete(k); },
            list: async ({ prefix = '' } = {}) => ({ keys: [...store.keys()].filter((k) => k.startsWith(prefix)).sort().map((name) => ({ name })), list_complete: true })
        },
        ASSETS: { fetch: async (req) => {
            let p = decodeURIComponent(new URL(req.url).pathname); if (p.endsWith('/')) p += 'index.html';
            const f = path.join(ROOT, p);
            if (!f.startsWith(ROOT) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return new Response('Not found', { status: 404 });
            return new Response(fs.readFileSync(f), { headers: { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' } });
        } }
    };
    const server = http.createServer(async (req, res) => {
        const chunks = []; for await (const c of req) chunks.push(c);
        const r = new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : Buffer.concat(chunks) });
        try { const out = await worker.fetch(r, env, { waitUntil() {} }); res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer())); }
        catch (e) { res.writeHead(500); res.end(String(e && e.stack || e)); }
    });
    await new Promise((r) => server.listen(Number(process.env.PORT) || 0, r));
    const BASE = `http://localhost:${server.address().port}/`;
    const raw = (id) => { const v = store.get('cm:trainee:' + id); return v == null ? null : JSON.parse(v); };
    const ticketUrl = async (first, last, b) => BASE + '?ticket=' + encodeURIComponent(await ticketFor({ first, last, b, u: 'U-' + last.replace(/\W/g, ''), exp: Date.now() + 60000 }));

    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const fresh = async () => {
        const ctx = await browser.newContext({ viewport: { width: 1366, height: 900 } });
        // nothing leaves the machine (fonts, CDNs, the Portal): an empty answer
        await ctx.route((u) => !String(u).startsWith(BASE), (route) => route.fulfill({ status: 200, body: '' }));
        const page = await ctx.newPage();
        page.on('pageerror', (e) => fail(`page error: ${e.message}`));
        page.on('dialog', (d) => { fail(`a dialog opened: ${d.message()}`); d.dismiss(); });
        return page;
    };

    // 1. a Portal name the typed-name check wouldn't take signs in
    const ids = {};
    for (const [first, last] of [['Fay', 'Smith, Jr'], ['Dee', 'Smith2'], ['Bartholomew Alexander', 'Montgomery-Fitzwilliam (Senior) Worthington']]) {
        const page = await fresh();
        await page.goto(await ticketUrl(first, last, 'B010526'), { waitUntil: 'load' });
        let st = null;
        try { await page.waitForFunction(() => typeof state === 'object' && state.traineeId && state.view && state.view !== 'login', null, { timeout: 20000 }); }
        catch (e) { /* reported below */ }
        st = await page.evaluate(() => ({ id: state.traineeId, view: state.view, name: state.traineeName })).catch(() => ({}));
        if (!st.id || st.view === 'login' || st.view === 'pendingApproval') fail(`"${first} ${last}" from the Portal should reach the course: ${JSON.stringify(st)}`);
        else if (st.name !== `${first} ${last}`) fail(`"${first} ${last}" should be signed in under their Portal name: ${JSON.stringify(st)}`);
        ids[last] = st.id;
        await page.context().close();
    }

    // 2. opening Admin writes nothing back to those records
    const mark = '<img src=x onerror="window.__xss=1">';
    const r = await worker.fetch(new Request('http://x/api/auth/portal', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticket: await ticketFor({ first: 'Hal', last: 'Probe ' + mark, b: 'B010526', exp: Date.now() + 60000 }) }) }), env, { waitUntil() {} });
    ids.xss = (await r.json()).id;
    // and an older record whose batch the form wouldn't take
    store.set('cm:trainee:old-batch--b-1', JSON.stringify({ id: 'old-batch--b-1', name: 'Ola Batch', batch: 'B#1 (old)', approved: true }));
    ids.batch = 'old-batch--b-1';
    const before = Object.fromEntries(Object.values(ids).filter(Boolean).map((id) => [id, store.get('cm:trainee:' + id)]));
    const page = await fresh();
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForFunction(() => typeof setAdminToken === 'function' && typeof goto === 'function', null, { timeout: 15000 });
    await page.evaluate(async () => {
        const j = await (await fetch('/api/auth/admin', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ passphrase: 'ci-pass' }) })).json();
        setAdminToken(j.token); state.isAdmin = true; goto('admin');
    });
    await page.waitForFunction(() => Array.isArray(state.adminData) && !state.adminLoading, null, { timeout: 20000 }).catch(() => fail('the Admin screen should load the trainee list'));
    await page.evaluate(() => { state.adminTab = 'traineeaudit'; render(); });   // 🛡 Admin Master Control → 👥 Trainee Audit
    await page.waitForTimeout(1500);
    for (const [id, was] of Object.entries(before)) {
        const now = store.get('cm:trainee:' + id);
        if (now !== was) fail(`opening Admin should leave ${id}'s record as it was:\n  before ${was}\n  after  ${now}`);
    }
    const shown = await page.evaluate(() => [...document.querySelectorAll('tr.at-row')].map((tr) => tr.innerText));
    const row = shown.find((t) => t.includes('Fay Smith, Jr'));
    if (!row) fail(`the Admin list should show "Fay Smith, Jr" as it is: ${JSON.stringify(shown).slice(0, 400)}`);
    else if (!/unusual name or batch/.test(row)) fail(`"Fay Smith, Jr" should be flagged on screen: ${row}`);
    const ola = shown.find((t) => t.includes('Ola Batch'));
    if (!ola || !ola.includes('B#1 (old)') || !/unusual name or batch/.test(ola)) fail(`a batch the form wouldn't take should be shown as it is, flagged: ${ola}`);
    if (!shown.some((t) => t.includes('Probe <img'))) fail('a name with markup in it should be drawn as text');
    if (shown.some((t) => /Invalid name/.test(t))) fail('no name should be shown as "Invalid name"');
    if (await page.evaluate(() => window.__xss)) fail('markup in a trainee\'s name ran in the trainer\'s page');
    const fay = raw(ids['Smith, Jr']) || {};
    if (fay.name !== 'Fay Smith, Jr' || fay.flaggedInvalidInput) fail(`the KV record should keep the real name: ${JSON.stringify(fay)}`);

    // 3. no AI key on the Worker: one request, and the failure at once
    let asked = 0;
    page.on('request', (q) => { if (/\/api\/(claude|ai)$/.test(q.url())) asked++; });
    const ai = await page.evaluate(async () => {
        const t0 = Date.now();
        try { await callAIJson('Reply with {"ok":true}', 50, undefined, 'grading'); return { ok: true }; }
        catch (e) { return { ms: Date.now() - t0, msg: String(e && e.message), friendly: friendlyAiError(e) }; }
    });
    if (ai.ok) fail('with no AI key the call should fail');
    else {
        if (ai.ms > 4000 || asked !== 1) fail(`with no AI key the call should fail at once with one request: ${asked} requests, ${ai.ms} ms (${ai.msg})`);
        if (!/No AI key/.test(ai.friendly)) fail(`the trainee should be told no AI key is set: ${ai.friendly}`);
    }

    await browser.close(); server.close();
    if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log('Portal names: odd names sign in, Admin leaves records alone, a missing AI key fails at once.');
})().catch((e) => { console.error(e); process.exit(1); });
