// @check browser — Day 1's Backup File Maintenance in the 🧪 Practice Lab is the Backup Drive task, the retired case folder stays gone, and the 🏷 naming convention box is where the drive is worked on without costing the deck or the lab its type size
// Day 1's case backup is the Backup Drive (js/cm-drive.js), and only the Backup Drive. Since js/cm-task-lab.js an activity's
// pages are in the 🧪 Practice Lab (cmTaskLab.openView(id, view)) and the deck keeps one card per activity, so what was
// checked on the deck's slides is checked on the lab's pages, and the deck's cards are checked for fit:
// 1. the lab: Day 1's Backup File Maintenance "Your Case" page (its second page) shows the Backup Drive task's four steps
//    and the firm's standard as the Worker keeps it;
// 2. the retired link-based case folder (a trainer's Drive Links tab, the trainee's My Case Folder card) stays gone,
//    so a trainee is never given two different folder tasks.
// 3. 🏷 the firm's naming convention is shown where the drive is worked on: Day 1's Your Case carries the box, and each later
//    day's Backup File Maintenance task has it in 📖 Reference (the 📋 Rules & Naming Guide; off the Your Task itself: the Worker's
//    pattern, a filled example to copy, the labels from Day 2, what the names count for), and the Backup Drive panel lists each wrongly named file with its folder, the name it should have, the
//    differing part marked and what the check can't see, in type no smaller than 14px bold. The box never stays on
//    "Loading…": a trainee whose own status was refused gets the rule from the Worker's "standard", and is told when neither
//    could be loaded. With names to fix (the Worker's report: files and folders counted apart, every differing piece
//    listed, a copy the platform named itself marked as not counted) the panel says so beside the folders' verdict and in
//    its head, with the report above the convention; the card and the lab page carry ✗ N names to fix · 📂 Open My Backup
//    Drive; one toast is shown when the list has changed; and the day's stored grade names the File names row first.
// 5. 📐 The box costs nothing its size. At 1366x768, on Day 1's Your Case in the 🧪 Practice Lab (a trainee not linked, after a
//    sign-in that didn't finish, linked, linked and built, with names to fix; a trainer) and on Days 2–5's Your Task in the lab
//    (a trainer; a trainee; a trainee with names to fix): nothing under #lessonSlideWrap is scaled down (no zoom below 1), no
//    text is under 16px, nothing is clipped, 🔗 Link my Google Drive and 📂 Build my folders are in plain view (scrolled to:
//    a lab page may scroll, it is not fitted to one screen), and Day 1's 🏷 card covers none of the firm's standard. Each
//    day's Backup File Maintenance card on the deck (a trainee, a trainer, the slides window) fits one screen: no zoom below 1,
//    no text under 16px, nothing cut off or below the screen, ▶ Start in the Practice Lab in plain view.
// 4. 🔗 Step 1 of Day 1's Your Case is where the drive is linked, the way Foundational links a trainee's Drive (no Google sign-in).
//    A trainee has 🔗 Link my Google Drive there: the press opens 📂 My Backup Drive at its three steps (make the folder, share
//    it with the platform's address as Editor, paste its link), and the link goes to /api/drive as "link". A link the Worker
//    refuses is said in the panel and as a line in step 1, and the button works again. Linked, step 1 is ticked and shows the
//    folder and Open my Drive ↗ (what the server sent is escaped), step 2 offers 📂 Build my folders, and the page has redrawn
//    itself in place: the lab page isn't rendered again and the deck's place doesn't move. A trainer gets the same button as a
//    sample: pressing it opens nothing and writes nothing to /api/drive. (The slides window a presenter shares shows the deck,
//    so the card, not the Your Case.) With linking not switched on there is no button. Nothing on it is under 16px.
//    (/api/drive is answered by the test: the test server has no service account and no trainee tokens.)
// Usage: node .github/scripts/drive-slide.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs Playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const failures = []; const fail = (m) => failures.push(m);

