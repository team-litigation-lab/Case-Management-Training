/* ============================================================
   📄 CASE OUTPUT SUMMARY: Admin → 🏅 Scorecard → 📄 Case Output Summary (js/cm-admin-shell.js OWN.caseoutput), for trainers

   The owner: "where is my case output summary for the trainers? It should be a button beside Feedback rubric". One page,
   a card per scored trainee, of the case output they produced on John Doe's file, Case Flow day by day. Every number is
   the 🏅 Scorecard's own, read from the same records (cmScorecard.rows(): each trainee's context {rec, cf, data, fb}), so
   the summary and the Scorecard never differ:
     header        the name and batch, the current day (the last Case Flow day reached, as 🏆 Rankings' "Until Day N"), the
                   days passed (cmScorecard.kcPassed), 🏅 Open scorecard card (the trainee's card, at its 🗂 CMS section),
                   and the CMS line: the case read from LSH CaseWorX (js/cm-cms-read.js: its Case ID, client, saved date) or
                   why there is none, else the Case ID pasted (cmGradeCards.caseId) or the one the CMS reported (cms-file)
     🗂 CMS file   the day's % (cmCmsFile.compute, wrapped by js/cm-cms-read.js: core items only where the file was read)
                   and the core items missing, by name (an item still to do or at 0; a 💡 optional item is never missing)
     📤 Documents  filed / due: the day's documents in the CMS file's plan (cmCmsFile.plan, a document of a cut activity only
                   when it was filed) and the progress data "doc-filing"
     📂 Backup     the day's Backup Drive items as the Scorecard counts them (cmScorecard.dayItems .bd: the saved grade, the
                   Worker's nightly grade, a trainer's override; a passed day with no grade 0)
     🧪 Activities handed in / graded / the best AI grade of the day (cf-ai-grades: each activity's best graded attempt)
     📝 Action Plan the day's action plans (cmScorecard.dayItems .ap: the required steps the plan holds)
   Where to back-check: LSH CaseWorX (trainer → sidebar Trainer tools → 👥 Trainee Cases → search → 👁 View; 🗂 Open LSH
   CaseWorX is the course's own openTool('cms', 'tab')), 🗂 View <Case ID> in CaseWorX on each trainee whose case was read
   (openTool('cms', 'tab', 'traineeCase=<Case ID>'): CaseWorX opens 👥 Trainee Cases searched to it, read-only), and the 🗂 CMS section of the trainee's Scorecard card.
   📄 Case Output Summary beside 📐 Open the Feedback Rubric on each trainee's Scorecard card (trainers only, put there from
   this file as the card is drawn) opens this page showing that trainee alone.
   🔍 search by name, batch or id (filtered in place, kept through a redraw); ⬇ Download CSV: one row per trainee per day.
   Trainers only: the Admin screen is a trainer's, and the page draws nothing for anyone else.
   window.cmCaseOutput: {pageHtml, summary, rows, csvRows, csv, search, open}.
   ============================================================ */
