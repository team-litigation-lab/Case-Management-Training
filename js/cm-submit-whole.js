/* 📤 SUBMIT GRADES THE WHOLE ACTIVITY, AND AN EARLY SUBMIT NEVER CAPS IT
   A trainee (Day 3) pressed CaseWorX's 📤 Submit for grading after one task, meaning that task only. It graded the whole
   activity, and her grade stayed there: pressing 📤 again only showed the stored grade (the grader drew it instead of
   grading again), the grader never saw the 📊 Net Sheet she went on to finish, and the last attempt was the one that
   counted. The owner: "Stop the early cap". So:
   · 📤 Submit for grading asks first (ask(id), from js/cm-cms-submit.js), saying plainly that it grades the WHOLE activity:
     the Your Task's steps, each with a box to tick once it is done (remembered on the trainee's record, "cf-task-ticks"),
     and what the platform can tell by itself (the activity's Net Sheet stage tied out, its source documents filed in the
     CMS, its live call taken). Tasks not finished are listed: "Submit anyway? You can submit again after finishing, your
     best grade counts."
   · it is then a new hand-in, graded now even with a grade already on it (js/cm-ai-grader.js handIn), and a hand-in with
     tasks open is partial: it uses none of the graded attempts and is never final;
   · the best grade counts (js/cm-ai-grader.js, js/cm-scorecard.js), so a later hand-in never lowers it;
   · the grader is shown the activity's 📊 Net Sheet stage (window.CM_AIG_EVIDENCE), so finishing the sheet reaches the grade.
   A trainer (or 👁 Trainee view) is not asked: nothing of theirs is graded.
   Another file can tell the steps' state itself: cmSubmitWhole.provide(fn), fn(blockId, steps) → [true | false | undefined, …]
   per step (undefined: unknown, the trainee's tick decides).
   window.cmSubmitWhole: {tasks, open, ask, provide, netSheet, KEY}. */
