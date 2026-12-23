/* 🔗 Paste your CMS Case ID: the trainee says which CaseWorX case is their John Doe file

   The owner: "for easier grading have the option in the skill building activity to paste their case ID; for now since
   [a trainee] finished it, prompt [them] to paste it". The hourly CMS read (worker-cms-file.js) sends each trainee's pasted
   Case ID to CaseWorX's /api/course-cases; when the case is one of their own, it is the one graded, whatever its client
   name (🗂 CMS Grading says "✓ found in CaseWorX" or "✗ not found among your cases").
     · Day 1's 🎯 Skill Building (its 🧪 Practice Lab page) carries the box under the task: label, input, Save, a status line.
       It is prefilled with the case open in the CMS (js/cm-cms-case.js, CMCase.id()) or the Case ID already logged, and
       the trainee can correct it. The format is checked loosely: letters, digits and dashes, 6–40 characters.
     · Saved on the trainee's progress, "cms-case-id": {id, at} (a personal key, registered here), so the Worker reads it.
       Saving asks the Worker to read their file at once (the "mine" read, once a minute at most), so the grade appears
       without waiting for the hour.
     · A trainee who has finished that Skill Building and has no Case ID saved is asked once each time they open the
       course: "Paste your CMS Case ID so your John Doe file can be graded", the same box, and Later (it asks again next
       time, until one is saved; Escape is Later, and Tab keeps to the dialog). Never a trainer, a trainer's 👁 Trainee view, or a trainee who hasn't finished it.
   window.cmCaseId: {get, save, valid, finished, prompt, blockId, state}. */
