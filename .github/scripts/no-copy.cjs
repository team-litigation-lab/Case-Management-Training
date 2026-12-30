// @check browser — A trainee can't copy, print or screenshot the course (watermark with their name); trainers and admins can
// js/lsh-no-copy.js and its wiring js/lsh-no-copy-wire.js. Checks, as a signed-in trainee:
//   - the watermark is on the page and carries the trainee's name;
//   - copying and right-clicking lesson text are prevented, and a printed page shows none of the course;
//   - their own scorecard's 🖨 Print prints it (watermarked), and printing is blank again afterwards;
//   - the 📐 Feedback Rubric (course material) has no 🖨 Print for them (an admin has it);
//   - an answer field still takes typing and pasting, and copying inside it is allowed;
//   - the course's own drag-and-drop cards (draggable="true") still start a drag;
//   - a case document (case-doc.html) opened by the trainee carries the watermark too.
// And: an admin has no watermark and can copy; signing out takes the watermark away.
// Usage: node .github/scripts/no-copy.cjs [baseUrl]   (needs `npm i playwright` and a browser)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const uniq = () => Array.from({ length: 6 }, () => 'abcdefghijklmnopqrstuvwxyz'[Math.floor(Math.random() * 26)]).join('');

(async () => {
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const failures = []; const fail = (m) => failures.push(m);
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
    const page = await ctx.newPage();
    page.on('pageerror', e => fail(`page error: ${e.message}`));
    const last = 'Nocopy' + uniq();
    await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
    const before = await page.evaluate(() => !!document.getElementById('lsh-no-copy-mark'));
    if (before) fail('the sign-in page (nobody signed in) already has the watermark');
    await signIn(page, 'Wren', last, 'B100926');
    await page.evaluate(async () => {
        const key = 'trainee:' + state.traineeId;
        const r = await fetch('/api/storage/get', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key }) }).then(r => r.json());
        const rec = JSON.parse(r.value || '{}'); rec.approved = true; if (!rec.id) rec.id = state.traineeId;
        await fetch('/api/storage/set', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key, value: JSON.stringify(rec) }) });
    });
    await page.reload({ waitUntil: 'load' }); await page.waitForTimeout(2000);

    const t = await page.evaluate(async () => {
        const sleep = (ms) => new Promise(r => setTimeout(r, ms));
        const res = { isTrainee: !state.isAdmin && !!state.traineeId, name: state.traineeName };
        goto('dashboard'); render(); await sleep(150);
        const mark = document.getElementById('lsh-no-copy-mark');
        res.mark = !!mark && getComputedStyle(mark).pointerEvents === 'none';
        res.markText = mark ? decodeURIComponent(mark.style.backgroundImage) : '';
        const text = [...document.querySelectorAll('#app h1, #app h2, #app h3, #app p')].find(el => el.offsetParent && el.textContent.trim());
        res.text = !!text;
        if (text) {
            const c = new ClipboardEvent('copy', { bubbles: true, cancelable: true }); text.dispatchEvent(c); res.copyBlocked = c.defaultPrevented;
            const m = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); text.dispatchEvent(m); res.menuBlocked = m.defaultPrevented;
            res.textUnselectable = getComputedStyle(text).userSelect === 'none';
        }
        // a course drag-and-drop card still drags
        const card = document.createElement('div'); card.className = 'match-card'; card.draggable = true; card.textContent = 'card';
        let started = false; card.ondragstart = (e) => { started = true; };
        document.getElementById('app').appendChild(card);
        const d = new DragEvent('dragstart', { bubbles: true, cancelable: true }); card.dispatchEvent(d);
        res.cardDrags = started && !d.defaultPrevented; card.remove();
        const p = document.createElement('p'); p.textContent = 'lesson'; document.getElementById('app').appendChild(p);
        const d2 = new DragEvent('dragstart', { bubbles: true, cancelable: true }); p.dispatchEvent(d2); res.textDragBlocked = d2.defaultPrevented; p.remove();
        return res;
    });
    if (!t.isTrainee) fail('the test did not end up signed in as a trainee');
    if (!t.mark) fail('a trainee has no watermark over the page');
    else if (!t.markText.includes(last)) fail(`the watermark doesn't carry the trainee's name (${t.name})`);
    if (!t.text) fail('no lesson text on the dashboard to try copying');
    else {
        if (!t.copyBlocked) fail('a trainee can copy the course text');
        if (!t.menuBlocked) fail('a trainee can right-click the course text');
        if (!t.textUnselectable) fail('a trainee can select the course text');
    }
    if (!t.cardDrags) fail("the course's own drag-and-drop cards no longer drag for a trainee");
    if (!t.textDragBlocked) fail('a trainee can drag the lesson text out of the page');
    await page.emulateMedia({ media: 'print' });
    const printed = await page.evaluate(() => getComputedStyle(document.getElementById('app')).display);
    await page.emulateMedia({ media: 'screen' });
    if (printed !== 'none') fail('a trainee printing the page gets the course on paper');

    // 🖨 their own scorecard's Print button prints it (lshNoCopy.printOwn), watermark and all; printing anything else stays blank
    await page.evaluate(async () => { goto('scorecard'); render(); await new Promise(r => setTimeout(r, 400)); });
    await page.emulateMedia({ media: 'print' });
    const own = await page.evaluate(() => {
        const btn = [...document.querySelectorAll('.scx-page button')].find(b => /Print/.test(b.textContent));
        const out = { btn: !!btn }, print0 = window.print;
        window.print = () => { const app = document.getElementById('app'), m = document.getElementById('lsh-no-copy-mark');
            out.app = getComputedStyle(app).display; out.mark = m ? getComputedStyle(m).display : 'none'; };
        if (btn) btn.click();
        window.print = print0;
        window.dispatchEvent(new Event('afterprint'));
        out.after = getComputedStyle(document.getElementById('app')).display;
        return out;
    });
    await page.emulateMedia({ media: 'screen' });
    if (!own.btn) fail("a trainee's My Scorecard has no 🖨 Print button");
    else {
        if (!own.app || own.app === 'none') fail("a trainee printing their own scorecard gets a blank page");
        if (own.mark === 'none') fail("a trainee's printed scorecard has no watermark");
        if (own.after !== 'none') fail('after printing their scorecard, printing the course is no longer blank for a trainee');
    }
    // 📐 the Feedback Rubric (course material) has no 🖨 Print for a trainee: printing it would only give a blank page
    const rubric = await page.evaluate(async () => { state.scxRubric = true; goto('scorecard'); render(); await new Promise(r => setTimeout(r, 300));
        const b = [...document.querySelectorAll('.rbp-page button')].find(x => /Print/.test(x.textContent)); const out = { page: !!document.querySelector('.rbp-page'), shown: !!b && getComputedStyle(b).display !== 'none' };
        state.scxRubric = false; return out; });
    if (!rubric.page) fail("a trainee's 📐 Feedback Rubric page didn't open");
    else if (rubric.shown) fail('a trainee sees 🖨 Print on the Feedback Rubric (course material: it would print blank)');
    await page.evaluate(async () => { goto('dashboard'); render(); await new Promise(r => setTimeout(r, 150)); });

    // an answer field takes typing and pasting
    await page.evaluate(() => {
        const ta = document.createElement('textarea'); ta.id = 'ncAnswer';
        ta.style.cssText = 'position:fixed;left:20px;top:120px;width:300px;height:80px;z-index:100000';
        document.body.appendChild(ta);
    });
    await page.focus('#ncAnswer'); await page.keyboard.type('My answer');
    const field = await page.evaluate(() => {
        const ta = document.getElementById('ncAnswer');
        const pe = new ClipboardEvent('paste', { bubbles: true, cancelable: true }); ta.dispatchEvent(pe);
        ta.select();
        const ce = new ClipboardEvent('copy', { bubbles: true, cancelable: true }); ta.dispatchEvent(ce);
        const out = { value: ta.value, pasteOk: !pe.defaultPrevented, copyOk: !ce.defaultPrevented, selectable: getComputedStyle(ta).userSelect !== 'none' };
        ta.remove(); return out;
    });
    if (field.value !== 'My answer') fail(`an answer field doesn't take typing (it holds "${field.value}")`);
    if (!field.pasteOk) fail('pasting into an answer field is blocked');
    if (!field.copyOk) fail('copying inside an answer field is blocked');
    if (!field.selectable) fail("an answer field's text can't be selected");

    // a note's page (My Notes)
    await page.evaluate(() => { goto('notes'); const m = document.getElementById('ktLogin'); if (m) m.remove(); });   // (without the 'Open your tools' window over it)
    await page.waitForSelector('.wd-page', { timeout: 5000 }).catch(() => {});
    await page.click('.wd-page'); await page.keyboard.type('Called the adjuster at 10');
    // clicking in the middle of text already in an editable box puts the cursor there (the click starts on the text, not on the box around it)
    const caretAfterClick = async (page, sel) => {
        await page.evaluate((sel) => { const el = document.querySelector(sel); if (el) { el.blur(); getSelection().removeAllRanges(); el.style.scrollMarginTop = '300px'; el.scrollIntoView({ block: 'start', behavior: 'instant' }); } }, sel);
        await page.waitForTimeout(400);   // (below the page's own top bar, and settled before the place to click is measured)
        const at = await page.evaluate((sel) => {
            const el = document.querySelector(sel); if (!el) return null;
            const n = document.createTreeWalker(el, NodeFilter.SHOW_TEXT).nextNode(); if (!n || n.length < 6) return null;
            const r = document.createRange(); r.setStart(n, 4); r.setEnd(n, 5); const b = r.getBoundingClientRect(); return { x: b.left + 1, y: b.top + b.height / 2 };
        }, sel);
        if (!at) return null;
        await page.mouse.click(at.x, at.y);
        return page.evaluate((sel) => { const s = getSelection(), el = document.querySelector(sel); return s.anchorNode && el.contains(s.anchorNode) && s.anchorNode.nodeType === 3 ? s.anchorOffset : -1; }, sel);
    };
    const caret = await caretAfterClick(page, '.wd-page');
    if (caret !== 4) fail(`clicking inside a note's text doesn't put the cursor there for a trainee (${caret})`);

    // a case document the trainee opens carries the watermark too
    const doc = await ctx.newPage();
    doc.on('pageerror', e => fail(`case-doc.html page error: ${e.message}`));
    await doc.goto(new URL('case-doc.html?id=RS01', BASE).href, { waitUntil: 'load' }); await doc.waitForTimeout(600);
    const dm = await doc.evaluate(() => { const m = document.getElementById('lsh-no-copy-mark'); return m ? decodeURIComponent(m.style.backgroundImage) : ''; });
    if (!dm.includes(last)) fail("a case document (case-doc.html) opened by a trainee has no watermark with the trainee's name");
    await doc.close();

    // an admin: no watermark, copying works
    const a = await page.evaluate(async () => {
        const sleep = (ms) => new Promise(r => setTimeout(r, ms));
        state.isAdmin = true; goto('dashboard'); render(); await sleep(150);
        const text = [...document.querySelectorAll('#app h1, #app h2, #app h3, #app p')].find(el => el.offsetParent && el.textContent.trim()) || document.body;
        const c = new ClipboardEvent('copy', { bubbles: true, cancelable: true }); text.dispatchEvent(c);
        const m = new MouseEvent('contextmenu', { bubbles: true, cancelable: true }); text.dispatchEvent(m);
        const out = { mark: !!document.getElementById('lsh-no-copy-mark'), copyOk: !c.defaultPrevented, menuOk: !m.defaultPrevented };
        // (the Feedback Rubric page keeps its 🖨 Print for an admin)
        document.getElementById('app').insertAdjacentHTML('beforeend', `<div id="ncRubric">${cmRubric.pageHtml()}</div>`);
        const rb = [...document.querySelectorAll('#ncRubric button')].find(x => /Print/.test(x.textContent));
        out.rubricPrint = !!rb && getComputedStyle(rb).display !== 'none'; document.getElementById('ncRubric').remove();
        state.isAdmin = false; render(); await sleep(150);
        out.backToTrainee = !!document.getElementById('lsh-no-copy-mark');
        return out;
    });
    if (a.mark) fail('an admin has the trainee watermark');
    if (!a.copyOk) fail("an admin can't copy the course text");
    if (!a.menuOk) fail("an admin can't right-click the course text");
    if (!a.rubricPrint) fail('an admin has no 🖨 Print on the Feedback Rubric');
    if (!a.backToTrainee) fail('the watermark did not come back for the trainee after the admin left');

    // signing out takes it away
    await page.evaluate(async () => { await logout(); });
    await page.waitForTimeout(800);
    const out = await page.evaluate(() => ({ view: state.view, mark: !!document.getElementById('lsh-no-copy-mark') }));
    if (out.view === 'login' && out.mark) fail('the sign-in page still has the watermark after the trainee signed out');

    await browser.close();
    if (failures.length) { console.log(`\n${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log("A trainee's pages carry their name as a watermark, the course text can't be copied, right-clicked, selected, dragged or printed (only their own scorecard prints), answer fields still take typing and pasting, the course's drag-and-drop cards still drag, a case document is watermarked too — and an admin, or nobody signed in, is unrestricted.");
    console.log('All good.');
})().catch(e => { console.error(e); process.exit(1); });
