/* ============================================================
   ✔ PER-STEP CHECKS FOR ANY ACTIVITY (feedback only, never a score)
   The owner: "extend per-step checks to every task". This file is the reusable piece: an activity (or a lesson) that
   registers its steps gets a button on its slide's band, beside 💡 Tips (on the deck slide and on its 🧪 Practice Lab
   page), that opens a panel of its steps. Each step shows what to do, any inputs it needs and its own ✔ Check this step,
   which says whether the step is right and, if not, what is missing. The Conflict Check walkthrough
   (js/cm-conflict-check.js) is its first user; another branch adds steps for any practical activity with a new file of
   its own, without touching this one.

   API
     cmStepChecks.register(ids, spec)
       ids   an activity or lesson block id ("d1m1-open"), or an array of them: blocks registered together share
             one panel and one set of results
       spec  an array of steps, or {title, button, lead, steps}
               title   the panel's heading            (default "✔ Check your work, step by step")
               button  the band button's label        (default "✔ Step checks")
               lead    a line under the heading       (default: these checks are for you, never saved or scored)
       step  {id, label, how, html, check, buttons, wait, task}
               id      unique within the spec          label  the step's heading
               how     [strings]: what to do, as a list (optional)
               html    () => string: the step's inputs (optional; plain HTML, read back by ctx.val / ctx.on)
               check   (ctx) => {ok, feedback, notes} (or a Promise of one): feedback is what is missing (shown when
                       ok is false; `miss` is read as a synonym), notes are extra lines shown either way
               buttons [{label, where}]: the step's check buttons (default one "✔ Check this step"); `where` is passed
                       to check as ctx.where, so one step can check a draft here and the saved file elsewhere
               wait    the line shown while a Promise check runs (default "Checking…")
               task    which of the activity's Your Task steps this check proves (0-based, as CM_CF_SLIDES[id].steps lists
                       them): a number, or {blockId: number} when the spec is registered on several blocks. 📤 Submit for
                       grading's confirm (js/cm-submit-whole.js, cmSubmitWhole.provide) then shows that task finished when
                       every check mapped to it has been run and is right, unfinished when one was run and is not, and
                       leaves it to the trainee's own tick otherwise (a result is this page's only: nothing is kept)
       ctx   {where, blockId, root (the step's <section>), val(selector), on(selector) (a checkbox), isTrainee}
     cmStepChecks.has(id) · .ids() · .open(id) · .close() · .check(id, stepId, where) → Promise of the result
     cmStepChecks.results(id) → {stepId: result}: this page's results for the panel id belongs to
     cmStepChecks.taskStates(id, yourTaskSteps) → [true | false | undefined, …]: what the `task` mappings say (the
       function handed to cmSubmitWhole.provide)
     Before this file loads (index.html loads add-ons by name), a spec can be queued:
       (window.CM_STEP_CHECKS = window.CM_STEP_CHECKS || []).push([ids, spec]);

   FEEDBACK ONLY. A result lives in this page's memory and nowhere else: nothing here writes progress, a record, the
   work log or storage, calls the AI Grader, submits, locks or scores. The day's and the activity's score, the
   Scorecard and every grading weight stay what they were (.github/scripts/conflict-check-steps.mjs checks this file
   and its first user for it). A step's check that reads the CMS must use a read-only path that stores nothing.
   ============================================================ */
