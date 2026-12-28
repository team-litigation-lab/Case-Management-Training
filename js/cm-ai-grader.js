/* ============================================================
   🤖 The grader: every Skill Building activity is handed in and scored here

   It takes the place of the old Check Your Work slide (self-ticks over blurred answers): the activity's last slide
   (view "check", labelled AI Grader in js/cm-case-flow.js) holds a box with what the trainee did, already filled in
   with what the platform holds for that activity, which they can edit:
     • the reference they logged (the CMS Case ID, an e-filing or request number) and the case open in the CMS,
     • the live call's transcript (kept here when the call ends: cmCaseFlow.callBack is wrapped),
     • the Notes & Action Plan (the voicemail transcript, the plan, the emails sent), the service email, the Listening
       Check's answers and the exhibit audit's notes,
     • every source document filed in the CMS (js/cm-doc-filing.js) and, on Backup File Maintenance, the Drive's own grade,
     • then each step of the task, with room to say what was done.
   Submit to AI Grader → sends it to runRubricEvaluation (index.html), the way the Knowledge Check takeaways are graded,
   with the activity's own rubric (rubric.ai in js/cm-case-flow-data.js), its scenario, instructions, expected output and
   checkpoints as the answer key. The result shows as a score, the coach's note, what went well, each challenge (what happened, why it matters, how to fix it) and what to try next time. Up to MAX_TRIES
   graded attempts per activity; the BEST one counts (the owner: "Stop the early cap": a hand-in never lowers or caps the
   grade, js/cm-credit-kept.js's rule). A lower grade later is kept beside the best as .last, and its feedback is what the
   slide shows. The answer key (the slide's checks) opens only once no attempt is left, or when the trainee chooses
   🔑 I'm done (after which no more attempts), so it can't be copied into a resubmission.
   A trainer can give the attempts back (↺ Reset attempts on the trainee's 🏅 Scorecard card, js/cm-attempt-reset.js):
   applyReset sets the attempts used to 0 and clears 🔑 I'm done, the best grade kept; the reset stays in .resets.
   A hand-in with tasks not finished yet (📤 Submit for grading's confirm, js/cm-submit-whole.js: handIn(id, {open})) is
   partial: it is graded like any other, uses none of the MAX_TRIES, never opens the answer key and offers no 🔑 I'm done, so
   it is never final (at most MAX_PARTIAL_DAY partial gradings of one activity a day). The open tasks are kept on the grade
   (.open) and told to the AI, so what is missing is said as "not yet".
   Other evidence can be added to what is sent: window.CM_AIG_EVIDENCE is a list of fn(id) → [[heading, text], …]
   (js/cm-submit-whole.js adds the activity's 📊 Net Sheet stage).

   Saved in the trainee's own record, "cf-ai-grades" (registered here as a personal key, so it syncs with their progress):
     {v:1, blocks:{<blockId>:{draft, score, tier, subs, summary, strengths, gaps, better, growth, at, open, tries, partials, partialDay,
       last, handIn, done, failed, resets}}, calls:{<blockId>:{at, text}}}
   score … at, open: the best graded attempt; last: a later, lower attempt (the same fields); handIn: {open, at}, the hand-in
   waiting for its grade (a retry of a grading that failed is graded as the same hand-in).
   failed: {at, why, detail} is a grading that didn't come back (why in plain words, detail as the service said it), kept so the
   trainer's 📅 Day by Day lists the activity as handed in, not graded (js/cm-batch-sheet.js); it uses none of the attempts and
   is cleared when the activity is graded.
   A sign-in that finds no grades for this trainee starts empty, and logging out clears them, so a shared device never
   carries one trainee's grades (or used attempts) into the next one's record.
   runRubricEvaluation also writes each graded attempt to the work log (index.html wrapEvaluators: kind "lab", labelled
   "Day <id> · … — Skill Building"), which is where the Scorecard's 🧪 Skill Activities and the trainer read activity scores;
   js/cm-cms-file.js reads the grade for the CMS Case File areas.
   The AI not answering (quota, network) is said plainly, the work stays saved, and Try again sends it once more.
   Work that is no block of the lesson data registers itself in window.CM_AIG_EXTRA[<id>] = {b, n, dayId(), slide,
   prefill()} and is graded the same way (Day 5's companion-case build: js/cm-companion-grade.js); it can give its own case
   line for the AI (ctx(): a companion case is not John Doe's), and typed: true when the trainee writes it in a box of its own.
   An activity with a 🧾 Log Your Work box (js/cm-case-flow.js workLog) is not checked by itself until its reference is
   logged: the box sits under the grader, so checking on arrival would grade the work before the reference could be typed.
   ============================================================ */