(function(){
"use strict";
if(typeof window === "undefined") return;
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const fin = v => typeof v === "number" && isFinite(v);
const avg = xs => { const v = xs.map(x => x && x.pct).filter(fin); return v.length ? Math.round(v.reduce((a, b) => a + b, 0) / v.length) : null; };
const SC = () => window.cmScorecard || null;
const cfDays = () => (typeof DAYS !== "undefined" ? DAYS : []).filter(d => d && d.cf && d.cf.n);
const isAdmin = () => typeof state !== "undefined" && !!state.isAdmin;
const isPage = () => typeof state !== "undefined" && state.view === "admin" && state.adminTab === "caseoutput";
const S = {q: "", only: "", wait: 0};   // only: the one trainee a card's 📄 Case Output Summary button opened
const KICKER = "Legal Support Help · Case Management Training";
const when = t => { const d = t ? new Date(t) : null; return d && !isNaN(d) ? d.toLocaleString([], {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"}) : ""; };
const dayOnly = t => { const d = t ? new Date(t) : null; return d && !isNaN(d) ? d.toLocaleDateString() : ""; };
const tone = v => v == null ? "cos-na" : v >= 80 ? "cos-hi" : v >= 65 ? "cos-mid" : "cos-lo";
const plain = t => String(t || "").replace(/\*\*(.+?)\*\*/g, "$1").replace(/\s+/g, " ").trim();

/* ---------- where an activity is taught (the Case Flow's sequence, a registered extra's own day) ---------- */
let TAUGHT = null;
function dayOfBlock(id){
  if(!TAUGHT){ TAUGHT = {}; (((window.CM_CASE_FLOW || {}).sequence) || []).forEach(sd => (sd.phases || []).forEach(ph => (ph.blocks || []).forEach(b => { TAUGHT[b] = sd.n; }))); }
  const X = (window.CM_AIG_EXTRA || {})[id]; if(X && fin(X.n)) return X.n;
  if(TAUGHT[id]) return TAUGHT[id];
  const m = /^d(\d)/.exec(String(id || "")); return m ? +m[1] : null;
}

/* ---------- one trainee's summary, from the Scorecard's row {id, name, batch, c} ---------- */
function cmsLine(r){
  const c = r.c, R = window.cmCmsRead ? (() => { try{ return cmCmsRead.of(r.id); }catch(e){ return null; } })() : null;
  const pasted = (R && R.pastedCaseId) || (window.cmGradeCards && cmGradeCards.caseId ? (() => { try{ return cmGradeCards.caseId(c); }catch(e){ return ""; } })() : "");
  const reported = String((((c.data || {})["cms-file"]) || {}).caseId || "").trim();
  const out = {read: false, status: "", caseId: "", client: "", saved: "", readAt: "", text: ""};
  if(R && R.status === "graded"){
    Object.assign(out, {read: true, status: "graded", caseId: R.caseId || "", client: R.clientName || "", saved: dayOnly(R.updatedAt), readAt: when(R.readAt || R.at)});
    return out;
  }
  out.caseId = pasted || reported;
  out.status = R ? (R.status || "") : "unread";
  const why = window.cmCmsRead ? (() => { try{ return cmCmsRead.why(r.id); }catch(e){ return ""; } })() : "";
  out.text = R && R.status === "no-case" ? `No John Doe case in the CMS yet${R.at ? ` (read ${when(R.at)})` : ""}`
    : R && R.status === "not-found" ? "No LSH CaseWorX account found for this trainee"
    : why ? why.charAt(0).toUpperCase() + why.slice(1) : "Not read from LSH CaseWorX yet: the file is read every hour";
  return out;
}
function itemName(i){ return i.fromCms || i.doc || i.name ? plain(i.name || i.text) : plain(i.text); }
function summary(r){
  const S0 = SC(), c = r.c || {rec: {}, cf: {days: {}}, data: {}}, data = c.data || {}, rec = c.rec || {}, dp = rec.dayProgress || {};
  let cms = null; try{ cms = window.cmCmsFile ? cmCmsFile.compute(c) : null; }catch(e){ cms = null; }
  const plan = window.cmCmsFile ? (() => { try{ return cmCmsFile.plan(); }catch(e){ return {days: {}}; } })() : {days: {}};
  const filing = data["doc-filing"] || {}, aig = ((data["cf-ai-grades"] || {}).blocks) || {};
  const days = cfDays().map(d => {
    const n = d.cf.n, x = cms ? cms.days.find(y => y.n === n) : null;
    let I = {sa: [], call: [], ap: [], bd: []}; try{ if(S0 && S0.dayItems) I = S0.dayItems(c, d); }catch(e){}
    const passed = S0 && S0.kcPassed ? (() => { try{ return !!S0.kcPassed(c, d); }catch(e){ return false; } })() : false;
    const reached = !!(x && x.reached) || passed || !!dp[d.id] || !!(data["slide-progress"] || {})[d.id] || !!(data["day-progress"] || {})[d.id];
    // 🗂 the core items missing (an optional item is a tip, never missing)
    const missing = []; if(x) x.areas.forEach(a => a.items.forEach(i => { if(!i.optional && (i.pending || i.pct === 0)) missing.push({icon: a.a.icon, area: a.a.label, name: itemName(i)}); }));
    // 📤 the day's documents: due as the CMS file's plan has them (one of a cut activity only once it was filed)
    const docs = ((plan.days || {})[n] || {docs: []}).docs.filter(o => !o.old || (filing[o.id] && (filing[o.id].filed || filing[o.id].attempts > 0)));
    const filed = docs.filter(o => filing[o.id] && filing[o.id].filed).length;
    // 🧪 the day's activities handed in to the AI Grader, graded, and the best grade (each activity's best attempt)
    const acts = Object.entries(aig).filter(([id, g]) => g && dayOfBlock(id) === n && (fin(g.score) || g.handIn || g.failed));
    const graded = acts.filter(([, g]) => fin(g.score)), best = graded.length ? Math.max(...graded.map(([, g]) => g.score)) : null;
    const bd = I.bd || [], ap = I.ap || [];
    return {n, title: String(d.title || "").replace(/^Case Flow Day \d+ · /, ""), reached, passed, closed: !!(x && x.closed),
      cmsPct: x ? x.pct : null, missing, optional: (x && x.optional) || 0,
      docs: {filed, due: docs.length},
      backup: {pct: avg(bd), items: bd.length, missing: bd.some(b => b.missing), note: bd.map(b => `${String(b.name || "").replace(/^Day \d+: /, "")} ${fin(b.pct) ? b.pct + "%" : ""}${b.missing ? " (not done)" : ""}`).join(" · ")},
      acts: {handed: acts.length, graded: graded.length, best: fin(best) ? Math.round(best) : null},
      ap: {count: ap.length, pct: avg(ap), note: ap.map(a => `${String(a.name || "").replace(/^Day \d+: /, "")} ${a.pct}%`).join(" · ")}};
  });
  const current = days.filter(x => x.reached).reduce((m, x) => Math.max(m, x.n), 0);
  return {id: r.id, name: r.name || r.id, batch: r.batch || "", current, passed: days.filter(x => x.passed).length, total: days.length,
    cmsPct: cms ? cms.pct : null, cms: cmsLine(r), days};
}
const batchOf = b => typeof batchShow === "function" ? (batchShow(b) || b) : b;

/* ---------- the rows: the Scorecard's, read once and kept fresh by it ---------- */
function rows(){
  const S0 = SC(); if(!S0) return null;
  const st = S0.status ? S0.status() : {loaded: !!(S0.rows() || []).length};
  if(!st.loaded) return null;
  return (S0.rows() || []).slice().sort((a, b) => String(a.batch).localeCompare(String(b.batch)) || String(a.name).localeCompare(String(b.name)));
}
function keepFresh(){
  const S0 = SC(); if(!S0 || !S0.status) return;
  const st = S0.status();
  if(!st.loading && !st.failed && (!st.loaded || Date.now() - (st.at || 0) > 60000)) S0.reload();
  // (the Scorecard redraws only its own page: look again here while it collects the grades)
  if(S0.status().loading && S.wait < 120){ S.wait++; setTimeout(repaint, 900); } else if(!S0.status().loading) S.wait = 0;
}
function repaint(){
  if(!isPage() || typeof render !== "function") return;
  if(typeof isTyping === "function" && isTyping()){ setTimeout(repaint, 1500); return; }
  render();
}

/* ---------- the page ---------- */
const match = (s, q) => S.only ? s.id === S.only : !q || [s.name, s.batch, s.id, s.cms.caseId].some(v => String(v || "").toLowerCase().includes(q));
function cell(v, cls, title){ return `<td class="${cls || ""}"${title ? ` title="${E(title)}"` : ""}>${v}</td>`; }
function dayRows(s){
  return s.days.map(x => {
    const head = `<th scope="row" class="cos-day"><b>Day ${x.n}</b><span>${E(x.title)}</span></th>`;
    if(!x.reached) return `<tr class="cos-off">${head}<td colspan="5" class="cos-nr">Not reached yet</td></tr>`;
    const cms = x.cmsPct == null ? `<span class="cos-pill cos-na">not graded yet</span>` : `<span class="cos-pill ${tone(x.cmsPct)}">${x.cmsPct}%</span>`;
    const miss = x.missing.length ? `<b class="cos-miss">${x.missing.length} core item${x.missing.length === 1 ? "" : "s"} missing</b>` : x.cmsPct == null ? "" : `<b class="cos-ok">✓ no core item missing</b>`;
    const docs = x.docs.due ? `<b class="${x.docs.filed >= x.docs.due ? "cos-ok" : x.closed ? "cos-miss" : ""}">${x.docs.filed} / ${x.docs.due}</b> filed` : "none due";
    const bk = x.backup.items ? `<span class="cos-pill ${tone(x.backup.pct)}">${x.backup.pct}%</span>${x.backup.missing ? ` <b class="cos-miss">not done</b>` : ""}` : `<span class="cos-mut">not graded yet</span>`;
    const ac = x.acts.handed ? `<b>${x.acts.handed}</b> handed in · <b>${x.acts.graded}</b> graded${x.acts.best != null ? ` · best <span class="cos-pill ${tone(x.acts.best)}">${x.acts.best}%</span>` : ""}` : `<span class="cos-mut">none handed in</span>`;
    const ap = x.ap.count ? `<b>${x.ap.count}</b> handed in · <span class="cos-pill ${tone(x.ap.pct)}">${x.ap.pct}%</span>` : `<span class="cos-mut">none yet</span>`;
    const shown = x.missing.slice(0, 8), more = x.missing.slice(8);
    const list = x.missing.length ? `<tr class="cos-mrow"><td colspan="6"><b>🗂 Core items missing (Day ${x.n}):</b> <span class="cos-mlist">${shown.map(i => `<span class="cos-mi">${i.icon} ${E(i.name)}</span>`).join("")}</span>${more.length ? `<details class="cos-more"><summary>and ${more.length} more</summary>${more.map(i => `<span class="cos-mi">${i.icon} ${E(i.name)}</span>`).join("")}</details>` : ""}${x.optional ? ` <span class="cos-mut">· 💡 ${x.optional} optional (not graded)</span>` : ""}</td></tr>` : "";
    return `<tr data-day="${x.n}">${head}${cell(cms + (miss ? `<br>${miss}` : ""), "cos-cms")}${cell(docs, "cos-docs")}${cell(bk, "cos-bk", x.backup.note)}${cell(ac, "cos-ac")}${cell(ap, "cos-ap", x.ap.note)}</tr>${list}`;
  }).join("");
}
function cardHtml(s){
  const m = s.cms;
  const cmsTxt = m.read ? `📥 Read from LSH CaseWorX: case <b>${E(m.caseId)}</b>${m.client ? ` (${E(m.client)})` : ""}${m.saved ? ` · saved ${E(m.saved)}` : ""}${m.readAt ? ` · read ${E(m.readAt)}` : ""}`
    : `${m.caseId ? `🔗 CMS Case ID <b>${E(m.caseId)}</b> · ` : "🔗 No CMS Case ID yet · "}<span class="cos-mut">${E(m.text)}</span>`;
  // 🗂 the trainee's own case in LSH CaseWorX, opened read-only there (?traineeCase=<Case ID>: 👥 Trainee Cases, searched, 👁 View)
  const link = m.read && m.caseId ? `<button type="button" class="cos-view" data-cos-case="${E(m.caseId)}">🗂 View ${E(m.caseId)} in CaseWorX</button>` : `<span class="cos-nocase">No case in CaseWorX yet</span>`;
  return `<section class="cos-card" data-id="${E(s.id)}" data-q="${E([s.name, s.batch, s.id, m.caseId].join(" ").toLowerCase())}"${match(s, S.q) ? "" : " hidden"}>
    <div class="cos-h"><b class="cos-name">${E(s.name)}</b>${s.batch ? `<i class="cos-batch">${E(batchOf(s.batch))}</i>` : ""}
      <span class="cos-k">Current day <b>${s.current ? "Day " + s.current : "not started"}</b></span>
      <span class="cos-k">Days passed <b>${s.passed}/${s.total}</b></span>
      <span class="cos-k">🗂 CMS file <b class="${tone(s.cmsPct)}">${s.cmsPct == null ? "—" : s.cmsPct + "%"}</b></span>
      <button type="button" class="cos-open" data-cos-open="${E(s.id)}">🏅 Open scorecard card</button></div>
    <p class="cos-src">${cmsTxt} ${link}</p>
    <div class="cos-tw"><table class="cos-t"><colgroup><col class="cos-c1"><col class="cos-c2"><col class="cos-c3"><col class="cos-c4"><col class="cos-c5"><col class="cos-c6"></colgroup>
      <thead><tr><th scope="col">Day</th><th scope="col">🗂 CMS Case File</th><th scope="col">📤 Documents</th><th scope="col">📂 Backup Drive</th><th scope="col">🧪 Activities</th><th scope="col">📝 Action Plan</th></tr></thead>
      <tbody>${dayRows(s)}</tbody></table></div></section>`;
}
function banner(tools){
  return `<div class="ft-banner cmsh-banner cos-banner"><div><p class="ft-banner-k">${E(KICKER)}</p><h2>📄 Case Output Summary</h2>
    <p class="ft-banner-sub">🏅 Scorecard · Admin</p></div>${tools ? `<div class="ft-banner-ctl cos-bar">${tools}</div>` : ""}</div>`;
}
function backCheck(){
  const cw = typeof window.openTool === "function" ? `<button type="button" class="cos-cw" onclick="openTool('cms','tab')">🗂 Open LSH CaseWorX</button>` : "";
  return `<div class="cos-help"><p><b>Where to back-check a trainee's case:</b> in LSH CaseWorX, signed in as a trainer: sidebar <b>Trainer tools</b> → <b>👥 Trainee Cases</b> → search the trainee's name or Case ID → <b>👁 View</b>. ${cw}</p>
    <p>On the Scorecard: <b>🏅 Open scorecard card</b> opens the trainee's card at its <b>🗂 CMS</b> section (every item, its points, what is missing and why).</p></div>`;
}
function pageHtml(){
  if(!isAdmin()) return "";
  const S0 = SC();
  if(!S0) return banner("") + `<div class="card cmsh-empty"><p>The Scorecard is still loading. Refresh the page if this stays.</p></div>`;
  keepFresh();
  const st = S0.status ? S0.status() : {};
  const rs = rows();
  const tools = `<label class="cos-search">🔍 <input type="search" placeholder="Search a trainee" aria-label="Search a trainee by name" value="${E(S.q)}" oninput="cmCaseOutput.search(this.value)"></label>
    <button type="button" onclick="cmCaseOutput.csv()"${rs && rs.length ? "" : " disabled"}>⬇ Download CSV</button><button type="button" onclick="cmScorecard.refresh()">↻ Refresh</button>`;
  if(!rs){
    if(st.failed) return banner(tools) + `<div class="card cmsh-empty"><p>The grades couldn't be collected just now (the connection didn't answer). <button type="button" class="btn btn-navy btn-sm" onclick="cmScorecard.refresh()">↻ Try again</button></p></div>`;
    return banner(tools) + `<div class="card cmsh-empty cos-wait"><p>Collecting every trainee's case output…</p></div>`;
  }
  if(!rs.length) return banner(tools) + backCheck() + `<div class="card cmsh-empty cos-none"><p>No trainees to summarise yet: approved trainees appear here once they are on the 🏅 Scorecard.</p></div>`;
  const list = rs.map(r => { try{ return summary(r); }catch(e){ console.warn("case output", r && r.id, e); return null; } }).filter(Boolean);
  const run = window.cmCmsRead && cmCmsRead.run ? cmCmsRead.run() : null;
  const warn = run && !run.ok && run.why ? `<p class="cos-warn">⚠ The CMS couldn't be read on the last run: ${E(run.why)}</p>` : "";
  const shown = list.filter(s => match(s, S.q)).length;
  const one = S.only ? list.find(s => s.id === S.only) : null;
  const onlyBar = S.only ? `<p class="cos-only">Showing ${one ? `<b>${E(one.name)}</b>` : "one trainee"} only, from their Scorecard card. <button type="button" class="cos-all" onclick="cmCaseOutput.search('')">Show every trainee</button></p>` : "";
  return banner(tools) + backCheck() + warn + onlyBar + `<p class="cos-count" aria-live="polite">${E(`${shown} of ${list.length} trainee${list.length === 1 ? "" : "s"}`)}</p>
    <p class="cos-nomatch"${shown ? " hidden" : ""}>No trainee matches “<span>${E(S.q)}</span>”.</p>
    <div class="cos-list">${list.map(cardHtml).join("")}</div>`;
}

/* ---------- 🔍 search, in place (the input keeps its focus) ---------- */
function search(v){
  // (typing a search, or Show every trainee, leaves the one trainee a card opened)
  if(S.only){ S.only = ""; S.q = String(v || "").trim().toLowerCase(); repaint(); return; }
  S.q = String(v || "").trim().toLowerCase();
  let n = 0; const all = document.querySelectorAll(".cos-card");
  all.forEach(el => { const on = !S.q || (el.getAttribute("data-q") || "").includes(S.q); el.hidden = !on; if(on) n++; });
  const c = document.querySelector(".cos-count"); if(c) c.textContent = `${n} of ${all.length} trainee${all.length === 1 ? "" : "s"}`;
  const nm = document.querySelector(".cos-nomatch"); if(nm){ nm.hidden = !!n; const sp = nm.querySelector("span"); if(sp) sp.textContent = S.q; }
}

/* ---------- 🏅 the trainee's Scorecard card, at its 🗂 CMS section ---------- */
function open(id){
  const S0 = SC(); if(!S0 || !id) return;
  state.adminTab = "scorecards"; S0.only(id);
  let tries = 0;
  const go = () => {
    const card = [...document.querySelectorAll(".bs-pt")].find(x => x.getAttribute("data-id") === id);
    const sec = card && (card.querySelector('.gc-sec[data-gc="cms"]') || card.querySelector(".cmf-sec"));
    if(!sec){ if(++tries < 40) setTimeout(go, 400); else if(card) card.scrollIntoView({block: "start"}); return; }
    const how = sec.closest("details"); if(how) how.open = true;
    sec.scrollIntoView({behavior: "smooth", block: "start"});
  };
  setTimeout(go, 50);
}
document.addEventListener("click", e => { const b = e.target && e.target.closest && e.target.closest("[data-cos-open]"); if(b){ e.preventDefault(); open(b.getAttribute("data-cos-open")); } });
// 🗂 View <Case ID> in CaseWorX: the course's own openTool, signed in, in a tab
function viewCase(caseId){ if(caseId && typeof window.openTool === "function") window.openTool("cms", "tab", "traineeCase=" + encodeURIComponent(caseId)); }
document.addEventListener("click", e => { const b = e.target && e.target.closest && e.target.closest("[data-cos-case]"); if(b){ e.preventDefault(); viewCase(b.getAttribute("data-cos-case")); } });

/* ---------- 📄 on each trainee's 🏅 Scorecard card, beside 📐 Open the Feedback Rubric (trainers only) ----------
   The card is js/cm-scorecard.js's (its rubric profile's last row): the button is put beside the rubric link from here, as
   the card is drawn, and opens this page showing that trainee alone (forTrainee). A trainee's own card never gets it. */
function forTrainee(id){
  if(!isAdmin() || !id) return;
  const r = (rows() || []).find(x => x.id === id);
  S.only = id; S.q = r ? String(r.name || "").toLowerCase() : "";
  state.view = "admin";
  if(typeof setAdminTab === "function") setAdminTab("caseoutput"); else { state.adminTab = "caseoutput"; if(typeof render === "function") render(); }
  setTimeout(() => { const el = document.querySelector(".cos-banner"); if(el) el.scrollIntoView({block: "start"}); }, 30);
}
function decorate(root){
  if(!isAdmin() || (typeof state !== "undefined" && state.adminPreview)) return;
  (root || document).querySelectorAll(".bs-pt[data-id] .bs-pt-rlink").forEach(a => {
    if(a.parentNode.querySelector(".cos-card-btn")) return;
    const card = a.closest(".bs-pt[data-id]"), b = document.createElement("button");
    b.type = "button"; b.className = "cos-card-btn"; b.setAttribute("data-cos-for", card.getAttribute("data-id"));
    b.textContent = "📄 Case Output Summary"; b.title = "This trainee's case output, day by day";
    a.parentNode.appendChild(b);   // (at the end of the rubric link's line, after its sentence, not inside it)
  });
}
document.addEventListener("click", e => { const b = e.target && e.target.closest && e.target.closest("[data-cos-for]"); if(b){ e.preventDefault(); forTrainee(b.getAttribute("data-cos-for")); } });
const watch = () => { if(watch.on || !document.body) return; watch.on = true; decorate(document);
  new MutationObserver(ms => { if(!isAdmin()) return; if(ms.some(m => [...m.addedNodes].some(n => n.nodeType === 1 && (n.matches(".bs-pt-rlink, .bs-pt") || n.querySelector(".bs-pt-rlink"))))) decorate(document); })
    .observe(document.body, {childList: true, subtree: true}); };
if(document.readyState === "loading") document.addEventListener("DOMContentLoaded", watch); else watch();

/* ---------- ⬇ Download CSV: one row per trainee per day ---------- */
const HEAD = ["Trainee", "Batch", "Current day", "Days passed", "CMS Case ID", "Client (CMS)", "Saved (CMS)", "CMS read", "Day", "Reached", "CMS file %", "Core items missing", "Core items missing (names)",
  "Documents filed", "Documents due", "Backup Drive %", "Activities handed in", "Activities graded", "Best AI grade %", "Action plans", "Action Plan %"];
function csvRows(list){
  const out = [];
  (list || []).forEach(s => s.days.forEach(x => out.push([s.name, batchOf(s.batch), s.current ? "Day " + s.current : "Not started", `${s.passed}/${s.total}`, s.cms.caseId, s.cms.client, s.cms.saved, s.cms.read ? "Read" : s.cms.text,
    `Day ${x.n}`, x.reached ? "Yes" : "No", x.reached && x.cmsPct != null ? x.cmsPct : "", x.reached ? x.missing.length : "", x.missing.map(i => i.name).join("; "),
    x.reached ? x.docs.filed : "", x.docs.due, x.reached && x.backup.pct != null ? x.backup.pct : "", x.reached ? x.acts.handed : "", x.reached ? x.acts.graded : "", x.acts.best != null ? x.acts.best : "",
    x.reached ? x.ap.count : "", x.ap.pct != null ? x.ap.pct : ""])));
  return out;
}
function csv(){
  const rs = rows() || [], list = rs.map(r => { try{ return summary(r); }catch(e){ return null; } }).filter(Boolean).filter(s => match(s, S.q));
  const T = {title: "📄 Case Output Summary", head: HEAD, rows: csvRows(list).map(r => r.map(v => ({v})))};
  const name = `Case Output Summary${S.q ? " - " + S.q : ""}.csv`;
  if(window.cmBatchSheet && cmBatchSheet.download) return cmBatchSheet.download([T], name);
  const q = v => { const t = String(v == null ? "" : v); return `"${(/^[=+\-@\t\r]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; };
  const lines = [HEAD.map(q).join(",")].concat(T.rows.map(r => r.map(c => q(c.v)).join(",")));
  const a = document.createElement("a"); a.href = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\r\n")], {type: "text/csv"}));
  a.download = name; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
}

window.cmCaseOutput = {pageHtml, summary, rows, csvRows, csv, search, open, viewCase, forTrainee, decorate, HEAD};

const css = document.createElement("style"); css.id = "cm-case-output";
css.textContent = `
/* 📄 Case Output Summary: navy #1E2340 and orange #DB8437, bold type at least 16px */
.cos-bar{display:flex;gap:8px;flex-wrap:wrap;align-items:center;}
.cos-bar button,.cos-cw,.cos-open,.cos-view,.cos-card-btn,.cos-all{font:800 16px 'Inter',Arial,sans-serif;border:2px solid #DB8437;background:#fff;color:#1E2340;border-radius:999px;padding:6px 14px;cursor:pointer;}
.cos-bar button:disabled{opacity:.55;cursor:default;}
.cos-bar button:hover,.cos-cw:hover,.cos-open:hover,.cos-view:hover{background:#FFF3E6;}
.cos-bar button:focus-visible,.cos-cw:focus-visible,.cos-open:focus-visible,.cos-view:focus-visible,.cos-search input:focus-visible{outline:3px solid #DB8437;outline-offset:2px;}
.cos-search{display:inline-flex;align-items:center;gap:6px;font:800 16px 'Inter',Arial,sans-serif;color:#fff;}
.cos-search input{font:700 16px 'Inter',Arial,sans-serif;padding:6px 12px;border-radius:999px;border:2px solid #C9D1E6;min-width:220px;color:#1E2340;}
.cos-help{margin:0 0 10px;padding:10px 14px;border-radius:10px;background:#F4F6FB;border-left:5px solid #DB8437;font:700 16px/1.45 'Inter',Arial,sans-serif;color:#1E2340;}
.cos-help p{margin:2px 0;} .cos-cw{margin-left:6px;padding:3px 12px;}
.cos-warn{margin:0 0 10px;padding:6px 10px;border-radius:8px;background:#FEF2F2;border-left:5px solid #D93025;font:700 16px 'Inter',Arial,sans-serif;color:#7F1D1D;}
.cos-count{margin:4px 0 8px;font:800 16px 'Inter',Arial,sans-serif;color:#2E3450;}
.cos-nomatch{margin:8px 0;font:800 16px 'Inter',Arial,sans-serif;color:#7A3E0C;} .cos-nomatch[hidden],.cos-card[hidden]{display:none !important;}
.cos-card{border:1.5px solid #C9D1E6;border-radius:12px;margin:0 0 14px;background:#fff;overflow:hidden;}
.cos-h{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding:10px 14px;background:linear-gradient(135deg,#1E2340,#33406B);color:#fff;font:700 16px 'Inter',Arial,sans-serif;}
.cos-name{font:800 19px 'Poppins','Inter',Arial,sans-serif;} .cos-batch{font-style:normal;font-weight:700;color:#F6C08F;}
.cos-k{background:rgba(255,255,255,.12);border-radius:999px;padding:2px 10px;} .cos-k b{font-weight:900;}
.cos-k b.cos-hi{color:#A8E6B8;} .cos-k b.cos-mid{color:#FFD58A;} .cos-k b.cos-lo{color:#FFB4AB;}
.cos-open{margin-left:auto;padding:4px 12px;}
.cos-src{margin:0;padding:8px 14px;background:#F4F6FB;border-bottom:1px solid #DDE1EC;font:700 16px/1.45 'Inter',Arial,sans-serif;color:#1E2340;} .cos-src b{font-weight:900;}
.cos-mut{color:#475569;font-weight:700;}
.cos-view{margin-left:6px;padding:2px 12px;} .cos-nocase{margin-left:6px;color:#7A3E0C;font-weight:800;}
.cos-tw{overflow-x:auto;}
.cos-t{width:100%;border-collapse:collapse;table-layout:fixed;font:700 16px/1.4 'Inter',Arial,sans-serif;color:#1E2340;}
.cos-c1{width:17%;} .cos-c2{width:19%;} .cos-c3{width:12%;} .cos-c4{width:15%;} .cos-c5{width:21%;} .cos-c6{width:16%;}
.cos-t thead th{background:#262B45;color:#fff;font-weight:800;text-align:left;padding:7px 10px;border-bottom:3px solid #DB8437;}
.cos-t td,.cos-t tbody th{padding:7px 10px;border-top:1px solid #DDE1EC;text-align:left;vertical-align:top;overflow-wrap:anywhere;}
.cos-day b{display:block;font-weight:900;} .cos-day span{display:block;font-weight:700;color:#475569;}
.cos-nr{color:#475569;font-style:italic;}
.cos-off .cos-day b{color:#475569;}
.cos-pill{display:inline-block;font-weight:900;padding:0 9px;border-radius:999px;border:2px solid #C9D1E6;}
.cos-pill.cos-hi{background:#E6F4EA;border-color:#1E8E3E;color:#0B5D1E;} .cos-pill.cos-mid{background:#FFF4E0;border-color:#E8A400;color:#7A4B00;}
.cos-pill.cos-lo{background:#FDE8E8;border-color:#D93025;color:#A50E0E;} .cos-pill.cos-na{color:#475569;}
.cos-miss{color:#A50E0E;} .cos-ok{color:#0B5D1E;}
.cos-mrow td{background:#FFF7E6;border-top:1px dashed #F5D49A;}
.cos-mlist{display:inline;} .cos-mi{display:inline-block;margin:2px 8px 2px 0;padding:1px 9px;border-radius:8px;background:#fff;border:1px solid #F5D49A;}
.cos-more{display:inline;} .cos-more summary{display:inline;cursor:pointer;color:#B5651F;font-weight:800;}
.cos-wait p,.cos-none p{font-size:16px;}
.cos-card-btn{margin:0 0 0 10px;padding:2px 12px;font-size:16px;vertical-align:baseline;}
.cos-only{margin:0 0 8px;padding:6px 12px;border-radius:8px;background:#FFF3E6;border:1px solid #DB8437;font:700 16px 'Inter',Arial,sans-serif;color:#1E2340;} .cos-all{margin-left:6px;padding:2px 12px;}
/* (the admin screen's own paragraph and label weights are lighter: the summary keeps its type bold) */
.cmsh-screen .cos-only,.cmsh-screen .cos-help p,.cmsh-screen .cos-count,.cmsh-screen .cos-src,.cmsh-screen .cos-search,.cmsh-screen .cos-nomatch,.cmsh-screen .cos-warn{font-weight:700 !important;font-size:16px !important;}
`;
document.head.appendChild(css);
})();
