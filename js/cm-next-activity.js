/* 🧪 NEXT ACTIVITY on the dashboard, in its footer
   A row right under the day cards (never in the banner) holds a button that opens the trainee's
   next unfinished Practice Lab activity: the first activity, in the course's order (Day 1 first, each day's activities
   in the deck's order), that is not graded, submitted or logged yet, on a day the trainee may open. It opens the way
   the activity's own ▶ Start does (cmTaskLab.open), so the Practice Lab page, its Your Task and ← Back are unchanged.
   With every activity done, the button is not shown.
   Adds; changes no route, key, score or existing button. Wraps afterRender. window.cmNextActivity. */
(function(){
"use strict";
if(typeof window === "undefined" || typeof DAYS === "undefined") return;
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const cfDay = d => !!(d && d.cf && Array.isArray(d.lessons));
const blockOf = (d, li) => { const l = d && d.lessons[li]; return l && l.cf && l.cf.block; };
const title = (d, li) => { const l = d.lessons[li] || {}; return String(l.h || "").trim() || ((blockOf(d, li) || {}).title) || "the next activity"; };
// done the way the Practice Lab marks it (js/cm-task-lab.js doneOf): graded (its answers revealed), submitted or its work logged
function done(id){
  const r = (window.cmCaseFlow && typeof cmCaseFlow.record === "function" && cmCaseFlow.record()) || {};
  return !!((r.revealed || {})[id] || (r.work || {})[id] || (r.listen || {})[id]);
}
const open = id => typeof window.dayUnlocked !== "function" || state.isAdmin || window.dayUnlocked(id);

/* the next unfinished activity: {dayId, li, day, title}, or null when every one is done (or the lab isn't loaded) */
function next(){
  if(!window.cmTaskLab || typeof cmTaskLab.acts !== "function") return null;
  for(const d of DAYS){
    if(!cfDay(d) || !open(d.id)) continue;
    let acts = []; try{ acts = cmTaskLab.acts(d) || []; }catch(e){ continue; }
    for(const [li] of acts){
      const b = blockOf(d, li); if(!b || !b.id || done(b.id)) continue;
      return {dayId: d.id, li, day: d.title || d.id, title: title(d, li)};
    }
  }
  return null;
}
function go(){ const n = next(); if(n) cmTaskLab.open(n.dayId, n.li); }

function paint(){
  if(state.view !== "dashboard") return;
  const main = document.querySelector("#app main.main-dash"), grid = main && main.querySelector(".dash-main .module-grid"); if(!grid) return;
  const old = main.querySelector(".cm-next-btn"), n = next();
  if(!n){ const r = main.querySelector(".cm-next-foot"); if(r) r.remove(); return; }
  const day = String(n.day).replace(/^Case Flow /, "").split(/[:·—-]/)[0].trim();
  const html = `🧪 Next activity<span>${E(day ? day + ": " : "")}${E(n.title)}</span>`;
  if(old){ if(old.innerHTML !== html) old.innerHTML = html; return; }
  const row = document.createElement("div"); row.className = "cm-next-foot";
  const b = document.createElement("button");
  b.type = "button"; b.className = "dash-resume-btn cm-next-btn"; b.title = "Open your next unfinished Practice Lab activity";
  b.innerHTML = html; b.onclick = go;
  row.appendChild(b); grid.after(row);
}
if(!document.getElementById("cm-next-activity-css")){
  const st = document.createElement("style"); st.id = "cm-next-activity-css";
  // the day cards fill the height left on screen (js/lsh-academy-ui.js sizeCards); with the footer row they give it 52px
  const X = ":not(#lshAc):not(.lshAc1):not(.lshAc2):not(.lshAc3):not(.lshAc4)", XXX = X + X + X;
  // (js/lsh-academy-ui.js orders the column: strip 1, cards 2, feedback bar 3; this row takes the cards' order, after them)
  st.textContent = `html body .dash-main > .cm-next-foot${XXX}{display:flex;justify-content:center;padding:8px 0 0;flex:0 0 auto;order:2 !important;}`
    + `html body main.main-dash .dash-main:has(> .cm-next-foot) > .module-grid${XXX}{grid-auto-rows:minmax(max(230px, calc(var(--lsha-cardh,280px) - 52px)),auto) !important;}`;
  document.head.appendChild(st);
}
if(typeof window.afterRender === "function"){
  const __after = window.afterRender;
  window.afterRender = function(){ const r = __after.apply(this, arguments); try{ paint(); }catch(e){} return r; };
}

window.cmNextActivity = {next, go, paint};
})();
