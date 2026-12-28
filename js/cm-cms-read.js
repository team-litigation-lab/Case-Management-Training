/* 🗂 John Doe's file as the CMS holds it: the Worker's hourly read (worker-cms-file.js), on the 🗂 CMS Case File grade

   The Worker reads every trainee's John Doe case from LSH CaseWorX every hour and grades it against what a correct file
   holds by each Case Flow day they have reached (cm:cmsread:<id>). This puts that read into the grade everyone already
   sees (js/cm-cms-file.js compute and html, wrapped here):
     · the file's FIELD areas (🗂 Case opened, 👥 Parties, 🛡 Insurance stack & claims, 📅 SOL & calendar, 🗒 notes & treatment,
       💵 liens & ledger, ⚖️ litigation) are the CMS read's, item by item: what the file holds, not the Check Your Work items
       of the activities (the activities are graded by the AI Grader under 🧪, and counted there once);
     · 📤 Documents filed stays the course's own (each case document filed through the CMS's name check), and so does
       Day 1's "CMS Case ID logged on the Submit slide";
     · a day the read doesn't cover (not reached yet) stays as the course graded it.
   So the 🗂 CMS file % column, the trainee card's 🗂 CMS Case File section and 🏅 My Performance all read the same.
   Core items only (the owner: "let's go easy on the case files"): the read's 10-point items are graded; its 5-point items
   are optional good practice (optional: true, or a result kept before: pts 5), shown as "💡 Optional" tips, never counted
   in an area's or a day's % and never "missing".
   An item shows what is missing or wrong: the trainer sees the answer ("BI: Keystone Mutual, limit $10,000 · its limit
   reads $25,000.00"), the trainee only what to check ("The BI carrier and its limit · check it against the policy").
   The 100-point model's Overall is unchanged by it (cm-scorecard.js leaves fromCms items out, as it does the AI's).
   Loaded: a trainer, every trainee's result once a minute at most (action "reportAll", with the last run and why it
   failed); a trainee, their own when their scorecard is open (action "mine", read again by the Worker at most every 10
   minutes). Nothing is ever shown to a trainee when the CMS can't be read.
   window.cmCmsRead: {of, why, run, load, runNow, readFor, state}. */
