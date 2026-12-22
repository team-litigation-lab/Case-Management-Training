// @check browser — A PDF download works when the page's own copy of the PDF library didn't load (cdnjs down: the jsDelivr copy is fetched first): Presenter view's ⬇ Speaker Notes (PDF), and Notes' ⬇ Download All Notes (PDF)
// The page loads jsPDF from cdnjs in its <head>. When that copy doesn't arrive (the CDN down, or blocked by an office or
// school network), ensureJsPdf (index.html) fetches it from jsDelivr instead. The certificate, the handouts and the CMS
// uploads always went through it; buildAndSavePdf (the speaker notes and every "Results" PDF) and downloadNotesPdf
// used window.jspdf as it stood, so their buttons threw "Cannot destructure property 'jsPDF' of 'window.jspdf'" and
// nothing downloaded. Here cdnjs answers nothing, jsDelivr serves the library, and both buttons must download a PDF.
// Usage: node .github/scripts/pdf-fallback.cjs [baseUrl]   (with server.mjs running; needs `npm i playwright jspdf@4.2.1`)
const { chromium } = require('playwright');
const fs = require('fs'); const path = require('path');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const JSPDF = fs.readFileSync(path.join(path.dirname(require.resolve('jspdf')), 'jspdf.umd.min.js'));

(async () => {
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    const ctx = await browser.newContext({ viewport: { width: 1366, height: 768 }, acceptDownloads: true });
    const page = await ctx.newPage();
    const failures = [], errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.route(/cdnjs\.cloudflare\.com\/ajax\/libs\/jspdf\//, (r) => r.abort());
    await page.route(/cdn\.jsdelivr\.net\/npm\/jspdf@/, (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: JSPDF }));
    await page.goto(BASE, { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(800);
    await signIn(page, 'Pdf', 'Fallback' + String(Date.now()).slice(-5).replace(/\d/g, (d) => 'abcdefghij'[d]), 'B100926');
    if (await page.evaluate(() => !!(window.jspdf && window.jspdf.jsPDF))) failures.push('the test needs the page\'s own (cdnjs) copy of jsPDF missing, but it loaded');

    const download = async (label, fn) => {
        const at = errors.length;
        const got = page.waitForEvent('download', { timeout: 25000 }).catch(() => null);
        await page.evaluate(fn).catch((e) => errors.push(e.message));
        const d = await got;
        if (!d) { failures.push(`${label}: nothing downloaded${errors.length > at ? ` (${errors.slice(at).join('; ')})` : ''}`); return; }
        const file = await d.path(), head = file ? fs.readFileSync(file).subarray(0, 5).toString('latin1') : '';
        if (head !== '%PDF-') failures.push(`${label}: the download (${d.suggestedFilename()}) is not a PDF`);
        else console.log(`${label}: ${d.suggestedFilename()}`);
    };
    // the trainer's Presenter view button (it runs buildAndSavePdf, as every "Results" PDF does)
    await download('⬇ Speaker Notes (PDF)', () => { state.isAdmin = true; downloadDayScriptsPdf(DAYS[0].id); });
    await page.evaluate(() => { state.isAdmin = false; });
    await download('⬇ Download All Notes (PDF)', () => downloadNotesPdf());
    if (errors.length) failures.push(`page errors: ${[...new Set(errors)].join(' | ')}`);

    await browser.close();
    if (failures.length) { console.log(`${failures.length} failure(s):`); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log('PDF downloads with cdnjs down: the speaker notes and the notes PDF fetch jsPDF from jsDelivr and download.');
})().catch((e) => { console.error(e); process.exit(1); });
