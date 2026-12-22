/* 📂 The Backup Drive, required on Day 1, and who has linked it on the 🏅 Scorecard

   The owner: "the drive links should be set up too". Where the Backup Drive is switched on (the Worker's driveStatus:
   CMDrive.status().configured), a trainee links their folder before Day 1's practical activities open:
   · opening one of Day 1's activities (the 🧪 Practice Lab page: the deck card's ▶ Start, 🧪 Practice's tiles, the lab's
     side list, Next activity …, all through cmTaskLab.open / openView / start and cmCaseFlow.openBlock) while the
     trainee's drive isn't linked opens 🔗 Link Backup (js/cm-backup-link.js) instead, with the line "Link your Backup
     Drive first: every practical activity files to it" on top; once the folder is linked, the activity opens by itself;
   · Day 1's own Backup Drive set-up activity (d1m1-drive) always opens: it is where they link;
   · never a trainer, a trainer's 👁 Trainee view, or a site where the Backup Drive isn't switched on; and while the
     drive's status is still loading the activity opens, and once the status says the drive isn't linked the trainee is
     brought back to 🔗 Link Backup (the activity opens again by itself once linked).
   The 🏅 Scorecard's 🏅 Scores (js/cm-batch-sheet.js scoresSheet) shows a 📂 Drive link column: "✓ Linked: <folder> ↗"
   (the folder, opened in Google Drive) or "✗ Not linked", from the trainers' Backup Drive report (index.html
   loadDriveReports, /api/drive reportAll: connected, folder, rootUrl), only where the Backup Drive is switched on.
   window.cmDriveRequired: {needs, gated, column, cell, state}. */
