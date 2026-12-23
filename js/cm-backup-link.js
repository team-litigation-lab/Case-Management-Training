/* 🔗 LINK BACKUP: the Backup Drive's one button on every activity's Your Task, beside 🗂 LSH CaseWorX
   The owner: the task card "should have the link back up option too with explicit instructions how to do it and the case
   file structure we set up before"; then 📁 Case Backup Files beside it "should be removed" (opening the drive is a button
   in this card now: 📂 Open my Backup Drive ↗, CMSbTask.drive), and the card "should have a submit button to grade the
   correctness or accuracy … attention to detail, following instructions, compliance and accuracy", using the whole screen.
   🔗 Link Backup opens, full screen:
   · where the trainee's Backup Drive stands (linked, or not yet);
   · the linking, step by step (make "LSH Case Backups", Share it as Editor with the platform's address, copy its link,
     paste it here and 🔗 Link my folder): the link itself goes through the Backup Drive panel (CMDrive.linkFolder),
     so its errors and what it links are said there;
   · the paste box in the foot bar, in 📂 Open my Backup Drive ↗'s place until the folder is linked (the owner: that
     button's spot "should be where trainees paste their drive links"); linked, the button is back there;
   · the firm's case folder structure, numbered and nested, from the Worker (action "standard"), never a copy here;
   · 📤 Submit for grading: the Worker reads the drive as it is (action "grade": the folders made by hand are found in it,
     worker-drive-found.js) and the result is scored here on four measures, each 0–100 (measure()):
       🎯 Accuracy                every folder of the firm's standard is there
       🔍 Attention to detail     each folder, and the linked folder itself, spelled exactly the firm's way
       📋 Following instructions  each folder nested where the standard puts it, each Day 1 document in its own folder
       ⚖️ Compliance              every file on the drive named by the firm's naming convention
     the score is their average (a measure with nothing to read yet, Compliance before a file is on the drive, is left
     out), 70% passes, as the Backup Drive does. Saved on the trainee's progress as "backup-link-grade" (every attempt
     counted), which the 🏅 Scorecard's 📂 Backup Drive reads (js/cm-scorecard.js).
   Wraps CMSbTask.launch (js/cm-tool-split.js); loads after it. */
