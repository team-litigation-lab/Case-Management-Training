/* 📂 THE BACKUP CHIP ON EACH DAY CARD: the day's Backup Drive score, there on the dashboard without opening anything
   The owner: "The back up drive should also be automatically checked and should have the scores showing in the dashboard
   automatically based on what is expected to be filed on a specific day of training."
   The Worker grades the Backup Drive by itself (every hour for a drive with something new, every night for all:
   worker-drive-work.js), each day against what the course expects filed by then (worker-drive-filings.js), and keeps the
   grade on the trainee's progress ("drive-grades"). Each Case Flow day card shows it as one chip under the day's theme:
       📂 Backup 85%                         the day's 📂 Backup score
       📂 still to do: 3 of 8 filed          a day still open with documents not on the Drive yet (they count 0 meanwhile)
   Clicking it opens 🏅 My Performance at 📂 Backup Grading, that day open (js/cm-grade-cards.js). Nothing is shown for a
   day with no Backup grade yet. Read from the trainee's drive status when their page has it (js/cm-drive.js), else from the
   progress copy the Worker wrote: no request of its own beyond reading that saved copy once.
   window.cmDriveChip: {html, of, open}. */
(function(){
"use strict";
if(typeof window === "undefined" || typeof document === "undefined" || typeof moduleCard !== "function") return;
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const fin = v => typeof v === "number" && isFinite(v);
const trainee = () => typeof state === "object" && !!state.traineeId && (!state.isAdmin || !!state.adminPreview);
let SAVED = null, asked = 0;
function readSaved(){
  if(typeof storeGet !== "function" || Date.now() - asked < 30000) return;
  asked = Date.now();
  Promise.resolve(storeGet("drive-grades")).then(g => { const was = JSON.stringify(SAVED); SAVED = g && typeof g === "object" ? g : null;
    if(JSON.stringify(SAVED) !== was) redraw(); }).catch(() => {});
}
function redraw(){ if(typeof state === "object" && state.view === "dashboard" && typeof render === "function" && !(typeof isTyping === "function" && isTyping())) render(); }
/* Day n's Backup grade: {score, filings} or null (the drive status first: it is the freshest) */
function of(n){
  const D = window.CMDrive && typeof CMDrive.status === "function" ? CMDrive.status() : null, k = String(n);
  const g = D && D.grades ? (D.grades[n] || D.grades[k]) : null;
  if(g && fin(g.score)) return {score: g.score, filings: g.filings || null};
  const s = SAVED ? (SAVED[n] || SAVED[k]) : null;
  return s && fin(s.score) ? {score: s.score, filings: s.filings || null} : null;
}
function html(n){
  const g = of(n); if(!g) return "";
  const f = g.filings, todo = f && f.open && f.todo > 0;
  const text = todo ? `📂 still to do: <b>${E(f.filed)} of ${E(f.total)}</b> filed` : `📂 Backup <b>${E(g.score)}%</b>`;
  const tone = todo ? "cm-ddc-todo" : g.score >= 85 ? "cm-ddc-hi" : g.score >= 70 ? "cm-ddc-mid" : "cm-ddc-lo";
  const tip = `Day ${n}'s Backup Drive score: ${g.score}%${f ? ` · ${f.filed} of the ${f.total} documents due that day on your Drive${f.todo ? `, ${f.todo} still to do` : ""}${f.at ? ` · checked ${new Date(f.at).toLocaleString()}` : ""}` : ""}. Click for the rubric.`;
  return `<span class="cm-ddc ${tone}" role="button" tabindex="0" data-day="${E(n)}" title="${E(tip)}" onclick="event.stopPropagation();cmDriveChip.open(${Number(n)})" onkeydown="if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();cmDriveChip.open(${Number(n)})}">${text}</span>`;
}
/* 🏅 My Performance at 📂 Backup Grading, Day n open (the card is drawn once the trainee's records are read) */
function open(n){
  // (kept for the card's redraws: the records read after it is first drawn redraw it, and it then opens this day, not the last)
  window.cmGcBackupDay = Number(n);
  if(typeof goto === "function") goto("scorecard");
  const t0 = Date.now();
  (function seek(){
    const sec = document.querySelector('section.gc-sec[data-gc="backup"]'), day = sec && sec.querySelector(`details.gc-day[data-day="${Number(n)}"]`);
    if(day){ day.open = true; day.scrollIntoView({block: "start", behavior: "smooth"}); return; }
    if(sec && Date.now() - t0 > 3000){ sec.scrollIntoView({block: "start"}); return; }
    if(Date.now() - t0 < 10000) setTimeout(seek, 250);
  })();
}
const __card = moduleCard;
moduleCard = window.moduleCard = function(d){
  const out = __card.apply(this, arguments);
  if(!d || !d.cf || !d.cf.n || !trainee()) return out;
  readSaved();
  const chip = html(d.cf.n); if(!chip) return out;
  const t = document.createElement("template"); t.innerHTML = String(out).trim();
  const card = t.content.firstElementChild, body = card && card.querySelector(":scope > .module-body"); if(!body) return out;
  // (a row of its own under the day's theme, never inside it: the theme keeps its height, and the card grows by the row)
  body.insertAdjacentHTML("afterend", `<div class="cm-ddc-row">${chip}</div>`);
  return card.outerHTML;
};
window.addEventListener("cm-drive-graded", () => { asked = 0; readSaved(); redraw(); });
window.cmDriveChip = {html, of, open};

const X = ":not(#lshAc):not(.lshAc1):not(.lshAc2):not(.lshAc3):not(.lshAc4)".repeat(4);
const st = document.createElement("style"); st.id = "cm-drive-day-chip"; st.textContent = `
html body .dash-main .module-card > .cm-ddc-row{display:flex;justify-content:center;flex:0 0 auto;width:100%;margin:2px 0 6px;}
html body .dash-main .module-card.mc-clean:has(> .cm-ddc-row) > .module-body${X}{min-height:88px !important;flex:1 0 auto !important;}   /* the theme whole, three lines (above js/lsh-academy-ui.js's own rule) */
html body .dash-main .module-card .cm-ddc{display:inline-block;max-width:calc(100% - 16px);box-sizing:border-box;padding:3px 10px;border-radius:999px;border:2px solid #1E2340;background:#fff;
  color:#1E2340;font:800 16px/1.25 'Inter',Arial,sans-serif;text-align:center;cursor:pointer;white-space:normal;}
html body .dash-main .module-card .cm-ddc b{font-weight:900;}
html body .dash-main .module-card .cm-ddc:hover,html body .dash-main .module-card .cm-ddc:focus-visible{background:#1E2340;color:#fff;outline:none;}
html body .dash-main .module-card .cm-ddc.cm-ddc-todo{border-color:#DB8437;background:#FFF4E8;color:#8A4B0F;}
html body .dash-main .module-card .cm-ddc.cm-ddc-hi{border-color:#1E8E3E;color:#0B5D1E;}
html body .dash-main .module-card .cm-ddc.cm-ddc-mid{border-color:#DB8437;color:#8A4B0F;}
html body .dash-main .module-card .cm-ddc.cm-ddc-lo{border-color:#D93025;color:#A50E0E;}
`;
document.head.appendChild(st);
})();