(async () => {
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    page.on('pageerror', e => fail(`page error: ${e.message}`));
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
    const last = 'Slide' + String(Date.now()).slice(-6).replace(/\d/g, d => 'abcdefghij'[d]);
    await signIn(page, 'Dana', last, 'B100926');

    // the retired case folder: no card on the dashboard, no tab for a trainer
    await page.evaluate(() => { ['ktLogin'].forEach(i => { const o = document.getElementById(i); if (o) o.remove(); }); goto('dashboard'); render(); });
    await page.waitForTimeout(800);
    if (await page.locator('.dsop-card').count()) fail('the dashboard still shows the retired My Case Folder card');
    const tabs = await page.evaluate(() => { state.isAdmin = true; const h = renderAdmin(); state.isAdmin = false; return h; }).catch(() => '');
    if (/Drive Links|drivelinks/.test(tabs)) fail('the admin page still has the retired Drive Links tab');
    if (await page.evaluate(() => !!window.cmDriveSop)) fail('the retired case folder script is still loaded');

    // the 🧪 Practice Lab: Day 1's Backup File Maintenance, Your Case (its second page)
    const slide = await page.evaluate(() => cmTaskLab.openView('d1m1-drive', 'case') && !!document.querySelector('.ctl-page #lessonSlideWrap'));
    if (!slide) fail('Day 1 has no Your Case page in the 🧪 Practice Lab for Backup File Maintenance');
    else {
        await page.waitForFunction(() => /09 Litigation & ADR/.test((document.querySelector('.drv-slide') || {}).innerText || ''), null, { timeout: 10000 }).catch(() => {});
        const t = await page.locator('.drv-slide').innerText().catch(() => '');
        if (!/Link your Google Drive/.test(t) || !/Build the firm's folders/.test(t) || !/Check my drive/.test(t) || !/File in the CMS/.test(t)) fail(`the Your Case should carry the Backup Drive task's four steps: "${t.slice(0, 200)}"`);
        if (!/LSH Case Backups/.test(t) || !/Doe-John/.test(t) || !/09 Litigation & ADR/.test(t) || !/04 Closed Files/.test(t)) fail(`the Your Case should show the firm's standard, from the Worker: "${t.slice(0, 300)}"`);
        if (/\[Your Full Name\]|Your trainer sends your folder link/.test(t)) fail('the Your Case still teaches the link-based case folder instead of the Backup Drive');
        // linking isn't switched on here (the test server has no Google keys): no button to press, and the page says so
        if (await page.locator('.drv-slide [data-drv-link]').count()) fail("with Google linking not switched on, the Your Case still shows 🔗 Link my Google Drive");
        if (!/isn't switched on for this site yet/.test(t)) fail(`with Google linking not switched on, the Your Case should say so: "${t.slice(0, 300)}"`);
    }
    // 🏷 Day 1's Your Case carries the naming box: the pattern as the Worker has it and an example to copy
    const PATTERN = '<Case ID>_<Last-First>_<Type>_<YYYY-MM-DD>.<ext>', NAME = /^[A-Z0-9-]+_Doe-John_[A-Za-z-]+_\d{4}-\d{2}-\d{2}\.pdf$/;
    const boxOf = async (sel) => page.evaluate((sel) => { const b = document.querySelector(sel); if (!b) return null;
        const small = [...b.querySelectorAll('*')].filter(e => e.children.length === 0 && e.textContent.trim()).map(e => { const c = getComputedStyle(e); return { t: e.textContent.trim().slice(0, 30), px: parseFloat(c.fontSize), w: Number(c.fontWeight) }; }).filter(x => x.px < 14 || x.w < 700);
        return { text: b.innerText, pattern: (b.querySelector('.drv-nc-pat') || {}).textContent || '', copy: (b.querySelector('[data-copy]') || { dataset: {} }).dataset.copy || '', small }; }, sel);
    await page.waitForFunction(() => /Case ID/.test((document.querySelector('.drv-slide .drv-nc') || {}).innerText || ''), null, { timeout: 10000 }).catch(() => {});
    let box = await boxOf('.drv-slide .drv-nc');
    if (!box) fail("Day 1's Backup Drive page (Your Case, in the 🧪 Practice Lab) has no 🏷 naming convention box");
    else {
        if (box.pattern !== PATTERN) fail(`Day 1's 🏷 box should show the firm's pattern: "${box.pattern}"`);
        if (!NAME.test(box.copy)) fail(`Day 1's 🏷 box should carry a filled example of John Doe's file to copy: "${box.copy}"`);
        if (box.small.length) fail(`Day 1's 🏷 box has type under 14px bold: ${JSON.stringify(box.small.slice(0, 4))}`);
    }
    // 🏷 each later day's Backup File Maintenance task (every day open, as a trainer opens it, in the 🧪 Practice Lab): its Your Task shows only what to
    // do, and the box (pattern, example to copy, the labels from Day 2, what the names count for) is in 📖 Reference, its
    // 📋 Rules & Naming Guide (js/cm-sb-task.js)
    for (const n of [2, 3, 4, 5]) {
        const shown = await page.evaluate((n) => { state.isAdmin = true; const d = DAYS.find(d => d.cf && d.cf.n === n);
            return d.lessons.some(l => l.cf && l.cf.block.id === `d${n}-drive`) && cmTaskLab.openView(`d${n}-drive`, 'task'); }, n);
        if (!shown) { fail(`Day ${n} has no Your Task in the 🧪 Practice Lab for Backup File Maintenance`); continue; }
        await page.waitForTimeout(300);
        const onSlide = await page.evaluate(() => document.querySelectorAll('.ctl-page #lessonSlideWrap .cfx-task [data-drv-naming], .ctl-page #lessonSlideWrap .cfx-do-now .drv-nc-lb, .ctl-page #lessonSlideWrap .drv-nc-pts').length);
        if (onSlide) fail(`Day ${n}'s Your Task in the 🧪 Practice Lab still carries the 🏷 naming convention (bar, labels or points): it belongs in 📖 Reference`);
        await page.evaluate(() => document.querySelector('.ctl-page #lessonSlideWrap .cfx-ref-open').click());
        await page.waitForFunction(() => /Case ID/.test((document.querySelector('.cfx-ref .cfx-guide .drv-nc') || {}).innerText || ''), null, { timeout: 10000 }).catch(() => {});
        box = await boxOf('.cfx-ref .cfx-guide .drv-nc');
        if (!box) { fail(`Day ${n}'s Backup File Maintenance Reference has no 🏷 naming convention box`); await page.evaluate(() => cmCaseFlow.fullClose()); continue; }
        if (box.pattern !== PATTERN || !NAME.test(box.copy)) fail(`Day ${n}'s 🏷 box should show the pattern and an example to copy: "${box.pattern}" / "${box.copy}"`);
        if (!/12 of the 60 points/.test(box.text)) fail(`Day ${n}'s 🏷 box should say what the names count for (12 of the 60 points the Worker grades each day): "${box.text.slice(0, 200)}"`);
        if (n >= 2 && (!/_DRAFT\.pdf/.test(box.text) || !/_SUPERSEDED-<YYYY-MM-DD>\.pdf/.test(box.text))) fail(`Day ${n}'s 🏷 box should show the DRAFT and SUPERSEDED labels: "${box.text.slice(0, 300)}"`);
        if (box.small.length) fail(`Day ${n}'s 🏷 box has type under 14px bold: ${JSON.stringify(box.small.slice(0, 4))}`);
        await page.evaluate(() => cmCaseFlow.fullClose());
    }
    await page.evaluate(() => { state.isAdmin = false; goto('dashboard'); render(); });
    // 🏷 the panel: a connected, built drive whose last check found a name turned round (the Worker's report, as it sends it)
    // (the test server has no Google keys and no trainee tokens, so the status is composed here from the Worker's own
    //  "standard" answer: its structure and its naming rule, with a report shaped as driveNaming in worker.js sends it)
    const std = await page.evaluate(async () => (await (await fetch('/api/drive', { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, typeof authHeaders === 'function' ? authHeaders() : {}), body: JSON.stringify({ action: 'standard' }) })).json()).standard);
    if (!std || !std.naming || std.naming.pattern !== PATTERN) fail(`the Worker's "standard" answer should carry the naming rule: ${JSON.stringify(std && std.naming).slice(0, 200)}`);
    const status = { drive: { configured: true, clientId: 'x', scopes: '', standard: (std || {}).standard || [], why: (std || {}).why || {}, homes: {}, root: (std || {}).root || '', connected: true, email: 'dana@example.com', rootUrl: '',
        built: true, builtAt: '2026-11-12T10:00:00.000Z', checkedAt: '2026-11-12T11:00:00.000Z', lastMissing: [], setup: { attempts: 1, ok: true, score: 100, problems: [] }, saved: [], grades: {}, gradedAt: null, drills: [],
        naming: Object.assign({}, (std || {}).naming, { caseId: 'LSH-2026-MVA-000041', report: { at: '2026-11-12T12:00:00.000Z', checked: 4, named: 3, wrong: 1, list: [{ kind: 'file', folder: '02 Police, Witness & Video',
            name: 'LSH-2026-MVA-000041_John-Doe_Police-Report_2026-11-12.pdf', want: 'LSH-2026-MVA-000041_Doe-John_Police-Report_2026-11-12.pdf', n: 2, part: 'Last-First', got: 'John-Doe', should: 'Doe-John',
            hint: 'Look at part 2 of the name, the second piece between the underscores (Last-First): "John-Doe" should be "Doe-John".' }] } }) }, grades: {} };
    await page.route('**/api/drive', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(status) }));
    await page.evaluate(async () => { await CMDrive.reload(); CMDrive.show(); });
    await page.waitForSelector('#cmDriveHost .drv-nr-it', { timeout: 10000 }).catch(() => {});
    const panel = await page.evaluate(() => { const h = document.getElementById('cmDriveHost'); if (!h) return null; const it = h.querySelector('.drv-nr-it');
        const small = [...h.querySelectorAll('.drv-nc *, .drv-nr *')].filter(e => e.children.length === 0 && e.textContent.trim()).map(e => { const c = getComputedStyle(e); return { t: e.textContent.trim().slice(0, 30), px: parseFloat(c.fontSize), w: Number(c.fontWeight) }; }).filter(x => x.px < 14 || x.w < 700);
        return { box: (h.querySelector('.drv-nc') || {}).innerText || '', report: (h.querySelector('.drv-nr') || {}).innerText || '', item: it ? it.innerText : '', bad: it ? [...it.querySelectorAll('.drv-nr-bad')].map(e => e.textContent) : [], good: it ? [...it.querySelectorAll('.drv-nr-good')].map(e => e.textContent) : [],
            copy: it ? ((it.querySelector('[data-copy]') || { dataset: {} }).dataset.copy || '') : '', card: (document.getElementById('drvCardSlot') || {}).innerText || '', small }; });
    await page.unroute('**/api/drive');
    if (!panel) fail('the Backup Drive panel did not open');
    else {
        if (!/<Case ID>_<Last-First>_<Type>_<YYYY-MM-DD>\.<ext>/.test(panel.box) || !/LSH-2026-MVA-000041_Doe-John_/.test(panel.box)) fail(`the panel's 🏷 box should show the pattern and an example with the trainee's Case ID: "${panel.box.slice(0, 240)}"`);
        if (!/12 of the 60 points/.test(panel.box) || !/of 48 on Day 5/.test(panel.box)) fail(`the panel should state what the names count for in the grade, and that Day 5 is graded of 48: "${panel.box.slice(-260)}"`);
        if (!/02 Police, Witness & Video/.test(panel.item) || !/LSH-2026-MVA-000041_John-Doe_Police-Report_2026-11-12\.pdf/.test(panel.item) || !/LSH-2026-MVA-000041_Doe-John_Police-Report_2026-11-12\.pdf/.test(panel.item) || !/part 2/.test(panel.item))
            fail(`the panel should list the wrongly named file with its folder, its name, the name it should have and the part to look at: "${panel.item}"`);
        if (panel.bad.join() !== 'John-Doe' || panel.good.join() !== 'Doe-John') fail(`the differing part should be marked in both names: ${JSON.stringify([panel.bad, panel.good])}`);
        if (panel.copy !== 'LSH-2026-MVA-000041_Doe-John_Police-Report_2026-11-12.pdf') fail(`the name it should have should be copyable: "${panel.copy}"`);
        if (!/can't see/.test(panel.report) || !/outside your Backup Drive folder/.test(panel.report) || !/3 of 4 files/.test(panel.report)) fail(`the panel should say how many names are right and what the check can't see: "${panel.report.slice(0, 300)}"`);
        if (!/1 name to fix/.test(panel.card)) fail(`the dashboard card should say a name needs fixing: "${panel.card.slice(0, 200)}"`);
        if (panel.small.length) fail(`the panel's naming box and report have type under 14px bold: ${JSON.stringify(panel.small.slice(0, 4))}`);
    }

    /* ---------- 3b. 🏷 names to fix, as the Worker reports them: files and folders apart, every differing piece, a copy not counted ---------- */
    {
        const CASE = 'LSH-2026-MVA-000041';
        const wrong = { at: '2026-11-12T12:30:00.000Z', checked: 6, named: 3, wrong: 4, wrongFiles: 3, wrongFolders: 1, unscored: 1, list: [
            { kind: 'file', folder: '03 Medical Records', name: `${CASE}_Doe-John_medical records_2026-11-10.PDF`, want: `${CASE}_Doe-John_Medical-Records_2026-11-10.pdf`, scored: true,
              issues: [{ n: 3, part: 'Type', got: 'medical records', should: 'Medical-Records' }, { n: 99, part: 'ext', got: 'PDF', should: 'pdf' }], hint: 'Look at part 3 (Type): "medical records" should be "Medical-Records". Also the extension: ".PDF" should be ".pdf".' },
            { kind: 'file', folder: '01 Intake & Retainer', name: 'RS_05_Retainer_Agreement.pdf', want: `${CASE}_Doe-John_Retainer_2026-07-01.pdf`, scored: false,
              issues: [{ n: 1, part: 'Case ID', got: 'RS', should: CASE }, { n: 2, part: 'Last-First', got: '05', should: 'Doe-John' }, { n: 4, part: 'YYYY-MM-DD', got: 'Agreement', should: '2026-07-01' }], hint: '3 parts of this name differ, so rename it as shown.' },
            { kind: 'file', folder: '05 Insurance, Demands & Negotiation', name: `${CASE}_Doe-John_Others_2026-11-12.pdf`, want: `${CASE}_Doe-John_Others_2026-11-12_DRAFT.pdf`, scored: true,
              issues: [{ n: 5, part: 'label', got: '', should: 'DRAFT' }], hint: 'This document is a draft: add _DRAFT after the date.' },
            { kind: 'folder', folder: 'LSH Case Backups/01 Clients', name: 'doe john', want: 'Doe-John', scored: true, issues: [{ n: 0, part: 'folder', got: 'doe john', should: 'Doe-John' }], hint: 'A folder keeps the name the firm gave it.' }] };
        const clean = { at: '2026-11-12T13:00:00.000Z', checked: 6, named: 6, wrong: 0, wrongFiles: 0, wrongFolders: 0, list: [] };
        let fixed = false;
        const NOTE = '🏷 In 03 Medical Records, "medical records" should be named "Medical-Records". 2 more names aren\'t the firm\'s way: each one is listed under 🏷 File names.';
        const day = () => Object.assign({ score: fixed ? 85 : 62, passed: fixed, at: '2026-11-12T12:30:00.000Z', rows: [
            { label: 'Documents backed up', got: 20, max: 25, notes: ['RS16 is not on the drive.', 'RS26 is not on the drive.'] }, { label: 'Right folder', got: 10, max: 13, notes: ['RS12 is in 04 Bills & Invoices.', 'RS13 is in 04 Bills & Invoices.', 'RS15 is in the wrong folder.'] },
            { label: 'File names', got: fixed ? 12 : 6, max: 12, notes: fixed ? [] : [NOTE] }] },
            // as the Worker sends a day: the File names row by itself (`wrong`: the names it charges, so not the unscored copy)
            // and the notes with the 🏷 one first. (The day with every name right is sent the older way, rows only: the page reads them.)
            fixed ? {} : { names: { got: 6, max: 12, wrong: 3 }, issues: [NOTE, 'RS16 is not on the drive.', 'RS26 is not on the drive.', 'RS12 is in 04 Bills & Invoices.', 'RS13 is in 04 Bills & Invoices.', 'RS15 is in the wrong folder.'] });
        const drive = () => Object.assign({}, status.drive, { grades: { 2: day() }, gradedAt: '2026-11-12T12:30:00.000Z', naming: Object.assign({}, status.drive.naming, { report: fixed ? clean : wrong }) });
        await page.route('**/api/drive', (route) => {
            let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) { /* no body */ }
            const body = b.action === 'check' ? { verified: { missing: [] }, drive: drive() } : b.action === 'grade' ? { drive: drive(), grades: { 2: day() } } : { drive: drive() };
            route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
        });
        const toasts = () => page.evaluate(() => window.__ciToasts.slice());
        await page.addStyleTag({ content: '#ktLogin{display:none!important}' });   // a trainee's 🔔 open-your-tools prompt, out of the way of the clicks
        await page.evaluate(async () => { const o = document.getElementById('ktLogin'); if (o) o.remove(); CMDrive.close();
            window.__ciToasts = []; const t = window.toast; window.toast = function (m) { window.__ciToasts.push(String(m)); return t.apply(this, arguments); };
            await CMDrive.reload(); await CMDrive.grade(true); });
        await page.waitForFunction(() => /folder to fix/.test((document.getElementById('drvCardSlot') || {}).innerText || '') && window.__ciToasts.some(t => /to fix on your Backup Drive/.test(t)), null, { timeout: 10000 }).catch(() => {});
        // the dashboard card: files and folders said apart, and the line that opens the panel on the names
        const card = await page.evaluate(() => { const c = document.getElementById('drvCardSlot'), f = c && c.querySelector('[data-drv-fix]'); const st = f && getComputedStyle(f);
            return { text: c ? c.innerText : '', fix: f ? f.innerText.trim() : '', px: st ? parseFloat(st.fontSize) : 0, w: st ? Number(st.fontWeight) : 0 }; });
        if (!/3 files and 1 folder to fix/.test(card.text)) fail(`the dashboard card should say files and folders apart ("3 files and 1 folder to fix"): "${card.text.slice(0, 160)}"`);
        if (!/^✗ 4 names to fix · 📂 Open My Backup Drive$/.test(card.fix) || card.px < 14 || card.w < 700) fail(`the dashboard card should carry "✗ 4 names to fix · 📂 Open My Backup Drive", at 14px bold or more: ${JSON.stringify(card)}`);
        // one toast for a list of names the trainee wasn't told about, and none for the same list again
        let said = await toasts();
        if (said.filter(t => /to fix on your Backup Drive/.test(t)).length !== 1 || !said.some(t => /3 files and 1 folder to fix/.test(t))) fail(`a new list of names to fix should be said in one toast: ${JSON.stringify(said)}`);
        await page.evaluate(() => { const run = window.__lshSignIn = { done: false, err: '' };   // started in the page and waited for: sign-in.cjs waitInPage (CI's Playwright 1.56 + Chromium 141)
            Promise.resolve().then(() => CMDrive.grade(true)).catch((e) => { run.err = String(e && e.message || e) || 'failed'; }).finally(() => { run.done = true; }); });
        await signIn.waitInPage(page, 'grading the drive');
        if ((await toasts()).length !== said.length) fail(`the same names to fix should not be said again on the next grade: ${JSON.stringify(await toasts())}`);
        // the card's line opens the panel on the report of the names
        const inView = () => page.waitForFunction(() => { const b = document.querySelector('#cmDriveHost .drv-body'), r = document.querySelector('#cmDriveHost .drv-nr'); if (!b || !r) return false;
            const top = r.getBoundingClientRect().top - b.getBoundingClientRect().top; return top > -4 && top < b.clientHeight / 2; }, null, { timeout: 5000 }).then(() => true).catch(() => false);
        await page.click('#drvCardSlot [data-drv-fix]');
        if (!(await inView())) fail('✗ N names to fix · 📂 Open My Backup Drive should open the panel on the list of names');
        // ✓ Check my drive: the folders are right and the names are not. The green line is not the only thing said
        await page.evaluate(() => { document.querySelector('#cmDriveHost .drv-body').scrollTop = 0; });
        await page.click('#cmDriveHost .drv-foot .drv-btn:has-text("Check my drive")');
        await page.waitForSelector('#cmDriveHost .drv-verdict .drv-good', { timeout: 10000 }).catch(() => {});
        const pv = await page.evaluate(async () => { const h = document.getElementById('cmDriveHost'), v = h && h.querySelector('.drv-verdict'); if (!v) return null;
            const good = v.querySelector('.drv-good'), jump = v.querySelector('.drv-nm-jump'), top = h.querySelector('.drv-head .drv-nm-jump'), nr = h.querySelector('.drv-nr'), nc = h.querySelector('.drv-nc');
            const type = (e) => { const c = getComputedStyle(e); return { t: e.textContent.trim().slice(0, 30), px: parseFloat(c.fontSize), w: Number(c.fontWeight) }; };
            const small = [...h.querySelectorAll('.drv-nc *, .drv-nr *, .drv-nm-jump, .drv-g-row, .drv-g-row *, .drv-meta, .drv-meta *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(type).filter(x => x.px < 14 || x.w < 700);
            const items = [...h.querySelectorAll('.drv-nr-it')].map(it => ({ bad: [...it.querySelectorAll('.drv-nr-bad')].map(e => e.textContent), good: [...it.querySelectorAll('.drv-nr-good')].map(e => e.textContent), free: (it.querySelector('.drv-nr-free') || {}).textContent || '', copy: (it.querySelector('[data-copy]') || { dataset: {} }).dataset.copy || '' }));
            const firstNote = (h.querySelector('.drv-g-row ul li') || {}).textContent || '';
            return { good: good ? good.innerText : '', jump: jump ? jump.innerText.trim() : '', beside: !!(good && jump && Math.abs(good.getBoundingClientRect().top - jump.getBoundingClientRect().top) < 12), top: top ? top.innerText.trim() : '',
                reportFirst: !!(nr && nc && (nr.compareDocumentPosition(nc) & Node.DOCUMENT_POSITION_FOLLOWING)), report: nr ? nr.innerText : '', items, small, firstNote, stored: await storeGet('drive-grades') }; });
        if (!pv) fail('after ✓ Check my drive the panel shows no verdict');
        else {
            if (!/Every folder is where it should be/.test(pv.good) || !/^🏷 3 files and 1 folder to fix ↓$/.test(pv.jump) || !pv.beside) fail(`with names wrong, the green "Every folder is where it should be" should have "🏷 3 files and 1 folder to fix ↓" beside it: ${JSON.stringify([pv.good, pv.jump, pv.beside])}`);
            if (!/3 files and 1 folder to fix/.test(pv.top)) fail(`the panel's head should say names are to fix, wherever the panel is scrolled: "${pv.top}"`);
            if (!pv.reportFirst) fail('the report of the names should come above the naming convention box');
            if (!/3 files and 1 folder to fix/.test(pv.report) || !/3 of 6 files/.test(pv.report) || !/1 folder/.test(pv.report)) fail(`the report should count files and folders apart: "${pv.report.slice(0, 200)}"`);
            if (!/1 of the 4 not counted in your grade/.test(pv.report)) fail(`the report should say how many of the names to fix the grade doesn't count (the Worker's unscored): "${pv.report.slice(0, 240)}"`);
            const [a, b, c, d] = pv.items;
            if (pv.items.length !== 4) fail(`the report should list the four wrong names: ${pv.items.length}`);
            else {
                if (a.bad.join('|') !== 'medical records|PDF' || a.good.join('|') !== 'Medical-Records|pdf') fail(`every differing piece should be marked in both names: ${JSON.stringify([a.bad, a.good])}`);
                if (b.bad.join('|') !== 'RS|05|Agreement' || b.good.join('|') !== `${CASE}|Doe-John|2026-07-01`) fail(`three differing pieces should all be marked: ${JSON.stringify([b.bad, b.good])}`);
                if (!/not counted in your grade/.test(b.free) || a.free || c.free) fail(`a copy the Worker doesn't score should be tagged "not counted in your grade", and only that one: ${JSON.stringify([a.free, b.free, c.free])}`);
                if (c.bad.length || c.good.join() !== 'DRAFT' || c.copy !== `${CASE}_Doe-John_Others_2026-11-12_DRAFT.pdf`) fail(`a missing label is marked in the name it should have only, which can be copied: ${JSON.stringify(c)}`);
                if (d.bad.join() !== 'doe john' || d.good.join() !== 'Doe-John') fail(`a folder's name is marked whole: ${JSON.stringify(d)}`);
            }
            if (pv.small.length) fail(`the panel's naming lines (the box, the report, the names-to-fix line, the day's rows, the weight) have type under 14px bold: ${JSON.stringify(pv.small.slice(0, 5))}`);
            if (!/^🏷/.test(pv.firstNote)) fail(`the day's notes in the panel should put the 🏷 File names note first: "${pv.firstNote.slice(0, 80)}"`);
            // the day's grade as it is kept for the Scorecard and the Batch Sheet: the File names row, and its note first
            const g2 = (pv.stored || {})[2] || {};
            if (!g2.names || g2.names.got !== 6 || g2.names.max !== 12 || g2.names.wrong !== 3) fail(`the stored day's grade should carry the Worker's names:{got,max,wrong} (3 charged, of the 4 to fix): ${JSON.stringify(g2.names)}`);
            if (!/^🏷/.test((g2.issues || [])[0] || '') || (g2.issues || []).length > 4) fail(`the stored day's issues should put the 🏷 File names note first: ${JSON.stringify(g2.issues)}`);
            const note = await page.evaluate((g) => { try { const r = cmScorecard.compute({ rec: {}, cf: { days: {} }, data: { 'drive-grades': g } }).rows.find(r => r.s.id === 'bd'); return (r.items.find(i => /Day 2/.test(i.name)) || {}).note || ''; } catch (e) { return 'error: ' + e.message; } }, pv.stored);
            if (!/🏷 File names 6\/12 · 3 names wrong/.test(note)) fail(`the Scorecard's note for the day should name the cause ("🏷 File names 6/12 · 3 names wrong"): "${note}"`);
        }
        await page.click('#cmDriveHost .drv-verdict .drv-nm-jump').catch(() => {});
        if (!(await inView())) fail('🏷 N names to fix ↓ should scroll the panel to the list of names');
        // the names are fixed: said once, and the red lines go
        fixed = true; said = await toasts();
        await page.evaluate(() => { const run = window.__lshSignIn = { done: false, err: '' };   // started in the page and waited for: sign-in.cjs waitInPage (CI's Playwright 1.56 + Chromium 141)
            Promise.resolve().then(() => CMDrive.grade(true)).catch((e) => { run.err = String(e && e.message || e) || 'failed'; }).finally(() => { run.done = true; }); });
        await signIn.waitInPage(page, 'grading the drive');
        const done = await page.evaluate(async () => ({ jumps: document.querySelectorAll('#cmDriveHost .drv-nm-jump').length, toasts: window.__ciToasts.slice(), stored: ((await storeGet('drive-grades')) || {})[2] || {} }));
        // a day sent as rows only (a Worker from before it sent `names`): the page reads the File names row itself
        if (!done.stored.names || done.stored.names.got !== 12 || done.stored.names.max !== 12 || done.stored.names.wrong !== 0) fail(`a day sent as rows only should still be kept with names:{got,max,wrong}, read from its File names row: ${JSON.stringify(done.stored.names)}`);
        if (done.jumps) fail('with every name right, the panel should show no names-to-fix line');
        if (done.toasts.length !== said.length + 1 || !/firm's way now/.test(done.toasts[done.toasts.length - 1])) fail(`names that were fixed should be said in one toast: ${JSON.stringify(done.toasts.slice(said.length))}`);
        await page.evaluate(() => CMDrive.close());
        await page.unroute('**/api/drive');
    }

    /* ---------- 3c. 🏷 the box never stays on "Loading…" ---------- */
    // A trainee's own status is refused here (the test server has no trainee tokens), and on this fresh page nothing has read
    // the Worker's "standard" yet: the box asks for it, and shows the rule. When the standard fails too, the box says so.
    for (const broken of [false, true]) {
        const p3 = await browser.newPage({ viewport: { width: 1366, height: 768 } });
        p3.on('pageerror', e => fail(`page error (the 🏷 box): ${e.message}`));
        if (broken) await p3.route('**/api/drive', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'down' }) }));
        await p3.goto(BASE, { waitUntil: 'load' }); await p3.waitForTimeout(800);
        await signIn(p3, 'Dana', last + (broken ? 'z' : 'y'), 'B100926');
        await p3.evaluate(async () => { await CMDrive.reload(); document.body.insertAdjacentHTML('beforeend', '<div id="ciBox">' + CMDrive.namingBox({ day: 3, slide: true }) + '</div>'); });
        await p3.waitForFunction(() => !/Loading/.test((document.getElementById('ciBox') || {}).innerText || 'Loading'), null, { timeout: 8000 }).catch(() => {});
        const t = await p3.evaluate(() => document.getElementById('ciBox').innerText);
        if (/Loading/.test(t)) fail(`the 🏷 box stays on "Loading…" for a trainee whose status call ${broken ? 'and the standard both failed' : 'was refused'}: "${t.slice(0, 120)}"`);
        else if (!broken && !t.includes(PATTERN)) fail(`a trainee whose status call was refused should get the naming rule from the Worker's standard: "${t.slice(0, 160)}"`);
        else if (broken && !/couldn't be loaded/.test(t)) fail(`with the status and the standard both failing, the 🏷 box should say it couldn't be loaded: "${t.slice(0, 160)}"`);
        await p3.close();
    }

    /* ---------- 4. 🔗 step 1 is where the drive is linked ---------- */
    {
        const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 } });
        const NAME = 'Dana<img src=x onerror="window.__xss=1"> Backups', SHARE = 'lsh-backup@ci-project.iam.gserviceaccount.com', ROOT = 'https://drive.google.com/drive/folders/ci-root';
        const calls = []; let linked = false, refuse = '', built = false, report = null;
        const CASE = 'LSH-2026-MVA-000041', CLEAN = { at: '2026-11-12T12:00:00.000Z', checked: 6, named: 6, wrong: 0, wrongFiles: 0, wrongFolders: 0, list: [] };
        const WRONG = { at: '2026-11-12T12:00:00.000Z', checked: 6, named: 3, wrong: 4, wrongFiles: 3, wrongFolders: 1, list: [{ kind: 'file', folder: '03 Medical Records', name: `${CASE}_John-Doe_Medical-Records_2026-11-10.pdf`, want: `${CASE}_Doe-John_Medical-Records_2026-11-10.pdf`, scored: true, issues: [{ n: 2, part: 'Last-First', got: 'John-Doe', should: 'Doe-John' }], hint: 'Look at part 2 (Last-First).' }] };
        const driveOf = () => ({ drive: { configured: true, shareWith: SHARE, standard: (std || {}).standard || [], why: (std || {}).why || {}, homes: {}, root: (std || {}).root || '',
            connected: linked, email: linked ? 'dana@example.com' : '', folderName: linked ? NAME : '', rootUrl: linked ? ROOT : '', built, builtAt: built ? '2026-11-12T10:00:00.000Z' : null, checkedAt: built ? '2026-11-12T11:00:00.000Z' : null, lastMissing: [],
            setup: built ? { attempts: 1, ok: true, score: 100, problems: [] } : null, saved: built ? [{ folder: '03 Medical Records', name: 'x.pdf' }] : [], grades: {}, gradedAt: null, drills: ['2'],
            naming: Object.assign({}, (std || {}).naming, { caseId: CASE, report }) } });
        await ctx.route('**/api/drive', (route) => {
            let b = {}; try { b = JSON.parse(route.request().postData() || '{}'); } catch (e) { /* no body */ }
            calls.push(b);
            const send = (status, body) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });
            if (b.action === 'standard') return send(200, { standard: Object.assign({}, std, { configured: true }) });
            if (b.action === 'link') {
                if (refuse) { const code = refuse; refuse = ''; return send(400, { error: `The platform can't open that folder yet. In Google Drive, share it with ${SHARE} as Editor, then link it again.`, code }); }
                linked = true;
            }
            return send(200, driveOf());
        });
        const p2 = await ctx.newPage();
        p2.on('pageerror', e => fail(`page error (linking): ${e.message}`));
        await p2.goto(BASE, { waitUntil: 'load' }); await p2.waitForTimeout(800);
        await p2.addStyleTag({ content: '#ktLogin{display:none!important}' });   // a trainee's 🔔 open-your-tools prompt, never over the page being measured
        await signIn(p2, 'Dana', last + 'x', 'B100926');
        // Day 1's Your Case, in the 🧪 Practice Lab: the page, marked so a redraw of the whole page shows; its place in the deck
        const openSlide = (pg) => pg.evaluate(() => { const o = document.getElementById('ktLogin'); if (o) o.remove();
            if (!cmTaskLab.openView('d1m1-drive', 'case')) return -1;
            const w = document.querySelector('.ctl-page #lessonSlideWrap'); if (!w) return -1; w.__kept = true; return state.lessonSlide; });
        // step 1 as it stands: its text, the button, the line under it; whether the page is the one first drawn (the page not
        // rendered again, the deck's place not moved); type under 16px or lighter than bold; and how much of it is clipped
        // (a lab page may scroll: what is below the screen is only counted on the deck)
        const look = (pg) => pg.evaluate(async () => {
            if (document.fonts && document.fonts.ready) await document.fonts.ready;
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            const s = document.querySelector('.drv-slide'), wrap = document.getElementById('lessonSlideWrap'); if (!s) return null;
            const lab = !!(wrap && wrap.closest('.ctl-page'));
            // on a lab page (which may scroll) only what a box hides is cut off, not what a box scrolls to
            const clipped = (els) => Math.max(0, ...els.filter(Boolean).filter(e => /hidden|clip/.test(getComputedStyle(e).overflowY)).map(e => e.scrollHeight - e.clientHeight));
            const li = [...s.querySelectorAll('.drv-s-steps > li')], one = li[0], btn = s.querySelector('[data-drv-link]'), open = s.querySelector('.drv-s-open'), build = s.querySelector('[data-drv-build]');
            const body = wrap && wrap.querySelector('.cfx-deck > .cfx-body'), box = body && (body.querySelector(':scope > .cfx-sheet') || body);
            const type = (min) => [...s.querySelectorAll('*')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())).map(e => { const c = getComputedStyle(e); return { t: e.textContent.trim().slice(0, 30), px: parseFloat(c.fontSize), w: Number(c.fontWeight), mine: !!e.closest('.drv-s-act, .drv-s-err') }; }).filter(x => x.px < 16 || x.w < (x.mine ? 700 : min));
            return { text: s.innerText, one: one ? one.innerText : '', sa: (one && one.querySelector('.drv-s-share .drv-sa') || {}).textContent || '', box: !!(one && one.querySelector('input.drv-s-url')), done: !!(one && one.classList.contains('is-done')), n: one ? one.querySelector('.drv-s-n').textContent : '',
                btn: btn ? { text: btn.innerText.trim(), disabled: btn.disabled, inOne: !!(one && one.contains(btn)), logo: !!btn.querySelector('svg'), w: Math.round(btn.getBoundingClientRect().width) } : null,
                err: (s.querySelector('.drv-s-err') || {}).innerText || '', errInOne: !!(one && one.querySelector('.drv-s-err')),
                open: open ? { href: open.getAttribute('href'), target: open.target, rel: open.rel, text: open.innerText.trim(), inOne: !!(one && one.contains(open)) } : null,
                build: build ? { text: build.innerText.trim(), inTwo: !!(li[1] && li[1].contains(build)) } : null, img: s.querySelectorAll('img').length, xss: !!window.__xss,
                kept: !!(wrap && wrap.__kept), at: state.lessonSlide, panel: !!document.getElementById('cmDriveHost'),
                small: type(600), cut: lab ? clipped([wrap.closest('.ctl-stage'), wrap, wrap.querySelector('.cfx-deck'), body, box]) : Math.max(wrap ? wrap.scrollHeight - wrap.clientHeight : 0, box ? box.scrollHeight - box.clientHeight : 0),
                below: lab ? 0 : Math.round((document.getElementById('lessonStage') || wrap).getBoundingClientRect().bottom + window.scrollY - innerHeight) };
        });
        const sound = (v, what) => {   // (e) the type, and the fit at 1366x768
            if (v.small.length) fail(`${what}: the Backup Drive task has type under 16px bold: ${JSON.stringify(v.small.slice(0, 5))}`);
            if (v.cut > 2) fail(`${what}: ${v.cut}px of the Backup Drive task is cut off at 1366x768`);
            if (v.below > 1) fail(`${what}: the slide ends ${v.below}px below the screen at 1366x768`);
        };
        /* 5. 📐 the deck's card or the lab page as it is sized at 1366x768: the smallest zoom under #lessonSlideWrap (1: nothing
           scaled down), text under 16px once the zoom is counted (what is shown: not the inside of a closed list), what is cut
           off (and, on the deck, below the screen), the buttons that are not in plain view (on the lab page, once scrolled to),
           the firm's folders Day 1's 🏷 card covers, and the lines the naming row takes */
        const FIT = async () => {
            if (document.fonts && document.fonts.ready) await document.fonts.ready;
            await new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r)));
            const wrap = document.getElementById('lessonSlideWrap'); if (!wrap) return null;
            const lab = !!wrap.closest('.ctl-page');
            const clipped = (els) => Math.max(0, ...els.filter(Boolean).filter(e => /hidden|clip/.test(getComputedStyle(e).overflowY)).map(e => e.scrollHeight - e.clientHeight));
            const zoomOf = (e) => { let z = 1; for (let n = e; n && n !== wrap.parentNode; n = n.parentNode) { const v = parseFloat(n.style && n.style.zoom); if (v) z *= v; } return z; };
            const shown = (e) => e.getClientRects().length > 0 && (!e.checkVisibility || e.checkVisibility({ contentVisibilityAuto: true, visibilityProperty: true }));
            const zooms = [...wrap.querySelectorAll('*')].map(e => parseFloat(e.style.zoom)).filter(z => z > 0 && z < 1);
            const tiny = [...wrap.querySelectorAll('*')].filter(e => shown(e) && [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()))
                .map(e => ({ t: e.textContent.trim().slice(0, 30), px: Math.round(parseFloat(getComputedStyle(e).fontSize) * zoomOf(e) * 10) / 10 })).filter(x => x.px < 16);
            const body = wrap.querySelector('.cfx-deck > .cfx-body'), box = body && (body.querySelector(':scope > .cfx-sheet') || body), wr = wrap.getBoundingClientRect();
            const plain = (b) => { if (lab) b.scrollIntoView({ block: 'center' }); const wr = wrap.getBoundingClientRect(), r = b.getBoundingClientRect(), top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
                return r.width > 0 && r.top >= wr.top && r.bottom <= wr.bottom && r.left >= wr.left && r.right <= wr.right && (top === b || b.contains(top)); };
            const card = wrap.querySelector('.drv-nc-side'), cr = card && card.getBoundingClientRect(), row = wrap.querySelector('.drv-nc-s:not(.drv-nc-side) .drv-nc-r');
            const over = cr ? [...wrap.querySelectorAll('.drv-s-tree li b, .drv-s-root b')].filter(b => { const r = b.getBoundingClientRect(); return r.right > cr.left && r.left < cr.right && r.bottom > cr.top && r.top < cr.bottom; }).map(b => b.textContent) : [];
            return { zoom: zooms.length ? Math.min(...zooms) : 1, tiny, lab, cut: lab ? clipped([wrap.closest('.ctl-stage'), wrap, wrap.querySelector('.cfx-deck'), body, box]) : Math.max(wrap.scrollHeight - wrap.clientHeight, box ? box.scrollHeight - box.clientHeight : 0),
                below: lab ? 0 : Math.round((wrap.closest('.lesson-stage') || wrap).getBoundingClientRect().bottom + window.scrollY - innerHeight),
                hidden: [...wrap.querySelectorAll('[data-drv-link], [data-drv-build], .ctl-go')].filter(b => !plain(b)).map(b => b.innerText.trim()),
                over,
                lines: row ? (() => {   // the lines the row's pieces take: two pieces are on one line when they overlap top to bottom (not by rounding their tops to a 16px grid: a row that straddled a grid line counted as two)
                    const rs = [...row.children].map(c => c.getBoundingClientRect()).filter(r => r.height > 0).sort((x, y) => x.top - y.top); let n = 0, bottom = -Infinity;
                    rs.forEach(r => { if (r.top >= bottom - 1) n++; bottom = Math.max(bottom, r.bottom); }); return n; })() : 0,
                box: !!wrap.querySelector('.drv-nc'), fix: (wrap.querySelector('[data-drv-fix]') || {}).innerText || '', card: (wrap.querySelector('.ctl-card') || { dataset: {} }).dataset.ctl || '' };
        };
        const sized = async (pg, what, o) => {
            const f = await pg.evaluate(FIT); o = o || {};
            if (!f) { fail(`${what}: nothing to measure`); return {}; }
            if (f.zoom < 1) fail(`${what}: the slide is scaled down at 1366x768 (zoom ${f.zoom} under #lessonSlideWrap): everything on it reads ${Math.round((1 - f.zoom) * 100)}% smaller`);
            if (!o.anyType && f.tiny.length) fail(`${what}: text under 16px at 1366x768: ${JSON.stringify(f.tiny.slice(0, 5))}`);
            if (f.cut > 2) fail(`${what}: ${f.cut}px of it is cut off at 1366x768`);
            if (f.below > 1) fail(`${what}: the slide ends ${f.below}px below the screen at 1366x768`);
            if (f.hidden.length) fail(`${what}: not in plain view: ${f.hidden.join(', ')}`);
            if (f.over.length) fail(`${what}: the 🏷 card covers part of the firm's standard: ${f.over.join(', ')}`);
            if (f.lines > 1) fail(`${what}: the 🏷 naming row takes ${f.lines} lines (it is one row, so it costs the page no size)`);
            return f;
        };
        // a day's Backup File Maintenance page in the 🧪 Practice Lab (as a trainer opens it)
        const openTask = (pg, n, view) => pg.evaluate(([n, view]) => { state.isAdmin = true; const id = n === 1 ? 'd1m1-drive' : `d${n}-drive`;
            return cmTaskLab.openView(id, view); }, [n, view]);
        // a day's Backup File Maintenance card on the deck: the activity's one slide
        const openCard = (pg, n) => pg.evaluate((n) => { state.isAdmin = true; const d = DAYS.find(d => d.cf && d.cf.n === n), id = n === 1 ? 'd1m1-drive' : `d${n}-drive`; goto('day', d.id); state.dayViewMode = 'slides';
            const ss = buildDaySlides(d), k = ss.findIndex(s => s.type === 'topic' && d.lessons[s.lessonIndex].cf.block.id === id);
            if (k < 0) return false; goToSlide(k); return true; }, n);
        const cardFits = async (pg, n, who) => {
            // (opened as a trainer opens the day, then drawn again as the trainee's own, as the tasks above)
            if (!(await openCard(pg, n))) { fail(`Day ${n} has no Backup File Maintenance card on the deck`); return; }
            if (who === 'a trainee') await asTrainee(pg);
            await pg.waitForTimeout(400);
            const f = await sized(pg, `Day ${n}'s Backup File Maintenance card on the deck, ${who}`);
            if (f.card !== (n === 1 ? 'd1m1-drive' : `d${n}-drive`)) fail(`Day ${n}'s Backup File Maintenance slide on the deck, ${who}, should be the activity's card (▶ Start in the Practice Lab): "${f.card}"`);
        };
        // the panel at its link steps: the address to share with, the link box, what it says went wrong
        const panel = (pg) => pg.evaluate(() => { const h = document.getElementById('cmDriveHost'); if (!h) return null; const i = h.querySelector('#drvLinkUrl');
            return { text: h.innerText, sa: (h.querySelector('.drv-sa') || {}).textContent || '', input: !!i, focused: !!i && document.activeElement === i, bad: (h.querySelector('.drv-bad') || {}).innerText || '' }; });
        const paste = async (pg, url) => { await pg.fill('#drvLinkUrl', url); await pg.click('#cmDriveHost .drv-link-row .drv-go'); await pg.waitForTimeout(300); };
        const writes = () => calls.filter(b => !['standard', 'status', undefined].includes(b.action)).map(b => b.action);

        // (a) a trainee: the button is in step 1
        const at = await openSlide(p2);
        await p2.waitForSelector('.drv-slide [data-drv-link]', { timeout: 10000 }).catch(() => {});
        await p2.waitForFunction(() => /09 Litigation & ADR/.test((document.querySelector('.drv-slide') || {}).innerText || '') && /Case ID/.test((document.querySelector('.drv-slide .drv-nc') || {}).innerText || ''), null, { timeout: 10000 }).catch(() => {});
        let v = await look(p2);
        if (!v || !v.btn) fail(`a trainee should have 🔗 Link my Google Drive on Day 1's Your Case: "${v ? v.one : 'no page'}"`);
        else {
            if (!v.btn.inOne || !/^🔗 Link my Google Drive$/.test(v.btn.text) || v.btn.disabled) fail(`the button should be in step 1, reading 🔗 Link my Google Drive, ready to press: ${JSON.stringify(v.btn)}`);
            if (!v.btn.logo) fail("the button should carry the Google Drive logo");
            if (!/Link your Google Drive/.test(v.one) || !/Share a Google Drive folder as Editor with/.test(v.one) || !/link in the box/.test(v.one) || !/that folder only/.test(v.one))
                fail(`step 1 should say to share a folder as Editor with the platform's address, paste its link in the box, and that the platform works in that folder only: "${v.one}"`);
            // the address to share with is on the page itself, with a box for the folder's link
            if (v.sa !== SHARE) fail(`step 1 should show the platform's address to share the folder with (${SHARE}): "${v.sa}"`);
            if (!v.box) fail("step 1 should have a box to paste the folder's link in");
            if (v.done || v.n !== '1') fail('step 1 should not be ticked before the drive is linked');
            if (v.build) fail('📂 Build my folders should wait until the drive is linked');
            if (writes().length) fail(`drawing the page should write nothing to /api/drive: ${writes()}`);
            if (await p2.evaluate(() => !!document.querySelector('script[src*="accounts.google.com"]'))) fail("the page still loads Google's sign-in script: the drive is linked by a shared folder now");
            sound(v, 'a trainee, not linked'); await sized(p2, "Day 1's Your Case, a trainee not linked");

            // (b) the press opens 📂 My Backup Drive at its three steps: the address to share with, and the link box, ready to type in
            await p2.click('.drv-slide [data-drv-link]'); await p2.waitForTimeout(200);
            let P = await panel(p2);
            if (!P || !P.input) fail('pressing 🔗 Link my Google Drive should open 📂 My Backup Drive at the box for the folder\'s link');
            else {
                if (P.sa !== SHARE) fail(`the panel should give the address to share the folder with: "${P.sa}"`);
                if (!/as Editor/.test(P.text) || !/LSH Case Backups|New folder/.test(P.text)) fail(`the panel should say to make the folder and share it as Editor: "${P.text.slice(0, 300)}"`);
                if (!P.focused) fail('the link box should take the keyboard when the panel opens from the Your Case');
                if (writes().length) fail(`opening the panel should write nothing to /api/drive: ${writes()}`);
                // not a Drive link: said in the panel, nothing sent
                await paste(p2, 'https://example.com/not-drive');
                P = await panel(p2);
                if (!/Paste the folder's link/.test(P.bad) || writes().length) fail(`a link that isn't Google Drive's should be refused in the panel, with nothing sent: "${P.bad}" ${writes()}`);
                // a folder the platform can't open yet: the Worker's reason in the panel, and as a line in step 1
                refuse = 'DRIVE_NOT_SHARED';
                await paste(p2, 'https://drive.google.com/drive/folders/ci-unshared');
                P = await panel(p2);
                if (!P.bad.includes(SHARE)) fail(`a folder not shared yet should say, in the panel, to share it with the address: "${P.bad}"`);
                await p2.evaluate(() => CMDrive.close());
                v = await look(p2);
                if (!v.errInOne || !v.err.includes(SHARE)) fail(`a link that was refused should be a line in step 1 of the Your Case: "${v.err}"`);
                if (!v.btn || v.btn.disabled || !/Link my Google Drive/.test(v.btn.text)) fail(`after a link that was refused, the button should work again: ${JSON.stringify(v.btn)}`);
                if (v.done) fail('a refused link should not tick step 1');
                sound(v, 'a trainee, after a link that was refused'); await sized(p2, "Day 1's Your Case, after a link that was refused");
                // and a shared folder: its link goes to the Worker as "link"
                calls.length = 0;
                await p2.click('.drv-slide [data-drv-link]'); await p2.waitForTimeout(200);
                await paste(p2, ROOT + '?usp=sharing');
                await p2.waitForFunction(() => !!document.querySelector('.drv-slide .drv-s-steps > li.is-done'), null, { timeout: 10000 }).catch(() => {});
                const sent = calls.find(b => b.action === 'link');
                if (!sent || sent.url !== ROOT + '?usp=sharing') fail(`the folder's link should be sent to /api/drive as "link": ${JSON.stringify(calls)}`);
                await p2.evaluate(() => CMDrive.close());
            }

            // (c) linked: step 1 ticked, the email and Open my Drive ↗ in it, the button gone; step 2 offers 📂 Build my folders
            v = await look(p2);
            if (!v.done || v.n !== '✓') fail('once linked, step 1 should be ticked');
            if (v.btn) fail('once linked, 🔗 Link my Google Drive should be gone');
            if (v.err) fail(`once linked, the line about the earlier try should be gone: "${v.err}"`);
            if (!v.one.includes('Linked: ' + NAME)) fail(`once linked, step 1 should show the folder: "${v.one}"`);
            if (v.img || v.xss) fail('the folder name is put on the page unescaped');
            if (!v.open || v.open.href !== ROOT || v.open.target !== '_blank' || !/noopener/.test(v.open.rel) || !/noreferrer/.test(v.open.rel) || !/Open my Drive/.test(v.open.text) || !v.open.inOne) fail(`once linked, step 1 should link to the drive's folder in a new tab: ${JSON.stringify(v.open)}`);
            if (!v.build || !v.build.inTwo || !/Build my folders/.test(v.build.text)) fail(`once linked, step 2 should offer 📂 Build my folders: ${JSON.stringify(v.build)}`);
            if (!v.kept || v.at !== at) fail(`the Your Case should redraw itself in place: the lab page was rendered again or its place in the deck moved (slide ${v.at}, was ${at})`);
            sound(v, 'a trainee, linked'); await sized(p2, "Day 1's Your Case, a trainee linked");
            if (v.build) {
                await p2.click('.drv-slide [data-drv-build]');
                if (!(await p2.locator('#cmDriveHost .drv-tree').count())) fail('📂 Build my folders should open the Backup Drive panel on the folders to build');
                await p2.evaluate(() => CMDrive.close());
            }
        }

        // (5) linked and built, then with names to fix; and each later day's task, as a trainee and as a trainer
        const asTrainee = (pg) => pg.evaluate(() => { state.isAdmin = false; return CMDrive.reload(); });
        linked = true; built = true; report = CLEAN;
        await asTrainee(p2); await openSlide(p2);
        await p2.waitForFunction(() => document.querySelectorAll('.drv-slide .drv-s-steps > li.is-done').length >= 3 && /Case ID/.test((document.querySelector('.drv-slide .drv-nc') || {}).innerText || ''), null, { timeout: 10000 }).catch(() => {});
        let f = await sized(p2, "Day 1's Your Case, a trainee linked and built");
        if (f.fix) fail(`with every name right, Day 1's Your Case should not say names are to fix: "${f.fix}"`);
        report = WRONG; await asTrainee(p2);
        await p2.waitForSelector('.drv-slide [data-drv-fix]', { timeout: 10000 }).catch(() => {});
        f = await sized(p2, "Day 1's Your Case, a trainee with names to fix");
        if (!/^✗ 4 names to fix · 📂 Open My Backup Drive$/.test((f.fix || '').trim())) fail(`with names wrong, Day 1's Your Case should carry "✗ 4 names to fix · 📂 Open My Backup Drive": "${f.fix}"`);
        for (const n of [2, 3, 4, 5]) {
            // a trainee (the day is opened as a trainer opens it, then drawn again as the trainee's own): the Your Task in the
            // 🧪 Practice Lab, full size, with the convention in 📖 Reference rather than on it, whether or not names are to fix
            report = CLEAN;
            if (!(await openTask(p2, n, 'task'))) { fail(`Day ${n} has no Your Task in the 🧪 Practice Lab for Backup File Maintenance`); continue; }
            await asTrainee(p2); await p2.waitForTimeout(300);
            f = await sized(p2, `Day ${n}'s task, a trainee`);
            if (f.box) fail(`Day ${n}'s task still carries the 🏷 naming row on its Your Task: it belongs in 📖 Reference`);
            report = WRONG; await asTrainee(p2); await p2.waitForTimeout(300);
            f = await sized(p2, `Day ${n}'s task, a trainee with names to fix`);
            // a trainer
            await openTask(p2, n, 'task'); await p2.waitForTimeout(300);
            f = await sized(p2, `Day ${n}'s task, a trainer`);
            if (f.fix) fail(`a trainer's Your Task should not show a trainee's names to fix (Day ${n}): "${f.fix}"`);
        }
        // Day 1's own Your Task, in the lab: as it was (the convention is on Your Case), and not scaled down
        if (await openTask(p2, 1, 'task')) await sized(p2, "Day 1's Your Task in the 🧪 Practice Lab", { anyType: true });
        // each day's Backup File Maintenance card on the deck fits one screen, for a trainee and a trainer
        for (const n of [1, 2, 3, 4, 5]) { await cardFits(p2, n, 'a trainee'); await cardFits(p2, n, 'a trainer'); }
        report = null; built = false;
        await asTrainee(p2); await openSlide(p2);

        // (d) a trainer: the same button, as a sample. Pressing it opens nothing and writes nothing to /api/drive
        // (a slides window that has just opened can take longer than 10s to draw the slide on a busy CI runner, and the slide is
        // drawn again when the firm's standard arrives: give it 30s, and look again once if the first look fell between two draws)
        const sample = async (pg, who) => {
            const wait = () => pg.waitForSelector('.drv-slide [data-drv-link]', { timeout: 30000 }).catch(() => {});
            await wait();
            await pg.waitForFunction(() => /Case ID/.test((document.querySelector('.drv-slide .drv-nc') || {}).innerText || ''), null, { timeout: 30000 }).catch(() => {});
            let w = await look(pg);
            if (!w || !w.btn) { await wait(); w = await look(pg); }
            if (!w || !w.btn || !w.btn.inOne || !/^🔗 Link my Google Drive$/.test(w.btn.text) || w.btn.disabled || !w.btn.logo) { fail(`${who} should see the same 🔗 Link my Google Drive in step 1, as a sample: ${JSON.stringify(w && w.btn)}`); return; }
            if (w.done || /Linked:/.test(w.one) || w.build) fail(`${who} should not be shown a trainee's own link: "${w.one}"`);
            sound(w, who); await sized(pg, `Day 1's Your Case, ${who}`);
            await pg.waitForTimeout(900);   // the page's own first reads (the standard, a status) are done: what follows is the press's
            calls.length = 0;
            await pg.click('.drv-slide [data-drv-link]'); await pg.waitForTimeout(400);
            // said where it can be seen: the toast (or, in a slides window, which shows nothing but the slide, that window's own hint)
            const toast = await pg.evaluate(() => { const seen = (e) => !!e && e.getClientRects().length > 0 && getComputedStyle(e).visibility !== 'hidden';
                const t = document.getElementById('toast'), a = document.querySelector('.drv-aud-say'); return seen(t) && t.classList.contains('show') ? t.textContent : seen(a) ? a.textContent : ''; });
            if (!/Trainees link their own Google Drive/.test(toast)) fail(`${who} pressing the sample should be told, where it can be seen, that trainees link their own drive: "${toast}"`);
            if (calls.length) fail(`${who} pressing the sample sent ${calls.length} /api/drive request(s): ${JSON.stringify(calls)}`);
            const after = await look(pg);
            if (!after.btn || after.btn.disabled || after.panel) fail(`${who} pressing the sample should leave the Your Case as it was: ${JSON.stringify(after.btn)}`);
        };
        await p2.evaluate(() => { state.isAdmin = true; render(); });
        await sample(p2, 'a trainer');
        // 🖥 Presenter view: the slides window the trainer shares shows the deck, so Day 1's Backup File Maintenance card,
        // fitted to the screen (the Your Case, and its sample button, are on the lab page, which the window doesn't show)
        await p2.evaluate(() => cmTaskLab.back()); await p2.waitForTimeout(400);
        const popup = ctx.waitForEvent('page', { timeout: 10000 }).catch(() => null);
        await p2.evaluate(() => presenterStart());
        const aud = await popup;
        if (!aud) fail('🖥 Presenter view did not open its slides window');
        else {
            aud.on('pageerror', e => fail(`page error (slides window): ${e.message}`)); await aud.waitForLoadState('load');
            const got = await aud.waitForSelector('#audienceRoot .ctl-card[data-ctl="d1m1-drive"] .ctl-go', { timeout: 30000 }).then(() => true).catch(() => false);
            if (!got) fail(`the slides window should show Day 1's Backup File Maintenance card: "${await aud.evaluate(() => ((document.getElementById('audienceRoot') || {}).innerText || '').replace(/\s+/g, ' ').slice(0, 120)).catch(() => '')}"`);
            else await sized(aud, "Day 1's Backup File Maintenance card, the slides window");
        }
        await p2.evaluate(() => presenterEnd(true)).catch(() => {});
        await ctx.close();
    }
    await browser.close();
    if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log('Day 1\'s case backup is the Backup Drive: its Your Case in the 🧪 Practice Lab carries its four steps and the firm\'s standard, and the retired case folder stays gone.');
    console.log('🏷 The naming convention is on Day 1\'s Your Case, every Backup File Maintenance task and the Backup Drive panel, which lists each wrong name with the part that differs.');
    console.log('🔗 Step 1 of Day 1\'s Your Case links the drive: a trainee\'s press opens the steps to share a folder and paste its link, which goes to the Worker; linked, it shows the folder; a trainer\'s button is a sample.');
    console.log('📐 At 1366x768 none of the Backup File Maintenance pages in the 🧪 Practice Lab is scaled down, in any state (no zoom under #lessonSlideWrap, no text under 16px, nothing clipped), and each day\'s card fits the deck\'s screen.');
    console.log('All good.');
})().catch(e => { console.error(e); process.exit(1); });
