// @check browser — The Case Profile (was 📁 Case File): "John Doe VS Robert Smith", a header card, Meet John Doe (the dossier's Read This First tab) on the profile and not in the lesson deck, and Day 1's slide that opens it with a way back
// The owner's requirements, checked in a real browser:
//   · the case title reads exactly "John Doe VS Robert Smith" (CM_CASE_FLOW.case.style) and no "Doe v. (Robert) Smith"
//     is left in what the course shows: the case data, the slides, the trainer scripts, the simulation, and the pages;
//   · the page and its top-bar tab are "Case Profile" (not "Case File"); its header card shows the client, the case
//     title and the date of loss, and never the claim / matter number (the owner: "trainees are going to create a new file
//     and build it from scratch"); the coverage only once the trainee has entered Case Flow Day 2, and to a trainer;
//   · the profile opens day by day (the owner: "show data only if they enter the next day of training … for Day 1 only the
//     intake and treatment details are open"): a Day 1 trainee has Read This First, Case Snapshot, Injuries & Treatment
//     Timeline, Standing Case Instructions and Do's and Don'ts open, every other tab 🔒 with the day that opens it and
//     none of its contents; started Day 2 opens the Day 2 tabs and the coverage; a trainer sees every tab;
//   · Meet John Doe, the dossier's first tab "Read This First" (js/cm-case-profile.js), is the one a trainee lands on:
//     the collision, the client, the team, who pays in order, the critical fact and the UPL line, with no answer a
//     trainee is meant to find in the documents (where John Doe sat); every tab, trainee and trainer, shows its card
//     whole (no box scrolling inside it), and on a large screen the page fits one screen (on a laptop the dossier's
//     hero and two rows of tabs leave too little room: there the page may scroll, as the owner asked);
//   · Meet John Doe is not in the lesson deck: no block d1m1-case, no lesson titled Meet Your Case / Meet John Doe;
//     Day 1 opens its lessons with Case Management Fundamentals, and its one Meet John Doe slide sits right after the
//     last lesson, before the Practice Lab; its button "Open the Case Profile: Meet John Doe" opens the profile on
//     Read This First, and "← Back to Case Flow Day 1" brings the trainee back to that slide.
// Usage: node .github/scripts/case-profile.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
const SIZES = [[1366, 768], [1920, 1080]];
const TITLE = 'John Doe VS Robert Smith';
const failures = [];
const check = (ok, m) => { console.log((ok ? 'PASS ' : 'FAIL ') + m); if (!ok) failures.push(m); };
const sleep = ms => new Promise(r => setTimeout(r, ms));

