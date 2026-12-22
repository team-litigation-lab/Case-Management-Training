// @check browser — Every Case Flow day runs the daily loop (each activity one card slide, its Your Task in the 🧪 Practice Lab): lessons → Case Profile (Day 1: Meet John Doe & Intake) → ONE Skill Building → required Backup File Maintenance → Update Your Action Plan → side exercises (none of them optional) → Knowledge Check
// The owner's standard flow (js/cm-day-loop.js, CF.sequence `main` in js/cm-case-flow-data.js), walked on all five days
// in a real browser:
//   · the deck runs the loop's steps in order and never goes back: the Training Agenda, ALL the lessons (Day 2's deck
//     pages with them), ONE Case Profile slide (Day 1: 👋 Meet John Doe; Days 2–5: 📇 Case Profile Check-In), the ONE
//     Skill Building (the day's `main` activity's one card slide, ▶ Start in the Practice Lab; Day 5: the Full
//     Application Practice's two slides), then 📁 Backup File Maintenance (CF.sequence `drive`), REQUIRED every day: its
//     one card slide, a full activity (not "side", its full steps, its top line in the 🧪 Practice Lab
//     REQUIRED · BACKUP FILE MAINTENANCE), ONE 📝 Update Your Action Plan slide, then the side exercises behind one
//     Practice Lab slide, then 🎯 Ready for the Knowledge Check? as the last slide;
//   · every activity is ONE card slide in the deck (its second page, the audit or Your Case, is not a slide): the card
//     says Your Task and ▶ Start in the Practice Lab, which opens its Your Task in the 🧪 Practice Lab;
//   · every activity that is not the day's Skill Building is a side exercise: "side": true in its copy, a situation that
//     opens with its assumption ("Assuming …"), two or three steps; in the 🧪 Practice Lab its Your Task says SKILL
//     ACTIVITY on its top line, the Skill Building's THE DAY'S SKILL BUILDING; the Practice Lab slide lists exactly the side exercises
//     and has no ⏭ of its own (the owner: the deck's Next → goes on to the Ready check);
//   · the Skill Building's Your Task in the 🧪 Practice Lab has 🚀 Launch LSH CaseWorX & Google Drive and ends in Submit;
//   · the Case Profile slide's button opens the Case Profile (Day 1 on 👋 Meet John Doe, later on 📅 The Case So Far) and
//     the Action Plan slide's opens My Notes & Action Plan; "← Back to Case Flow Day N" returns to the slide;
//   · progressive autonomy: Day 1's Action Plan slide is numbered, step by step (at least five steps); each later day
//     has fewer prompts than Day 1 and never more than the day before;
//   · the Training Agenda shows the loop (Part 2 · 🔁 The Daily Loop: one row, Case Profile → Skill Building → Action
//     Plan, then the Knowledge Check: Part 2 keeps its three grid rows) and the day fits its four hours
//     (js/cm-case-flow-schedule.js);
//   · the band under an activity's title in the 🧪 Practice Lab says Skill Building on the day's main, Skill Activity on the others (Required: Backup File Maintenance on the drive step);
//   · the day's other pages tell the same loop: the Objectives page's Part 2, the trainer's Run of Show (no "Practice Lab
//     (all of the day's Skill Activities)"), the Trainer Speaker Notes in the deck's order (lessons → Case Profile →
//     Skill Building → Action Plan → the side exercises), the Practice page's tiles (🎯 Skill Building, the
//     rest Skill activity);
//   · a place saved on the old Practice Lab slide (layout 8) does not land past the Skill Building and the Action Plan;
//   · nothing on the loop's own slides is under 16px or scaled down at 1366×768.
// Usage: node .github/scripts/day-loop.cjs [baseUrl]   (with .github/scripts/server.mjs running; needs playwright)
const { chromium } = require('playwright');
const signIn = require('./sign-in.cjs');
const BASE = process.argv[2] || 'http://localhost:8787/';
(async () => {
  const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
  const page = await browser.newPage({ viewport: { width: 1366, height: 768 } });
  const failures = [], fail = m => failures.push(m);
  page.on('pageerror', e => fail(`page error: ${e.message}`));
  await page.goto(BASE, { waitUntil: 'load' }); await page.waitForTimeout(800);
  await signIn(page, 'Day', 'Loop', 'B100926');
  await page.evaluate(() => { const kt = document.getElementById('ktLogin'); if (kt) kt.remove(); });

  // 1. the order of every day's deck, and what each loop slide draws
  const r = await page.evaluate(async () => {
    const out = [], days = [], sleep = ms => new Promise(res => setTimeout(res, ms)), norm = s => String(s || '').replace(/\s+/g, ' ').trim();
    if (!window.cmDayLoop) return { out: ['js/cm-day-loop.js is not loaded'], days };
    const CF = window.CM_CASE_FLOW, SL = window.CM_CF_SLIDES || {};
    const RANK = { 0: 0, 2: 0.5, 1: 1, 3: 3, drive: 3.5, 4: 4, side: 4.5, 5: 5 };   // the client first: the Case Profile (step 2) before the lessons
    for (const d of DAYS.filter(x => x.cf)) {
      state.isAdmin = true;
      const n = d.cf.n, L = `Day ${n}`, deck = buildDaySlides(d), seq = CF.sequence.find(s => s.n === n), main = seq.main || '', drive = seq.drive || '';
      const steps = deck.map(sl => cmDayLoop.stepOf(d, sl));
      const label = (sl, k) => `${k + 1} ${sl.type === 'topic' ? d.lessons[sl.lessonIndex].cf.block.id + ':' + cmCaseFlow.viewsOf(d.lessons[sl.lessonIndex].cf.block)[sl.part - 1] : sl.type}`;
      if (deck[0].type !== 'taskOverview') out.push(`${L}: the deck should open with the Training Agenda (${deck[0].type})`);
      if (deck[deck.length - 1].type !== 'readyCheck') out.push(`${L}: the deck should end on the Ready check (${label(deck[deck.length - 1], deck.length - 1)})`);
      steps.forEach((s, k) => { if (k && RANK[s] < RANK[steps[k - 1]]) out.push(`${L}: slide ${label(deck[k], k)} (step ${s}) comes after a slide of step ${steps[k - 1]}: the loop never goes back`); });
      [1, 2, 3, 4, 5].forEach(s => { if (!steps.includes(s)) out.push(`${L}: no slide of step ${s} of the loop`); });
      const two = deck.filter((sl, k) => steps[k] === 2), want2 = n === 1 ? 'meetJohnDoe' : 'profileCheck';
      if (two.length !== 1 || two[0].type !== want2) out.push(`${L}: step 2 should be one ${want2} slide (${two.map(x => x.type).join(', ') || 'none'})`);
      if (deck.filter(sl => sl.type === 'actionPlan').length !== 1) out.push(`${L}: one Update Your Action Plan slide, not ${deck.filter(sl => sl.type === 'actionPlan').length}`);
      // the one Skill Building
      const sb = deck.map((sl, k) => [sl, k]).filter(([, k]) => steps[k] === 3);
      if (d.cf.build) {
        if (main) out.push(`${L}: a build day's Skill Building is its Full Application Practice; the sequence names main ${main}`);
        if (sb.map(([sl]) => sl.type).join(' ') !== 'companionBuild companionBuild2') out.push(`${L}: the Skill Building should be the Full Application Practice's two slides (${sb.map(([sl, k]) => label(sl, k)).join(', ')})`);
      } else {
        const li = d.lessons.findIndex(l => l.cf.block.id === main), b = li >= 0 && d.lessons[li].cf.block;
        if (!b || b.kind !== 'activity') out.push(`${L}: the sequence's main (${main}) is not an activity of the day`);
        else {
          // one card slide in the deck; its pages (Your Task, a second page) are in the 🧪 Practice Lab
          const vs = cmCaseFlow.viewsOf(b), got = sb.map(([sl]) => sl.type === 'topic' && sl.lessonIndex === li ? vs[sl.part - 1] : sl.type), pages = cmTaskLab.views(b);
          if (got.join(' ') !== 'task' || vs.join(' ') !== 'task') out.push(`${L}: the Skill Building should be ${main}'s one card slide (${got.join(' → ')}; its slides are ${vs.join(' → ')})`);
          if (pages[0] !== 'task' || pages.includes('check')) out.push(`${L}: ${main} should open on Your Task in the 🧪 Practice Lab, whose Submit opens the AI Grader there (its pages are ${pages.join(' → ')})`);
          if (SL[main] && SL[main].side) out.push(`${L}: the Skill Building ${main} is marked a side exercise`);
        }
      }
      // 📁 Backup File Maintenance: required, right after the Skill Building (Day 5: the build), before the Action Plan
      const dvI = d.lessons.findIndex(l => l.cf.block.id === drive), dv = deck.map((sl, k) => [sl, k]).filter(([, k]) => steps[k] === 'drive');
      if (!/-drive$/.test(drive) || dvI < 0) out.push(`${L}: the sequence should name the day's required Backup File Maintenance (drive: ${drive || 'none'})`);
      else {
        const vs = cmCaseFlow.viewsOf(d.lessons[dvI].cf.block), got = dv.map(([sl]) => sl.type === 'topic' && sl.lessonIndex === dvI ? vs[sl.part - 1] : sl.type);
        if (got.join(' ') !== 'task' || vs.join(' ') !== 'task') out.push(`${L}: the Backup File Maintenance should be ${drive}'s one card slide (${got.join(' → ')}; its slides are ${vs.join(' → ')})`);
        const lastSb = Math.max(...deck.map((sl, k) => steps[k] === 3 ? k : -1)), plan = deck.findIndex(sl => sl.type === 'actionPlan');
        if (!(dv.length && dv[0][1] === lastSb + 1 && dv[dv.length - 1][1] === plan - 1)) out.push(`${L}: the Backup File Maintenance should sit right after the Skill Building and right before Update Your Action Plan`);
        const c = SL[drive] || {};
        if (c.side) out.push(`${L}: ${drive} is required, not a side exercise ("side" in its copy)`);
        if ((c.steps || []).length < 3) out.push(`${L}: ${drive} should keep its full steps, not the side exercise's two (${(c.steps || []).length})`);
        if (n === 2 && !/^Compare the files in your Backup Drive against the CMS/.test((c.steps || [])[0] || '')) out.push(`${L}: d2-drive (the pre-demand Backup Audit, moved from Day 3) keeps the owner's own five steps`);
      }
      // the side exercises: every other activity, behind one Practice Lab slide
      const sideActs = d.lessons.filter(l => l.cf.block.kind === 'activity' && l.cf.block.id !== main && l.cf.block.id !== drive);
      sideActs.forEach(l => { const c = SL[l.cf.block.id] || {};
        if (c.side !== true) out.push(`${L}: ${l.cf.block.id} is not the day's Skill Building, so it should be a side exercise ("side": true)`);
        if (!/^Assuming\b/.test(String(c.situation || ''))) out.push(`${L}: side exercise ${l.cf.block.id} should open with its assumption ("Assuming …")`);
        if (!(c.steps || []).length || c.steps.length > (c.ownerSteps ? 5 : 3)) out.push(`${L}: side exercise ${l.cf.block.id} has ${(c.steps || []).length} steps (want 2–3; the owner's own, ownerSteps, up to 5)`); });
      const heads = deck.filter((sl, k) => steps[k] === 'side' && sl.type !== 'topic');
      if (sideActs.length && heads.length !== 1) out.push(`${L}: the side exercises should sit behind one Practice Lab slide (${heads.length})`);
      d.lessons.forEach((l, li) => { if (l.cf.block.kind !== 'activity') return; const ks = deck.filter(sl => sl.type === 'topic' && sl.lessonIndex === li);
        if (ks.length !== 1) out.push(`${L}: ${l.cf.block.id} should be one card slide in the deck, its pages in the 🧪 Practice Lab (${ks.length} slides)`); });
      const sideIds = [...new Set(deck.filter((sl, k) => steps[k] === 'side' && sl.type === 'topic').map(sl => d.lessons[sl.lessonIndex].cf.block.id))];
      if (sideIds.join(' ') !== sideActs.map(l => l.cf.block.id).join(' ')) out.push(`${L}: the side exercises' slides (${sideIds.join(', ')}) should be every other activity, in the sequence's order (${sideActs.map(l => l.cf.block.id).join(', ')})`);
      // the schedule
      const sc = cmCaseFlow.schedule(d);
      if (!sc.loop || !sc.fits) out.push(`${L}: the day's schedule should run the loop and fit four hours (loop ${sc.loop}, ${sc.total} minutes)`);
      if (!(sc.drive > 0) || sc.driveId !== drive) out.push(`${L}: the schedule should time the required Backup File Maintenance (${sc.drive} minutes, ${sc.driveId})`);
      // at most 30%, and as many minutes as the lessons' slides take (PER_SLIDE each, js/cm-case-flow-schedule.js), up to it: less is fine
      { const SC = window.CM_CF_SCHEDULE, ls = d.lessons.filter(l => l.cf.block.kind === 'lesson'), need = Math.ceil(ls.reduce((t, l) => t + cmCaseFlow.viewsOf(l.cf.block).length * (l.cf.block.thorough ? SC.THOROUGH_WEIGHT : 1), 0) * SC.PER_SLIDE);
        if (sc.lessonShare > 30 || sc.lessonMin > SC.LESSON_MIN || (!d.cf.build && sc.lessonMin < Math.min(SC.LESSON_MIN, need) - 2)) out.push(`${L}: lessons should take their slides' minutes, at most 30% (${sc.lessonMin} minutes, ${sc.lessonShare}%; the slides want ${need})`); }
      if (sc.lessonMin > 66) out.push(`${L}: ${sc.lessonMin} minutes of lessons, over the 30%`);

      // what the slides draw
      state.isAdmin = false; state.slideProgress = state.slideProgress || {}; state.slideProgress[d.id] = deck.length;   // a trainee who has reached the whole day (Back returns to any slide of it)
      goto('day', d.id); if (state.view !== 'day') { out.push(`${L}: the day did not open`); continue; }
      state.dayViewMode = 'slides'; state.maxSlideReached = 9999;
      // after the draw, two rendering frames: a slide fitted while something on it was still settling is fitted again in
      // the ResizeObserver at the next frame (js/cm-slide-refit.js), which a busy machine (CI) puts past a fixed 40ms
      const frame = () => new Promise(res => requestAnimationFrame(() => res()));
      const show = async k => { state.lessonSlide = k; render(); await sleep(40); await frame(); await frame(); return document.getElementById('lessonSlideWrap'); };
      const tiny = w => [...w.querySelectorAll('.dl-slide *, .dl-side *')].filter(e => !e.children.length && e.textContent.trim() && e.offsetParent !== null && parseFloat(getComputedStyle(e).fontSize) < 16).map(e => e.textContent.trim().slice(0, 30));
      const zoomed = w => [...w.querySelectorAll('*')].some(e => e.style && e.style.zoom && Number(e.style.zoom) < 1);
      // the agenda
      let w = await show(0);
      const ag = [...w.querySelectorAll('.cfx-ag-label b')].map(e => norm(e.textContent)), agRows = [...w.querySelectorAll('.cfx-ag-lab b')].map(e => norm(e.textContent));
      if (ag.length !== 2 || !/Part 2 · 🔁 The Daily Loop/.test(ag[1])) out.push(`${L}: the Training Agenda should label Part 2 · 🔁 The Daily Loop (${JSON.stringify(ag)})`);
      if (agRows.length !== 1 || !/Skill Building.*📁 Backup Files.*Action Plan/.test(agRows[0]) || /Case Profile|Meet John Doe/.test(agRows[0])) out.push(`${L}: the agenda's loop should be one row, Skill Building → 📁 Backup Files → Action Plan (the Case Profile opens Part 1) (${JSON.stringify(agRows)})`);
      const agProf = norm((w.querySelector('.cfx-ag-profile b') || {}).textContent), agFirst = w.querySelector('.cfx-ag-list > li:not(.cfx-ag-label)');
      if (!agProf || !agFirst || !agFirst.classList.contains('cfx-ag-profile') || !(n === 1 ? /Meet John Doe/ : /Case Profile/).test(agProf)) out.push(`${L}: the agenda's Part 1 should open with the client, ${n === 1 ? '👋 Meet John Doe' : '📇 Case Profile'} (${agProf || 'none'})`);
      // Part 2's "then N skill activities" counts the day's own side exercises (Day 5: its Extra Practice), no more, no fewer
      if (sideActs.length && !new RegExp('then ' + sideActs.length + ' skill activit').test(norm(w.textContent))) out.push(`${L}: the Training Agenda's Part 2 should say "then ${sideActs.length} skill activities" (${norm(w.textContent).match(/then \d+ skill activit\w+/) || 'none'})`);
      if (n === 1 && !/🎯 Skill Building: the Intake/.test(agRows[0] || '')) out.push(`${L}: Day 1's loop row should say the Intake is the Skill Building (${agRows[0]})`);
      // the Objectives page, the Run of Show, the Speaker Notes
      const intro = window.renderDayIntro(d);
      if (!/The Daily Loop/.test(intro) || /Practice Lab \(all/.test(intro) || !/Skill Building[\s\S]*Backup File Maintenance \(required\)[\s\S]*Action Plan/.test(intro) || (sideActs.length && !/Skill activities/.test(intro))) out.push(`${L}: the Objectives page's Part 2 should be the daily loop (Case Profile, Skill Building, Backup File Maintenance (required), Action Plan, the other skill activities)`);
      const ros = window.sopRunOfShow(d);
      if (/the Practice Lab \(all of the day's Skill Activities\)|in the Practice Lab you'll do this on it|between the lessons and the Practice Lab/.test(ros)) out.push(`${L}: the Run of Show still describes the old Practice Lab day`);
      if (!/the Daily Loop/.test(ros)) out.push(`${L}: the Run of Show's welcome should name the Daily Loop`);
      if (n === 5 && !/After the build, the required <b>Backup File Maintenance<\/b>, then <b>Close Out Your Action Plan<\/b>/.test(ros)) out.push(`${L}: the Run of Show should send the build to the Backup File Maintenance, then Close Out Your Action Plan`);
      const rS = ros.indexOf('🎯 Skill Building'), rB = ros.indexOf('📁 Required: Backup File Maintenance'), rP = ros.search(/📝 (Update|Close Out) Your Action Plan/), rF = ros.indexOf('Full Application Practice: Build');
      if (!(rB > Math.max(rS, rF) && rB < rP)) out.push(`${L}: the Run of Show should run the Skill Building, then 📁 Required: Backup File Maintenance, then the Action Plan (${rS}, ${rF}, ${rB}, ${rP})`);
      const notes = window.buildDayScriptLines(d).filter(x => /^## /.test(x)), at = re => notes.findIndex(x => re.test(x));
      const nP = at(/^## (Case Profile Check-In|Meet John Doe)/), nS = d.cf.build ? at(/^## Full Application Practice/) : at(/^## Skill Building$/), nA = at(/^## (Update|Close Out) Your Action Plan/), nL = at(/^## (Practice Lab: Skill Activities|Extra Practice)/);
      const firstAct = notes.findIndex(x => /^## \d\d\. /.test(x) && d.lessons[Number(x.slice(3, 5)) - 1] && d.lessons[Number(x.slice(3, 5)) - 1].cf.block.kind === 'activity');
      const nB = at(/^## Required: Backup File Maintenance$/);
      if (!(nP > 0 && nP < nS && nS < nB && nB < nA && (!sideActs.length || nA < nL))) out.push(`${L}: the Speaker Notes should run Case Profile (${nP}) → Skill Building (${nS}) → Backup File Maintenance (${nB}) → Action Plan (${nA}) → the side exercises (${nL})`);
      if (!d.cf.build && (firstAct < 0 || d.lessons[Number(notes[firstAct].slice(3, 5)) - 1].cf.block.id !== main)) out.push(`${L}: the Speaker Notes' first activity should be the Skill Building ${main} (${notes[firstAct]})`);
      // a place saved before the loop (no keys: a position in layout 8's deck) on the old Practice Lab slide stays ahead
      // of the loop's steps (js/cm-day-loop.js placeRule; the key-saved cases are in slide-places.cjs)
      if (window.cmSlideKeys && window.cmSlidePlaces && main) { const i8 = (cmSlidePlaces.keys8(d) || []).indexOf('~practiceLab'), m9 = deck.findIndex(sl => sl.type === 'topic' && d.lessons[sl.lessonIndex].cf.block.id === main);
        const p = i8 >= 0 ? cmSlideKeys.from8(d, i8) : -1;
        if (i8 >= 0 && !(p >= 0 && p < m9)) out.push(`${L}: a layout-8 place on the old Practice Lab (slide ${i8 + 1}) lands on ${p + 1}: past the Skill Building (slide ${m9 + 1}) and the Action Plan`); }
      // step 2 and its way back
      const k2 = deck.findIndex(sl => sl.type === want2);
      if (k2 >= 0) {
        w = await show(k2);
        const btn = [...w.querySelectorAll('button')].find(b => /Open the Case Profile/.test(b.textContent));
        if (!btn) out.push(`${L}: the Case Profile slide has no "Open the Case Profile" button`);
        else {
          if (tiny(w).length) out.push(`${L}: type under 16px on the Case Profile slide: ${tiny(w).join(' | ')}`);
          if (zoomed(w)) out.push(`${L}: the Case Profile slide is scaled down at 1366×768`);
          btn.click(); await sleep(80);
          if (state.view !== 'clientprofile' || state.cfFileTab !== (n === 1 ? 'meet' : 'now')) out.push(`${L}: the Case Profile slide's button should open the Case Profile on ${n === 1 ? 'Meet John Doe' : 'The Case So Far'} (${state.view}, ${state.cfFileTab})`);
          const back = [...document.querySelectorAll('button')].find(b => /Back to Case Flow Day/.test(b.textContent) && !b.hidden && b.getClientRects().length > 0);
          if (!back) out.push(`${L}: the Case Profile has no "← Back to Case Flow Day ${n}"`); else { back.click(); await sleep(80); }
          if (state.view !== 'day' || state.lessonSlide !== k2) out.push(`${L}: Back from the Case Profile should return to slide ${k2 + 1} (${state.view} ${state.lessonSlide + 1})`);
          goto('day', d.id); state.dayViewMode = 'slides';
        }
      }
      // step 4
      const k4 = deck.findIndex(sl => sl.type === 'actionPlan'); let planSteps = 0, guided = false;
      if (k4 >= 0) {
        w = await show(k4);
        planSteps = w.querySelectorAll('.dl-plan > li').length; guided = !!w.querySelector('ol.dl-plan-guided');
        if (tiny(w).length) out.push(`${L}: type under 16px on the Action Plan slide: ${tiny(w).join(' | ')}`);
        if (zoomed(w)) out.push(`${L}: the Action Plan slide is scaled down at 1366×768`);
        const btn = [...w.querySelectorAll('button')].find(b => /Open my Action Plan/.test(b.textContent));
        if (!btn) out.push(`${L}: the Action Plan slide has no "📝 Open my Action Plan" button`);
        else {
          btn.click(); await sleep(80);
          if (state.view !== 'notes') out.push(`${L}: 📝 Open my Action Plan should open My Notes & Action Plan (${state.view})`);
          const back = [...document.querySelectorAll('button')].find(b => /Back to Case Flow Day/.test(b.textContent) && !b.hidden && b.getClientRects().length > 0);
          if (!back) out.push(`${L}: the Action Plan page has no "← Back to Case Flow Day ${n}"`); else { back.click(); await sleep(80); }
          if (state.view !== 'day' || state.lessonSlide !== k4) out.push(`${L}: Back from the Action Plan should return to slide ${k4 + 1} (${state.view} ${state.lessonSlide + 1})`);
          goto('day', d.id); state.dayViewMode = 'slides';
        }
      }
      // an activity's card slide (▶ Start in the Practice Lab), and its Your Task in the 🧪 Practice Lab: the Skill Building's
      // top line, its Launch button and its Submit (the AI Grader, on Your Task); the Backup File Maintenance's; a side exercise's
      const lab = async (k, what) => { w = await show(k);
        const card = w.querySelector('.ctl-card'), go = card && card.querySelector('.ctl-go');
        if (!card || !/Your Task/.test(norm((card.querySelector('.cfx-what-v') || {}).textContent)) || !go || !/Start in the Practice Lab/.test(go.textContent)) { out.push(`${L}: the ${what}'s slide should be its card, Your Task with ▶ Start in the Practice Lab`); return null; }
        cmTaskLab.start(); await sleep(40);
        const p = state.view === 'practice' && state.taskLab && document.querySelector('.ctl-page #lessonSlideWrap');
        if (!p) out.push(`${L}: ▶ Start should open the ${what}'s Your Task in the 🧪 Practice Lab (${state.view})`);
        return p || null; };
      const home = () => { goto('day', d.id); state.dayViewMode = 'slides'; };
      const sbK = sb.length ? sb[0][1] : -1;
      if (!d.cf.build && sbK >= 0 && (w = await lab(sbK, 'Skill Building'))) {
        if (!/THE DAY'S SKILL BUILDING/.test(norm((w.querySelector('.topic-separator') || {}).textContent))) out.push(`${L}: the Skill Building's top line should say THE DAY'S SKILL BUILDING`);
        if (norm((w.querySelector('.cfx-what-k') || {}).textContent) !== 'Skill Building') out.push(`${L}: the Skill Building's band should say Skill Building (${norm((w.querySelector('.cfx-what-k') || {}).textContent)})`);
        if (!w.querySelector('[data-launch]')) out.push(`${L}: the Skill Building's Your Task has no 🚀 Launch LSH CaseWorX & Google Drive`);
        if (w.querySelector('.cfx-grade-go') || /AI Grader/.test(w.textContent)) out.push(`${L}: the Skill Building's Your Task should have no Submit in the 🧪 Practice Lab (it is in CaseWorX's window: js/cm-cms-submit.js) and never say "AI Grader"`);
      }
      home();
      if (dv.length && (w = await lab(dv[0][1], 'Backup File Maintenance'))) {
        if (!/REQUIRED · BACKUP FILE MAINTENANCE/.test(norm((w.querySelector('.topic-separator') || {}).textContent))) out.push(`${L}: the Backup File Maintenance's top line should say REQUIRED · BACKUP FILE MAINTENANCE`);
        if (norm((w.querySelector('.cfx-what-k') || {}).textContent) !== 'Required: Backup File Maintenance') out.push(`${L}: the Backup File Maintenance's band should say Required: Backup File Maintenance (${norm((w.querySelector('.cfx-what-k') || {}).textContent)})`);
        if (w.querySelector('.cfx-grade-go') || /AI Grader/.test(w.textContent)) out.push(`${L}: the Backup File Maintenance's Your Task should have no Submit in the 🧪 Practice Lab (CaseWorX's window has it) and never say "AI Grader"`); }
      home();
      const sideK = deck.findIndex((sl, k) => steps[k] === 'side' && sl.type === 'topic');
      if (sideK >= 0 && (w = await lab(sideK, 'side exercise'))) { if (!/SKILL ACTIVITY/.test(norm((w.querySelector('.topic-separator') || {}).textContent))) out.push(`${L}: a side exercise's top line should say SKILL ACTIVITY`);
        if (norm((w.querySelector('.cfx-what-k') || {}).textContent) !== 'Skill Activity') out.push(`${L}: a side exercise's band should say Skill Activity (${norm((w.querySelector('.cfx-what-k') || {}).textContent)})`); }
      home();
      // the Practice Lab slide of side exercises (no ⏭ of its own: Next → goes on)
      const kl = deck.findIndex((sl, k) => steps[k] === 'side' && sl.type !== 'topic');
      if (kl >= 0) {
        w = await show(kl);
        if (!d.cf.build) {
          const rows = w.querySelectorAll('.cfx-lab-list > li').length;
          if (rows !== sideActs.length) out.push(`${L}: the Practice Lab slide lists ${rows} side exercises; the day has ${sideActs.length}`);
          // none of it optional (the owner's rule): the slide never calls them optional, never says to pick some of them
          const said = norm(w.textContent).match(/optional|choose any \d|pick any \d|the ones you have time for|there is time for about/i);
          if (said) out.push(`${L}: the Practice Lab slide should not call the side exercises optional or say to pick some ("${said[0]}"): every activity on the day counts`);
          if (!new RegExp('Work all ' + sideActs.length).test(norm(w.textContent))) out.push(`${L}: the Practice Lab slide should say to work all ${sideActs.length}`);
          if (tiny(w).length) out.push(`${L}: type under 16px on the Practice Lab slide: ${tiny(w).join(' | ')}`);
        }
        if ([...w.querySelectorAll('button')].some(b => /Ready for the Knowledge Check/.test(b.textContent))) out.push(`${L}: the side exercises' slide should have no ⏭ On to the Ready check (removed: Next → goes there)`);
      }
      if (!d.cf.build) { state.cfPxDay = n; goto('practice'); await sleep(40);
        const tiles = [...document.querySelectorAll('.cf-px-tile')], mainT = tiles.filter(t => /🎯 Skill Building/.test(t.textContent)), sideT = tiles.filter(t => /Skill activity/.test(t.textContent)), reqT = tiles.filter(t => /📁 Required: Backup File Maintenance/.test(t.textContent));
        if (tiles.length && (mainT.length !== 1 || reqT.length !== 1 || sideT.length !== sideActs.length)) out.push(`${L}: the Practice page should mark one tile 🎯 Skill Building (${mainT.length}), one 📁 Required: Backup File Maintenance (${reqT.length}) and the rest Skill activity (${sideT.length} of ${sideActs.length})`);
        goto('day', d.id); state.dayViewMode = 'slides'; }
      days.push({ n, slides: deck.length, main: main || 'Full Application Practice', sides: sideActs.length, planSteps, guided,
        order: ['agenda', `${steps.filter(s => s === 1).length} lesson slides`, two.map(x => x.type).join(''), `${sb.length} Skill Building slides`, `${dv.length} Backup File Maintenance slides`, 'actionPlan', `${steps.filter(s => s === 'side').length} side slides`, 'readyCheck'].join(' → ') });
    }
    return { out, days };
  });
  r.out.forEach(fail);
  // progressive autonomy: Day 1 step by step; then fewer prompts, never more than the day before
  const ds = r.days.sort((a, b) => a.n - b.n);
  if (ds.length !== 5) fail(`${ds.length} Case Flow days found; the course has five`);
  if (ds[0] && (!ds[0].guided || ds[0].planSteps < 5)) fail(`Day 1's Action Plan slide should be numbered, step by step, at least five steps (${ds[0].planSteps}, numbered ${ds[0].guided})`);
  ds.slice(1).forEach((x, i) => { if (x.guided) fail(`Day ${x.n}'s Action Plan slide should not be the step-by-step one`); if (!(x.planSteps < ds[0].planSteps) || x.planSteps > ds[i].planSteps || !x.planSteps) fail(`Day ${x.n}'s Action Plan slide has ${x.planSteps} prompts: fewer than Day 1's and no more than the day before`); });
  await browser.close();
  if (failures.length) { console.log(`${failures.length} problem(s):`); failures.slice(0, 60).forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
  ds.forEach(x => console.log(`Day ${x.n}: ${x.order} (Skill Building: ${x.main}; ${x.sides} side exercises (skill activities); Action Plan ${x.guided ? 'step by step, ' : ''}${x.planSteps} prompt${x.planSteps === 1 ? '' : 's'})`));
  console.log('Every day runs the loop: lessons → Case Profile → one Skill Building → required Backup File Maintenance → Action Plan → the other skill activities → Knowledge Check.');
})().catch(e => { console.error(e); process.exit(1); });