(function(){
"use strict";
if(typeof window === "undefined" || typeof document === "undefined") return;
const KEY = "cms-case-id";
if(typeof registerPersonalKeys === "function") registerPersonalKeys([KEY]);
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const S = {saved: null, loaded: false, prompted: false, lastRead: 0, msg: ""};
const trainee = () => typeof state === "object" && !!state.traineeId && !state.isAdmin && !state.adminPreview;
/* letters, digits and dashes, 6–40 characters (the Worker checks it the same way: worker-cms-file.js okCaseId) */
const valid = v => { const t = String(v || "").trim().toUpperCase(); return /^[A-Z0-9][A-Z0-9-]{4,38}[A-Z0-9]$/.test(t) ? t : ""; };

/* ---------- Day 1's 🎯 Skill Building ---------- */
function skill(){
  const d = (typeof DAYS !== "undefined" ? DAYS : []).find(x => x && x.cf && x.cf.n === 1); if(!d) return null;
  for(let li = 0; li < (d.lessons || []).length; li++){ const b = d.lessons[li] && d.lessons[li].cf && d.lessons[li].cf.block;
    if(!b || b.kind !== "activity") continue;
    try{ if(window.cmTaskLab && cmTaskLab.kind && cmTaskLab.kind(d, li).kind === "skill") return {d, li, b}; }catch(e){} }
  return null;
}
const blockId = () => (skill() || {b: {}}).b.id || "";
/* finished before this visit: graded by the AI Grader, or its work logged, before the course was opened this time (the
   ask is for the next time they open the course, never in the middle of the session they finish it in) */
const T0 = Date.now();
const before = t => { const v = Date.parse(t || ""); return v > 0 && v < T0; };
// (the grades as saved: the AI Grader's own copy, kept fresh as the trainee's progress is restored, and the stored record read
// on each tick; mem, the page's in-memory copy, is empty after a reload until something writes the key again)
function finished(){
  const s = skill(); if(!s) return false;
  const mem_ = k => (typeof mem !== "undefined" && mem && mem[k]) || null;
  let aig = null; try{ aig = window.CMAIGrader && CMAIGrader.all ? CMAIGrader.all() : null; }catch(e){ aig = null; }
  if([aig, S.ai, mem_("cf-ai-grades")].some(g => { const ai = ((g && g.blocks) || {})[s.b.id]; return ai && typeof ai.score === "number" && before(ai.at); })) return true;
  try{ const R = window.cmCaseFlow && cmCaseFlow.record && cmCaseFlow.record(); const w = R && R.work && R.work[s.b.id]; if(w && w.ref && before(w.at)) return true; }catch(e){}
  return false;
}
async function load(){
  const who = typeof state === "object" ? state.traineeId : "";
  if(S.who !== who){ Object.assign(S, {who, saved: null, ai: null, loaded: false, prompted: false, msg: ""}); }   // (another trainee signed in on this device)
  if(S.loaded) return S.saved;
  try{ const v = (typeof mem !== "undefined" && mem && mem[KEY]) || (typeof storeGet === "function" ? await storeGet(KEY) : null); S.saved = v && v.id ? v : null; }catch(e){ S.saved = null; }
  S.loaded = true; return S.saved;
}
const get = () => S.saved && S.saved.id ? S.saved.id : "";
const prefill = () => { if(get()) return get();
  try{ const id = window.CMCase && CMCase.id && CMCase.id(); if(valid(id)) return valid(id); }catch(e){}
  try{ const R = window.cmCaseFlow && cmCaseFlow.record && cmCaseFlow.record(); const w = Object.values((R && R.work) || {}).find(x => x && x.tool === "cms" && valid(x.ref)); if(w) return valid(w.ref); }catch(e){}
  return ""; };

/* ---------- saving, and the read at once ---------- */
async function save(raw, where){
  const id = valid(raw);
  if(!id){ S.msg = "That doesn't look like a CMS Case ID: letters, digits and dashes, 6 to 40 characters (e.g. LSH-2026-MVA-123456)."; paintAll(); return false; }
  S.saved = {id, at: new Date().toISOString()}; S.loaded = true; S.msg = `✓ Saved ${id}. Your John Doe file is being read from CaseWorX.`;
  try{ if(typeof storeSet === "function") await storeSet(KEY, S.saved); }catch(e){}
  try{ if(typeof cloudSaveNow === "function") await cloudSaveNow(); }catch(e){}
  paintAll(); closePrompt(where === "prompt");
  readNow();
  return true;
}
function readNow(){
  if(Date.now() - S.lastRead < 60000 || !trainee()) return;
  S.lastRead = Date.now();
  const h = Object.assign({"Content-Type": "application/json"}, typeof authHeaders === "function" ? authHeaders() : {});
  fetch("/api/cms-file", {method: "POST", headers: h, body: JSON.stringify({action: "mine", refresh: true, pasted: true})})
    .then(r => r.json()).then(j => { const R = j && j.result;
      if(window.cmCmsRead && cmCmsRead.state){ cmCmsRead.state.mine = R || cmCmsRead.state.mine; cmCmsRead.state.mineAt = Date.now(); }
      S.msg = !R ? S.msg : R.pastedFound === true ? `✓ ${get()} found in CaseWorX: your John Doe file is graded on 🏅 My Performance.`
        : R.pastedFound === false ? `✗ ${get()} isn't among your cases in CaseWorX: check it against the case header.` : S.msg;
      paintAll(); })
    .catch(() => {});
}

/* ---------- the box ---------- */
function boxHtml(where){
  const v = get() || prefill();
  return `<div class="cid-box" data-cid="${where}"><label for="cidIn_${where}">🔗 Paste your CMS Case ID</label>
    <input id="cidIn_${where}" type="text" inputmode="text" autocomplete="off" spellcheck="false" maxlength="40" placeholder="e.g. LSH-2026-MVA-123456" value="${E(v)}" aria-describedby="cidSt_${where}"
      onkeydown="if(event.key==='Enter'){event.preventDefault();cmCaseId.save(this.value,'${where}');}">
    <button type="button" class="btn btn-navy cid-save" onclick="cmCaseId.save(document.getElementById('cidIn_${where}').value,'${where}')">Save</button>
    <p class="cid-st" id="cidSt_${where}" role="status">${E(S.msg || (get() ? `✓ Saved: ${get()}. Your John Doe file is graded from this case.` : "Copy it from the case header in 🗂 LSH CaseWorX: your John Doe file is graded from it."))}</p></div>`;
}
function paintAll(){ document.querySelectorAll(".cid-st").forEach(el => { el.textContent = S.msg || (get() ? `✓ Saved: ${get()}.` : el.textContent); el.classList.toggle("cid-bad", /^That doesn't|^✗/.test(S.msg)); }); }
/* on Day 1's Skill Building's Practice Lab page, on top of the work */
function placeBox(){
  if(!trainee() || typeof state !== "object" || !state.taskLab) return;
  const s = skill(); if(!s || state.taskLab.dayId !== s.d.id || state.taskLab.li !== s.li) return;
  // (on its Your Task, not on its Submit: the grader's page keeps its own room)
  try{ const v = cmTaskLab.views(s.b)[(state.taskLab.part || 1) - 1]; if(v && v !== "task") return; }catch(e){}
  const work = document.querySelector(".ctl-page .ctl-work"); if(!work || work.querySelector(".cid-box")) return;
  work.insertAdjacentHTML("beforeend", boxHtml("lab"));   // (under the task: its Submit keeps its place on the screen)
}

/* ---------- the ask, for a trainee who has finished it ---------- */
const SKIP = "cm-cid-later";
function closePrompt(saved){ const m = document.getElementById("cmCaseIdAsk"); if(m) m.remove(); if(!saved) try{ sessionStorage.setItem(SKIP, "1"); }catch(e){} }
function prompt(force){
  if(!trainee() || document.getElementById("cmCaseIdAsk")) return false;
  if(!force){ if(S.prompted || get() || !finished()) return false; try{ if(sessionStorage.getItem(SKIP)) return false; }catch(e){} }
  if(document.getElementById("ktLogin") || document.querySelector(".kt-modal")) return false;   // (after 🔔 Open your tools)
  S.prompted = true;
  const o = document.createElement("div"); o.id = "cmCaseIdAsk"; o.className = "cid-modal"; o.setAttribute("role", "dialog"); o.setAttribute("aria-modal", "true"); o.setAttribute("aria-labelledby", "cidAskH");
  o.innerHTML = `<div class="cid-card"><h3 id="cidAskH">🔗 Paste your CMS Case ID so your John Doe file can be graded</h3>
    <p>You've finished Day 1's Skill Building. Your John Doe file in 🗂 LSH CaseWorX is now graded automatically: paste its Case ID from the case header so the grade reads the right case.</p>
    ${boxHtml("prompt")}<div class="cid-foot"><button type="button" class="btn cid-later" onclick="cmCaseId.later()">Later</button></div></div>`;
  // (Escape is Later; Tab and Shift+Tab stay inside the dialog)
  o.addEventListener("keydown", e => {
    if(e.key === "Escape"){ e.preventDefault(); e.stopPropagation(); closePrompt(false); return; }
    if(e.key !== "Tab") return;
    const f = [...o.querySelectorAll("input, button, [href], [tabindex]:not([tabindex='-1'])")].filter(x => !x.disabled && x.getClientRects().length);
    if(!f.length) return; const first = f[0], last = f[f.length - 1];
    if(e.shiftKey && (document.activeElement === first || !o.contains(document.activeElement))){ e.preventDefault(); last.focus(); }
    else if(!e.shiftKey && (document.activeElement === last || !o.contains(document.activeElement))){ e.preventDefault(); first.focus(); } });
  document.body.appendChild(o);
  setTimeout(() => { const i = document.getElementById("cidIn_prompt"); if(i) i.focus(); }, 50);
  return true;
}
async function tick(){
  if(!trainee()) return;
  await load();
  if(!S.prompted && !get()) try{ S.ai = typeof storeGet === "function" ? await storeGet("cf-ai-grades") : null; }catch(e){ S.ai = null; }
  placeBox();
  if(!S.prompted && !get()) prompt(false);
}
let busy = false;
const obs = new MutationObserver(() => { if(busy) return; busy = true; setTimeout(() => { busy = false; try{ placeBox(); }catch(e){} }, 60); });
function start(){ try{ obs.observe(document.body, {childList: true, subtree: true}); }catch(e){} }
if(document.body) start(); else document.addEventListener("DOMContentLoaded", start);
const timer = setInterval(() => { tick().catch(() => {}); if(S.prompted || get()) { /* the box stays placed by the observer */ } }, 2500);

window.cmCaseId = {get, save, valid, finished, prompt: () => prompt(true), later: () => closePrompt(false), blockId, load, state: S, timer};

const css = document.createElement("style"); css.id = "cm-cms-case-id";
css.textContent = `
.cid-box{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;margin:0 0 12px;padding:10px 14px;border:2px solid #1E2340;border-left:6px solid #DB8437;border-radius:10px;background:#F7F8FC;}
.cid-box label{font:800 16px 'Inter',Arial,sans-serif;color:#1E2340;white-space:nowrap;}
.cid-box input{flex:1 1 260px;min-width:0;padding:9px 12px;border:2px solid #C9D1E6;border-radius:8px;font:700 16px 'Inter',Arial,sans-serif;color:#1E2340;text-transform:uppercase;}
.cid-box input:focus{outline:3px solid #DB8437;outline-offset:1px;}
.cid-box .cid-save{font-size:16px;font-weight:800;padding:9px 18px;}
.cid-st{flex-basis:100%;margin:0;font:700 16px/1.4 'Inter',Arial,sans-serif;color:#0B5D1E;} .cid-st.cid-bad{color:#A50E0E;}
.cid-modal{position:fixed;inset:0;z-index:10050;display:flex;align-items:center;justify-content:center;padding:16px;background:rgba(15,18,38,.55);}
.cid-card{width:min(640px,100%);background:#fff;border-radius:14px;border-top:6px solid #DB8437;padding:18px 20px;box-shadow:0 20px 60px rgba(0,0,0,.35);}
.cid-card h3{margin:0 0 8px;font:800 20px 'Poppins','Inter',Arial,sans-serif;color:#1E2340;}
.cid-card p{margin:0 0 12px;font:700 16px/1.45 'Inter',Arial,sans-serif;color:#1F2433;}
.cid-foot{display:flex;justify-content:flex-end;} .cid-later{font-size:16px;font-weight:800;padding:9px 18px;border:2px solid #1E2340;background:#fff;color:#1E2340;}
`;
document.head.appendChild(css);
})();