(function(){
"use strict";
if(typeof window === "undefined" || !window.cmCmsFile) return;
const F = window.cmCmsFile;
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const mean = a => a.length ? Math.round(a.reduce((n, x) => n + x, 0) / a.length) : null;
// 💡 an optional item of the read (a 5-point item: good practice, never graded); a document filed or the Case ID logged is the course's own, graded
const optional = i => !!i && i.fromCms === true && (i.optional === true || (i.optional !== false && (Number(i.pts) || 5) < 10));
// points earned of all the core points (an item still to do counts 0; an item without points, e.g. a document filed, weighs 5;
// an optional item is left out); never rounded up to 100 while a point is missing
const ptsPct = its => { let t = 0, e = 0; its.forEach(i => { if(optional(i)) return; const w = Number(i.pts) || 5; t += w; e += w * (Number(i.pct) || 0) / 100; });
  if(!t) return null; const p = Math.round(100 * e / t); return p === 100 && e < t ? 99 : p; };
const S = {res: {}, run: null, at: 0, loading: null, mine: null, mineAt: 0, mineLoading: null, sig: ""};
const isAdmin = () => typeof state !== "undefined" && !!state.isAdmin;
const isTrainee = () => typeof state !== "undefined" && !!state.traineeId && !state.isAdmin && !state.adminPreview;
const hdrs = () => Object.assign({"Content-Type": "application/json"}, typeof authHeaders === "function" ? authHeaders() : {});
async function api(body){
  const r = await fetch("/api/cms-file", {method: "POST", headers: hdrs(), body: JSON.stringify(body)});
  let j = {}; try{ j = await r.json(); }catch(e){}
  if(!r.ok) throw new Error(j.error || `The CMS file read answered ${r.status}`);
  return j;
}
const when = t => { const d = t ? new Date(t) : null; return d && !isNaN(d) ? d.toLocaleString([], {month: "short", day: "numeric", hour: "numeric", minute: "2-digit"}) : ""; };
const day = t => { const d = t ? new Date(t) : null; return d && !isNaN(d) ? d.toLocaleDateString() : ""; };

/* ---------- loading ---------- */
function redraw(changed){
  if(!changed || typeof render !== "function" || (typeof isTyping === "function" && isTyping())) return;
  // (the 🏅 Scorecard keeps its rows' grades: they're worked out again with the read in them)
  try{ if(isAdmin() && window.cmScorecard && typeof cmScorecard.invalidate === "function") cmScorecard.invalidate(); }catch(e){}
  try{ render(); }catch(e){}
}
function load(force){
  if(!isAdmin()){ if(isTrainee()) loadMine(force); return S.mineLoading || Promise.resolve(); }
  const ids = ((typeof state !== "undefined" && state.adminData) || []).map(r => r && r.id).filter(Boolean);
  // (once a minute at most, and at once when the list of trainees changes: one approved since)
  const idsSig = ids.slice().sort().join(",");
  if(!ids.length || S.loading || (!force && Date.now() - S.at < 60000 && idsSig === S.ids)) return S.loading || Promise.resolve();
  S.at = Date.now(); S.ids = idsSig;
  S.loading = api({action: "reportAll", traineeIds: ids.slice(0, 500)})
    .then(j => { S.res = j.results || {}; S.run = j.run || null; })
    .catch(e => { S.run = Object.assign({}, S.run || {}, {loadErr: String((e && e.message) || e)}); })
    .then(() => { S.loading = null; const sig = JSON.stringify([S.res, S.run && [S.run.ok, S.run.why]]); const ch = sig !== S.sig; S.sig = sig; redraw(ch); });
  return S.loading;
}
function loadMine(force){
  if(S.mineLoading || (!force && S.mineAt && Date.now() - S.mineAt < 5 * 60000)) return;
  S.mineAt = Date.now();
  S.mineLoading = api({action: "mine", refresh: true}).then(j => { const ch = JSON.stringify(j.result || null) !== JSON.stringify(S.mine); S.mine = j.result || null; return ch; })
    .catch(() => false).then(ch => { S.mineLoading = null; if(typeof state !== "undefined" && /^(scorecard|dashboard)$/.test(state.view || "")) redraw(ch); });
}
const idOf = c => { const id = c && c.rec && c.rec.id; return isTrainee() && (!id || id === "me" || id === state.traineeId) ? state.traineeId : id; };
function of(id){
  if(!id) return null;
  if(isTrainee()){ if(id !== state.traineeId) return null; if(!S.mine && !S.mineAt) loadMine(); return S.mine; }
  if(isAdmin()){ if(!S.at) load(); return S.res[id] || null; }
  return null;
}
/* why a trainee has no 🗂 CMS file % (the Batch Sheet's empty cell), or "" */
function why(id){
  const R = of(id);
  if(R && R.status === "no-case") return "no John Doe case in the CMS yet";
  if(R && R.status === "not-found") return "no CMS account found";
  if(R && R.status === "graded") return "nothing in the file yet";
  if(!R && isAdmin() && S.run && !S.run.ok && S.run.why) return "the CMS couldn't be read";
  if(!R && isAdmin() && S.at) return "not read from the CMS yet";
  return "";
}

/* ---------- the grade: the CMS read in place of the field areas ---------- */
const __compute = F.compute;
F.compute = function(c){
  const res = __compute.apply(this, arguments);
  let R = null; try{ R = of(idOf(c)); }catch(e){ R = null; }
  if(!res || !R) return res;
  res.cms = R;
  if(R.status !== "graded" || !Array.isArray(R.days)) return res;
  const AREAS = F.AREAS || [];
  R.days.forEach(rd => {
    const x = res.days.find(y => y.n === rd.n); if(!x) return;
    const old = id => (x.areas.find(a => a.a.id === id) || {items: []}).items;
    // (the documents alone: an activity worked in the Doc Hub is graded under 🧪, not again here as rows with no name)
    const keep = {open: old("open").filter(i => /Case ID logged/i.test(i.name || "")), docs: old("docs").filter(i => i.doc)};
    const by = {};
    (rd.items || []).forEach(i => { const k = Object.assign({}, i, {fromCms: true, act: "", text: i.name}); if(optional(k)) k.optional = true; (by[i.area] = by[i.area] || []).push(k); });
    x.areas = AREAS.filter(a => by[a.id] || (keep[a.id] && keep[a.id].length)).map(a => {
      const its = (by[a.id] || []).concat(keep[a.id] || []), core = its.filter(i => !i.optional);
      return {a, items: its, pct: ptsPct(its), graded: core.filter(i => i.pct != null).length, missing: core.filter(i => i.pending || i.pct === 0).length, optional: its.filter(i => i.optional && !(i.pct >= 100)).length};
    });
    // the day by points over EVERY core item (still to do = 0), as the 🗂 CMS Grading card counts it, so the two never differ
    x.pct = ptsPct([].concat(...x.areas.map(a => a.items))); x.missing = x.areas.reduce((s, a) => s + a.missing, 0); x.optional = x.areas.reduce((s, a) => s + a.optional, 0); x.reached = true;
    x.closed = x.closed || !!rd.closed;
  });
  const g = res.days.filter(d => d.pct != null);
  res.pct = mean(g.map(d => d.pct)); res.graded = g.length;
  return res;
};

/* ---------- the trainee card's 🗂 CMS Case File section: where the file was read from, and each item ---------- */
function srcLine(R, me, id){
  const run = !me && S.run;
  const fail = run && !run.ok && run.why ? `<p class="cmr-warn">⚠ The CMS couldn't be read on the last run${run.at ? ` (${E(when(run.at))})` : ""}: ${E(run.why)}${run.last ? ` Last good read ${E(when(run.last))}.` : ""}</p>` : "";
  if(!R) return me ? "" : `<p class="cmr-src">🗂 Not read from LSH CaseWorX yet: the file is read every hour.</p>${fail}`;
  if(R.status === "no-case") return `<p class="cmr-src cmr-none">📭 No John Doe case in the CMS yet.${me ? " Open your own John Doe case in 🗂 LSH CaseWorX and save it: it's read and graded every hour." : `${R.username ? ` (CMS user ${E(R.username)})` : ""} Read ${E(when(R.at))}.`}</p>${fail}`;
  if(R.status === "not-found") return `<p class="cmr-src cmr-none">${me ? "📭 Your LSH CaseWorX account hasn't been found yet: open 🗂 LSH CaseWorX once from the course, then your file is read every hour." : `⚠ The CMS has no account for this trainee: ${E(R.why || "")}`}</p>${fail}`;
  return `<p class="cmr-src">📥 Read from LSH CaseWorX: case <b>${E(R.caseId || "")}</b>${R.clientName ? ` (${E(R.clientName)})` : ""}${R.isDraft ? " · a draft" : ""}${R.updatedAt ? ` · saved ${E(day(R.updatedAt))}` : ""} · read ${E(when(R.readAt || R.at))}${R.cases > 1 ? ` · the newest of ${R.cases} John Doe cases` : ""}. The fields below are graded from the file itself; 📤 documents filed from the course.${me ? "" : ` Dates are this trainee's own (case year ${E(R.year)}${R.offset ? `, DOL offset ${R.offset > 0 ? "+" : ""}${E(R.offset)} days` : ""}).`}</p>${fail}`;
}
const __html = F.html;
F.html = function(res, me){
  const R = res && res.cms, id = res && res.cms && res.cms.key;
  let r = res;
  // (a trainee sees what to check, never the answer: the item's hint and the note written for them)
  if(me && res && res.days) r = Object.assign({}, res, {days: res.days.map(d => Object.assign({}, d, {areas: d.areas.map(a => Object.assign({}, a,
    {items: a.items.map(i => i.fromCms ? Object.assign({}, i, {name: i.hint || i.name, note: i.noteMe || i.note}) : i)}))}))});
  let h = __html.call(this, r, me);
  const line = srcLine(R, me, id);
  if(!line) return h;
  const row = `<tr class="cmr-row"><td colspan="3">${line}</td></tr>`;
  if(h){ const at = h.indexOf("</tr>"); return at < 0 ? h : h.slice(0, at + 5) + row + h.slice(at + 5); }
  if(!R && me) return h;
  return `<table class="bs-pt-t cmf-sec"><colgroup><col class="bs-pt-c1"><col class="bs-pt-c2"><col></colgroup><tbody>
    <tr class="bs-pt-sec"><th colspan="3">🗂 CMS Case File: John Doe's file in the CMS</th></tr>${row}</tbody></table>`;
};

/* ---------- ⚡ Run now (js/cm-run-now.js) ---------- */
async function runNow(){
  const j = await api({action: "runNow"}); S.run = j.run || S.run;
  await load(true);
  const r = j.run || {};
  if(!r.ok) throw new Error(r.why || "The CMS couldn't be read.");
  return r;
}
async function readFor(id){
  const j = await api({action: "readFor", traineeId: id});
  if(!j.result) throw new Error(j.why || "The CMS couldn't be read for this trainee.");
  S.res[id] = j.result; S.sig = ""; redraw(true);
  return j.result;
}
const runText = r => r ? `🗂 CMS read: ${r.asked || 0} trainee${r.asked === 1 ? "" : "s"} asked, ${r.graded || 0} John Doe file${r.graded === 1 ? "" : "s"} graded, ${r.noCase || 0} with no John Doe case yet${r.written ? `, ${r.written} changed` : ""}.` : "";

window.cmCmsRead = {of, why, run: () => S.run, load, runNow, readFor, runText, optional, state: S};

const css = document.createElement("style"); css.id = "cm-cms-read";
css.textContent = `
.cmr-row > td{padding:8px 12px !important;background:#F4F6FB;}
.cmr-src,.cmr-warn{margin:0;font:700 16px/1.45 'Inter',Arial,sans-serif;color:#1E2340;}
.cmr-src b{font-weight:900;} .cmr-none{color:#7A3E0C;}
.cmr-warn{margin-top:6px;padding:6px 10px;border-radius:8px;background:#FEF2F2;border-left:5px solid #D93025;color:#7F1D1D;}
/* each item bold and at least 16px (the owner's rule), in the card's own table */
.cmf-sec .cmf-t{font:700 16px 'Inter',Arial,sans-serif;}
.cmf-sec .cmf-todo{font:700 16px/1.45 'Inter',Arial,sans-serif;}
.cmf-sec .cmf-todo-t{font:700 16px/1.4 'Inter',Arial,sans-serif;}
.cmf-sec .cmf-day > summary{font:700 16px 'Inter',Arial,sans-serif;}
.cmf-sec .cmf-day > summary i{font-size:16px;}
`;
document.head.appendChild(css);
})();
