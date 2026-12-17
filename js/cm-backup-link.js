/* 🔗 LINK BACKUP: the third button on every activity's Your Task, beside 🗂 LSH CaseWorX and 📁 Case Backup Files
   The owner: the task card "should have the link back up option too with explicit instructions how to do it and the case
   file structure we set up before". 🔗 Link Backup opens a card with:
   · where the trainee's Backup Drive stands (linked, or not yet);
   · the linking, step by step (make "LSH Case Backups", Share it as Editor with the platform's address, copy its link,
     paste it here and 🔗 Link my folder): the link itself goes through the Backup Drive panel (CMDrive.linkFolder),
     so its errors and what it links are said there;
   · the firm's case folder structure, numbered and nested, from the Worker (action "standard"), never a copy here.
   Wraps CMSbTask.launch (js/cm-tool-split.js); loads after it. */
(function(){
"use strict";
if(typeof window === "undefined" || !window.CMSbTask || typeof CMSbTask.launch !== "function") return;
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const trainee = () => typeof state === "object" && !!state.traineeId && !state.isAdmin && !state.adminPreview;
const drive = () => (window.CMDrive && typeof CMDrive.status === "function" && CMDrive.status()) || null;

// the button goes inside the pair, after 📁 Case Backup Files
const before = CMSbTask.launch;
CMSbTask.launch = function(blockId){
  const html = before.apply(this, arguments);
  if(typeof html !== "string" || !/<\/span>\s*$/.test(html)) return html;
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

let isOpen = false, url = "";
function open(){ isOpen = true; if(!STD) loadStandard(); paint(); setTimeout(()=>{ const b = document.querySelector("#cmBackupLink .bkl-x"); if(b) try{ b.focus(); }catch(e){} }, 0); }
function close(){ isOpen = false; paint(); }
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
    : linked ? `<p class="bkl-status bkl-ok">✓ Your Backup Drive is linked${D.folderName ? `: <b>${E(D.folderName)}</b>` : ""}. Keep its folders exactly to the structure below; 📁 Case Backup Files opens it.</p>`
    : `<p class="bkl-status bkl-todo">Your Backup Drive isn't linked yet. It takes two minutes: follow the steps below.</p>`;
  const addr = sa ? `<code class="bkl-sa">${E(sa)}</code> <button type="button" class="bkl-mini" data-copy="${E(sa)}" onclick="CMDrive.copy(this)">📋 Copy</button>` : "the platform's address (shown in 📂 My Backup Drive)";
  const pasteBox = mine && !off && !linked ? `<div class="bkl-paste"><input type="url" aria-label="Your Google Drive folder's link" placeholder="https://drive.google.com/drive/folders/…" value="${E(url)}" oninput="CMBackupLink.input(this.value)" onkeydown="if(event.key==='Enter')CMBackupLink.link()"><button type="button" class="bkl-go" data-bkl-link onclick="CMBackupLink.link()">🔗 Link my folder</button></div><p class="bkl-msg" data-bkl-msg role="status"></p>` : "";
  host.innerHTML = `<div class="bkl-back" onclick="if(event.target===this)CMBackupLink.close()"><div class="bkl-card" role="dialog" aria-modal="true" aria-labelledby="bklTitle">
    <div class="bkl-head"><h2 id="bklTitle">🔗 Link your Backup Drive</h2><button type="button" class="bkl-x" aria-label="Close" onclick="CMBackupLink.close()">✕</button></div>
    ${status}
    <div class="bkl-cols">
      <div class="bkl-col">
        <h3>How to link it</h3>
        <ol class="bkl-steps" data-bkl-steps>
          <li>Open <a href="https://drive.google.com/drive/my-drive" target="_blank" rel="noopener noreferrer">Google Drive ↗</a> (a personal Gmail account is fine). Press <b>+ New → New folder</b> and name it exactly <b>${E(root)}</b>.</li>
          <li>Right-click the folder → <b>Share → Share</b>. In “Add people”, paste ${addr}.</li>
          <li>Set the role to <b>Editor</b> (not Viewer or Commenter) and press <b>Send</b>. The platform works in this folder only, nothing else in your Drive.</li>
          <li>Open the folder and copy its link from the browser's address bar. It looks like <code>https://drive.google.com/drive/folders/…</code></li>
          <li>Paste the link ${pasteBox ? "in the box below" : "in 📂 My Backup Drive"} and press <b>🔗 Link my folder</b>.</li>
          <li>Inside <b>${E(root)}</b>, build the firm's folders by hand, exactly as the structure shows: every folder named, numbered, nested and in order. Then press <b>✓ Check my drive</b> in 📂 My Backup Drive.</li>
          <li>From then on, each document you file in LSH CaseWorX lands in its folder here too, under the name you filed it with.</li>
        </ol>
        ${pasteBox}
      </div>
      <div class="bkl-col">
        <h3>🗂 The firm's case file structure</h3>
        ${treeHTML()}
      </div>
    </div>
    <div class="bkl-foot">${mine && !off ? `<button type="button" class="bkl-go" onclick="CMBackupLink.panel()">📂 Open My Backup Drive</button>` : ""}<button type="button" class="bkl-mini" onclick="CMBackupLink.close()">Close</button></div>
  </div></div>`;
  if(had){ const b = host.querySelector(".bkl-x"); if(b) try{ b.focus(); }catch(e){} }
}

// Escape closes it wherever the focus is (a repaint, when the structure arrives, puts the focus back on ✕)
document.addEventListener("keydown", e=>{ if(isOpen && e.key === "Escape"){ e.preventDefault(); close(); } });

window.CMBackupLink = {open, close, input, link, panel};

const st = document.createElement("style"); st.id = "cm-backup-link"; st.textContent = `
.cfx-task1 .bkl-line{margin:8px 0 0;font:700 16px/1.4 var(--font-ui,'Inter',sans-serif);}
.cfx-task1 .bkl-line a{color:#1E2340;text-decoration:underline;text-decoration-color:#DB8437;text-underline-offset:3px;}
#cmBackupLink .bkl-back{position:fixed;inset:0;z-index:10050;background:rgba(15,18,38,.55);display:flex;align-items:center;justify-content:center;padding:16px;box-sizing:border-box;}
#cmBackupLink .bkl-card{background:#fff;color:#1E2340;border-radius:14px;border-top:5px solid #DB8437;max-width:1100px;width:100%;max-height:calc(100vh - 32px);overflow:auto;padding:18px 22px;box-sizing:border-box;box-shadow:0 20px 60px rgba(0,0,0,.35);font-size:16px;}
#cmBackupLink .bkl-head{display:flex;align-items:center;justify-content:space-between;gap:12px;}
#cmBackupLink h2{margin:0;font-size:22px;color:#1E2340;}
#cmBackupLink h3{margin:0 0 8px;font-size:17px;color:#1E2340;}
#cmBackupLink .bkl-x{border:0;background:transparent;font-size:20px;cursor:pointer;color:#1E2340;padding:4px 8px;}
#cmBackupLink .bkl-status{margin:10px 0 12px;padding:8px 12px;border-radius:8px;background:#F4F5FA;font-weight:600;}
#cmBackupLink .bkl-ok{background:#E8F6EE;color:#14532D;}
#cmBackupLink .bkl-todo{background:#FDF1E6;color:#7A3E0C;}
#cmBackupLink .bkl-off{background:#FEF2F2;color:#7F1D1D;}
#cmBackupLink .bkl-cols{display:grid;grid-template-columns:1fr 1fr;gap:18px;}
@media (max-width:820px){#cmBackupLink .bkl-cols{grid-template-columns:1fr;}}
#cmBackupLink .bkl-steps{margin:0;padding-left:22px;line-height:1.5;}
#cmBackupLink .bkl-steps li{margin:0 0 7px;}
#cmBackupLink code{background:#F4F5FA;border-radius:4px;padding:1px 5px;font-size:14px;word-break:break-all;}
#cmBackupLink .bkl-paste{display:flex;gap:8px;margin-top:10px;flex-wrap:wrap;}
#cmBackupLink .bkl-paste input{flex:1 1 240px;min-width:0;padding:8px 10px;border:1px solid #C9CCDA;border-radius:8px;font-size:15px;}
#cmBackupLink .bkl-msg{margin:6px 0 0;color:#B42318;font-weight:600;font-size:15px;min-height:1em;}
#cmBackupLink .bkl-go{background:#1E2340;color:#fff;border:0;border-radius:8px;padding:8px 14px;font-weight:700;cursor:pointer;font-size:15px;}
#cmBackupLink .bkl-mini{background:#fff;color:#1E2340;border:1px solid #C9CCDA;border-radius:8px;padding:5px 10px;font-weight:700;cursor:pointer;font-size:14px;}
#cmBackupLink .bkl-root{font-size:16px;margin-bottom:4px;}
#cmBackupLink .bkl-root span{color:#5B6075;font-weight:600;font-size:14px;}
#cmBackupLink .bkl-tree{list-style:none;margin:0;padding:0;border-left:3px solid #DB8437;}
#cmBackupLink .bkl-tree li{padding-top:3px;padding-bottom:3px;}
#cmBackupLink .bkl-tree small{display:block;color:#5B6075;font-size:13px;font-weight:500;margin-left:24px;}
#cmBackupLink .bkl-note{color:#5B6075;font-weight:600;}
#cmBackupLink .bkl-foot{display:flex;justify-content:flex-end;gap:10px;margin-top:14px;}
`;
document.head.appendChild(st);
})();
