/* ============================================================
   ↺ RESET ATTEMPTS: a trainer gives one trainee their graded attempts back on one activity

   The owner: "add a trainer reset for Mau's attempts". A trainee who pressed 📤 Submit for grading too early, used the
   3 graded attempts, or chose 🔑 I'm done, is blocked from grading that activity again (js/cm-ai-grader.js). This lets
   the trainer reopen it:
     • Trainer: 🏅 Scorecard → the trainee's card → 🧪 Practice Lab grading → the activity's card (where the trainer
       already reads that activity's grade and its attempt): the attempts used, "↺ Reset attempts", and the activity's
       reset log (when, by whom, why). Never on 🏅 My Performance, and not in Trainee view (state.adminPreview).
       It asks first, with a reason (kept in the log), and says when the trainee has already seen the answer key
       ("Mau has seen the answer key for this activity."): that is the trainer's call.
     • Saved on the trainee's record, trainee:<id>.aigReset[<blockId>] = {at, by, reason, keyed, tries, best, log}: a
       field only a trainer writes (worker.js PROTECTED_TRAINEE_FIELDS: a trainee's own write can't add, change or drop
       it), stamped by the Worker (worker-attempt-reset.js: its clock and the trainer signed in), its log never shortened.
     • Trainee: their page reads the record with its normal refresh (index.html applyAdminUnlocks: at sign-in and about
       once a minute) and gives the attempts back (CMAIGrader.applyReset): attempts used 0, 🔑 I'm done cleared, the
       best grade kept as the floor, the reset shown in the activity's attempt history on its grader slide.
   ============================================================ */