(function(){
"use strict";
if(typeof document === "undefined") return;
const KEY = "cf-ai-grades", MAX_TRIES = 3, MAX_PARTIAL_DAY = 5;
if(typeof registerPersonalKeys === "function") registerPersonalKeys([KEY]);
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const hl = t => E(t).replace(/\*\*(.+?)\*\*/g, '<mark class="cfx-hl">$1</mark>');
const plain = t => String(t || "").replace(/\*\*/g, "");
// why an AI grading didn't come back, in plain words (from the error the page's callAIText throws: "AI service error <status>:
// <the Worker's or the Portal AI gateway's message>"); also used by the takeaway reviews (window.cmWhyNotGraded)
function whyNotGraded(e){
  const st = e && e.status, m = String((e && e.message) || "");
  return /timed out|took too long/i.test(m) ? "the grader took too long to answer"
    : st === 413 || /is too long/i.test(m) ? "the submission is longer than the grader takes at once"
    : st === 429 || /budget|rate limit|busy|share of today/i.test(m) ? "the shared grading budget is busy or used up for now, so try again later"
    : st === 401 && /sign-in required/i.test(m) ? "your session has expired: reload the page and sign in again"
    : /not allowed|refused|unauthori[sz]ed|forbidden|api key|AI_GATEWAY|no AI key|not configured/i.test(m) ? "the site's grading connection was refused: tell your trainer"
    : (e && e.name === "SyntaxError") || /JSON|Unexpected (token|end)|Unterminated/i.test(m) ? "the grade came back incomplete"
    : "the grader couldn't be reached";
}
window.cmWhyNotGraded = whyNotGraded;
const CF = () => window.CM_CASE_FLOW || {days: []};
// the slide copy of an activity (steps, checks, deliver); a registered extra's own (window.CM_AIG_EXTRA)
const EXTRA = () => window.CM_AIG_EXTRA || {};
const SLIDES = () => new Proxy(window.CM_CF_SLIDES || {}, {get: (o, k) => (EXTRA()[k] && EXTRA()[k].slide) || o[k]});
const isTrainer = () => typeof state === "object" && !!(state.isAdmin || state.adminPreview);
const audience = () => !!document.body && document.body.classList.contains("audience-mode");
const DRIVE_DAY = {"d1m1-drive": 1, "d2-drive": 2, "d3-drive": 3, "d4-drive": 4, "d5-drive": 5};

const fresh = () => ({v: 1, blocks: {}, calls: {}});
let G = fresh(), loaded = false, loading = Promise.resolve();
const busy = {};   // blockId → grading now
const editing = {};   // blockId → the trainee chose to edit and resubmit
async function load(force){
  if((loaded && !force) || typeof storeGet !== "function") return loading;
  loaded = true;
  // (kept, so a change waiting for the grades, applyReset, is made on what was read, never on the empty record before it)
  return (loading = (async () => { try{ const v = await storeGet(KEY); G = v && typeof v === "object" ? Object.assign(fresh(), v) : fresh(); }catch(e){} })());
}
const save = () => typeof storeSet === "function" ? storeSet(KEY, G) : Promise.resolve();
const recOf = id => (G.blocks[id] = G.blocks[id] || {tries: 0});
load().then(() => { if(document.querySelector("[data-aig]")) repaint(); });
// sign-in restores the trainee's progress from the cloud: read the grades again, so nothing older is saved over them
if(typeof loadAll === "function"){
  const __loadAll = loadAll;
  loadAll = async function(){ const r = await __loadAll.apply(this, arguments); await load(true); return r; };
}
// logging out leaves nothing of this trainee's grades on the device for the next one to sign in
if(typeof window.logout === "function"){
  const __logout = window.logout;
  window.logout = async function(){
    const r = await __logout.apply(this, arguments);
    G = fresh(); Object.keys(busy).forEach(k => delete busy[k]); Object.keys(editing).forEach(k => delete editing[k]);
    try{ if(typeof storeSet === "function") await storeSet(KEY, null); }catch(e){}
    return r;
  };
}

/* the block, the day it's taught on (the sequence) and that day's id in the app */
function find(id){
  const X = EXTRA()[id]; if(X && X.b) return {b: X.b, n: X.n, dayId: typeof X.dayId === "function" ? X.dayId() : X.dayId};
  let blk = null, day = null;
  (CF().days || []).forEach(d => (d.modules || []).forEach(m => (m.blocks || []).forEach(b => { if(b.id === id){ blk = b; day = d; } })));
  let n = day && day.n;
  (CF().sequence || []).forEach(sd => (sd.phases || []).forEach(ph => { if((ph.blocks || []).includes(id)) n = sd.n; }));
  const taught = (CF().days || []).find(d => d.n === n) || day;
  return blk ? {b: blk, n, dayId: taught ? taught.id : n} : null;
}

/* ---------- what the platform already holds for this activity ---------- */
function prefill(id){
  const f = find(id); if(!f) return "";
  const R = (window.cmCaseFlow && typeof cmCaseFlow.record === "function" && cmCaseFlow.record()) || {};
  const out = [], add = (h, t) => { t = String(t || "").trim(); if(t) out.push(`${h}: ${t.length > 2500 ? t.slice(0, 2500) + "…" : t}`); };
  const X = EXTRA()[id]; if(X && typeof X.prefill === "function") (X.prefill() || []).forEach(([h, t]) => add(h, t));
  const w = (R.work || {})[id]; if(w && w.ref) add(`Reference I logged (${w.tool || "CMS"})`, w.ref);
  const cms = window.CMCase && typeof CMCase.id === "function" ? CMCase.id() : ""; if(cms) add("My case in the CMS", cms);
  const call = G.calls[id];
  if(call && call.text) add("Live call transcript", call.text);
  else if((R.calls || {})[id]) add("Live call", `taken on ${new Date(R.calls[id].at).toLocaleDateString()}`);
  const np = (R.notes || {})[id];
  if(np){
    add("Voicemail transcript", np.tx);
    add("My action plan", np.plan);
    Object.entries(np.mails || {}).forEach(([k, m]) => { if(m && m.sent) add(`Email sent (${k})`, m.body); });
  }
  const sv = (R.service || {})[id];
  if(sv){ add("Service email", sv.body); if(sv.filed) add("Service confirmation filed", sv.filed.name); }
  const ls = (R.listen || {})[id]; if(ls && (ls.answers || []).some(Boolean)) add("Listening Check answers", ls.answers.filter(Boolean).join(" · "));
  const au = (R.audits || {})[id]; if(au && (au.notes || []).some(Boolean)) add("Audit notes", au.notes.filter(Boolean).join(" · "));
  const filing = (typeof state === "object" && state.docFiling) || {}, docs = typeof window.cmFiledDocs === "function" ? window.cmFiledDocs(id) : (window.CM_CF_DOC_PACKETS || {})[id] || [];
  const filed = docs.map(d => filing[d]).filter(r => r && r.filed).map(r => `${r.name} (${r.category}${r.attempts > 1 ? `, ${r.attempts} tries` : ""})`);
  if(filed.length) add(`Filed in the CMS (${filed.length} of ${docs.length} source files)`, filed.join("; "));
  (window.CM_AIG_EVIDENCE || []).forEach(fn => { try{ (fn(id) || []).forEach(([h, t]) => add(h, t)); }catch(e){} });
  const day = DRIVE_DAY[id], D = day && window.CMDrive && typeof CMDrive.status === "function" ? CMDrive.status() : null;
  if(D){
    const g = (D.grades || {})[day];
    if(g && typeof g.score === "number") add("Backup Drive auto-grade", `${g.score}%${g.passed ? ", passed" : ", not passed yet"}`);
    else if(day === 1 && D.built) add("Backup Drive", "folders built" + (D.checkedAt ? ", checked with Check my drive" : ""));
  }
  return out.length ? `From the platform:\n${out.join("\n")}` : "";
}
/* the evidence as short lines for the slide: what is checked, without the long transcripts */
function evidenceLines(id){
  return prefill(id).split("\n").slice(1).map(l => { const i = l.indexOf(": "); return i > 0 ? [l.slice(0, i), l.slice(i + 2)] : [l, ""]; })
    .map(([h, t]) => ({h, t: t.length > 90 ? t.slice(0, 90) + "…" : t}));
}

/* ---------- the slide ---------- */
/* one challenge, "what happened → why it matters → how to fix it" (the grader's feedback rule, index.html HUMAN_FEEDBACK),
   as three labelled lines; an older "what is wrong → how to correct it" as two; plain text as it is */
function gapHtml(x){
  const p = String(x || "").split(/\s+→\s+/).map(t => t.trim()).filter(Boolean);
  if(p.length < 2) return E(x);
  const rows = [["What happened", p[0]]].concat(p.length >= 3 ? [["Why it matters", p[1]]] : []).concat([["How to fix it", p.length > 3 ? p.slice(2).join(" → ") : p[p.length - 1]]]);
  return rows.map(([h, t]) => `<span class="aig-part"><b>${h}:</b> ${E(t)}</span>`).join("");
}
// the feedback shown is the latest attempt's (what to work on now); the score is the best one, which counts
const partialOf = x => !!(x && Array.isArray(x.open) && x.open.length);
function resultHtml(id, best){
  const list = (xs, cls, fmt) => (xs || []).length ? `<ul class="${cls}">${xs.map(x => `<li>${(fmt || E)(x)}</li>`).join("")}</ul>` : "";
  const left = best.done ? 0 : MAX_TRIES - (best.tries || 0), r = best.last && typeof best.last.score === "number" ? best.last : best;
  const open = partialOf(r) ? r.open : [];
  const used = `${best.tries || 0} of ${MAX_TRIES} graded attempts used${best.partials ? ` (and ${best.partials} hand-in${best.partials === 1 ? "" : "s"} with tasks unfinished, which use none)` : ""}`;
  return `<div class="aig-res" data-aig-result="${E(id)}">
      <div class="aig-score" title="Your best grade on this activity: it is the one that counts"><b>${E(best.score)}</b><span>/100</span>${best.tier ? `<em>${E(best.tier)}</em>` : ""}${r !== best || (best.tries || 0) + (best.partials || 0) > 1 ? `<i class="aig-best">your best</i>` : ""}</div>
      <div class="aig-fb">
        ${r !== best ? `<p class="aig-lastnote" data-aig-last="${E(r.score)}"><b>Latest attempt: ${E(r.score)}/100.</b> Your best grade, ${E(best.score)}, still counts. The feedback below is your latest attempt's.</p>` : ""}
        ${open.length ? `<div class="aig-open" data-aig-open="${open.length}"><b>Graded with ${open.length} task${open.length === 1 ? "" : "s"} not finished yet:</b><ul>${open.map(x => `<li>${E(x)}</li>`).join("")}</ul><span>This hand-in is not final and used none of your graded attempts. Finish them, then press 📤 Submit for grading again: your best grade counts.</span></div>` : ""}
        ${r.summary ? `<p class="aig-coach"><b>💬 Your coach's note</b>${E(r.summary)}</p>` : ""}
        ${(r.strengths || []).length ? `<h4>✅ What you did well</h4>${list(r.strengths, "aig-good")}` : ""}
        ${(r.gaps || []).length ? `<h4>🎯 What to work on next</h4>${list(r.gaps, "aig-next", gapHtml)}` : ""}
        ${(r.better || []).length ? `<h4>💡 What you could have done better</h4>${list(r.better, "aig-better")}` : ""}
        ${(r.growth || []).length ? `<h4>🌱 Try this next time</h4>${list(r.growth, "aig-grow")}` : ""}
      </div>
      ${resetsHtml(best)}
      <div class="aig-row"><small>Graded ${E(new Date(r.at).toLocaleString())} · ${used}. Your best grade counts, and your trainer sees it on your Scorecard.</small>
        ${left > 0 && !isTrainer() ? `<button type="button" class="btn btn-ghost btn-sm" onclick="CMAIGrader.again('${E(id)}')" title="Fix your file first: it is checked again from what the platform holds">↻ Check again (${left} left)</button>
          ${partialOf(r) || partialOf(best) ? "" : `<button type="button" class="btn btn-ghost btn-sm" onclick="CMAIGrader.finish('${E(id)}')" title="Keep this score and see the answer key. No more attempts after this.">🔑 I'm done: show the answer key</button>`}` : ""}</div>
    </div>`;
}
/* ↺ the trainer's resets of this activity's attempts (applyReset), in its attempt history: who, when, why */
function resetsHtml(best){
  const xs = Array.isArray(best.resets) ? best.resets.filter(x => x && x.at) : [];
  if(!xs.length) return "";
  return `<div class="aig-resets" data-aig-resets="${xs.length}">${xs.map(x => `<p>↺ <b>Your trainer reset your attempts</b> ${E(new Date(x.at).toLocaleString())}${x.by ? ` (${E(x.by)})` : ""}${x.reason ? `: ${E(x.reason)}` : ""}. You had used ${E(x.tries || 0)} of ${MAX_TRIES}${x.done ? " and chosen 🔑 I'm done" : ""}; your best grade${typeof x.best === "number" ? `, ${E(x.best)},` : ""} is kept.</p>`).join("")}</div>`;
}
/* checked automatically: once per page visit, on the trainee's own screen, when the platform holds something for it */
const autoDone = {};
const autoOk = id => !autoDone[id] && !isTrainer() && !audience() && typeof state === "object" && !!state.traineeId;
// the activity's 🧾 Log Your Work box on the page (js/cm-case-flow.js workLog), and whether its reference is logged
const logBox = id => document.getElementById("cflog_" + id);
const logged = id => { const R = (window.cmCaseFlow && typeof cmCaseFlow.record === "function" && cmCaseFlow.record()) || {}, w = (R.work || {})[id]; return !!(w && w.ref); };
// work the trainee still has to type before it is handed in: a reference not logged yet, or an extra's own box
const waitsForInput = id => !!logBox(id) || !!(EXTRA()[id] && EXTRA()[id].typed);
function auto(id){
  if(!autoOk(id) || !document.querySelector(`[data-aig="${id}"]`)) return;
  // the reference goes in first: it is checked by itself once it is logged (cmCaseFlow.logWork, below)
  if(logBox(id) && !logged(id)){ status(id, "Log the reference of your work below: it is checked as soon as it is logged."); return; }
  autoDone[id] = true; window.CMAIGrader.submit(id);
}
function view(id){
  const f = find(id); if(!f) return "";
  const r = G.blocks[id] || {}, graded = typeof r.score === "number", c = SLIDES()[id] || {};
  // the key opens on the final result only (no attempt left, or the trainee stopped): never beside a resubmission
  const final = graded && !editing[id] && (r.done || (r.tries || 0) >= MAX_TRIES);
  const showKey = final || (isTrainer() && !audience());
  const ev = evidenceLines(id);
  const box = graded && !editing[id] ? resultHtml(id, r)
    : `<div class="aig-form aig-auto">
        <p class="aig-lab">Your work is checked automatically against the guide: John Doe's file in the CMS, any reference you logged, the documents you filed, and your calls and notes.</p>
        ${ev.length ? `<ul class="aig-ev">${ev.map(x => `<li><b>${E(x.h)}</b>${x.t ? `<span>${E(x.t)}</span>` : ""}</li>`).join("")}</ul>`
          : `<p class="aig-empty">Nothing is recorded for this activity yet. Do the task, then press Submit.</p>`}
        <div class="aig-row"><span class="aig-st" id="cfaig_st_${E(id)}" role="status" aria-live="polite">${busy[id] ? "⏳ Checking your work… this takes a few seconds." : ""}</span>
          <button type="button" class="btn aig-go" onclick="CMAIGrader.submit('${E(id)}')"${busy[id] ? " disabled" : ""}>Submit →</button></div>
      </div>`;
  if(!graded && !busy[id] && ev.length && autoOk(id)) setTimeout(() => auto(id), 0);
  const key = showKey && (c.checks || []).length ? `<aside class="aig-key"><h4>🧭 Guide: what your file should hold</h4><ol>${c.checks.map(x => `<li><span>${hl(x)}</span></li>`).join("")}</ol>
      ${isTrainer() && !final && !audience() ? `<p class="aig-note">Trainer view: trainees see this once their last attempt is graded.</p>` : ""}</aside>` : "";
  return `<div class="aig${key ? " aig-2" : ""}" data-aig="${E(id)}"><div class="aig-main">${box}</div>${key}</div>`;
}

function repaint(){
  if(typeof render === "function"){ try{ render(); return; }catch(e){} }
}
function status(id, html){ const el = document.getElementById("cfaig_st_" + id); if(el) el.innerHTML = html; }

/* the box grows with what is in it, up to a cap (BOX_CAP of the window): past that it scrolls inside, so a long prefill
   (a live call's transcript, emails) never pushes Submit off a slide whose cards don't scroll */
const BOX_CAP = 0.38;
function grow(el){
  if(!el) return;
  const cap = Math.max(160, Math.round((window.innerHeight || 768) * BOX_CAP));
  el.style.height = "auto";
  el.style.height = Math.min(el.scrollHeight + 4, cap) + "px";
}
function growAll(){
  const xs = [...document.querySelectorAll("textarea.aig-box")]; if(!xs.length) return;
  xs.forEach(grow);
  if(typeof window.paginateLessonSlide === "function"){ try{ window.paginateLessonSlide(); }catch(e){} }
}
if(typeof window.afterRender === "function"){
  const __after = window.afterRender;
  window.afterRender = function(){ const r = __after.apply(this, arguments); try{ growAll(); }catch(e){} return r; };
}
// a slide drawn without a full render (Next / Previous inside a block) is grown too
let growQ = false;
const watchGrow = () => { const app = document.getElementById("app"); if(!app) return;
  new MutationObserver(() => { if(growQ || !document.querySelector("textarea.aig-box:not([data-grown])")) return; growQ = true;
    requestAnimationFrame(() => { growQ = false; document.querySelectorAll("textarea.aig-box").forEach(x => x.setAttribute("data-grown", "1")); try{ growAll(); }catch(e){} }); })
    .observe(app, {childList: true, subtree: true}); };
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", watchGrow); else watchGrow();
let draftT = null;
// the course's day (Eastern, as js/cm-auto-grade.js counts it), for the partial hand-ins' daily limit
const today = () => { try{ return new Intl.DateTimeFormat("en-CA", {timeZone: "America/New_York"}).format(new Date()); }catch(e){ return new Date().toISOString().slice(0, 10); } };
const GRADE_FIELDS = ["score", "tier", "summary", "strengths", "gaps", "better", "growth", "at", "subs", "open"];
window.CMAIGrader = {
  KEY, MAX_TRIES, MAX_PARTIAL_DAY,
  view,
  prefill,
  grow,
  result: id => { const r = G.blocks[id]; return r && typeof r.score === "number" ? r : null; },
  // the slide shows the grade (not the form): what sits under it is then read-only (js/cm-case-flow.js workLog)
  showing: id => { const r = G.blocks[id]; return !!(r && typeof r.score === "number" && !editing[id]); },
  all: () => G,
  draft(id, v){ recOf(id).draft = String(v || "").slice(0, 12000); clearTimeout(draftT); draftT = setTimeout(save, 700); },
  refill(id){ const el = document.getElementById("cfaig_" + id); const t = prefill(id); if(el) el.value = t; recOf(id).draft = t; save(); },
  edit(id){ if((G.blocks[id] || {}).done) return; editing[id] = true; repaint(); },
  // the form opens again; it is sent at once only when there is nothing to type (a reference to correct, an extra's own
  // box): otherwise the trainee fixes it and presses Submit →
  again(id){ if((G.blocks[id] || {}).done) return; editing[id] = true; repaint();
    setTimeout(() => { if(waitsForInput(id)) status(id, "Correct what needs it, then press Submit →."); else window.CMAIGrader.submit(id); }, 0); },
  // 📤 Submit for grading (js/cm-cms-submit.js, after js/cm-submit-whole.js's confirm): a new hand-in of the whole activity,
  // graded now even when a grade is on it already (the slide would otherwise show the old grade); open: the tasks not
  // finished yet (a partial hand-in, never final)
  handIn(id, opts){
    const r = recOf(id), open = ((opts && opts.open) || []).map(x => String(x).slice(0, 300)).filter(Boolean).slice(0, 20);
    r.handIn = {open, at: new Date().toISOString()};
    autoDone[id] = true; editing[id] = true;
    save();
    setTimeout(() => window.CMAIGrader.submit(id), 0);
  },
  // the trainee keeps this score: no more attempts, and the answer key opens
  async finish(id){
    const r = G.blocks[id]; if(!r || typeof r.score !== "number") return;
    if(partialOf(r) || partialOf(r.last)) return;   // a hand-in with tasks unfinished is never final
    r.done = true; editing[id] = false; await save();
    if(window.cmCaseFlow && typeof cmCaseFlow.reveal === "function" && !isTrainer()) cmCaseFlow.reveal(id); else repaint();
  },
  // ↺ a trainer's reset of this activity's attempts (trainee:<id>.aigReset[id], js/cm-attempt-reset.js), applied once on
  // the trainee's own grades: the graded attempts used go back to 0, 🔑 I'm done (and the day's unfinished hand-ins) are
  // cleared, so they can work and submit again; the best grade stays as it is (the floor: a lower one never replaces it).
  // Kept in the activity's history (.resets) and marked by its `at`, so each reset is applied once on every device.
  async applyReset(id, rs){
    if(!rs || typeof rs !== "object" || typeof rs.at !== "string" || isTrainer()) return false;
    await load();
    const r = G.blocks[id]; if(!r) return false;
    const seen = Array.isArray(r.resets) ? r.resets : [];
    if(seen.some(x => x && x.at === rs.at)) return false;
    const was = {at: rs.at, by: String(rs.by || "").slice(0, 80), reason: String(rs.reason || "").slice(0, 300), tries: r.tries || 0, done: !!r.done};
    if(typeof r.score === "number") was.best = r.score;
    r.tries = 0; delete r.done; delete r.partialDay; delete r.handIn;
    r.resets = seen.concat([was]).slice(-20);
    editing[id] = false; autoDone[id] = true;
    await save();
    repaint();
    return true;
  },
  async submit(id){
    const f = find(id); if(!f || busy[id]) return;
    syncLog(id);
    const text = prefill(id) || "Nothing was recorded on the platform for this activity.";
    const r = recOf(id); r.draft = text;
    const open = r.handIn && Array.isArray(r.handIn.open) ? r.handIn.open : [], partial = open.length > 0;
    await save();
    if(((r.tries || 0) >= MAX_TRIES || r.done) && !isTrainer()){ delete r.handIn; save(); status(id, "You've used all " + MAX_TRIES + " graded attempts on this activity. Your best score counts."); return; }
    if(partial && !isTrainer() && r.partialDay && r.partialDay.day === today() && r.partialDay.n >= MAX_PARTIAL_DAY){
      delete r.handIn; editing[id] = false; save(); repaint();
      if(typeof toast === "function") toast(`You've handed this activity in unfinished ${MAX_PARTIAL_DAY} times today. Finish the open tasks, then submit it.`);
      status(id, `You've handed this activity in unfinished ${MAX_PARTIAL_DAY} times today. Finish the open tasks, then submit it: your best grade counts.`); return; }
    if(typeof runRubricEvaluation !== "function"){
      status(id, `Submitting isn't available on this page right now. Your work is saved. <button type="button" class="btn btn-ghost btn-sm" onclick="CMAIGrader.submit('${E(id)}')">Try again</button>`);
      return;
    }
    busy[id] = true;
    const btn = document.querySelector(`[data-aig="${id}"] .aig-go`); if(btn) btn.disabled = true;
    status(id, "⏳ Checking your work… this takes a few seconds.");
    const {b, n, dayId} = f, cs = CF().case || {}, sl = SLIDES()[id] || {}, X = EXTRA()[id];
    const label = `Day ${dayId} · Case Flow Day ${n} · ${b.title} — Skill Building`;
    // an extra on a file of its own (the companion case) gives its own case line: John Doe's facts would grade it wrong
    const own = X && typeof X.ctx === "function" ? String(X.ctx() || "").trim() : "";
    const ctx = (own ? own + "\n" : `Case: ${cs.style || "John Doe VS Robert Smith"}${cs.type ? ", " + cs.type : ""}. ${cs.counsel ? "Lead Counsel " + cs.counsel + ". " : ""}${cs.dol ? "DOL " + cs.dol + "; " : ""}${cs.sol ? "SOL " + cs.sol + ". " : ""}\n`)
      + `Activity (Case Flow Day ${n}): ${b.title}\nScenario: ${(!sl.side && (b.act || {}).scenario) || plain(sl.situation)}\n`
      // a side activity's task is only the slide's own steps (its "Assuming …"): the full activity's prompt and checkpoints
      // would grade work the slide never asked for, so its answer key is the slide's checks alone
      + `${sl.side ? "" : `What the trainee was asked to do: ${(b.act || {}).prompt || ""}\n`}Steps on the slide:\n${(sl.steps || []).map((s, i) => `${i + 1}. ${plain(s)}`).join("\n")}\n`
      + `Where it is done: ${(b.act || {}).tool || ""}\nExpected output: ${(!sl.side && (b.act || {}).output) || plain(sl.deliver)}\n`
      + `Answer key (what a correct file holds): ${(sl.side ? [] : ((b.act || {}).checkpoints || [])).concat((sl.checks || []).map(plain)).join(" | ")}`;
    const notes = `This is a Skill Building activity worked in the CMS and the course's tools; ${X && X.typed ? "the submission is what the platform recorded of the trainee's work and the trainee's own account of what they built. " : "the submission is what the platform recorded of the trainee's work (checked automatically: the trainee writes nothing). "}`
      + `Grade each answer-key item from that record; an item with no evidence in it is not met. `
      + `${sl.side ? "This is a short side activity: the task is only to log the entry in the CMS under the stated assumptions; do not mark down for leaving out work it did not ask for. " : ""}`
      + `Grade against this activity's rubric. AI criteria: ${(((b.rubric || {}).ai) || []).map(x => `${x[0]} (${x[1]}%): ${x[2]}`).join("; ")}. `
      + `UPL is a gate: if the trainee gives the client legal advice (case value, merits, legal consequences), score Risk Mitigation 0 and say so. `
      + `Write the feedback for a new Case Manager who is still learning: plain words, no grading terms, and nothing about "the submission" or "the record" as such: talk about their work on John Doe's file. `
      + `Where an answer-key item has no evidence, say plainly what is missing and where in the CMS or which tool to do it, as a "not yet". Each challenge says what happened, why it matters on this file and exactly how to fix it.`
      + (partial ? ` The trainee handed this in before finishing these tasks of the activity (they will submit again once they have): ${open.map(plain).join(" | ")}. Grade what is there; name what is still to do as a "not yet", without lecturing them for handing in early.` : "");
    try{
      // what is sent is the platform's own record, not typed words: the typed-answer guard (assessSubmissionQuality,
      // index.html: too short, repeated words) is not for it. It runs before runRubricEvaluation's first await, so it is
      // set aside for this one call only and put back at once.
      const guard = window.assessSubmissionQuality;
      if(typeof guard === "function") window.assessSubmissionQuality = () => ({ok: true});
      let pending; try{ pending = runRubricEvaluation(label, ctx, text, notes); } finally{ if(typeof guard === "function") window.assessSubmissionQuality = guard; }
      const rep = await pending;
      // the rubric's four parts, each as a share of its maximum (Accuracy /35, Presence /30, Risk /20, Efficiency /15), as the
      // work log keeps them: the Scorecard reads them for its 🧪 Skill Activities columns and the 100-point model's dimensions
      const part = (v, max) => Number.isFinite(Number(v)) ? Math.max(0, Math.min(100, Math.round(100 * Number(v) / max))) : null;
      const subs = {accuracy: part(rep.accuracyScore, 35), presence: part(rep.presenceScore, 30), risk: part(rep.riskScore, 20), efficiency: part(rep.efficiencyScore, 15)};
      const now = {score: Math.round(rep.totalScore), tier: rep.gradeTier || "", summary: String(rep.summary || "").slice(0, 600), strengths: (rep.strengths || []).slice(0, 3),
        gaps: (rep.blindspots || []).slice(0, 3), better: (rep.better || []).slice(0, 3), growth: (rep.growthSuggestions || []).slice(0, 2), at: new Date().toISOString()};
      if(Object.values(subs).every(v => v != null)) now.subs = subs;
      if(partial) now.open = open.slice();
      // a partial hand-in uses none of the graded attempts (and is counted against the day's limit of them instead)
      if(partial){ r.partials = (r.partials || 0) + 1; r.partialDay = r.partialDay && r.partialDay.day === today() ? {day: r.partialDay.day, n: r.partialDay.n + 1} : {day: today(), n: 1}; }
      else r.tries = (r.tries || 0) + 1;
      // 🛡 the best attempt counts: a lower grade never replaces it (it is kept as .last, whose feedback the slide shows)
      const had = typeof r.score === "number" ? r.score : null, lower = had != null && now.score < had;
      if(lower) r.last = now;
      else { GRADE_FIELDS.forEach(k => { if(k in now) r[k] = now[k]; else delete r[k]; }); delete r.last; }
      delete r.failed; delete r.handIn;
      busy[id] = false; editing[id] = false;
      await save();
      if(typeof toast === "function") toast(lower ? `Graded: ${now.score}/100. Your best grade, ${r.score}, still counts.` : `Graded: ${r.score}/100. Your trainer sees it on your Scorecard.`);
      // the answer key opens once this was the last attempt (as it did when a trainee finished the old self-check); never on a partial hand-in
      if(!partial && r.tries >= MAX_TRIES && window.cmCaseFlow && typeof cmCaseFlow.reveal === "function" && !isTrainer()) cmCaseFlow.reveal(id); else repaint();
    }catch(e){
      busy[id] = false;
      if(btn) btn.disabled = false;
      const again = `<button type="button" class="btn btn-ghost btn-sm" onclick="CMAIGrader.submit('${E(id)}')">Try again</button>`;
      if(e && e.invalidInput){ status(id, E(e.message || "Add more detail about what you did, then submit again.")); return; }
      // the reason, in plain words and as the service gave it, kept on the activity so the trainer's 📅 Day by Day shows it
      // (an attempt that isn't graded uses none of the 3)
      const why = whyNotGraded(e);
      r.failed = {at: new Date().toISOString(), why, detail: String((e && e.message) || "").slice(0, 200)}; save();
      status(id, `Your work couldn't be graded just now: ${E(why)}. Your work is saved, and an attempt that isn't graded doesn't count. Wait a minute, then ${again}`
        + `<small class="aig-why" style="display:block;opacity:.75;margin-top:4px">${E(r.failed.detail)}</small>`);
    }
  }
};

/* a reference typed in 🧾 Log Your Work but not logged with Log it is logged as the work is handed in, so it reaches the
   grade (the button's own call: the tool it names is the box's) */
let syncing = false;
function syncLog(id){
  const el = logBox(id), v = el && String(el.value || "").trim(); if(!v) return;
  const R = (window.cmCaseFlow && typeof cmCaseFlow.record === "function" && cmCaseFlow.record()) || {}, w = (R.work || {})[id];
  if(w && w.ref === v) return;
  const btn = el.parentNode && el.parentNode.querySelector("button[onclick*='logWork']");
  if(btn){ syncing = true; try{ btn.click(); }catch(e){} finally{ syncing = false; } }
}
/* logging the reference on an activity not graded yet checks it by itself, as arriving with it logged would */
if(window.cmCaseFlow && typeof cmCaseFlow.logWork === "function"){
  const __log = cmCaseFlow.logWork;
  cmCaseFlow.logWork = function(blockId){
    const r = __log.apply(this, arguments);
    // what the grader will read now includes the reference: redraw its list (it said "Nothing is recorded" beside ✓ Logged)
    try{ const box = document.querySelector(`[data-aig="${CSS.escape(blockId)}"]`); if(box && !busy[blockId] && !syncing){ const html = view(blockId); if(html) box.outerHTML = html; } }catch(e){}
    try{ if(!syncing && logged(blockId) && !busy[blockId] && !(G.blocks[blockId] && typeof G.blocks[blockId].score === "number")) setTimeout(() => auto(blockId), 0); }catch(e){}
    return r;
  };
}

/* the live call's transcript is kept for the grader when the call ends (state.rpSession is cleared on the way back) */
if(window.cmCaseFlow && typeof cmCaseFlow.callBack === "function"){
  const __back = cmCaseFlow.callBack;
  cmCaseFlow.callBack = function(){
    try{
      const s = typeof state === "object" && state.rpSession, cf = s && s.cf;
      if(cf && cf.blockId && (s.chatHistory || []).length){
        const who = (s.persona && s.persona.label) || "Caller";
        const text = s.chatHistory.filter(m => m && !m.pending).map(m => `${m.role === "ea" || m.role === "user" ? "Me" : who}: ${String(m.text || m.content || "").trim()}`).filter(x => !/:\s*$/.test(x)).join("\n");
        if(text){ G.calls[cf.blockId] = {at: new Date().toISOString(), text: text.slice(-6000)}; save(); }
      }
    }catch(e){}
    return __back.apply(this, arguments);
  };
}

const css = document.createElement("style");
css.id = "cm-ai-grader-css";
css.textContent = `
.aig{display:grid;grid-template-columns:minmax(0,1fr);gap:16px;text-align:left;}
.aig.aig-2{grid-template-columns:minmax(0,1.35fr) minmax(0,1fr);}
.aig-lab{display:block;margin:0 0 8px;font:800 18px/1.35 var(--font-ui);color:#1E2340;}
.aig-box{width:100%;box-sizing:border-box;min-height:120px;max-height:38vh;overflow-y:auto;resize:none;padding:12px 14px;border:2px solid #C9D3EA;border-radius:12px;font:600 16px/1.45 var(--font-ui);color:#141A2E;background:#fff;}
.aig-box:focus{outline:3px solid #DB8437;outline-offset:1px;border-color:#DB8437;}
.aig-ev{list-style:none;margin:0 0 10px;padding:10px 14px;border:2px solid #C9D3EA;border-radius:12px;background:#F7F8FC;max-height:34vh;overflow-y:auto;}
.aig-ev li{display:flex;gap:8px;flex-wrap:wrap;font:600 15px/1.45 var(--font-ui);color:#141A2E;padding:3px 0;}
.aig-ev li b{color:#1E2340;font-weight:800;} .aig-ev li b::before{content:"✓ ";color:#2E7D4F;}
.aig-ev li span{color:#4A5170;}
.aig-empty{margin:0 0 10px;padding:12px 14px;border:2px dashed #EAD5B4;border-radius:12px;background:#FBF3E7;font:700 15px/1.45 var(--font-ui);color:#7A4A12;}
.aig-row{display:flex;flex-wrap:wrap;align-items:center;gap:8px 12px;margin-top:10px;}
.aig-row small{font:700 16px/1.35 var(--font-ui);color:#4A5068;}
.aig-st{flex:1 1 220px;font:700 16px/1.35 var(--font-ui);color:#A4470F;}
.aig .aig-go{background:#DB8437 !important;color:#fff !important;border:0 !important;font:800 18px/1.2 var(--font-ui) !important;padding:11px 22px !important;border-radius:12px !important;height:auto !important;min-height:0 !important;}
.aig .aig-go[disabled]{opacity:.6;cursor:wait;}
.aig .aig-go:hover:not([disabled]),.aig .aig-go:focus-visible{background:#1E2340 !important;outline:none;}
.aig-res{display:grid;grid-template-columns:auto minmax(0,1fr);gap:12px 18px;align-items:start;background:#F6F7FB;border:2px solid #E3E6EF;border-left:8px solid #DB8437;border-radius:14px;padding:14px 16px;}
.aig-res .aig-row{grid-column:1 / -1;margin-top:0;}
.aig-score{display:flex;flex-direction:column;align-items:center;justify-content:center;min-width:120px;padding:12px;background:#1E2340;color:#fff;border-radius:14px;}
.aig-score b{font:800 46px/1 var(--font-ui);}
.aig-score span{font:800 16px var(--font-ui);color:#F3C99E;}
.aig-score i.aig-best{margin-top:4px;font:800 16px var(--font-ui);font-style:normal;color:#F3C99E;}
.aig-lastnote{margin:0 0 10px;padding:8px 12px;background:#fff;border:2px solid #C9D3EA;border-radius:12px;font:700 16px/1.4 var(--font-ui);color:#1E2340;}
.aig-open{margin:0 0 10px;padding:10px 12px;background:#FBF3E7;border:2px dashed #DB8437;border-radius:12px;font:700 16px/1.4 var(--font-ui);color:#5A3510;}
.aig-open ul{margin:6px 0;padding-left:20px;} .aig-open span{display:block;}
.aig-resets{grid-column:1 / -1;} .aig-resets p{margin:0 0 6px;padding:8px 12px;background:#EEF1F8;border-left:6px solid #1E2340;border-radius:10px;font:700 16px/1.4 var(--font-ui);color:#1E2340;}
.aig-score em{margin-top:6px;font:800 16px var(--font-ui);font-style:normal;color:#fff;background:#DB8437;border-radius:999px;padding:3px 10px;text-align:center;}
.aig-fb{max-height:26vh;overflow:auto;}   /* scrolls inside: with a handoff's ⚖️ Litigation note above it the result still fits at 16px */
.aig-fb h4,.aig-key h4{margin:0 0 6px;font:800 17px/1.3 var(--font-ui);color:#1E2340;}
.aig-fb ul{margin:0 0 10px;padding-left:20px;}
.aig-fb li,.aig-key li{font:700 16px/1.4 var(--font-ui);color:#141A2E;margin:0 0 4px;}
#app .aig .aig-fb h4{margin:0 0 6px !important;font:800 17px/1.3 var(--font-ui) !important;color:#1E2340 !important;text-align:left !important;}
#app .aig .aig-fb ul,#app .aig .aig-fb li,#app .aig .aig-coach{text-align:left !important;}
#app .aig .aig-fb ul{display:block !important;width:auto !important;margin:0 0 10px !important;padding-left:22px !important;}
.aig-part b{color:#B25E14 !important;}
.aig-next li{margin:0 0 10px;} .aig-part{display:block;} .aig-part b{color:#1E2340;font-weight:800;}
.aig-coach{margin:0 0 10px;padding:10px 12px;background:#fff;border:2px solid #F3C99E;border-radius:12px;font:700 16px/1.45 var(--font-ui);color:#141A2E;}
.aig-coach b{display:block;margin:0 0 4px;font:800 17px/1.3 var(--font-ui);color:#1E2340;}
.aig-key{background:#fff;border:2px solid #E3E6EF;border-radius:14px;padding:12px 14px;max-height:52vh;overflow:auto;}
.aig-key ol{margin:0;padding-left:22px;}
/* 🧭 the Guide beside the work: a small left-aligned heading, and each line one numbered row (the deck's own list
   styles centred it and added a dot beside the number) */
#app .aig .aig-key h4{margin:0 0 10px !important;font:800 19px/1.3 var(--font-ui) !important;color:#1E2340 !important;text-align:left !important;}
#app .aig .aig-key ol{list-style:none !important;counter-reset:aigk;display:flex !important;flex-direction:column;gap:6px;width:auto !important;margin:0 !important;padding:0 !important;}
#app .aig .aig-key ol > li{counter-increment:aigk;display:grid !important;grid-template-columns:28px minmax(0,1fr);gap:10px;align-items:start;text-align:left !important;margin:0 !important;padding:6px 10px !important;background:#F7F8FB;border:1.5px solid #E3E6EF;border-radius:10px;font:700 16px/1.4 var(--font-ui);color:#141A2E;}
#app .aig .aig-key ol > li::before{content:counter(aigk) !important;position:static !important;display:grid !important;place-items:center;width:26px !important;height:26px !important;margin:0 !important;border-radius:50%;background:#DB8437 !important;color:#fff;font:800 14px/1 var(--font-ui);transform:none !important;}
#app .aig .aig-key ol > li::marker{content:none;}
/* your work: its lines from the left, Submit at the right end of its row */
#app .aig .aig-main, #app .aig .aig-lab{text-align:left !important;}
#app .aig .aig-ev{display:block !important;width:auto !important;}
#app .aig .aig-ev li{justify-content:flex-start !important;text-align:left !important;}
#app .aig .aig-ev li::before{content:none !important;display:none !important;}
#app .aig .aig-row{justify-content:flex-end;}
.aig-note{margin:8px 0 0;font:700 16px/1.35 var(--font-ui);color:#4A5068;}
/* the final result with the answer key beside it: both columns scroll inside, so a long key never scales the slide below 16px */
.aig.aig-2 .aig-key{max-height:40vh;}
@media (max-width:760px){ .aig.aig-2{grid-template-columns:minmax(0,1fr);} .aig-res{grid-template-columns:minmax(0,1fr);} }
`;
document.head.appendChild(css);
})();