(function(){
"use strict";
if(typeof window === "undefined" || typeof document === "undefined") return;
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const SETUP = "d1m1-drive";   // Day 1's Backup Drive set-up: where the folder is linked
const LINE = "Link your Backup Drive first: every practical activity files to it.";
const trainee = () => typeof state === "object" && !!state.traineeId && !state.isAdmin && !state.adminPreview;
const drive = () => (window.CMDrive && typeof CMDrive.status === "function" && CMDrive.status()) || null;
const S = {pending: null, timer: 0, until: 0, std: null, stdAsked: false, repAsked: 0};

/* true: must link first · false: go ahead · null: not known yet (the drive's status still loading) */
function needs(){
  if(!trainee()) return false;
  const D = drive();
  if(!D) return null;
  if(D.notTrainee || D.configured !== true) return false;
  return !D.connected;
}
function blockOf(dayId, li){
  const d = typeof DAYS !== "undefined" ? DAYS.find(x => x.id === dayId) : null, l = d && d.lessons && d.lessons[li];
  return d && d.cf && l && l.cf && l.cf.block ? {d, b: l.cf.block} : null;
}
/* one of Day 1's practical activities, other than its Backup Drive set-up */
function gated(dayId, li){ const x = blockOf(dayId, li); return !!(x && x.d.cf.n === 1 && x.b.kind === "activity" && x.b.id !== SETUP); }

function watch(){
  clearInterval(S.timer);
  S.timer = setInterval(() => {
    if(!S.pending || Date.now() > S.until){ clearInterval(S.timer); S.pending = null; return; }
    if(needs() !== false) return;
    const p = S.pending; S.pending = null; clearInterval(S.timer);
    try{ if(window.CMBackupLink && typeof CMBackupLink.close === "function" && document.getElementById("cmBackupLink")) CMBackupLink.close(); }catch(e){}
    try{ if(window.CMDrive && typeof CMDrive.close === "function") CMDrive.close(); }catch(e){}
    if(typeof window.toast === "function") window.toast("✓ Your Backup Drive is linked: the activity opens.");
    p();
  }, 700);
}
function block(go){
  S.pending = go; S.until = Date.now() + 15 * 60000;
  if(window.CMBackupLink && typeof CMBackupLink.open === "function") CMBackupLink.open({gate: LINE});
  else if(window.CMDrive && typeof CMDrive.show === "function") CMDrive.show();
  watch();
}
/* go (the opening itself) runs now, or once the drive is linked */
function guard(dayId, li, go){
  if(!gated(dayId, li)) return go();
  const n = needs();
  if(n === false) return go();
  if(n === null){
    // (the drive's status not read yet: the activity opens now, and the status is asked for; if it says the drive isn't
    // linked, the trainee is brought back from the activity to 🔗 Link Backup, and the activity opens again once linked)
    // (js/cm-drive.js reads the status itself as the trainee signs in: it is waited for here, never read again, so nothing
    // this page shows of the drive is redrawn under the trainee)
    const r = go();
    const p = new Promise(res => { let k = 0; const t = setInterval(() => { if(needs() !== null || ++k > 40){ clearInterval(t); res(); } }, 300); });
    p.then(() => { if(needs() !== true) return;
      const t = typeof state === "object" && state.taskLab;
      if(t && t.dayId === dayId && t.li === li){ const back = Object.assign({}, t); state.taskLab = null; if(typeof render === "function") render();
        block(() => window.cmTaskLab && cmTaskLab.open(back.dayId, back.li, back.part)); } });
    return r;
  }
  block(go);
  return false;
}

/* ---------- every way into an activity's page ---------- */
function wrap(){
  const L = window.cmTaskLab;
  if(L && !L.__dreq){
    const open = L.open, openView = L.openView, start = L.start;
    L.open = function(dayId, li){ const a = arguments; return guard(dayId, li, () => open.apply(L, a)); };
    if(typeof openView === "function") L.openView = function(id, view){
      const a = arguments;
      for(const d of (typeof DAYS !== "undefined" ? DAYS : [])){ if(!d.cf || !Array.isArray(d.lessons)) continue;
        const li = d.lessons.findIndex(l => l && l.cf && l.cf.block && l.cf.block.id === id);
        if(li >= 0){ if(gated(d.id, li) && needs() !== false) return guard(d.id, li, () => openView.apply(L, a)); break; } }
      return openView.apply(L, a);
    };
    if(typeof start === "function") L.start = function(){
      const d = typeof DAYS !== "undefined" ? DAYS.find(x => x.id === state.dayId) : null, sl = d && typeof buildDaySlides === "function" ? buildDaySlides(d)[state.lessonSlide || 0] : null;
      const a = arguments; if(d && sl && sl.lessonIndex != null) return guard(d.id, sl.lessonIndex, () => start.apply(L, a));
      return start.apply(L, a);
    };
    L.__dreq = true;
  }
  const C = window.cmCaseFlow;
  if(C && typeof C.openBlock === "function" && !C.openBlock.__dreq){
    const ob = C.openBlock;
    C.openBlock = function(dayId, li){ const a = arguments; const x = blockOf(dayId, li);
      return x && x.b.kind === "activity" ? guard(dayId, li, () => ob.apply(C, a)) : ob.apply(C, a); };
    C.openBlock.__dreq = true;
  }
  // (an activity's page drawn by any other way, a saved view: the Practice hub instead, and the window to link it)
  if(typeof window.renderPracticeHub === "function" && !window.renderPracticeHub.__dreq){
    const hub = window.renderPracticeHub;
    window.renderPracticeHub = function(){
      const t = typeof state === "object" && state.taskLab;
      if(t && gated(t.dayId, t.li) && needs() === true){ const back = Object.assign({}, t); state.taskLab = null;
        setTimeout(() => block(() => window.cmTaskLab && cmTaskLab.open(back.dayId, back.li, back.part)), 0); }
      return hub.apply(this, arguments);
    };
    window.renderPracticeHub.__dreq = true;
  }
}
wrap(); document.addEventListener("DOMContentLoaded", wrap); window.addEventListener("load", wrap);

/* ---------- 🏅 Scores: the 📂 Drive link column ---------- */
const isAdmin = () => typeof state === "object" && !!state.isAdmin;
function askStandard(){
  if(S.stdAsked) return; S.stdAsked = true;
  fetch("/api/drive", {method: "POST", headers: Object.assign({"Content-Type": "application/json"}, typeof authHeaders === "function" ? authHeaders() : {}), body: JSON.stringify({action: "standard"})})
    .then(r => r.json()).then(j => { S.std = j && j.standard ? j.standard : {configured: false}; }).catch(() => { S.std = {configured: false}; })
    .then(() => { if(S.std.configured && typeof render === "function" && !(typeof isTyping === "function" && isTyping())) render(); });
}
function askReports(){
  // (the trainers' report, read again once a minute at most: index.html loadDriveReports keeps to that itself)
  if(typeof window.loadDriveReports !== "function" || state.driveReportsLoading || Date.now() - S.repAsked < 30000) return;
  S.repAsked = Date.now(); const was = state.driveReportsAt;
  Promise.resolve(window.loadDriveReports(false)).catch(() => {}).then(() => { if(state.driveReportsAt === was) return; if(/^(scorecard|admin)$/.test(state.view || "") && typeof render === "function" && !(typeof isTyping === "function" && isTyping())) render(); });
}
/* is the column shown: a trainer, on a site where the Backup Drive is switched on */
function column(){
  if(!isAdmin()) return false;
  if(!S.std){ askStandard(); return false; }
  return !!S.std.configured;
}
function cell(r){
  askReports();
  const rep = ((state.driveReports || {})[r && r.id]) || null;
  if(!rep) return {v: state.driveReportsAt ? "Not linked" : "…", f: state.driveReportsAt ? "No Backup Drive linked yet" : "Reading the Backup Drive report…", cls: "bsd-cell", html: state.driveReportsAt ? `<span class="bsd-no">✗ Not linked</span>` : `<span class="bsd-wait">…</span>`};
  if(!rep.connected) return {v: "Not linked", f: "No Backup Drive folder linked yet: Day 1's practical activities wait for it", cls: "bsd-cell", html: `<span class="bsd-no">✗ Not linked</span>`};
  const name = rep.folder || "the folder", url = rep.rootUrl || "";
  const f = `Linked: ${name}${rep.email ? ` (${rep.email})` : ""}${rep.connectedAt ? ` · since ${new Date(rep.connectedAt).toLocaleDateString()}` : ""}${rep.linkedBy ? ` · linked by ${rep.linkedBy}` : ""}`;
  return {v: `Linked: ${name}${url ? " " + url : ""}`, f, cls: "bsd-cell",
    html: url ? `<a class="bsd-ok" href="${E(url)}" target="_blank" rel="noopener noreferrer" onclick="event.stopPropagation()" title="${E(f)} · opens in Google Drive">✓ Linked: <b>${E(name)}</b> ↗</a>` : `<span class="bsd-ok">✓ Linked: <b>${E(name)}</b></span>`};
}

window.cmDriveRequired = {needs, gated, column, cell, line: LINE, state: S};

const css = document.createElement("style"); css.id = "cm-drive-required";
css.textContent = `
.gs td.bsd-cell{white-space:nowrap;font:700 16px/1.3 'Inter',Arial,sans-serif;}
.gs td.bsd-cell .bsd-ok{color:#0B5D1E;text-decoration:none;font-weight:800;}
.gs td.bsd-cell a.bsd-ok:hover{text-decoration:underline;text-decoration-color:#DB8437;}
.gs td.bsd-cell .bsd-ok b{font-weight:900;color:#1E2340;display:inline-block;max-width:200px;overflow:hidden;text-overflow:ellipsis;vertical-align:bottom;}
.gs td.bsd-cell .bsd-no{color:#A50E0E;font-weight:800;}
.gs td.bsd-cell .bsd-wait{color:#5F6368;}
`;
document.head.appendChild(css);
})();
