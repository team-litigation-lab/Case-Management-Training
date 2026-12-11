/* 🧪 EVERY TASK IN THE PRACTICE LAB (every Case Flow day), as the EA/PA course sets its labs up
   The deck no longer carries a Skill Activity's instructions. Each activity keeps ONE slide in the deck, a short card:
   its name, where it sits in the day (Skill Building, Backup File Maintenance or Skill Activity k of N), the scenario in
   a line, the day's activities with ✓ for the ones done, and ▶ Start in the Practice Lab. ▶ Start opens the 🧪 Practice
   page on that activity: its full Your Task (📂 Your Case, the steps, the tools, Submit for grading and the AI Grader),
   and its second page where it has one (the Skill Building's document audit, Day 1's Backup Drive set-up: a step tab and
   Next →, one page at a time, as the EA/PA lab's parts), with the
   day's other activities beside it and ← Back to the slide you came from.
   · the deck: an activity's second slide (the audit, the Your Case) leaves the deck; its work is on the lab page. Saved
     places need nothing (js/cm-slide-keys.js: a place on a slide that is gone lands on the one before it, the card).
   · the page: the 🧪 Practice view with state.taskLab {dayId, li}; the 🧪 Practice button in the top bar (or any other
     page) leaves it. Everything on it is the slide's own code (renderDaySlideContent), drawn as on the deck.
   Wraps buildDaySlides, renderDaySlideContent, renderPracticeHub and goto. */