(function(){
"use strict";
if(typeof window === "undefined" || typeof document === "undefined") return;
const KEY = "cf-task-ticks";
if(typeof registerPersonalKeys === "function") registerPersonalKeys([KEY]);
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const plain = t => String(t || "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
const short = (t, n) => t.length > n ? t.slice(0, n - 1).replace(/\s+\S*$/, "") + "…" : t;
const isTrainer = () => typeof state === "object" && !!(state.isAdmin || state.adminPreview);

/* ---------- the trainee's ticks, kept on their record ---------- */
const fresh = () => ({v: 1, blocks: {}});
let T = fresh(), NS = null;
async function load(){
  try{ const v = typeof storeGet === "function" ? await storeGet(KEY) : null; T = v && typeof v === "object" && v.blocks ? Object.assign(fresh(), v) : fresh(); }catch(e){ T = fresh(); }
  try{ NS = typeof storeGet === "function" ? await storeGet("net-sheet") : null; }catch(e){ NS = null; }
}
const save = () => { try{ return typeof storeSet === "function" ? storeSet(KEY, T) : null; }catch(e){ return null; } };
load();
if(typeof loadAll === "function"){
  const __loadAll = loadAll;
  loadAll = async function(){ const r = await __loadAll.apply(this, arguments); await load(); return r; };
}
if(typeof window.logout === "function"){
  const __logout = window.logout;
  window.logout = async function(){ const r = await __logout.apply(this, arguments); T = fresh(); NS = null; return r; };
}
// the Net Sheet pane (net-sheet.html) saves through the course page's storeSet: keep the copy read here current
if(typeof window.storeSet === "function"){
  const __set = window.storeSet;
  window.storeSet = function(key, val){
    const p = __set.apply(this, arguments);
    if(key === "net-sheet") Promise.resolve(p).then(() => storeGet("net-sheet")).then(v => { NS = v; }).catch(() => {});
    return p;
  };
}

/* ---------- 📊 the activity's Net Sheet stage ---------- */
const STAGE_NAME = {recovery: "Track A · Settlement (the gross and the fee)", bi: "Stream 1 · the BI settlement Net Sheet", um: "Stream 2 · the UM settlement Net Sheet",
  liens: "Track A · Lien negotiations", final: "Track A · the final Net Sheet (Disbursement)", litigation: "Track B · the litigated Net Sheet"};
function netSheet(id){
  const st = window.cmCaseFlow && typeof cmCaseFlow.netStage === "function" ? cmCaseFlow.netStage(id) : "";
  if(!st) return null;
  let k = null;
  Object.values((NS && NS.files) || {}).forEach(f => { const x = f && f.checks && f.checks[st]; if(x && x.total && (!k || x.passed / x.total > k.passed / k.total)) k = x; });
  if(k && window.cmCreditKept && typeof cmCreditKept.nsBest === "function") k = cmCreditKept.nsBest(k) || k;
  return {stage: st, name: STAGE_NAME[st] || st, k};
}
(window.CM_AIG_EVIDENCE = window.CM_AIG_EVIDENCE || []).push(id => {
  const n = netSheet(id); if(!n || !n.k) return [];
  const miss = (n.k.items || []).filter(x => x && !x.ok).map(x => `${x.cell} (has ${x.got})`);
  return [[`Net Sheet, ${n.name}`, `Check my sheet: ${n.k.passed} of ${n.k.total} lines tie out to the file${n.k.passed === n.k.total ? "" : `; not tying out: ${miss.join(", ") || "see the sheet"}`}`]];
});

/* ---------- the activity's tasks ---------- */
const providers = [];
const stepsOf = id => ((window.CM_CF_SLIDES || {})[id] || {}).steps || [];
function tasks(id){
  const steps = stepsOf(id).map(plain), mine = ((T.blocks[id] || {}).steps) || {};
  const said = steps.map(() => undefined);
  providers.forEach(fn => { try{ (fn(id, steps) || []).forEach((v, i) => { if(typeof v === "boolean" && i < said.length) said[i] = v; }); }catch(e){} });
  const out = steps.map((t, i) => ({kind: "step", i, label: `Task ${i + 1}: ${t}`, done: typeof said[i] === "boolean" ? said[i] : mine[i] === true, auto: typeof said[i] === "boolean"}));
  // what the platform can tell by itself
  const n = netSheet(id);
  if(n) out.push({kind: "auto", label: `📊 Net Sheet (${n.name}): every line tied out with Check my sheet${n.k ? ` (${n.k.passed} of ${n.k.total} now)` : " (not checked yet)"}`, done: !!(n.k && n.k.total && n.k.passed === n.k.total), auto: true});
  const docs = typeof window.cmFiledDocs === "function" ? window.cmFiledDocs(id) : (window.CM_CF_DOC_PACKETS || {})[id] || [], filing = (typeof state === "object" && state.docFiling) || {};
  if(docs.length){ const f = docs.filter(d => filing[d] && filing[d].filed).length;
    out.push({kind: "auto", label: `🗂 The activity's source documents filed in the CMS (${f} of ${docs.length})`, done: f === docs.length, auto: true}); }
  const R = (window.cmCaseFlow && typeof cmCaseFlow.record === "function" && cmCaseFlow.record()) || {};
  if((((window.CM_CF_SIM || {}).calls) || {})[id]) out.push({kind: "auto", label: "📞 The live call taken", done: !!((R.calls || {})[id]), auto: true});
  return out;
}
const open = id => tasks(id).filter(t => !t.done).map(t => short(t.label, 160));

/* ---------- the confirm ---------- */
const titleOf = id => { let t = id; ((window.CM_CASE_FLOW || {}).days || []).forEach(d => (d.modules || []).forEach(m => (m.blocks || []).forEach(b => { if(b.id === id) t = b.title; }))); return t; };
let shown = null;
function ask(id){
  if(shown) shown.close(false);
  return new Promise(resolve => {
    const ts = tasks(id), title = titleOf(id);
    const wrap = document.createElement("div"); wrap.id = "cm-sw"; wrap.className = "cm-sw-back";
    wrap.innerHTML = `<div class="cm-sw" role="dialog" aria-modal="true" aria-labelledby="cm-sw-h">
      <h2 id="cm-sw-h">📤 Submit “${E(title)}” for grading</h2>
      <p class="cm-sw-lead">This grades the <b>whole activity</b>: every task below, not only the one you just did.${ts.some(t => !t.auto) ? " Tick each task you've finished." : ""}</p>
      <ul class="cm-sw-tasks">${ts.map((t, k) => `<li class="${t.done ? "ok" : ""}">${t.auto
        ? `<span class="cm-sw-mark" aria-hidden="true">${t.done ? "✓" : "○"}</span><span>${E(t.label)}</span>`
        : `<label><input type="checkbox" data-k="${k}"${t.done ? " checked" : ""}><span>${E(t.label)}</span></label>`}</li>`).join("")}</ul>
      <div class="cm-sw-open" aria-live="polite"></div>
      <div class="cm-sw-row"><button type="button" class="btn cm-sw-go"></button><button type="button" class="btn btn-ghost cm-sw-no">Keep working</button></div>
    </div>`;
    document.body.appendChild(wrap);
    const box = wrap.querySelector(".cm-sw-open"), go = wrap.querySelector(".cm-sw-go");
    const ticks = () => { wrap.querySelectorAll("input[data-k]").forEach(el => { ts[+el.dataset.k].done = el.checked; el.closest("li").classList.toggle("ok", el.checked); }); };
    const left = () => ts.filter(t => !t.done);
    const draw = () => {
      ticks(); const l = left();
      box.innerHTML = l.length ? `<b>Not finished yet (${l.length} of ${ts.length}):</b><ul>${l.map(t => `<li>${E(short(t.label, 160))}</li>`).join("")}</ul>
          <p><b>Submit anyway?</b> You can submit again after finishing, your best grade counts. A hand-in with tasks unfinished is never final and uses none of your graded attempts.</p>`
        : `<p>${ts.length ? "Every task is finished. " : ""}Your best grade on this activity counts.</p>`;
      box.classList.toggle("cm-sw-has", !!l.length);
      go.textContent = l.length ? "Submit anyway" : "📤 Submit for grading";
    };
    wrap.addEventListener("change", draw);
    const keep = () => { const mine = {}; ts.forEach(t => { if(t.kind === "step" && !t.auto) mine[t.i] = !!t.done; });
      T.blocks[id] = {steps: mine, at: new Date().toISOString()}; save(); };
    const close = ok => { if(shown !== ctl) return; shown = null; ticks(); keep(); wrap.remove(); document.removeEventListener("keydown", esc, true);
      resolve(ok ? {ok: true, open: left().map(t => short(t.label, 160))} : {ok: false}); };
    const esc = e => { if(e.key === "Escape"){ e.preventDefault(); close(false); } };
    const ctl = {close}; shown = ctl;
    go.addEventListener("click", () => close(true));
    wrap.querySelector(".cm-sw-no").addEventListener("click", () => close(false));
    wrap.addEventListener("click", e => { if(e.target === wrap) close(false); });
    document.addEventListener("keydown", esc, true);
    draw(); go.focus();
  });
}

window.cmSubmitWhole = {KEY, tasks, open, ask, netSheet, provide: fn => { if(typeof fn === "function") providers.push(fn); }, reload: load};

const st = document.createElement("style"); st.id = "cm-submit-whole"; st.textContent = `
.cm-sw-back{position:fixed;inset:0;z-index:2147483000;background:rgba(20,26,46,.55);display:flex;align-items:center;justify-content:center;padding:16px;}
.cm-sw{background:#fff;border-radius:16px;border-top:8px solid #DB8437;max-width:760px;width:100%;max-height:92vh;overflow:auto;padding:18px 22px;box-shadow:0 18px 50px rgba(0,0,0,.35);text-align:left;}
.cm-sw h2{margin:0 0 8px;font:800 22px/1.3 var(--font-ui,system-ui);color:#1E2340;}
.cm-sw p,.cm-sw li{font:700 16px/1.45 var(--font-ui,system-ui);color:#141A2E;}
.cm-sw-lead{margin:0 0 10px;}
.cm-sw-tasks{list-style:none;margin:0 0 10px;padding:0;display:flex;flex-direction:column;gap:6px;}
.cm-sw-tasks li{padding:8px 10px;border:2px solid #E3E6EF;border-radius:10px;background:#F7F8FB;}
.cm-sw-tasks li.ok{border-color:#B9DCC6;background:#F1FAF4;}
.cm-sw-tasks label{display:flex;gap:10px;align-items:flex-start;cursor:pointer;}
.cm-sw-tasks input{width:20px;height:20px;margin-top:2px;flex:0 0 auto;accent-color:#DB8437;}
.cm-sw-tasks li > span{display:inline-block;} .cm-sw-mark{width:22px;font-weight:800;color:#2E7D4F;}
.cm-sw-open{margin:0 0 12px;} .cm-sw-open.cm-sw-has{padding:10px 12px;background:#FBF3E7;border:2px dashed #DB8437;border-radius:12px;}
.cm-sw-open ul{margin:6px 0;padding-left:20px;} .cm-sw-open p{margin:6px 0 0;}
.cm-sw-row{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap;}
.cm-sw .cm-sw-go{background:#DB8437 !important;color:#fff !important;border:0 !important;font:800 17px/1.2 var(--font-ui,system-ui) !important;padding:10px 20px !important;border-radius:12px !important;}
.cm-sw .cm-sw-go:hover,.cm-sw .cm-sw-go:focus-visible{background:#1E2340 !important;outline:none;}
.cm-sw .cm-sw-no{font:800 17px/1.2 var(--font-ui,system-ui) !important;}
`;
document.head.appendChild(st);
})();