(async () => {
    const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
    for (const [W, H] of SIZES) {
        const page = await browser.newPage({ viewport: { width: W, height: H } });
        page.on('pageerror', e => failures.push(`${W}x${H} page error: ${e.message}`));
        await page.goto(BASE, { waitUntil: 'load' }); await sleep(700);
        await signIn(page, 'Case', 'Profile', 'B100926');
        await page.evaluate(() => { const kt = document.getElementById('ktLogin'); if (kt) kt.remove(); });

        if (W === SIZES[0][0]) {
            // the title, everywhere the course carries it
            const t = await page.evaluate((TITLE) => {
                const re = /\bDoe v\.? (Robert )?Smith\b/;
                const left = ['CM_CASE_FLOW', 'CM_CF_SLIDES', 'CM_CF_SCRIPTS', 'CM_CF_SIM', 'CM_CF_DOCS'].filter(k => window[k] && re.test(JSON.stringify(window[k])));
                return { style: (window.CM_CASE_FLOW || {}).case && CM_CASE_FLOW.case.style, left };
            }, TITLE);
            check(t.style === TITLE, `the case style is "${TITLE}" (it is "${t.style}")`);
            check(!t.left.length, `no "Doe v. Smith" left in the course's data${t.left.length ? ': ' + t.left.join(', ') : ''}`);

            // the deck: Meet John Doe is not a lesson; Day 1's slide after the lessons opens the profile
            const deck = await page.evaluate(() => {
                state.isAdmin = false; state.adminPreview = false; state.adminUnlockedDays = DAYS.map(d => d.id);
                const d = DAYS.find(x => x.cf && x.cf.n === 1), s = buildDaySlides(d);
                const blocks = DAYS.filter(x => x.cf).flatMap(x => x.lessons.map(l => l.cf.block));
                const ids = s.map(sl => sl.type === 'topic' ? d.lessons[sl.lessonIndex].cf.block : null);
                const lastLesson = ids.map((b, k) => b && b.kind === 'lesson' ? k : -1).reduce((a, k) => Math.max(a, k), -1);
                const firstLesson = ids.find(b => b && b.kind === 'lesson');
                return { gone: blocks.some(b => b.id === 'd1m1-case'), meetLesson: blocks.filter(b => /^Meet (Your (Case|Client)|John Doe)/i.test(b.title)).map(b => b.id),
                    first: firstLesson && firstLesson.id, meet: s.findIndex(sl => sl.type === 'meetJohnDoe'), meets: s.filter(sl => sl.type === 'meetJohnDoe').length,
                    lab: s.findIndex(sl => sl.type === 'practiceLab'), lastLesson, dayId: d.id,
                    // the daily loop (js/cm-day-loop.js): the next slide is the Intake, the day's Skill Building's first
                    next: (() => { const k = s.findIndex(sl => sl.type === 'meetJohnDoe') + 1, sl = s[k]; return sl && sl.type === 'topic' ? d.lessons[sl.lessonIndex].cf.block.id + ':' + sl.part : sl ? sl.type : ''; })(),
                    others: DAYS.filter(x => x.cf && x.cf.n !== 1).some(x => buildDaySlides(x).some(sl => sl.type === 'meetJohnDoe')) };
            });
            check(!deck.gone && !deck.meetLesson.length, `Meet John Doe is not a lesson (d1m1-case ${deck.gone ? 'still there' : 'gone'}${deck.meetLesson.length ? '; lessons: ' + deck.meetLesson.join(', ') : ''})`);
            check(deck.first === 'd1m1-role', `Day 1's lessons open with Case Management Fundamentals (d1m1-role): ${deck.first}`);
            check(deck.meets === 1 && deck.meet === 1 && deck.next === 'd1m1-role:1' && deck.lab > deck.lastLesson && !deck.others, `Day 1 has one Meet John Doe slide, first, right after the agenda, then its first lesson (d1m1-role), and the Practice Lab after the lessons (slide ${deck.meet + 1}; last lesson ${deck.lastLesson + 1}; next ${deck.next}; Practice Lab ${deck.lab + 1})`);
            const slide = await page.evaluate(async (deck) => {
                goto('day', deck.dayId); state.dayViewMode = 'slides'; state.lessonSlide = deck.meet; render(); await new Promise(r => setTimeout(r, 400));
                const w = document.getElementById('lessonSlideWrap'), btn = w && [...w.querySelectorAll('button')].find(b => /Open the Case Profile: Meet John Doe/.test(b.textContent));
                const stage = document.getElementById('lessonStage');
                return { btn: !!btn, over: w ? w.scrollHeight - w.clientHeight : -1, bottom: stage ? stage.getBoundingClientRect().bottom - innerHeight : 99,
                    small: w ? [...w.querySelectorAll('.cfx-sheet p, .cfx-sheet li, .cfx-sheet button')].filter(e => parseFloat(getComputedStyle(e).fontSize) < 16 || Number(getComputedStyle(e).fontWeight) < 600).length : -1 };
            }, deck);
            check(slide.btn, 'the Meet John Doe slide has the button "Open the Case Profile: Meet John Doe"');
            check(slide.over <= 2 && slide.bottom <= 1, `the Meet John Doe slide fits the screen (inside +${slide.over}, below +${Math.round(slide.bottom)})`);
            check(slide.small === 0, `its type is bold and at least 16px (${slide.small} smaller or lighter)`);
            await page.click('#lessonSlideWrap button:has-text("Open the Case Profile: Meet John Doe")');
            await sleep(500);
            const opened = await page.evaluate(() => ({ view: state.view, tab: (document.querySelector('.cf-file-tab.on') || {}).textContent || '', meet: !!document.querySelector('.cpx-meet'),
                pill: (() => { const p = document.getElementById('cf-return'); return p && !p.hidden ? p.textContent : ''; })() }));
            check(opened.view === 'clientprofile' && opened.meet && /Read This First/.test(opened.tab), `the button opens the Case Profile on Meet John Doe (Read This First) (view ${opened.view}, tab "${opened.tab.trim()}")`);
            check(/Back to Case Flow Day 1/.test(opened.pill), `with "← Back to Case Flow Day 1" on the page ("${opened.pill}")`);
            await page.evaluate(() => cmCaseFlow.back()); await sleep(500);
            const backAt = await page.evaluate(() => ({ view: state.view, at: state.lessonSlide, type: (buildDaySlides(DAYS.find(x => x.id === state.dayId))[state.lessonSlide] || {}).type }));
            check(backAt.view === 'day' && backAt.at === deck.meet, `and back brings the trainee to the Meet John Doe slide (${backAt.view} slide ${backAt.at + 1}, ${backAt.type})`);
        }

        // the page: a trainee, then a trainer
        for (const role of ['trainee', 'trainer']) {
            const r = await page.evaluate(async ([role, whole]) => {
                state.isAdmin = role === 'trainer'; state.adminPreview = false; state.cfFileTab = null; state.cfReturn = null;
                goto('clientprofile'); await new Promise(r => setTimeout(r, 500));
                const main = document.querySelector('#app > main'), hero = document.querySelector('.cf-file-hero');
                const tabs = [...document.querySelectorAll('.cf-file-tab')];
                const out = { first: tabs[0] ? tabs[0].textContent.trim() : '', on: (document.querySelector('.cf-file-tab.on') || {}).textContent || '',
                    h1: hero ? (hero.querySelector('h1') || {}).textContent || '' : '', head: hero ? hero.innerText : '', switch: (document.querySelector('.cf-file-switch .on') || {}).textContent || '',
                    bar: [...document.querySelectorAll('button')].filter(b => /goto\('clientprofile'\)/.test(b.getAttribute('onclick') || '') && b.offsetParent).map(b => b.textContent.trim()),
                    all: (document.querySelector('.cf-file-page') || {}).innerText || '',
                    eyebrow: typeof PAGE_EYEBROWS !== 'undefined' ? PAGE_EYEBROWS.clientprofile : '', meet: (document.querySelector('.cpx-meet') || {}).innerText || '', over: [],
                    labels: tabs.filter(b => !b.classList.contains('key')).map(b => b.textContent.replace(/📌/g, '').trim()),
                    chips: (() => { const c = [...document.querySelectorAll('.cpx-facts > div')], f = document.querySelector('.cpx-facts');
                        return { sum: c.reduce((a, x) => a + x.scrollWidth, 0) + 6 * Math.max(0, c.length - 1), room: f ? f.parentElement.clientWidth : 0, rows: new Set(c.map(x => Math.round(x.getBoundingClientRect().top))).size }; })() };
                state.cfFileTab = 'now'; render(); await new Promise(r => setTimeout(r, 300));
                out.soFar = !!document.querySelector('.cpx-snap .cpx-sofar') && /So Far/.test((document.querySelector('.cpx-snap .cpx-sofar h3') || {}).textContent || '');
                for (const b of tabs) { b.click(); await new Promise(r => setTimeout(r, 300));
                    const w = document.documentElement.scrollHeight - innerHeight, y = main.scrollHeight - main.clientHeight, t = document.querySelector('.cpx-tab, .cf-file-cols');
                    const inner = t ? t.scrollHeight - t.clientHeight : 0;
                    if ((whole && (w > 2 || y > 2)) || inner > 2) out.over.push(`${b.textContent.trim()} (window+${w}, body+${y}, tab+${inner}${t && t.style.fontSize ? " at " + t.style.fontSize : ""})`); }
                return out;
            }, [role, H >= 1000]);
            const L = `${W}x${H} ${role}:`;
            check(/Read This First/.test(r.first) && /Read This First/.test(r.on) && /Meet John Doe/.test(r.meet), `${L} Meet John Doe (Read This First) is the first tab and the one the page opens on ("${r.first}", on "${r.on.trim()}")`);
            check(r.h1.includes(TITLE), `${L} the page's title is the case title ("${r.h1.trim()}")`);
            check(/Your Client/i.test(r.head) && /John Doe/.test(r.head) && /Date of loss/i.test(r.head) && !/770412|Claim \/ matter|\bClaim\b/i.test(r.head) && (role === 'trainee' ? !/Coverage|\$40,000/i.test(r.head) : /Coverage/i.test(r.head) && /\$40,000/.test(r.head)),
                `${L} the header card shows the client and the date of loss, no claim / matter number, and the coverage ${role === 'trainee' ? 'not yet (Day 1)' : '(a trainer)'}`);
            check(!/770412|Claim \/ matter/i.test(r.all), `${L} no claim / matter number anywhere on the profile`);
            check(/Case Profile/.test(r.switch) && r.eyebrow === 'Case Profile' && r.bar.length > 0 && r.bar.every(t => /Case Profile/.test(t) && !/Case File/.test(t)), `${L} it is called "Case Profile", not "Case File" (switch "${r.switch}", eyebrow "${r.eyebrow}", top bar ${JSON.stringify(r.bar)})`);
            if (role === 'trainee') {
                // (a Day 1 trainee: who pays waits for Day 2, and says so)
                const want = [/7:10 a\.m\./, /Maple Hollow Rd & Birch Ave/, /Atty\. Elijah Thorne/, /Case Flow Day 2/, /Treatment Gap/, /UPL/];
                if (/BI · \$10,000|HOST UM · \$20,000/i.test(r.meet)) failures.push(`${L} Meet John Doe shows who pays to a Day 1 trainee`), console.log(`FAIL ${L} Meet John Doe shows who pays to a Day 1 trainee`);
                const missing = want.filter(re => !re.test(r.meet)).map(String);
                // the dossier: its twelve tabs in their two rows, 📅 So Far inside Case Snapshot, the header's chips on one line
                const DOSSIER = ['Read This First', 'Case Snapshot', 'Non-Negotiables & Deadlines', 'Why This Case Is Complex', 'Parties & Counsel Directory', 'Standing Case Instructions',
                    'Liability & Facts Summary', 'Injuries & Treatment Timeline', 'Insurance & Coverage Limits', 'Damages & Liens Breakdown', 'Key Documents & Evidence', "Quick Reference: Do's and Don'ts"];
                check(JSON.stringify(r.labels.map(t => t.replace(/^🔒\s*/, ''))) === JSON.stringify(DOSSIER), `${L} the dossier's twelve tabs, in order (${r.labels.join(' | ')})`);
                const OPEN1 = ['Read This First', 'Case Snapshot', 'Injuries & Treatment Timeline', 'Standing Case Instructions', "Quick Reference: Do's and Don'ts"];
                const wrong = r.labels.filter(t => /^🔒/.test(t) === OPEN1.includes(t.replace(/^🔒\s*/, '')));
                check(!wrong.length, `${L} on Day 1 only the intake and treatment tabs are open, the rest 🔒${wrong.length ? ': wrong ' + wrong.join(', ') : ''}`);
                check(r.soFar, `${L} 📅 So Far is a section of Case Snapshot, where every link to So Far lands`);
                check(r.chips.rows === 1 && r.chips.sum <= r.chips.room, `${L} the header's fact chips sit on one line, each whole (${r.chips.sum}px of ${r.chips.room}px, ${r.chips.rows} line(s))`);
                check(!missing.length, `${L} Meet John Doe carries the case's facts${missing.length ? '; missing ' + missing.join(', ') : ''}`);
                check(!/front[- ]seat passenger|front passenger|passenger seat/i.test(r.meet), `${L} and never says where John Doe sat (the trainee finds it in the Police Report)`);
            }
            check(!r.over.length, `${L} every tab ${H >= 1000 ? 'fits one screen' : 'shows its card whole'}${r.over.length ? ': ' + r.over.join('; ') : ''}`);
        }
        // day by day: a 🔒 tab shows only the day that opens it; once the trainee starts Case Flow Day 2, its tabs and the coverage open
        const g = await page.evaluate(async () => {
            const d2 = DAYS.find(d => d.cf && d.cf.n === 2), sp = state.slideProgress, pr = state.progress;
            state.isAdmin = false; state.adminPreview = false; state.slideProgress = Object.assign({}, sp); delete state.slideProgress[d2.id];
            state.progress = Object.assign({}, pr); delete state.progress[d2.id];
            state.cfFileTab = 'insure'; goto('clientprofile'); await new Promise(r => setTimeout(r, 400));
            const lockedTab = (document.querySelector('.cpx-tab') || {}).innerText || '';
            state.slideProgress[d2.id] = 3; state.cfFileTab = 'insure'; render(); await new Promise(r => setTimeout(r, 400));
            const openTab = (document.querySelector('.cpx-tab') || {}).innerText || '', labels = [...document.querySelectorAll('.cf-file-tab')].map(b => b.textContent.replace(/📌/g, '').trim());
            state.cfFileTab = 'meet'; render(); await new Promise(r => setTimeout(r, 300));
            const meet = (document.querySelector('.cpx-meet') || {}).innerText || '', head = (document.querySelector('.cf-file-hero') || {}).innerText || '';
            state.slideProgress = sp; state.progress = pr;
            return { lockedTab, openTab, labels, meet, head };
        });
        check(/Opens on Case Flow Day 2/.test(g.lockedTab) && !/\$\d/.test(g.lockedTab), `${W}x${H} a 🔒 tab says the day that opens it and nothing of its contents`);
        check(!/Opens on Case Flow Day/.test(g.openTab) && /\$/.test(g.openTab) && g.labels.includes('Insurance & Coverage Limits') && g.labels.includes('🔒 Damages & Liens Breakdown'), `${W}x${H} started Day 2: its tabs open, Day 3's still 🔒 (${g.labels.join(' | ')})`);
        check(/BI · \$10,000/i.test(g.meet) && /HOST UM · \$20,000/i.test(g.meet) && /Coverage/i.test(g.head) && /\$40,000/.test(g.head), `${W}x${H} started Day 2: Meet John Doe and the header show who pays and the coverage`);
        await page.close();
    }
    await browser.close();
    if (failures.length) { console.error(`\n${failures.length} check(s) failed.`); process.exit(1); }
    console.log('\nAll good: the Case Profile carries John Doe VS Robert Smith, its header card and Meet John Doe; the deck sends Day 1 there and back.');
})().catch(e => { console.error(e); process.exit(1); });