(function(){
"use strict";
if(typeof window === "undefined" || !window.CMSbTask || typeof CMSbTask.launch !== "function") return;
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const trainee = () => typeof state === "object" && !!state.traineeId && !state.isAdmin && !state.adminPreview;
const drive = () => (window.CMDrive && typeof CMDrive.status === "function" && CMDrive.status()) || null;

// the button goes inside the pair, in place of 📁 Case Backup Files (which opens from the card: CMSbTask.drive)
const before = CMSbTask.launch;
CMSbTask.launch = function(blockId){
  let html = before.apply(this, arguments);
  if(typeof html !== "string" || !/<\/span>\s*$/.test(html)) return html;
  html = html.replace(/<button\b[^>]*\bcfx-launch-drive\b[^>]*>[\s\S]*?<\/button>/, "");
  return html.replace(/<\/span>\s*$/, `<button type="button" class="btn cfx-launch cfx-launch-link" data-bkl-open onclick="CMBackupLink.open()" title="How to link your Backup Drive, and the firm's case folder structure">🔗 Link Backup</button></span>`);
};

/* The bar keeps at most three buttons (the owner's rule, .github/scripts/slide-type.cjs). Where another add-on has already
   put a third on it (the voicemail's 🎧 Listening Check, js/cm-vm-transcribe.js), 🔗 Link Backup leaves the bar and is a
   line of text under it instead. Wrapped once every script has loaded, so this runs after all the others. */
function trimBar(html){
  if(typeof html !== "string" || html.indexOf("cfx-launch-link") < 0) return html;
  const t = document.createElement("template"); t.innerHTML = html;
  const foot = t.content.querySelector(".cfx-task-foot"), btn = foot && foot.querySelector(".cfx-launch-link");
  if(!btn || foot.querySelectorAll("button, a.btn, summary").length <= 3) return html;
  btn.remove();
  foot.insertAdjacentHTML("afterend", `<p class="bkl-line"><a href="#" data-bkl-open onclick="event.preventDefault();CMBackupLink.open()">🔗 Link your Backup Drive: the steps, and the firm's case file structure</a></p>`);
  return t.innerHTML;
}
function wrapCard(){
  if(typeof window.renderLessonCard !== "function" || window.renderLessonCard.__bkl) return;
  const card = window.renderLessonCard;
  window.renderLessonCard = function(){ return trimBar(card.apply(this, arguments)); };
  window.renderLessonCard.__bkl = true;
}
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", wrapCard, {once:true}); else wrapCard();

// the firm's standard, asked of the Worker once
let STD = null, asked = false, failed = false;
async function loadStandard(){
  if(asked) return; asked = true;
  try{
    const r = await fetch("/api/drive", {method:"POST", headers:Object.assign({"Content-Type":"application/json"}, typeof authHeaders === "function" ? authHeaders() : {}), body:JSON.stringify({action:"standard"})});
    const j = await r.json();
    if(!r.ok || !j || !j.standard) throw new Error("no standard");
    STD = j.standard;
  }catch(e){ failed = true; }
  paint();
}

let isOpen = false, url = "", opener = null, gate = "";
// (opts.gate: why it opened in an activity's place, said on top: js/cm-drive-required.js, Day 1's activities wait for the link)
function open(opts){ opener = document.activeElement; isOpen = true; gate = (opts && typeof opts.gate === "string") ? opts.gate : ""; if(!STD) loadStandard(); paint(); setTimeout(()=>{ const b = document.querySelector("#cmBackupLink .bkl-x"); if(b) try{ b.focus(); }catch(e){} }, 0); }
// (closed as the gate before a Day 1 activity, the drive still not linked: the trainee dismissed it, so the activity waiting
// on it (js/cm-drive-required.js state.pending) is dropped, never opened by itself later; once linked, it still opens)
function close(){ const R = window.cmDriveRequired;
  try{ if(gate && R && R.state && R.state.pending && (typeof R.needs !== "function" || R.needs() !== false)) R.state.pending = null; }catch(e){}
  isOpen = false; gate = ""; paint(); const o = opener; opener = null; if(o && o.isConnected && typeof o.focus === "function") try{ o.focus(); }catch(e){} }   // focus back where it was, on 🔗 Link Backup
function input(v){ url = String(v || ""); }
function link(){
  const v = String(url || "").trim();
  const msg = document.querySelector("#cmBackupLink [data-bkl-msg]");
  if(!/^https:\/\/drive\.google\.com\//i.test(v)){ if(msg) msg.textContent = "Paste the folder's link from Google Drive: it starts https://drive.google.com/drive/folders/…"; return; }
  if(!window.CMDrive) return;
  close();
  // the Backup Drive panel does the linking and says how it went
  if(typeof CMDrive.linkInput === "function") CMDrive.linkInput(v);
  if(typeof CMDrive.show === "function") CMDrive.show();
  if(typeof CMDrive.linkFolder === "function") setTimeout(()=>CMDrive.linkFolder(), 0);
}
function panel(){ close(); if(window.CMDrive && typeof CMDrive.show === "function") CMDrive.show(); }
// 📂 the drive in a new tab, inside the click itself so the browser lets it open (CMSbTask.drive: the case folder, the linked
// folder, or the Backup Drive panel to link it first; a trainer gets Google Drive)
function openDrive(){ if(typeof CMSbTask.drive !== "function") return; const D = drive(); if(trainee() && !(D && D.connected)) close(); CMSbTask.drive(); }

/* ---------- 📤 Submit for grading: four measures from the drive as the Worker read it ---------- */
const PASS = 70, KEY = "backup-link-grade";
try{ if(typeof registerPersonalKeys === "function") registerPersonalKeys([KEY]); }catch(e){}
const leaf = p => String(p || "").split("/").pop();
const pct = (a, b) => b > 0 ? Math.round(100 * Math.max(0, Math.min(a, b)) / b) : null;
/* D: the drive status (worker.js driveStatus). Each measure: {pct (null when there is nothing to read yet), issues: [text]} */
function measure(D){
  D = D || {};
  const std = D.standard || [], of = std.length, F = D.found || null, S = D.setup || {};
  const missing = (F && !D.built ? F.missing : D.lastMissing) || [];
  const here = std.filter(p => !missing.includes(p));
  const root = D.root || "LSH Case Backups", rootOk = !D.folderName || D.folderName === root;
  const names = (F && !D.built && F.names) || {}, misnamed = here.filter(p => names[p] != null && names[p] !== leaf(p));
  const misplaced = (F && !D.built && F.misplaced) || {}, filing = Array.isArray(S.filing) ? S.filing : [];
  const R = (D.naming && D.naming.report) || null;
  const acc = {pct: pct(here.length, of), issues: missing.map(p => `"${leaf(p)}" is missing${p.includes("/") ? ` from ${leaf(p.slice(0, p.lastIndexOf("/")))}` : ""}.`)};
  // (Attention to detail and Following instructions are out of the WHOLE standard: a folder missing is neither spelled nor
  // placed right, so a drive with 2 of the 16 folders can't pass on the two it has)
  const det = {pct: of ? pct(here.length - misnamed.length + (rootOk ? 1 : 0), of + 1) : 0,
    issues: (rootOk ? [] : [`The linked folder is "${D.folderName}"; the firm names it "${root}".`])
      .concat(misnamed.map(p => `"${names[p]}" should be spelled "${leaf(p)}": the numbers, spaces, hyphens and capitals count.`))};
  const badFile = filing.filter(f => !f.ok), placed = here.filter(p => !misplaced[p]);
  const ins = {pct: of ? pct(placed.length + filing.length - badFile.length, of + filing.length) : 0,
    issues: Object.keys(misplaced).map(p => `"${names[p] || leaf(p)}" is in ${misplaced[p]}; the standard keeps it in ${p.includes("/") ? leaf(p.slice(0, p.lastIndexOf("/"))) : "the top folder"}.`)
      .concat(badFile.map(f => `${f.title} is in ${f.folder}; it belongs in ${f.home}.`))};
  const checked = R && Number(R.checked) || 0, wrong = R ? Math.max(0, Number(R.wrongFiles != null ? R.wrongFiles : R.wrong) || 0) : 0;
  const badName = filing.filter(f => f.nameOk === false);
  const com = checked ? {pct: pct(checked - wrong, checked), issues: (wrong ? [`${wrong} of ${checked} file${checked === 1 ? "" : "s"} on the drive ${wrong === 1 ? "isn't" : "aren't"} named by the firm's convention (see 🏷 in 📂 My Backup Drive).`] : [])
      .concat(badName.map(f => `"${f.name}" ${f.nameWant ? `should be named "${f.nameWant}"` : "isn't named the firm's way"}.`))}
    : filing.length ? {pct: pct(filing.length - badName.length, filing.length), issues: badName.map(f => `"${f.name}" ${f.nameWant ? `should be named "${f.nameWant}"` : "isn't named the firm's way"}.`)}
    : {pct: null, issues: ["No file on the drive yet: file a document in LSH CaseWorX and its name is graded here."]};
  const m = {accuracy: acc, detail: det, instructions: ins, compliance: com};
  const got = Object.values(m).map(x => x.pct).filter(x => typeof x === "number");
  const score = got.length ? Math.round(got.reduce((a, b) => a + b, 0) / got.length) : 0;
  return {score, ok: score >= PASS, measures: m};
}
const MEASURES = [["accuracy", "🎯 Accuracy", "every folder of the firm's standard is there"], ["detail", "🔍 Attention to detail", "every name spelled exactly the firm's way"],
  ["instructions", "📋 Following instructions", "each folder nested where the standard puts it, each document in its own folder"], ["compliance", "⚖️ Compliance", "every file named by the firm's naming convention"]];

let busy = false, result = null, gradeErr = "";
async function submit(){
  if(busy) return;
  if(!trainee()){ gradeErr = "Each trainee submits their own Backup Drive, signed in as themselves."; return paint(); }
  const D0 = drive();
  if(D0 && D0.configured === false){ gradeErr = "The Backup Drive isn't switched on for this site yet."; return paint(); }
  if(D0 && !D0.connected){ gradeErr = "Link your folder first (steps 1 to 5), then build the firm's folders in it and submit."; return paint(); }
  busy = true; gradeErr = ""; paint();
  try{
    const r = await fetch("/api/drive", {method:"POST", headers:Object.assign({"Content-Type":"application/json"}, typeof authHeaders === "function" ? authHeaders() : {}), body:JSON.stringify({action:"grade", filed:[]})});
    let j = {}; try{ j = await r.json(); }catch(e){}
    if(!r.ok || !j.drive){ gradeErr = j.error || `Your Backup Drive couldn't be graded just now (${r.status}). Try again.`; }
    else {
      result = Object.assign(measure(j.drive), {at:new Date().toISOString()});
      let prev = null; try{ prev = typeof storeGet === "function" ? await storeGet(KEY) : null; }catch(e){}
      const rec = {score:result.score, ok:result.ok, at:result.at, attempts:((prev && prev.attempts) || 0) + 1, best:Math.max(result.score, (prev && prev.best) || 0),
        measures:Object.fromEntries(Object.entries(result.measures).map(([k, v]) => [k, v.pct])), issues:Object.values(result.measures).reduce((n, v) => n + (v.pct == null ? 0 : v.issues.length), 0)};
      result.attempts = rec.attempts;
      try{ if(typeof storeSet === "function") await storeSet(KEY, rec); }catch(e){}
      try{ if(window.CMDrive && typeof CMDrive.reload === "function") CMDrive.reload(); }catch(e){}
    }
  }catch(e){ gradeErr = "Your Backup Drive couldn't be reached. Check your connection, then try again."; }
  busy = false; paint();
}
function gradeHTML(){
  const rows = MEASURES.map(([k, label, what]) => {
    const x = result && result.measures[k], v = x ? x.pct : undefined;
    const cls = v == null ? "" : v >= PASS ? " is-ok" : " is-low";
    return `<li class="bkl-m${cls}" data-bkl-m="${k}"><div class="bkl-m-h"><b>${label}</b><span class="bkl-m-v">${v === undefined ? "—" : v === null ? "n/a" : v + "%"}</span></div><small>${what}</small>${x && x.issues.length ? `<ul class="bkl-m-i">${x.issues.slice(0, 6).map(t => `<li>${E(t)}</li>`).join("")}${x.issues.length > 6 ? `<li>…and ${x.issues.length - 6} more.</li>` : ""}</ul>` : ""}</li>`; }).join("");
  const top = result ? `<p class="bkl-score ${result.ok ? "is-ok" : "is-low"}" data-bkl-score>${result.score}% · ${result.ok ? "Passed" : `Below ${PASS}%: fix what is listed and submit again`}${result.attempts ? ` · attempt ${result.attempts}` : ""}</p>`
    : `<p class="bkl-note">Built your folders? Submit: your drive is read as it is now and graded on these four measures. ${PASS}% passes; submit as often as you need.</p>`;
  return `${top}${gradeErr ? `<p class="bkl-msg" data-bkl-err role="alert">${E(gradeErr)}</p>` : ""}<ul class="bkl-ms">${rows}</ul>`;
}


function treeHTML(){
  const list = (STD && STD.standard) || (drive() && drive().standard) || [];
  if(!list.length) return `<p class="bkl-note">${failed ? "The firm's structure couldn't be loaded just now. Open 📂 My Backup Drive to see it." : "Loading the firm's structure…"}</p>`;
  const root = (STD && STD.root) || (drive() && drive().root) || "LSH Case Backups", why = (STD && STD.why) || {};
  return `<div class="bkl-root">📁 <b>${E(root)}</b> <span>(the folder you link)</span></div><ul class="bkl-tree" data-bkl-tree>${list.map(p=>{
    const depth = p.split("/").length - 1, w = why[p] || "";
    return `<li style="padding-left:${12 + depth * 22}px"><span>📁 <b>${E(p.split("/").pop())}</b></span>${w ? `<small>${E(w)}</small>` : ""}</li>`;
  }).join("")}</ul>`;
}

function paint(){
  let host = document.getElementById("cmBackupLink");
  if(!isOpen){ if(host) host.remove(); return; }
  if(!host){ host = document.createElement("div"); host.id = "cmBackupLink"; document.body.appendChild(host); }
  const had = host.contains(document.activeElement) && document.activeElement !== document.body;
  const D = drive(), mine = trainee();
  const root = (STD && STD.root) || (D && D.root) || "LSH Case Backups";
  const sa = (D && D.shareWith) || (STD && STD.shareWith) || "";
  const off = (STD && STD.configured === false) || (D && D.configured === false);
  const linked = !!(D && D.connected);
  const status = !mine ? `<p class="bkl-status">Each trainee links their own Backup Drive, signed in as themselves. These are the steps they follow.</p>`
    : off ? `<p class="bkl-status bkl-off">The Backup Drive isn't switched on for this site yet. Nothing else in the course is blocked; the steps are here for when it is.</p>`
    : linked ? `<p class="bkl-status bkl-ok">✓ Your Backup Drive is linked${D.folderName ? `: <b>${E(D.folderName)}</b>` : ""}. Keep its folders exactly to the structure below, then 📤 Submit for grading.</p>`
    : `<p class="bkl-status bkl-todo">Your Backup Drive isn't linked yet. It takes two minutes: follow the steps below.</p>`;
  const addr = sa ? `<code class="bkl-sa">${E(sa)}</code> <button type="button" class="bkl-mini" data-copy="${E(sa)}" onclick="CMDrive.copy(this)">📋 Copy</button>` : "the platform's address (shown in 📂 My Backup Drive)";
  // the paste box sits in the foot bar, where 📂 Open my Backup Drive ↗ is once the folder is linked (the owner: that spot
  // "should be where trainees paste their drive links"), so it is always in view however long the steps run
  const pasteBox = mine && !off && !linked ? `<div class="bkl-paste"><label for="bklUrl">🔗 Paste your Drive folder's link</label><input id="bklUrl" type="url" placeholder="https://drive.google.com/drive/folders/…" value="${E(url)}" oninput="CMBackupLink.input(this.value)" onkeydown="if(event.key==='Enter')CMBackupLink.link()"><button type="button" class="bkl-go" data-bkl-link onclick="CMBackupLink.link()">🔗 Link my folder</button><span class="bkl-msg" data-bkl-msg role="status"></span></div>` : "";
  host.innerHTML = `<div class="bkl-back" onclick="if(event.target===this)CMBackupLink.close()"><div class="bkl-card" role="dialog" aria-modal="true" aria-labelledby="bklTitle">
    <div class="bkl-head"><h2 id="bklTitle">🔗 Link your Backup Drive</h2><button type="button" class="bkl-x" aria-label="Close" onclick="CMBackupLink.close()">✕</button></div>
    ${gate && mine && !off && !linked ? `<p class="bkl-gate" data-bkl-gate role="alert">🔒 ${E(gate)}</p>` : ""}${status}
    <div class="bkl-cols">
      <div class="bkl-col">
        <h3>How to link it</h3>
        <ol class="bkl-steps" data-bkl-steps>
          <li>Open <a href="https://drive.google.com/drive/my-drive" target="_blank" rel="noopener noreferrer">Google Drive ↗</a> (a personal Gmail account is fine). Press <b>+ New → New folder</b> and name it exactly <b>${E(root)}</b>.</li>
          <li>Right-click the folder → <b>Share → Share</b>. In “Add people”, paste ${addr}.</li>
          <li>Set the role to <b>Editor</b> (not Viewer or Commenter) and press <b>Send</b>. The platform works in this folder only, nothing else in your Drive.</li>
          <li>Open the folder and copy its link from the browser's address bar. It looks like <code>https://drive.google.com/drive/folders/…</code></li>
          <li>Paste the link ${pasteBox ? "in the box at the bottom of this window" : "in 📂 My Backup Drive"} and press <b>🔗 Link my folder</b>.</li>
          <li>Inside <b>${E(root)}</b>, build the firm's folders by hand, exactly as the structure shows: every folder named, numbered, nested and in order. Then press <b>📤 Submit for grading</b>: it is graded on accuracy, attention to detail, following instructions and compliance.</li>
          <li>From then on, each document you file in LSH CaseWorX lands in its folder here too, under the name you filed it with.</li>
        </ol>
      </div>
      <div class="bkl-col">
        <h3>🗂 The firm's case file structure</h3>
        ${treeHTML()}
      </div>
      <div class="bkl-col bkl-grade" data-bkl-grade>
        <h3>📤 Submit for grading</h3>
        ${gradeHTML()}
      </div>
    </div>
    <div class="bkl-foot">${pasteBox || `<button type="button" class="bkl-mini bkl-drive" onclick="CMBackupLink.openDrive()" title="Open your case's Backup Drive folder in a new tab">📂 Open my Backup Drive ↗</button>`}${mine && !off ? `<button type="button" class="bkl-mini bkl-panel" onclick="CMBackupLink.panel()">⚙️ Backup Drive panel</button>` : ""}<button type="button" class="bkl-go bkl-submit" data-bkl-submit onclick="CMBackupLink.submit()" ${busy ? "disabled" : ""}>${busy ? "Grading…" : "📤 Submit for grading"}</button><button type="button" class="bkl-mini" onclick="CMBackupLink.close()">Close</button></div>
  </div></div>`;
  if(had){ const b = host.querySelector(".bkl-x"); if(b) try{ b.focus(); }catch(e){} }
}

// Escape closes it wherever the focus is (a repaint, when the structure arrives, puts the focus back on ✕)
document.addEventListener("keydown", e=>{
  if(!isOpen) return;
  if(e.key === "Escape"){ e.preventDefault(); close(); return; }
  if(e.key !== "Tab") return;   // a modal dialog: Tab cycles inside it, never onto the page behind
  const f = [...document.querySelectorAll("#cmBackupLink .bkl-card a[href], #cmBackupLink .bkl-card button:not([disabled]), #cmBackupLink .bkl-card input, #cmBackupLink .bkl-card [tabindex]:not([tabindex='-1'])")].filter(x => x.offsetParent !== null);
  if(!f.length) return;
  const first = f[0], last = f[f.length - 1], a = document.activeElement, inside = a && a.closest && a.closest("#cmBackupLink");
  if(e.shiftKey && (a === first || !inside)){ e.preventDefault(); last.focus(); }
  else if(!e.shiftKey && (a === last || !inside)){ e.preventDefault(); first.focus(); }
});

window.CMBackupLink = {open, close, input, link, panel, openDrive, submit, measure};

const st = document.createElement("style"); st.id = "cm-backup-link"; st.textContent = `
.cfx-task1 .bkl-line{margin:8px 0 0;font:700 16px/1.4 var(--font-ui,'Inter',sans-serif);}
.cfx-task1 .bkl-line a{color:#1E2340;text-decoration:underline;text-decoration-color:#DB8437;text-underline-offset:3px;}
/* the whole screen (the owner: "maximize the spaces as well full width"), the buttons in one bar at its foot, always in view */
#cmBackupLink .bkl-back{position:fixed;inset:0;z-index:10050;background:rgba(15,18,38,.55);display:flex;padding:10px;box-sizing:border-box;}
#cmBackupLink .bkl-card{background:#fff;color:#1E2340;border-radius:14px;border-top:5px solid #DB8437;width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;padding:14px 22px 12px;box-sizing:border-box;box-shadow:0 20px 60px rgba(0,0,0,.35);font-size:16px;font-weight:700;}
#cmBackupLink .bkl-cols{flex:1 1 auto;min-height:0;}
#cmBackupLink .bkl-col{min-height:0;overflow:auto;padding-right:4px;}
#cmBackupLink .bkl-head{display:flex;align-items:center;justify-content:space-between;gap:12px;}
#cmBackupLink h2{margin:0;font-size:24px;font-weight:900;color:#1E2340;}
#cmBackupLink h3{margin:0 0 8px;font-size:18px;font-weight:900;color:#1E2340;}
#cmBackupLink .bkl-x{border:0;background:transparent;font-size:20px;cursor:pointer;color:#1E2340;padding:4px 8px;}
#cmBackupLink .bkl-status{margin:10px 0 12px;padding:8px 12px;border-radius:8px;background:#ECEEF6;color:#1E2340;border-left:5px solid #1E2340;font-weight:800;}
#cmBackupLink .bkl-ok{background:#E8F6EE;color:#14532D;}
#cmBackupLink .bkl-todo{background:#FDF1E6;color:#7A3E0C;}
#cmBackupLink .bkl-off{background:#FEF2F2;color:#7F1D1D;}
#cmBackupLink .bkl-gate{margin:10px 0 0;padding:10px 14px;border-radius:8px;background:#1E2340;color:#fff;border-left:6px solid #DB8437;font-size:18px;font-weight:900;}
#cmBackupLink .bkl-cols{display:grid;grid-template-columns:1.1fr 1fr 1fr;gap:20px;}
@media (max-width:1100px){#cmBackupLink .bkl-cols{grid-template-columns:1fr 1fr;}#cmBackupLink .bkl-grade{grid-column:1 / -1;}}
@media (max-width:760px){#cmBackupLink .bkl-card{overflow:auto;}#cmBackupLink .bkl-cols{grid-template-columns:1fr;}#cmBackupLink .bkl-col{overflow:visible;}}
#cmBackupLink .bkl-steps{margin:0;padding-left:22px;line-height:1.5;color:#1E2340;font-weight:700;}
#cmBackupLink .bkl-steps b{font-weight:900;}
#cmBackupLink .bkl-steps li{margin:0 0 7px;}
#cmBackupLink code{background:#ECEEF6;color:#1E2340;font-weight:700;border-radius:4px;padding:1px 5px;font-size:14px;word-break:break-all;}
#cmBackupLink .bkl-paste{display:flex;align-items:center;gap:8px;flex:1 1 520px;flex-wrap:wrap;margin-right:auto;}
#cmBackupLink .bkl-paste label{font-size:16px;font-weight:800;color:#1E2340;white-space:nowrap;}
#cmBackupLink .bkl-paste input{flex:1 1 260px;min-width:0;padding:9px 12px;border:2px solid #1E2340;border-radius:8px;font-size:16px;font-weight:700;color:#1E2340;}
#cmBackupLink .bkl-paste input:focus{outline:3px solid #DB8437;outline-offset:1px;}
#cmBackupLink .bkl-msg{flex:1 1 100%;margin:0;color:#B42318;font-weight:700;font-size:16px;}
#cmBackupLink .bkl-msg:empty{display:none;}
#cmBackupLink .bkl-go{background:#1E2340;color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;font-size:15px;}
#cmBackupLink .bkl-mini{background:#fff;color:#1E2340;border:2px solid #1E2340;border-radius:8px;padding:5px 10px;font-weight:700;cursor:pointer;font-size:14px;}
#cmBackupLink .bkl-root{font-size:17px;font-weight:900;margin-bottom:4px;}
#cmBackupLink .bkl-root span{color:#2E3350;font-weight:700;font-size:16px;}
#cmBackupLink .bkl-tree{list-style:none;margin:0;padding:0;border-left:3px solid #DB8437;}
#cmBackupLink .bkl-tree li{padding-top:3px;padding-bottom:3px;font-weight:900;color:#1E2340;}
#cmBackupLink .bkl-tree small{display:block;color:#2E3350;font-size:16px;font-weight:700;margin-left:24px;}
#cmBackupLink .bkl-note{color:#2E3350;font-weight:700;}
#cmBackupLink .bkl-foot{display:flex;justify-content:flex-end;align-items:center;flex-wrap:wrap;gap:10px;margin-top:10px;padding-top:10px;border-top:1px solid #E4E6EF;}
#cmBackupLink .bkl-foot .bkl-mini,#cmBackupLink .bkl-foot .bkl-go{white-space:nowrap;font-size:16px;padding:9px 16px;}
#cmBackupLink .bkl-go:disabled{opacity:.6;cursor:wait;}
#cmBackupLink .bkl-submit{background:#A85A17;}
#cmBackupLink .bkl-submit:hover:not(:disabled){background:#1E2340;}
#cmBackupLink .bkl-ms{list-style:none;margin:8px 0 0;padding:0;display:grid;gap:8px;}
#cmBackupLink .bkl-m{border:1px solid #C9CCDA;border-left:5px solid #1E2340;font-weight:900;color:#1E2340;border-radius:10px;padding:8px 12px;}
#cmBackupLink .bkl-m.is-ok{border-left-color:#16A34A;}
#cmBackupLink .bkl-m.is-low{border-left-color:#DC2626;}
#cmBackupLink .bkl-m-h{display:flex;justify-content:space-between;gap:10px;}
#cmBackupLink .bkl-m-v{font-size:18px;font-weight:900;}
#cmBackupLink .bkl-m small{display:block;color:#2E3350;font-size:16px;font-weight:700;}
#cmBackupLink .bkl-m-i{margin:6px 0 0;padding-left:18px;font-size:16px;font-weight:700;color:#7F1D1D;}
#cmBackupLink .bkl-score{margin:0;padding:8px 12px;border-radius:8px;font-size:18px;font-weight:900;}
#cmBackupLink .bkl-score.is-ok{background:#E8F6EE;color:#14532D;}
#cmBackupLink .bkl-score.is-low{background:#FEF2F2;color:#7F1D1D;}
`;
document.head.appendChild(st);
})();
