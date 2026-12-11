// A trainee signs in, in the browser tests. The name + batch form is gone: trainees arrive from the LSH Training Portal
// with a ticket (js/portal-gate.js), and the test server has no Portal secret. So the test puts the form's three fields on
// the page, out of sight, and runs the page's own submitLogin(), which registers and signs the trainee in as the form did.
// Usage: const signIn = require('./sign-in.cjs'); await signIn(page, 'First', 'Last', 'BATCH');
//
// A page can reload itself once while a returning trainee signs in (js/cm-case-flow.js keepCaseYear / keepDolOffset: it
// moves to the trainee's case year or Date of Loss offset; or it takes a new version). The reload is the app working: once
// it is back, a trainee it kept signed in is done; otherwise the sign-in is simply done again on the reloaded page. What
// navigated, why (Chromium's reason and the script's call stack) and the error are printed, so a reload nobody expected is
// seen in the log.
const reloaded = (e) => /Execution context was destroyed|navigation|Target closed/i.test(String(e && e.message || e));
module.exports = async function signIn(page, first, last, batch) {
    const navs = [], onReq = (r) => { try { if (r.isNavigationRequest() && r.frame() === page.mainFrame()) navs.push(r.url()); } catch (e) {} };
    page.on('request', onReq);
    const cdp = await watchNavigations(page);
    try {
        for (let attempt = 1; ; attempt++) {
            await page.waitForFunction(() => typeof submitLogin === 'function', null, { timeout: 15000 });
            try { await submitIn(page, first, last, batch); break; }
            catch (e) {
                if (attempt >= 2 || !reloaded(e)) throw e;
                await page.waitForLoadState('load').catch(() => {});
                await page.waitForTimeout(800);
                const why = await page.evaluate(() => { const o = {}; try { for (let i = 0; i < sessionStorage.length; i++) { const k = sessionStorage.key(i); if (/reload|resume|update|year|dol/i.test(k)) o[k] = String(sessionStorage.getItem(k)).slice(0, 120); } } catch (x) {} return o; }).catch(() => ({}));
                const kept = await page.evaluate(() => typeof state === 'object' && !!state.traineeId).catch(() => false);
                console.log(`sign-in: the page navigated while ${first} ${last} signed in ("${String(e && e.message || e).split('\n')[0].slice(0, 160)}"; to ${navs.length ? navs.join(', ') : 'no navigation request; now at ' + page.url()}; ${JSON.stringify(why)}; ${cdp.said() || 'no script said why'}); ${kept ? 'still signed in after the reload' : 'signing in again on the reloaded page'}`);
                if (kept) break;
            }
        }
    } finally { page.off('request', onReq); cdp.stop(); }
    await page.waitForTimeout(1200);
};
// Which script asked for the navigation, and from where (Chromium's own record: the reason, and the script's call stack),
// so a reload in CI names the line that made it. Nothing is changed by watching; a browser without it just says nothing.
async function watchNavigations(page) {
    const seen = [], t0 = Date.now(); let s = null, attached = false;
    const at = () => `+${((Date.now() - t0) / 1000).toFixed(1)}s`;
    const frames = (st) => { const out = []; for (let x = st; x && out.length < 6; x = x.parent) for (const f of x.callFrames || []) if (out.length < 6) out.push(`${f.functionName || '(anonymous)'}@${String(f.url).replace(/^https?:\/\/[^/]+/, '').replace(/\?.*$/, '')}:${f.lineNumber + 1}`); return out.join(' < '); };
    // (Playwright's own view too: a navigation with no request (a document replaced, a crash) is seen here and not in the network)
    const onNav = (f) => { if (f === page.mainFrame()) seen.push(`${at()} frame now ${f.url()}`); }, onCrash = () => seen.push(`${at()} the page crashed`);
    page.on('framenavigated', onNav); page.on('crash', onCrash);
    try {
        s = await page.context().newCDPSession(page);
        s.on('Page.frameRequestedNavigation', (e) => { if (!e.frameId || e.frameId === s._main) seen.push(`${at()} asked: ${e.reason}${e.disposition && e.disposition !== 'currentTab' ? '/' + e.disposition : ''}`); });
        s.on('Network.requestWillBeSent', (e) => { if (e.type === 'Document' && (!e.frameId || e.frameId === s._main)) { const i = e.initiator || {}; seen.push(`${at()} request ${e.request && e.request.method} ${String(e.request && e.request.url).replace(/^https?:\/\/[^/]+/, '')} (initiator ${i.type || '?'}${i.url ? ' ' + i.url.replace(/^https?:\/\/[^/]+/, '') + ':' + ((i.lineNumber || 0) + 1) : ''}${i.stack ? ', from ' + frames(i.stack) : ''})`); } });
        s.on('Runtime.executionContextsCleared', () => seen.push(`${at()} contexts cleared`));
        s.on('Runtime.executionContextDestroyed', (e) => seen.push(`${at()} context ${e.executionContextId || e.executionContextUniqueId} destroyed`));
        s.on('Inspector.targetCrashed', () => seen.push(`${at()} renderer crashed`));
        const tree = await s.send('Page.getFrameTree'); s._main = tree.frameTree.frame.id;
        await s.send('Page.enable'); await s.send('Network.enable'); await s.send('Runtime.enable'); await s.send('Inspector.enable').catch(() => {});
        attached = true;
    } catch (e) { seen.push(`(the watcher could not attach: ${String(e && e.message || e).slice(0, 80)})`); }
    return { said: () => seen.join('; ') || (attached ? 'the watcher saw nothing' : ''), stop: () => { page.off('framenavigated', onNav); page.off('crash', onCrash); if (s) s.detach().catch(() => {}); } };
}
module.exports.watchNavigations = watchNavigations;
// The sign-in runs in the page on its own and the test waits for it to finish, rather than one evaluate waiting through it:
// with Playwright 1.56 driving Chromium 141 (what CI runs), an evaluate still waiting while the sign-in moves the address to
// #/dashboard (history.replaceState, the same page) was rejected with "Execution context was destroyed", though nothing
// navigated (no request, no context lost: seen in every CI run, and here with that pair; either one newer and it never
// happens). A real reload still reads as one: the page's mark of the sign-in is gone, so it is told apart and handled above.
async function submitIn(page, first, last, batch) {
    await page.evaluate(([first, last, batch]) => {
        const box = document.createElement('div');
        box.style.cssText = 'position:fixed;left:-9999px;top:0';
        box.innerHTML = '<input id="loginFirstInput"><input id="loginLastInput"><input id="loginBatchInput">';
        document.body.appendChild(box);
        document.getElementById('loginFirstInput').value = first;
        document.getElementById('loginLastInput').value = last;
        document.getElementById('loginBatchInput').value = batch;
        const run = window.__lshSignIn = { done: false, err: '' };
        Promise.resolve().then(() => submitLogin())
            .catch((e) => { run.err = String(e && e.message || e) || 'the sign-in failed'; })
            .finally(() => { box.remove(); run.done = true; });
    }, [first, last, batch]);
    await waitInPage(page, 'the sign-in');
}
// Waits for what was started in the page (window.__lshSignIn) to finish; a reload meanwhile (the mark is gone) is reported
// as a navigation, as an evaluate ended by one would be, and an error the page met is thrown here.
async function waitInPage(page, what) {
    await page.waitForFunction(() => !window.__lshSignIn || window.__lshSignIn.done, null, { timeout: 60000, polling: 100 });
    const run = await page.evaluate(() => window.__lshSignIn ? { done: window.__lshSignIn.done, err: window.__lshSignIn.err } : null);
    if (!run) throw new Error(`Execution context was destroyed: the page navigated (reloaded) during ${what}`);
    if (run.err) throw new Error(run.err);
}
module.exports.waitInPage = waitInPage;