(function(){
"use strict";
if(typeof window === "undefined" || typeof DAYS === "undefined" || typeof buildDaySlides !== "function" || typeof renderDaySlideContent !== "function") return;
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const cfDay = d => !!(d && d.cf && Array.isArray(d.lessons));
const blockOf = (d, li) => { const l = d && d.lessons[li]; return l && l.cf && l.cf.block; };
const isAct = (d, sl) => cfDay(d) && sl && sl.type === "topic" && (blockOf(d, sl.lessonIndex) || {}).kind === "activity";
const loop = () => window.cmDayLoop || {};
const words = (t, n) => { const w = String(t || "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim().split(" "); return w.length <= n ? w.join(" ") : w.slice(0, n).join(" ").replace(/[,;:]$/, "") + "…"; };
const title = l => String(l.h || "").trim() || (l.cf && l.cf.block.title) || "";
const __views = window.cmCaseFlow && typeof cmCaseFlow.viewsOf === "function" ? cmCaseFlow.viewsOf : null;
const viewsOf = b => (__views ? __views(b) : ["task"]) || ["task"];   // all of an activity's pages: the lab page draws them
/* the deck's slides of a block (js/cm-slide-keys.js, the checks): an activity is its one card */
if(__views) cmCaseFlow.viewsOf = b => b && b.kind === "activity" && !FULL ? ["task"] : __views(b);
let FULL = false;   // drawing the lab page: the activity's own slides, in full

/* ---------- the deck: one slide per activity ---------- */
const __build = buildDaySlides;
buildDaySlides = window.buildDaySlides = function(d){
  const s = __build.apply(this, arguments);
  if(!cfDay(d)) return s;
  const out = s.filter(sl => !(isAct(d, sl) && sl.part > 1));
  // two activities the owner put on one slide (PAIRS): the first's card slide carries the second (pair: its lessonIndex)
  PAIRS.forEach(([a, b2]) => {
    const i = out.findIndex(sl => isAct(d, sl) && blockOf(d, sl.lessonIndex).id === a), j = out.findIndex(sl => isAct(d, sl) && blockOf(d, sl.lessonIndex).id === b2);
    if(i >= 0 && j === i + 1){ out[i] = Object.assign({}, out[i], {pair: out[j].lessonIndex}); out.splice(j, 1); }
  });
  return out;
};
/* Activities shown together on one deck slide, side by side, each with its own ▶ Start (the owner: 1.20 and 1.21). A place
   saved on the second's old slide lands on the pair's (js/cm-slide-keys.js: a slide that is gone, the one before it). */
const PAIRS = [["d2m1-a1", "d2m2-a1"]];

/* the day's activities, in the deck's order: [lessonIndex, its deck slide] */
function actsOf(d){
  const deck = buildDaySlides(d), out = [];
  deck.forEach((sl, k) => { if(isAct(d, sl) && !out.some(x => x[0] === sl.lessonIndex)) out.push([sl.lessonIndex, k]);
    if(isAct(d, sl) && sl.pair != null && !out.some(x => x[0] === sl.pair)) out.push([sl.pair, k]); });
  return out;
}
/* done: graded (its answers revealed), submitted or its work logged */
function doneOf(id){
  const r = (window.cmCaseFlow && typeof cmCaseFlow.record === "function" && cmCaseFlow.record()) || {};
  if((r.revealed || {})[id]) return "graded";
  if((r.work || {})[id] || (r.listen || {})[id]) return "worked";
  return "";
}
/* where the trainee is on it, in words, for the day's list beside the activity */
function statusOf(id){
  const st = doneOf(id), r = (window.cmCaseFlow && typeof cmCaseFlow.record === "function" && cmCaseFlow.record()) || {};
  return st === "graded" ? {t: "✓ Done", c: "done"} : st || (r.reached || {})[id] ? {t: "In progress", c: "going"} : {t: "Not started", c: ""};
}
function roleOf(d, li){
  const id = (blockOf(d, li) || {}).id, L = loop();
  if(L.mainId && L.mainId(d) === id) return "🎯 Skill Building";
  if(L.driveId && L.driveId(d) === id) return "📁 Backup File Maintenance · required";
  return "";
}
/* what kind of activity it is, the same everywhere it is shown (js/cm-practice-id.js colours it): 🎯 the day's Skill
   Building, 📁 the required Backup File Maintenance, or 🧪 a Skill Activity (counted among the day's Skill Activities) */
function kindOf(d, li){
  const acts = actsOf(d), k = acts.findIndex(x => x[0] === li), r = roleOf(d, li);
  const sides = acts.filter(([j]) => !roleOf(d, j)), s = sides.findIndex(x => x[0] === li);
  const kind = r ? (r.indexOf("🎯") === 0 ? "skill" : "drive") : "side";
  const label = kind === "skill" ? "🎯 Skill Building" : kind === "drive" ? "📁 Required: Backup File Maintenance" : `🧪 Skill Activity ${s + 1} of ${sides.length}`;
  return {kind, label, n: k + 1, of: acts.length};
}
/* the scenario in a few whole sentences (a cut mid-sentence read as a lost line) */
const sentences = (t, n) => { const all = String(t || "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim().match(/[^.!?]+(?:[.!?]+["”’)]*|$)\s*/g) || [];
  let out = "", w = 0; for(const x of all){ const c = x.trim().split(" ").length; if(out && w + c > n) break; out += x; w += c; }
  return w > n + 8 ? words(out, n) : out.trim(); };
function cardHtml(d, sl, idx){
  const li = sl.lessonIndex, l = d.lessons[li], b = l.cf.block, acts = actsOf(d), k = acts.findIndex(x => x[0] === li);
  const of = l.cf.of && l.cf.of.h ? l.cf.of : null;
  const kd = kindOf(d, li), role = kd.label, st = doneOf(b.id);
  const list = acts.map(([j], n) => { const bb = blockOf(d, j), s = doneOf(bb.id), kj = kindOf(d, j).kind;
    return `<li class="${j === li ? "on" : ""}${s ? " done" : ""}" data-kind="${kj}"><span>${s ? "✓" : n + 1}</span>${E(String(title(d.lessons[j])).replace(/^\d+\.\d+\s+/, ""))}</li>`; }).join("");
  return `<div class="topic-separator cfx-sepline">CASE FLOW DAY ${d.cf.n} &middot; PRACTICE LAB &middot; ACTIVITY ${k + 1} OF ${acts.length}</div>
    <div class="card lesson-card cf-card cfx cfx-deck ctl-card" data-ctl="${E(b.id)}" data-kind="${kd.kind}">
      <div class="cfx-deck-head" data-pl="🧪 PRACTICE LAB · ACTIVITY ${kd.n} OF ${kd.of}"><h2 class="cfx-deck-title">${E(title(l))}</h2></div>
      <div class="cfx-ribbon cfx-what"><span><i class="cfx-what-k">${E(role)}</i><b class="cfx-what-v">Your Task</b><em class="ctl-where">is in the 🧪 Practice Lab</em></span></div>
      <div class="cfx-body"><div class="cfx-sheet ctl-sheet">
        <div class="ctl-main">
          ${of ? `<b class="cfx-of ctl-of">Practices: ${E(of.h)}</b>` : ""}
          ${b.act && b.act.scenario ? `<p class="ctl-scn"><b>📂 Your Case</b> ${E(sentences(b.act.scenario, 40))}</p>` : ""}
          <p class="ctl-st ${st ? "ok" : ""}">${st === "graded" ? "✓ Done and graded: open it to see your grade and the answers." : st ? "✓ Started: your work is saved. Open it to carry on or submit." : "Not started yet."}</p>
          <button type="button" class="btn ctl-go" onclick="cmTaskLab.open(${d.id},${li})">▶ ${st ? "Open" : "Start"} in the Practice Lab</button>
        </div>
        <ol class="ctl-list" aria-label="Today's activities">${list}</ol>
      </div></div>
    </div>`;
}
/* a pair's slide: the two activities side by side, each its kind, title, the lesson it practices, its case, where the
   trainee is on it and its own ▶ Start in the Practice Lab */
function pairHtml(d, sl){
  const acts = actsOf(d), two = [sl.lessonIndex, sl.pair], ks = two.map(li => acts.findIndex(x => x[0] === li) + 1);
  const half = li => { const l = d.lessons[li], b = l.cf.block, kd = kindOf(d, li), st = doneOf(b.id), of = l.cf.of && l.cf.of.h ? l.cf.of : null;
    return `<section class="ctl-half" data-ctl="${E(b.id)}" data-kind="${kd.kind}">
        <i class="cpi-tag" data-kind="${kd.kind}">${E(kd.label)}</i>
        <h3>${E(title(l))}</h3>
        ${of ? `<b class="cfx-of ctl-of">Practices: ${E(of.h)}</b>` : ""}
        ${b.act && b.act.scenario ? `<p class="ctl-scn"><b>📂 Your Case</b> ${E(words(b.act.scenario, 30))}</p>` : ""}
        <p class="ctl-st ${st ? "ok" : ""}">${st === "graded" ? "✓ Done and graded." : st ? "✓ Started: your work is saved." : "Not started yet."}</p>
        <button type="button" class="btn ctl-go" onclick="cmTaskLab.open(${d.id},${li})">▶ ${st ? "Open" : "Start"} in the Practice Lab</button>
      </section>`; };
  const kinds = two.map(li => kindOf(d, li));
  return `<div class="topic-separator cfx-sepline">CASE FLOW DAY ${d.cf.n} &middot; PRACTICE LAB &middot; ACTIVITIES ${ks[0]} &amp; ${ks[1]} OF ${acts.length}</div>
    <div class="card lesson-card cf-card cfx cfx-deck ctl-card ctl-pair" data-ctl="${E(blockOf(d, sl.lessonIndex).id)}" data-kind="${kinds[0].kind}">
      <div class="cfx-deck-head" data-pl="🧪 PRACTICE LAB · ACTIVITIES ${ks[0]} & ${ks[1]} OF ${acts.length}"><h2 class="cfx-deck-title">${two.map(li => E(String(title(d.lessons[li])).split(" ")[0])).join(" &amp; ")} · Two Skill Activities</h2></div>
      <div class="cfx-ribbon cfx-what"><span><i class="cfx-what-k">${kinds.every(k => k.kind === "side") ? E(kinds[0].label.replace(/Skill Activity (\d+) of (\d+)$/, (m, a, n) => `Skill Activities ${a} & ${Number(a) + 1} of ${n}`)) : kinds.map(k => E(k.label)).join(" · ")}</i><b class="cfx-what-v">Your Tasks</b><em class="ctl-where">are in the 🧪 Practice Lab</em></span></div>
      <div class="cfx-body"><div class="cfx-sheet ctl-sheet ctl-two"><div class="ctl-two-in">${two.map(half).join("")}</div></div></div>
    </div>`;
}
// a pair's slide is called by both its activities (NEXT UP, the Roadmap, the slide list)
if(typeof daySlideTitle === "function"){
  const __title = daySlideTitle;
  daySlideTitle = window.daySlideTitle = function(d, sl){
    if(cfDay(d) && sl && sl.type === "topic" && sl.pair != null && d.lessons[sl.pair]) return `${title(d.lessons[sl.lessonIndex])} & ${title(d.lessons[sl.pair])} — Your Tasks`;
    return __title.apply(this, arguments);
  };
}
const __content = renderDaySlideContent;
renderDaySlideContent = window.renderDaySlideContent = function(d, sl){
  if(!FULL && isAct(d, sl) && sl.pair != null) return pairHtml(d, sl);
  if(!FULL && isAct(d, sl)) return cardHtml(d, sl, arguments[2]);
  return __content.apply(this, arguments);
};

/* ---------- the 🧪 Practice page on one activity ---------- */
function open(dayId, li, part){
  const d = DAYS.find(x => x.id === dayId); if(!cfDay(d)) return;
  const at = actsOf(d).find(x => x[0] === li); if(!at) return;
  if(state.presenting && typeof presenterEnd === "function") presenterEnd(true);
  if(document.fullscreenElement && document.exitFullscreen) try{ document.exitFullscreen(); }catch(e){}
  state.taskLab = {dayId, li, part: Math.max(1, Math.min(Number(part) || 1, viewsOf(blockOf(d, li)).length))};
  state.dayId = dayId; state.lessonSlide = at[1];   // the slide it is opened from: what the slide's own code reads
  OPENING = true; try{ goto("practice"); } finally { OPENING = false; }
}
function back(){
  const t = state.taskLab; if(!t) return goto("practice");
  const d = DAYS.find(x => x.id === t.dayId), at = d && actsOf(d).find(x => x[0] === t.li);
  state.taskLab = null; goto("day", t.dayId);
  if(at) setTimeout(() => { state.dayViewMode = "slides"; if(typeof goToSlide === "function") goToSlide(at[1]); }, 0);
}
function lab(){
  const t = state.taskLab, d = t && DAYS.find(x => x.id === t.dayId);
  state.taskLab = null; if(d && d.cf) state.cfPxDay = d.cf.n;
  goto("practice"); window.scrollTo(0, 0);
}
function pageHtml(){
  const t = state.taskLab, d = t && DAYS.find(x => x.id === t.dayId);
  if(!cfDay(d) || !blockOf(d, t.li)) { state.taskLab = null; return null; }
  const l = d.lessons[t.li], b = l.cf.block, acts = actsOf(d), k = acts.findIndex(x => x[0] === t.li);
  state.dayId = d.id; state.lessonSlide = acts[k][1];
  const views = viewsOf(b), part = Math.max(1, Math.min(t.part || 1, views.length));
  let body = "";
  FULL = true;
  try{ body = `<div class="lesson-stage ctl-lstage"><div class="cf-stage-card ctl-stage"><div class="lesson-slide still" id="lessonSlideWrap">${renderDaySlideContent(d, {type: "topic", lessonIndex: t.li, part}, acts[k][1])}</div></div></div>`; }
  finally { FULL = false; }
  const LBL = {task: "Your Task", case: "Your Case", audit: "Audit & the Finished Set", check: "Submit"};
  const steps = views.length > 1 ? `<div class="ctl-steps" role="tablist">${views.map((v, j) => `<button type="button" role="tab" aria-selected="${j + 1 === part}" class="${j + 1 === part ? "on" : ""}" onclick="cmTaskLab.open(${d.id},${t.li},${j + 1})"><span>${j + 1}</span>${E(LBL[v] || v)}</button>`).join("")}</div>` : "";
  const next = part < views.length ? `<div class="ctl-next"><button type="button" class="btn ctl-go2" onclick="cmTaskLab.open(${d.id},${t.li},${part + 1})">Next: ${E(LBL[views[part]] || views[part])} →</button></div>` : "";
  body = steps + body + next;
  const kd = kindOf(d, t.li);
  const side = acts.map(([j], n) => { const bb = blockOf(d, j), s = doneOf(bb.id);
    const ss = statusOf(bb.id);
    return `<li><button type="button" data-kind="${kindOf(d, j).kind}" class="${j === t.li ? "on" : ""}${s ? " done" : ""}" onclick="cmTaskLab.open(${d.id},${j})"><span>${s ? "✓" : n + 1}</span><em>${E(String(title(d.lessons[j])))}<small class="ctl-st2 ${ss.c}">${ss.t}</small></em></button></li>`; }).join("");
  return `<div class="ctl-page" data-kind="${kd.kind}">
    <div class="ctl-top ctl-crumbs"><button type="button" class="btn ctl-lab" onclick="cmTaskLab.lab()">← Back to the Practice Lab</button>
      <div class="ctl-h"><small>Practice Lab · Day ${d.cf.n} · Activity ${k + 1} of ${acts.length} ·</small><b>${E(title(l))}</b><i class="cpi-tag" data-kind="${kd.kind}">${E(kd.label)}</i></div>
      <button type="button" class="btn ctl-back" onclick="cmTaskLab.back()" title="Back to the slide in Day ${d.cf.n}'s deck">Return to Day ${d.cf.n}</button></div>
    <div class="ctl-grid"><nav class="ctl-side" aria-label="Day ${d.cf.n}'s activities"><p>Day ${d.cf.n}'s activities</p><ol>${side}</ol>
      <button type="button" class="ctl-every" onclick="cmTaskLab.lab()">🧪 Every activity</button></nav>
      <div class="ctl-work">${body}</div></div>
  </div>`;
}
if(typeof window.renderPracticeHub === "function"){
  const __hub = window.renderPracticeHub;
  window.renderPracticeHub = function(){
    if(state.taskLab){ const h = pageHtml(); if(h != null) return h; }
    return __hub.apply(this, arguments);
  };
}
/* the 🧪 Practice page's tiles (js/cm-case-flow.js cmCaseFlow.openBlock) open the activity in the Practice Lab, beside the
   day's other activities, as the deck's ▶ Start does; anywhere else openBlock still goes to the activity's slide */
if(window.cmCaseFlow && typeof cmCaseFlow.openBlock === "function"){
  const __openBlock = cmCaseFlow.openBlock;
  cmCaseFlow.openBlock = function(dayId, li){
    const d = DAYS.find(x => x.id === dayId);
    if(state.view === "practice" && cfDay(d) && actsOf(d).some(x => x[0] === li)) return open(dayId, li);
    return __openBlock.apply(this, arguments);
  };
}
/* any other page (the top bar's 🧪 Practice included) leaves the activity */
let OPENING = false;
if(typeof window.goto === "function"){
  const __goto = window.goto;
  window.goto = function(view){ if(!OPENING) state.taskLab = null; return __goto.apply(this, arguments); };
  try{ goto = window.goto; }catch(e){}
}
/* a page a step opens from the lab (the Action Plan Editor, the Case Profile …): its ← Back comes back to the lab */
let FROM = null;
if(window.cmCaseFlow && typeof cmCaseFlow.tool === "function" && typeof cmCaseFlow.back === "function"){
  const __tool = cmCaseFlow.tool, __back = cmCaseFlow.back;
  cmCaseFlow.tool = function(){
    FROM = state.taskLab ? Object.assign({}, state.taskLab) : null;
    const r = __tool.apply(this, arguments);
    // a page opened from the lab says "← Back to Case Flow Day N", as from the slide; it comes back to the lab
    if(FROM && !state.taskLab && state.cfReturn && state.cfReturn.view !== "day"){ state.cfReturn.view = "day"; if(typeof render === "function") render(); }
    return r;
  };
  cmCaseFlow.back = function(){ if(FROM && !state.taskLab){ const f = FROM; FROM = null; state.cfReturn = null; return open(f.dayId, f.li); } FROM = null; return __back.apply(this, arguments); };
}
/* the lab page is not a slide: nothing on it is scaled to fit one screen (the page scrolls instead) */
if(typeof window.paginateLessonSlide === "function"){
  const __pg = window.paginateLessonSlide;
  window.paginateLessonSlide = function(){
    const w = document.getElementById("lessonSlideWrap");
    if(w && w.closest(".ctl-page")){ [w].concat([...w.querySelectorAll("[style*=zoom]")]).forEach(n => { n.style.zoom = ""; }); w.style.height = ""; return; }
    return __pg.apply(this, arguments);
  };
}
/* an activity opened from anywhere else (🧪 Practice's day tiles, 📤 Submit for grading in CaseWorX …) opens in the lab */
if(window.cmCaseFlow && typeof cmCaseFlow.openBlock === "function"){
  const __openBlock = cmCaseFlow.openBlock;
  cmCaseFlow.openBlock = function(dayId, li){
    const d = DAYS.find(x => x.id === dayId);
    if(cfDay(d) && (blockOf(d, li) || {}).kind === "activity" && actsOf(d).some(x => x[0] === li)) return open(dayId, li);
    return __openBlock.apply(this, arguments);
  };
}
/* a block's page by its id and view ("d1m1-drive", "case"): what the checks open */
function openView(id, view){
  for(const d of DAYS){ if(!cfDay(d)) continue; const li = d.lessons.findIndex(l => l.cf.block.id === id); if(li < 0) continue;
    const j = viewsOf(d.lessons[li].cf.block).indexOf(view || "task"); if(j < 0) return false; open(d.id, li, j + 1); return !!state.taskLab; }
  return false;
}
window.cmTaskLab = {openView, views: b => viewsOf(b), open, back, lab, start: () => { const d = DAYS.find(x => x.id === state.dayId), sl = d && buildDaySlides(d)[state.lessonSlide || 0]; if(isAct(d, sl)) open(d.id, sl.lessonIndex); }, card: cardHtml, acts: actsOf, kind: kindOf};

const CB = ":not(#ctlX):not(.ctlX1):not(.ctlX2):not(.ctlX3):not(.ctlX4)".repeat(3);   // (outweighs js/lsh-academy-ui.js on the breadcrumb bar)
const st = document.createElement("style"); st.id = "cm-task-lab"; st.textContent = `
/* the deck's card */
.ctl-card .ctl-sheet{text-align:left !important;display:grid !important;grid-template-columns:minmax(0,1.25fr) minmax(0,1fr);gap:22px;align-items:center;}
.ctl-card .ctl-main{display:flex !important;flex-direction:column !important;gap:16px !important;align-items:flex-start !important;justify-content:center !important;align-self:center !important;margin:0 !important;}
.ctl-card .ctl-main > *{margin:0 !important;align-self:flex-start !important;text-align:left !important;}
.ctl-card .ctl-sheet.ctl-two{display:flex !important;flex-direction:column !important;justify-content:center !important;}
.ctl-pair .ctl-two-in{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:18px;align-items:stretch;width:100%;}
.ctl-pair .ctl-half{align-self:stretch !important;height:auto !important;display:flex;flex-direction:column;gap:10px;align-items:flex-start;padding:14px 16px;border:2px solid #E3E6EF;border-radius:16px;background:#FAFBFD;min-width:0;}
.ctl-pair .ctl-half > *{align-self:stretch !important;text-align:left !important;margin:0 !important;}
.ctl-pair .ctl-half > .cpi-tag, .ctl-pair .ctl-half > .ctl-of, .ctl-pair .ctl-half > .ctl-st, .ctl-pair .ctl-half > .ctl-go{align-self:flex-start !important;}
.ctl-pair .ctl-half h3{margin:0;font:900 19px/1.3 'Poppins','Inter',sans-serif;color:#1E2340;text-align:left;}
.ctl-pair .ctl-half .ctl-scn{font-size:17px;line-height:1.45;}
.ctl-pair .ctl-half .ctl-go{margin-top:auto !important;}
.ctl-card .ctl-where{font-style:normal;margin-left:8px;opacity:.85;}
.ctl-card .ctl-of{display:inline-block;padding:4px 12px;border-radius:999px;background:#EEF0F6;color:#1E2340;font:800 16px/1.35 'Inter',sans-serif;}
.ctl-card .ctl-scn{margin:0;font:700 19px/1.5 'Inter',sans-serif;color:#1E2340;}
.ctl-card .ctl-st{margin:0;padding:8px 14px;border-radius:10px;background:#EEF0F6;font:800 17px/1.35 'Inter',sans-serif;color:#4A5170;}
.ctl-card .ctl-st.ok{background:#E7F6EC;color:#166534;}
.ctl-card .ctl-go{font:800 20px/1 'Poppins','Inter',sans-serif !important;padding:16px 26px !important;border-radius:14px !important;border:0 !important;background:linear-gradient(180deg,#2B3266 0%,#1E2340 100%) !important;color:#fff !important;box-shadow:0 10px 22px -12px rgba(30,35,64,.8) !important;cursor:pointer;}
.ctl-card .ctl-go:hover{filter:brightness(1.12);}
.ctl-card .ctl-list{list-style:none;margin:0;padding:12px;border:1px solid #E3E6EF;border-radius:14px;background:#F8F9FC;display:flex;flex-direction:column;gap:5px;}
.ctl-card .ctl-list li::before{content:none !important;display:none !important;}
.ctl-card .ctl-list li{text-align:left !important;justify-content:flex-start !important;align-items:center !important;display:flex;gap:10px;align-items:flex-start;font:700 16px/1.35 'Inter',sans-serif;color:#4A5170;padding:4px 6px;border-radius:8px;}
.ctl-card .ctl-list li span{flex:0 0 26px;height:26px;border-radius:50%;background:#E3E6EF;color:#1E2340;display:grid;place-items:center;font:800 16px/1 'Inter',sans-serif;}
.ctl-card .ctl-list li.on{background:#1E2340;color:#fff;} .ctl-card .ctl-list li.on span{background:#C9A27A;color:#1E2340;}
.ctl-card .ctl-list li.done span{background:#16A34A;color:#fff;}
@media (max-width:900px){ .ctl-card .ctl-sheet{grid-template-columns:1fr;} }
/* the Practice Lab page */
.ctl-page{max-width:1400px;margin:0 auto;padding:8px 16px 16px;}
.ctl-top{display:flex;align-items:center;gap:14px;flex-wrap:wrap;margin-bottom:8px;padding:6px 12px;border-radius:18px;background:linear-gradient(135deg,#1E2340 0%,#2B3266 100%);box-shadow:0 14px 30px -18px rgba(20,24,48,.7);}
/* the breadcrumb bar, as the LSH labs have it: ← Back to the Practice Lab · where you are · Return to Day N (light: over
   js/lsh-academy-ui.js's navy pill, hence the :not() weight) */
html body .ctl-page .ctl-top.ctl-crumbs${CB}{flex-wrap:nowrap;gap:8px 14px !important;padding:6px 8px !important;border-radius:14px !important;background:#fff !important;border:1.5px solid #E3E6EF !important;box-shadow:0 8px 20px -16px rgba(20,24,48,.5) !important;}
html body .ctl-page .ctl-top.ctl-crumbs .ctl-lab${CB}{font:800 15px/1 'Inter',sans-serif !important;padding:8px 14px !important;border-radius:999px !important;background:#fff !important;color:#1E2340 !important;border:1.5px solid #1E2340 !important;white-space:nowrap;flex:none;}
html body .ctl-page .ctl-top.ctl-crumbs .ctl-lab${CB}:hover{background:#1E2340 !important;color:#fff !important;}
html body .ctl-page .ctl-top.ctl-crumbs .ctl-h${CB}{flex:1 1 auto;align-items:center;gap:4px 10px;min-width:0;}
html body .ctl-page .ctl-top.ctl-crumbs .ctl-h small${CB}{color:#7A8099 !important;font:800 13px/1.3 'Inter',sans-serif !important;letter-spacing:.06em !important;}
html body .ctl-page .ctl-top.ctl-crumbs .ctl-h b${CB}{color:#1E2340 !important;font-size:17px !important;}
html body .ctl-page .ctl-top.ctl-crumbs .ctl-back${CB}{margin-left:auto;flex:none;font:800 14px/1 'Inter',sans-serif !important;padding:8px 14px !important;border-radius:999px !important;background:#F3F4F8 !important;color:#1E2340 !important;border:1.5px solid #D7DBE6 !important;white-space:nowrap;}
html body .ctl-page .ctl-top.ctl-crumbs .ctl-back${CB}:hover{background:#1E2340 !important;color:#fff !important;border-color:#1E2340 !important;}
@media (max-width:900px){ html body .ctl-page .ctl-top.ctl-crumbs${CB}{flex-wrap:wrap;} }
.ctl-back{font:800 16px/1 'Inter',sans-serif !important;padding:9px 16px !important;border-radius:999px !important;background:#fff !important;color:#1E2340 !important;border:0 !important;}
.ctl-h{display:flex;align-items:baseline;flex-wrap:wrap;gap:4px 12px;min-width:0;}
.ctl-h small{font:800 14px/1.3 'Inter',sans-serif;color:#C9A27A;letter-spacing:.02em;text-transform:uppercase;}
.ctl-h b{font:900 19px/1.25 'Poppins','Inter',sans-serif;color:#fff;}
.ctl-page .aig-ev{max-height:22vh !important;}
.ctl-grid{display:grid;grid-template-columns:280px minmax(0,1fr);gap:16px;align-items:start;}
.ctl-side{position:sticky;top:12px;background:#fff;border-radius:16px;padding:12px;box-shadow:0 12px 30px -20px rgba(20,24,48,.6);}
.ctl-side p{margin:0 0 8px;font:900 15px/1.3 'Inter',sans-serif;color:#1E2340;text-transform:uppercase;letter-spacing:.03em;}
.ctl-side ol{list-style:none;margin:0;padding:0;display:flex;flex-direction:column;gap:4px;}
.ctl-side button{display:flex;gap:8px;width:100%;text-align:left;border:0;background:transparent;border-radius:10px;padding:8px;font:700 15px/1.35 'Inter',sans-serif;color:#2B3147;cursor:pointer;}
.ctl-side button:hover{background:#EEF0F6;}
.ctl-side button span{flex:0 0 24px;height:24px;border-radius:50%;background:#E3E6EF;display:grid;place-items:center;font:800 13px/1 'Inter',sans-serif;color:#1E2340;}
.ctl-side button.on{background:#1E2340;color:#fff;} .ctl-side button.on span{background:#DB8437;color:#fff;}
/* each activity's status under its name, and 🧪 Every activity under the list */
.ctl-side button em{display:flex;flex-direction:column;gap:2px;font-style:normal;min-width:0;}
.ctl-side .ctl-st2{font:700 13px/1.2 'Inter',sans-serif;color:#7A8099;}
.ctl-side .ctl-st2.going{color:#B35A1F;} .ctl-side .ctl-st2.done{color:#15803D;}
.ctl-side button.on .ctl-st2{color:#C9CEE0;} .ctl-side button.on .ctl-st2.done{color:#86EFAC;}
.ctl-side .ctl-every{display:block;width:100%;margin-top:10px;padding:8px;border:1.5px dashed #D7DBE6;border-radius:10px;background:#FAFBFD;font:800 14px/1.2 'Inter',sans-serif;color:#1E2340;cursor:pointer;text-align:center;}
.ctl-side .ctl-every:hover{background:#EEF0F6;}
.ctl-side button.done span{background:#16A34A;color:#fff;}
.ctl-work{display:flex;flex-direction:column;gap:16px;min-width:0;}
.ctl-work .ctl-stage .lesson-slide{animation:none !important;}
.ctl-work > .ctl-lstage{margin:0;padding:0;min-height:0;height:auto;}
.ctl-page .ctl-stage .lesson-slide{max-height:none !important;overflow:visible !important;}   /* (one scroll: the page, not a box inside it) */
.ctl-page .ctl-stage .lesson-slide, .ctl-page #lessonSlideWrap > .card{height:auto !important;}
.ctl-page #lessonSlideWrap .cfx-body{height:auto !important;max-height:none !important;flex:none !important;overflow:visible !important;}
.ctl-steps{display:flex;gap:8px;flex-wrap:wrap;}
.ctl-steps button{display:flex;align-items:center;gap:8px;border:0;border-radius:999px;padding:10px 18px;background:rgba(255,255,255,.92);color:#1E2340;font:800 16px/1 'Inter',sans-serif;cursor:pointer;}
.ctl-steps button span{width:24px;height:24px;border-radius:50%;display:grid;place-items:center;background:#E3E6EF;font:800 14px/1 'Inter',sans-serif;}
.ctl-steps button.on{background:#1E2340;color:#fff;} .ctl-steps button.on span{background:#C9A27A;color:#1E2340;}
.ctl-next{display:flex;justify-content:flex-end;}
.ctl-go2{font:800 16px/1 'Inter',sans-serif !important;padding:12px 20px !important;border-radius:999px !important;border:0 !important;background:#1E2340 !important;color:#fff !important;}
@media (max-width:900px){ .ctl-grid{grid-template-columns:1fr;} .ctl-side{position:static;} }
`;
document.head.appendChild(st);
})();