(function(){
"use strict";
if(typeof window === "undefined" || typeof document === "undefined") return;
const SPECS = new Map();   // block id → {ids, title, button, lead, steps, R}
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const isTrainee = () => typeof state === "object" && !!state && !!state.traineeId && !state.isAdmin && !state.adminPreview;

function register(ids, spec){
  ids = [].concat(ids || []).filter(Boolean);
  const s = Array.isArray(spec) ? {steps: spec} : Object.assign({}, spec || {});
  if(!ids.length || !Array.isArray(s.steps) || !s.steps.length) throw new Error("cmStepChecks.register(ids, steps): an id and at least one step");
  s.steps.forEach(st => { if(!st || !st.id || typeof st.check !== "function") throw new Error("cmStepChecks: every step needs an id and a check(ctx)"); });
  const P = {ids, title: s.title || "✔ Check your work, step by step", button: s.button || "✔ Step checks",
    lead: s.lead || "Each step has its own check. These checks are for you: they aren't saved, scored or sent anywhere, and they don't submit your work.",
    steps: s.steps, R: {}};
  ids.forEach(id => SPECS.set(id, P));
  if(typeof band === "function") Promise.resolve().then(() => { try{ band(); }catch(e){} });   // a page already open gets its button
  return P;
}
const pop = () => document.querySelector(".cm-sc-pop");
function paint(P, k){
  const p = pop(); if(!p || p.dataset.scFor !== P.ids[0]) return;
  const el = p.querySelector(`[data-sc-res="${k}"]`); if(!el) return;
  const r = P.R[k];
  if(!r){ el.className = "cm-sc-res"; el.innerHTML = ""; return; }
  const miss = r.feedback || r.miss || [], notes = r.notes || [];
  el.className = "cm-sc-res " + (r.wait ? "wait" : r.ok ? "ok" : "no");
  el.innerHTML = r.wait ? `<b>${E(r.wait)}</b>`
    : `<b>${r.ok ? "✓ This step is right." : "✗ Not yet. What's missing:"}</b>`
      + (!r.ok && miss.length ? `<ul>${miss.map(m => `<li>${E(m)}</li>`).join("")}</ul>` : "")
      + (notes.length ? `<ul class="cm-sc-notes">${notes.map(m => `<li>${E(m)}</li>`).join("")}</ul>` : "");
}
async function check(id, stepId, where){
  const P = SPECS.get(id); if(!P) return null;
  const st = P.steps.find(x => x.id === stepId); if(!st) return null;
  const root = pop() && pop().querySelector(`[data-sc-step="${stepId}"]`);
  const q = sel => root ? root.querySelector(sel) : null;
  const ctx = {where, blockId: id, root, isTrainee: isTrainee(), val: sel => { const el = q(sel); return el ? el.value : ""; }, on: sel => { const el = q(sel); return !!(el && el.checked); }};
  let r;
  try{
    r = st.check(ctx);
    if(r && typeof r.then === "function"){ P.R[stepId] = {wait: st.wait || "Checking…"}; paint(P, stepId); r = await r; }
  }catch(e){ r = {ok: false, feedback: ["This step couldn't be checked right now. Try again."]}; }
  P.R[stepId] = r || {ok: false, feedback: []}; paint(P, stepId);
  return P.R[stepId];
}
function stepHtml(st, i){
  const btns = (st.buttons && st.buttons.length ? st.buttons : [{label: "✔ Check this step"}])
    .map(b => `<button type="button" class="cm-sc-go" data-sc-go="${E(st.id)}"${b.where ? ` data-sc-where="${E(b.where)}"` : ""}>${E(b.label)}</button>`).join("");
  let body = ""; try{ body = typeof st.html === "function" ? st.html() : ""; }catch(e){}
  return `<section class="cm-sc-step" data-sc-step="${E(st.id)}"><h5><span>${i + 1}</span>${E(st.label)}</h5>`
    + (st.how && st.how.length ? `<ul class="cm-sc-how">${st.how.map(h => `<li>${E(h)}</li>`).join("")}</ul>` : "")
    + `${body}<div class="cm-sc-btns">${btns}</div><div class="cm-sc-res" data-sc-res="${E(st.id)}" aria-live="polite"></div></section>`;
}
function open(id){
  const P = SPECS.get(id); if(!P) return;
  close();
  const el = document.createElement("div");
  el.className = "cm-sc-pop"; el.dataset.scFor = P.ids[0]; el.setAttribute("role", "dialog"); el.setAttribute("aria-label", P.title);
  el.innerHTML = `<button type="button" class="cm-sc-x" aria-label="Close">✕</button><h4>${E(P.title)}</h4><p class="cm-sc-lead">${E(P.lead)}</p>` + P.steps.map(stepHtml).join("");
  el.addEventListener("click", ev => {
    if(ev.target.closest(".cm-sc-x")) return close();
    const b = ev.target.closest("[data-sc-go]"); if(b) check(id, b.dataset.scGo, b.dataset.scWhere);
  });
  document.body.appendChild(el);
  P.steps.forEach(st => paint(P, st.id));
}
function close(){ document.querySelectorAll(".cm-sc-pop").forEach(x => x.remove()); }
document.addEventListener("keydown", e => { if(e.key === "Escape" && pop()) close(); });
window.cmStepChecks = {register, open, close, check, taskStates, has: id => SPECS.has(id), ids: () => [...SPECS.keys()],
  results: id => { const P = SPECS.get(id); return P ? Object.assign({}, P.R) : {}; }};
// 📤 Submit for grading's confirm asks each activity's Your Task steps: a task its checks prove reads finished or not
// (js/cm-submit-whole.js loads after this file, so the hook is offered once the page has loaded too)
function taskOf(st, id){ const t = st.task; return typeof t === "number" ? t : t && typeof t === "object" && typeof t[id] === "number" ? t[id] : null; }
function taskStates(id, steps){
  const P = SPECS.get(id); if(!P) return [];
  const n = Array.isArray(steps) ? steps.length : 0, out = Array.from({length: n}, () => undefined), by = {};
  P.steps.forEach(st => { const i = taskOf(st, id); if(i != null && i >= 0 && i < n) (by[i] = by[i] || []).push(st.id); });
  Object.entries(by).forEach(([i, ids]) => { const rs = ids.map(k => P.R[k]).map(r => r && !r.wait ? r : null);
    if(rs.some(r => r && !r.ok)) out[i] = false; else if(rs.every(r => r && r.ok)) out[i] = true; });
  return out;
}
let offered = false;
function offer(){ if(offered || !window.cmSubmitWhole || typeof window.cmSubmitWhole.provide !== "function") return; offered = true; window.cmSubmitWhole.provide(taskStates); }
offer(); if(!offered){ window.addEventListener("load", offer); document.addEventListener("DOMContentLoaded", offer); }

// the queue a file loaded before this one left
const Q = Array.isArray(window.CM_STEP_CHECKS) ? window.CM_STEP_CHECKS : [];
Q.forEach(a => { try{ register(a[0], a[1]); }catch(e){ console.warn(e); } });
window.CM_STEP_CHECKS = {push: (...a) => { a.forEach(x => register(x[0], x[1])); return 0; }};

/* the button on the band, beside 💡 Tips (the audience's slides window has no 💡 Tips, so no button) */
function here(){
  if(typeof state !== "object" || !state || typeof DAYS === "undefined" || typeof buildDaySlides !== "function") return null;
  if(state.view === "practice" && state.taskLab){   // the 🧪 Practice Lab's page of an activity (js/cm-task-lab.js)
    const d = DAYS.find(x => x && x.id === state.taskLab.dayId), l = d && d.lessons && d.lessons[state.taskLab.li];
    return l && l.cf && l.cf.block ? l.cf.block.id : null; }
  if(state.view !== "day") return null;
  const d = DAYS.find(x => x && x.id === state.dayId); if(!d || !d.cf) return null;
  const sl = buildDaySlides(d)[state.lessonSlide]; if(!sl || sl.lessonIndex == null) return null;
  const l = d.lessons[sl.lessonIndex]; return l && l.cf && l.cf.block ? l.cf.block.id : null;
}
function band(){
  const ref = document.querySelector("#lessonSlideWrap .cfx-ref-open"), had = document.querySelector("#lessonSlideWrap .cm-sc-open");
  const id = ref && SPECS.size ? here() : null;
  if(!id || !SPECS.has(id)){ if(had) had.remove(); return; }
  if(had && had.dataset.scFor === id && had.textContent === SPECS.get(id).button) return;   // (a spec registered again redraws its button)
  if(had) had.remove();
  const P = SPECS.get(id), btn = document.createElement("button");
  btn.type = "button"; btn.className = "cm-sc-open"; btn.dataset.scFor = id;
  btn.textContent = P.button; btn.title = `${P.steps.length} steps, each with its own check (never scored)`;
  btn.addEventListener("click", ev => { ev.stopPropagation(); open(id); });
  ref.insertAdjacentElement("beforebegin", btn);
}
let queued = false;
new MutationObserver(() => { if(queued) return; queued = true; Promise.resolve().then(() => { queued = false; try{ band(); }catch(e){} }); })
  .observe(document.documentElement, {childList: true, subtree: true});

const css = document.createElement("style");
css.id = "cm-step-checks";
css.textContent = `
.cm-sc-open{margin-right:8px;padding:6px 12px;border-radius:10px;border:2px solid #DB8437;background:#1E2340;color:#fff;font-weight:800;font-size:16px;line-height:1.1;font-family:inherit;cursor:pointer;white-space:nowrap;}
.cm-sc-open:hover{background:#DB8437;}
.cm-sc-pop{position:fixed;z-index:10050;top:50%;left:50%;transform:translate(-50%,-50%);width:min(860px,94vw);max-height:90vh;overflow:auto;background:#fff;color:#1E2340;border:3px solid #DB8437;border-radius:16px;box-shadow:0 18px 50px rgba(0,0,0,.35);padding:18px 22px;font-size:16px;font-weight:700;line-height:1.35;}
.cm-sc-pop h4{margin:0 36px 6px 0;font-size:21px;font-weight:800;color:#1E2340;}
.cm-sc-pop .cm-sc-lead{margin:0 0 10px;font-size:16px;font-weight:700;color:#1E2340;}
.cm-sc-x{position:absolute;top:10px;right:12px;border:0;background:#1E2340;color:#fff;border-radius:8px;width:34px;height:34px;font-weight:800;font-size:18px;line-height:1;font-family:inherit;cursor:pointer;}
.cm-sc-step{border-top:2px solid #f1d3b6;padding:10px 0 8px;}
.cm-sc-step h5{display:flex;align-items:center;gap:10px;margin:0 0 6px;font-size:18px;font-weight:800;color:#1E2340;}
.cm-sc-step h5 span{display:inline-grid;place-items:center;min-width:30px;height:30px;border-radius:50%;background:#DB8437;color:#fff;font-size:16px;}
.cm-sc-how{margin:0 0 8px 18px;padding:0;}
.cm-sc-how li{margin:2px 0;font-size:16px;font-weight:700;}
.cm-sc-pop label{font-size:16px;font-weight:700;}
.cm-sc-pop textarea{display:block;width:100%;box-sizing:border-box;margin-top:4px;font-weight:700;font-size:16px;line-height:1.35;font-family:inherit;border:2px solid #c9cde0;border-radius:8px;padding:6px 8px;}
.cm-sc-pop select,.cm-sc-pop input[type=text]{font-weight:700;font-size:16px;font-family:inherit;padding:4px 6px;border:2px solid #c9cde0;border-radius:8px;max-width:330px;}
.cm-sc-btns{display:flex;gap:8px;margin-top:8px;}
.cm-sc-go{padding:6px 14px;border-radius:10px;border:0;background:#DB8437;color:#fff;font-weight:800;font-size:16px;font-family:inherit;cursor:pointer;}
.cm-sc-go:hover{background:#1E2340;}
.cm-sc-res{margin-top:8px;font-size:16px;font-weight:700;}
.cm-sc-res:empty{display:none;}
.cm-sc-res.ok{background:#e9f7ee;border-left:5px solid #2e8b57;padding:6px 10px;border-radius:6px;}
.cm-sc-res.no{background:#fdf1e6;border-left:5px solid #DB8437;padding:6px 10px;border-radius:6px;}
.cm-sc-res.wait{background:#eef0f8;border-left:5px solid #1E2340;padding:6px 10px;border-radius:6px;}
.cm-sc-res ul{margin:4px 0 0 18px;padding:0;}
.cm-sc-res li{font-size:16px;font-weight:700;}
`;
document.head.appendChild(css);
})();