(function(){
"use strict";
if(typeof document === "undefined" || typeof state === "undefined") return;
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const J = s => E(String(s == null ? "" : s).replace(/\\/g, "\\\\").replace(/'/g, "\\'"));
const U = s => String(s).replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");
const say = m => { if(typeof toast === "function") toast(m); };
const when = s => { const d = new Date(s); return isNaN(d) ? "" : d.toLocaleString([], {month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit"}); };
const MAX = () => (window.CMAIGrader && CMAIGrader.MAX_TRIES) || 3;
const obj = v => v && typeof v === "object" && !Array.isArray(v) ? v : null;
const logOf = r => !obj(r) ? [] : Array.isArray(r.log) ? r.log.filter(obj) : r.at ? [r] : [];
const audience = () => !!document.body && document.body.classList.contains("audience-mode");
const trainerOn = me => !me && !!state.isAdmin && !state.adminPreview && !audience();
// the activity's title (a lesson block, or a registered extra: js/cm-ai-grader.js CM_AIG_EXTRA)
function titleOf(id){
  const X = (window.CM_AIG_EXTRA || {})[id]; if(X && X.b && X.b.title) return String(X.b.title);
  let t = "";
  ((window.CM_CASE_FLOW || {}).days || []).forEach(d => (d.modules || []).forEach(m => (m.blocks || []).forEach(b => { if(b.id === id) t = b.title; })));
  return String(t || id).replace(/\*\*/g, "");
}
// the trainee saw the answer key: they chose 🔑 I'm done, or their last graded attempt opened it
const keyed = g => !!(g && (g.done || (g.tries || 0) >= MAX()));

/* ---------- the trainee: the record's resets, applied once each ---------- */
async function take(rec){
  if(!state.traineeId || state.isAdmin || !window.CMAIGrader || typeof CMAIGrader.applyReset !== "function") return [];
  const R = obj(rec && rec.aigReset); if(!R) return [];
  const done = [];
  for(const [id, rs] of Object.entries(R)){ try{ if(await CMAIGrader.applyReset(id, rs)) done.push(titleOf(id)); }catch(e){} }
  if(done.length) say(`↺ Your trainer reset your attempts on ${done.join(", ")}: you can work on it and submit it again. Your best grade is kept.`);
  return done;
}
if(typeof applyAdminUnlocks === "function"){
  const __apply = applyAdminUnlocks;
  const wrapped = async function(rec){ const r = await __apply.apply(this, arguments); try{ await take(rec); }catch(e){} return r; };
  window.applyAdminUnlocks = wrapped;
  try{ applyAdminUnlocks = wrapped; }catch(e){}
}

/* ---------- the trainer: the control on the activity's card ---------- */
const ROWS = {};   // trainee id → the Scorecard row last drawn (its record and grades)
const gradesOf = r => ((((r && r.c && r.c.data) || {})["cf-ai-grades"]) || {}).blocks || {};
function strip(r, id){
  const g = gradesOf(r)[id]; if(!g || typeof g.score !== "number") return "";
  const rs = ((r.c.rec || {}).aigReset || {})[id], log = logOf(rs);
  const pending = !!(rs && rs.at && !(Array.isArray(g.resets) && g.resets.some(x => x && x.at === rs.at)));
  const used = `${g.tries || 0} of ${MAX()} graded attempts used${g.done ? " · 🔑 I'm done chosen" : ""}${keyed(g) ? " · has seen the answer key" : ""}`;
  return `<div class="ar-row" data-ar="${E(id)}"><span class="ar-used">${E(used)}</span>
      ${pending ? `<span class="ar-wait">⏳ Reset sent: their page picks it up within about a minute</span>`
        : `<button type="button" class="btn btn-ghost btn-sm ar-btn" onclick="cmAttemptReset.ask('${J(r.id)}','${J(id)}')" title="Give ${E(r.name || "the trainee")} all ${MAX()} graded attempts back on this activity (their best grade is kept)">↺ Reset attempts</button>`}
      ${log.length ? `<ul class="ar-log">${log.map(x => `<li>↺ Reset ${E(when(x.at))} by ${E(x.by || "a trainer")}${x.reason ? `: “${E(x.reason)}”` : ""}${x.keyed ? " (had seen the answer key)" : ""}${typeof x.best === "number" ? ` · best grade kept: ${E(x.best)}%` : ""}</li>`).join("")}</ul>` : ""}</div>`;
}
function addControls(html, r){
  ROWS[r.id] = r;
  return String(html).replace(/(<div class="gc-card"[^>]*\bdata-block="([^"]+)"[^>]*><div class="gc-h">[\s\S]*?<\/div>)/g, (m, head, id) => head + strip(r, U(id)));
}
function wrapCards(){
  const GC = window.cmGradeCards; if(!GC || typeof GC.html !== "function" || GC.html.__ar) return;
  const __html = GC.html;
  GC.html = function(r, me){ const out = __html.apply(this, arguments); try{ return trainerOn(me) && r && r.id && r.c ? addControls(out, r) : out; }catch(e){ return out; } };
  GC.html.__ar = true;
}
wrapCards();
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", wrapCards); else setTimeout(wrapCards, 0);

function close(){ const d = document.getElementById("ar-dlg"); if(d) d.remove(); }
function ask(traineeId, id){
  if(!trainerOn(false)) return;
  const r = ROWS[traineeId], g = r && gradesOf(r)[id]; if(!g) return;
  close();
  const name = r.name || "The trainee", first = (r.c.rec || {}).firstName || String(name).split(/\s+/)[0], k = keyed(g);
  const d = document.createElement("div"); d.id = "ar-dlg"; d.className = "ar-ov";
  d.innerHTML = `<div class="ar-box" role="dialog" aria-modal="true" aria-labelledby="ar-h">
      <h3 id="ar-h">↺ Reset attempts: ${E(titleOf(id))}</h3>
      <p>${E(name)} has used ${E(g.tries || 0)} of ${MAX()} graded attempts${g.done ? " and chose 🔑 I'm done" : ""}. A reset gives all ${MAX()} back${g.done ? " and clears I'm done" : ""}, so they can work on the activity and submit it again.
        Their best grade so far, <b>${E(g.score)}%</b>, is kept: a lower grade never replaces it.</p>
      ${k ? `<p class="ar-key" data-ar-keyed="1">🔑 <b>${E(first)} has seen the answer key for this activity.</b> That's your call: a new attempt may draw on it.</p>` : ""}
      <label class="ar-lab">Reason (kept in the log, and shown to the trainee)<input id="ar-reason" type="text" maxlength="300" placeholder="e.g. Pressed Submit early"></label>
      <p class="ar-err" role="alert"></p>
      <div class="ar-btns"><button type="button" class="btn btn-ghost ar-cancel">Cancel</button><button type="button" class="btn btn-primary ar-go">↺ Reset attempts</button></div>
    </div>`;
  document.body.appendChild(d);
  d.querySelector(".ar-cancel").onclick = close;
  d.addEventListener("click", e => { if(e.target === d) close(); });
  d.addEventListener("keydown", e => { if(e.key === "Escape") close(); if(e.key === "Enter" && e.target.id === "ar-reason") d.querySelector(".ar-go").click(); });
  d.querySelector(".ar-go").onclick = () => {
    const reason = String(document.getElementById("ar-reason").value || "").trim();
    if(!reason){ d.querySelector(".ar-err").textContent = "Say why, for the log: for example \"Pressed Submit early\"."; document.getElementById("ar-reason").focus(); return; }
    run(traineeId, id, reason, k);
  };
  setTimeout(() => { const i = document.getElementById("ar-reason"); if(i) i.focus(); }, 0);
}
const readRec = async id => { try{ return typeof sharedGetStrict === "function" ? await sharedGetStrict("trainee:" + id) : await sharedGet("trainee:" + id); }catch(e){ return null; } };
async function run(traineeId, id, reason, k){
  const go = document.querySelector("#ar-dlg .ar-go"), err = document.querySelector("#ar-dlg .ar-err");
  const fail = m => { if(go) go.disabled = false; if(err) err.textContent = m; else say(m); };
  if(go) go.disabled = true;
  const r = ROWS[traineeId], g = (r && gradesOf(r)[id]) || {};
  let rec = await readRec(traineeId);
  if(!rec) return fail("Couldn't load the trainee's record: check your connection and try again.");
  const was = logOf((rec.aigReset || {})[id]);
  // (the Worker stamps the new entry: its clock and the trainer signed in, worker-attempt-reset.js)
  const entry = {at: new Date().toISOString(), by: state.traineeName || "Trainer", reason: reason.slice(0, 300), keyed: k, tries: g.tries || 0, best: typeof g.score === "number" ? g.score : null};
  rec.aigReset = Object.assign({}, rec.aigReset, {[id]: Object.assign({}, entry, {log: was.concat([entry])})});
  if(!(typeof sharedSet === "function" && await sharedSet("trainee:" + traineeId, rec))) return fail("Not reset: the record couldn't be saved. Check your connection and try again.");
  // read back what the Worker kept: reported only when the reset is on the record
  const back = await readRec(traineeId), now = back && (back.aigReset || {})[id];
  if(!now || logOf(now).length !== was.length + 1) return fail("The reset didn't reach the trainee's record: refresh and try again.");
  if(r && r.c) r.c.rec = Object.assign({}, r.c.rec, {aigReset: back.aigReset});
  if(Array.isArray(state.adminData)){ const i = state.adminData.findIndex(x => x && x.id === traineeId); if(i !== -1) state.adminData[i] = Object.assign({}, state.adminData[i], {aigReset: back.aigReset}); }
  close();
  say(`↺ Attempts reset on ${titleOf(id)} for ${(r && r.name) || "the trainee"}: all ${MAX()} back, their best grade kept. Their page picks it up within about a minute.`);
  if(typeof render === "function") render();
}
window.cmAttemptReset = {ask, run, take, close};

const st = document.createElement("style"); st.id = "cm-attempt-reset"; st.textContent = `
.ar-row{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;margin:6px 0 2px;padding:6px 10px;border-radius:8px;background:#F7F8FC;font:700 16px/1.4 'Inter',Arial,sans-serif;color:#1E2340;}
.ar-used{color:#4A5068;} .ar-row .ar-btn{margin-left:auto;font-size:16px !important;font-weight:800;} .ar-wait{margin-left:auto;font-weight:800;color:#A4470F;}
.ar-log{flex-basis:100%;list-style:none;margin:2px 0 0;padding:0;font-size:16px;color:#1E2340;} .ar-log li{padding:2px 0;}
.ar-ov{position:fixed;inset:0;z-index:10050;display:grid;place-items:center;background:rgba(20,26,46,.55);}
.ar-box{width:min(560px,calc(100vw - 32px));max-height:calc(100vh - 32px);overflow:auto;background:#fff;border-radius:14px;border-top:8px solid #DB8437;padding:18px 20px;box-shadow:0 18px 50px rgba(0,0,0,.35);font:700 16px/1.45 'Inter',Arial,sans-serif;color:#1E2340;}
.ar-box h3{margin:0 0 10px;font:800 19px/1.3 'Poppins','Inter',Arial,sans-serif;color:#1E2340;}
.ar-box p{margin:0 0 10px;}
.ar-key{padding:8px 12px;border-radius:10px;background:#FBF3E7;border-left:6px solid #DB8437;color:#5A3510;}
.ar-lab{display:flex;flex-direction:column;gap:4px;font-weight:800;}
.ar-lab input{padding:9px 11px;border:2px solid #C9D3EA;border-radius:10px;font:700 16px 'Inter',Arial,sans-serif;color:#141A2E;}
.ar-lab input:focus{outline:3px solid #DB8437;outline-offset:1px;border-color:#DB8437;}
.ar-err{min-height:1em;color:#A50E0E;margin:6px 0 0 !important;}
.ar-btns{display:flex;justify-content:flex-end;gap:10px;margin-top:8px;} .ar-btns .btn{font-size:16px;font-weight:800;}
`;
document.head.appendChild(st);
})();
