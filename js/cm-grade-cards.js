/* 📐 Every grader's rubric on the 🏅 Scorecard: one graded-activity card, fed by every grader

   The owner: "my scorecard should include the CMS Grading and the Back Up Grading, It should have Scoring Rubric you set
   up", "also Attention to Detail, Critical Thinking (Think Like a CM), Graders on the Action Plans and all other Activity
   on the Practice Lab". On each trainee's card (the trainer's 🏅 Scorecard) and on 🏅 My Performance, three navy sections,
   each grouped by day and collapsible:
     🗂 CMS Grading      John Doe's file as the CMS holds it (worker-cms-file.js, read hourly: js/cm-cms-read.js): each
                         rubric item, its points and what was earned, what is missing or wrong; the pasted Case ID and
                         whether CaseWorX found it; when it was read, or why it couldn't be;
     📂 Backup Grading   the Drive link (its folder, opened in Google Drive), Day 1's folders, then each day's Backup File
                         Maintenance as worker.js gradeDay graded it (its rows: label, points, earned, what is wrong), the
                         activity's trainer rows ("awaiting trainer" until the trainer scores it);
     🧪 Practice Lab     every other graded activity of the day: 🎯 the Skill Building, 🧪 the Skill Activities, 🧠 Critical
                         Thinking (Think It Through), 📋 the Action Plan, 🔎 Attention to Detail, Day 5's build.
   One card for all: title, score, points, last graded, and the rubric's rows (criterion · points · earned · ✓/✗ · the
   grader's note). Each rubric is read from where its grader defines it, never copied here:
     · the AI Grader's four parts: index.html EVAL_PARTS (window.CM_EVAL_PARTS), the clamps runRubricEvaluation grades with,
       earned from the grade's own parts (cf-ai-grades subs, the work log's subs);
     · an activity's own rubric (rubric.ai, rubric.trainer in js/cm-case-flow-data.js, or a registered extra's,
       window.CM_AIG_EXTRA): the AI Grader grades its rubric.ai rows as one total (said so on the card), and the trainer's
       one score (feedback:<id>.caseFlow[<block>]) is shared across the trainer rows by their points;
     · the Backup Drive's rows: the grade itself (worker.js gradeDay rows, in the Drive report), or, where only a total
       was kept (progress "drive-grades"), the activity's rubric.ai rows and the total, said so;
     · the CMS file: the read's own items with their points (worker-cms-file.js RUBRIC, CRITICAL): core items only, a
       5-point item a "💡 Optional" row (good practice, not graded: no points, never ✗);
     · the Action Plan: its required steps (CM_CF_EXHIBITS.notes[<block>].plan.required), one point each.
   An activity not graded yet is one muted line. It replaces the 🗂 CMS Case File table in "How this is scored", so nothing
   shows twice. window.cmGradeCards: {html, model, driveGrades, driveSetup, caseId}. */
(function(){
"use strict";
if(typeof window === "undefined" || typeof document === "undefined") return;
const E = s => String(s == null ? "" : s).replace(/[&<>"']/g, c => ({"&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"})[c]);
const fin = v => typeof v === "number" && isFinite(v);
const r1 = v => Math.round(v * 10) / 10;
const tone = p => p == null ? "" : p >= 85 ? "gc-hi" : p >= 70 ? "gc-mid" : "gc-lo";
const when = t => { const d = t ? new Date(t) : null; return d && !isNaN(d) ? d.toLocaleString([], {month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit"}) : ""; };
const plain = t => String(t || "").replace(/\*\*/g, "");
const isAdmin = () => typeof state === "object" && !!state.isAdmin;

/* ---------- where things are ---------- */
const CF = () => window.CM_CASE_FLOW || {days: [], sequence: []};
let TAUGHT = null;
const dayOfBlock = id => {
  if(!TAUGHT){ TAUGHT = {}; (CF().sequence || []).forEach(sd => (sd.phases || []).forEach(ph => (ph.blocks || []).forEach(b => { TAUGHT[b] = sd.n; }))); }
  const X = (window.CM_AIG_EXTRA || {})[id]; if(X && fin(X.n)) return X.n;
  if(TAUGHT[id]) return TAUGHT[id]; const m = /^d(\d)/.exec(String(id || "")); return m ? +m[1] : null;
};
const cfDays = () => (typeof DAYS !== "undefined" ? DAYS : []).filter(d => d && d.cf && d.cf.n);
const dayTitle = n => { const d = cfDays().find(x => x.cf.n === n); return d ? String(d.title || "").replace(/^Case Flow Day \d+ · /, "").replace(/^Day \d+:\s*/, "") : ""; };
/* a day's Practice Lab activities: {b, kind: skill | drive | side} (js/cm-task-lab.js kind, the one reading) */
function actsOf(n){
  const d = cfDays().find(x => x.cf.n === n); if(!d) return [];
  const out = [];
  (d.lessons || []).forEach((l, li) => { const b = l && l.cf && l.cf.block; if(!b || b.kind !== "activity") return;
    let kind = "side"; try{ if(window.cmTaskLab && cmTaskLab.kind) kind = cmTaskLab.kind(d, li).kind || "side"; }catch(e){}
    out.push({b, kind}); });
  return out;
}
const aiOf = (c, id) => { const r = ((((c.data || {})["cf-ai-grades"]) || {}).blocks || {})[id]; return r && fin(r.score) ? r : null; };
const failedOf = (c, id) => { const r = ((((c.data || {})["cf-ai-grades"]) || {}).blocks || {})[id]; return r && !fin(r.score) && r.failed ? r.failed : null; };
const trOf = (c, id) => { const t = (((c.fb || {}).caseFlow) || {})[id]; return t && fin(t.score) ? t : null; };
const PARTS = () => Array.isArray(window.CM_EVAL_PARTS) ? window.CM_EVAL_PARTS : [];

/* ---------- the rows ---------- */
// a row: {crit, pts, earned (number | null), wait ("awaiting trainer", "in the total" …), note, head (a sub-heading row)}
const head = t => ({head: t});
function partsRows(subs){
  return PARTS().map(p => { const s = subs && fin(subs[p.k]) ? subs[p.k] : null;
    return {crit: p.label, pts: p.max, earned: s == null ? null : Math.round(p.max * s / 100), wait: s == null ? "total only" : ""}; });
}
function trainerRows(rows, t){
  return (rows || []).map(([crit, pts, what]) => t ? {crit, pts, earned: Math.round(pts * t.score / 100), note: plain(what), tr: true}
    : {crit, pts, earned: null, wait: "awaiting trainer", note: plain(what), tr: true});
}
/* one AI-graded activity (an activity block, or a registered extra) as a card */
function aiCard(c, b, icon, kind){
  const g = aiOf(c, b.id), t = trOf(c, b.id), f = failedOf(c, b.id), R = b.rubric || {};
  const title = plain(b.title || b.id);
  if(!g && !t) return {muted: true, icon, kind, title, why: f ? `handed in, not graded: ${f.why || "the grader didn't answer"}` : "not graded yet"};
  const rows = [];
  if(g){
    rows.push(head(`🤖 AI Grader: its four parts${g.subs ? "" : " (this grade kept its total only)"}`), ...partsRows(g.subs));
    if((R.ai || []).length) rows.push(head(`📋 What it checks: this activity's rubric, graded as one total (${g.score}/100)`),
      ...R.ai.map(([crit, pts, what]) => ({crit, pts, earned: null, wait: "in the total", note: plain(what)})));
    (g.gaps || []).slice(0, 2).forEach(x => rows.push({crit: "Grader's note", pts: null, earned: null, wait: "", note: plain(typeof x === "string" ? x : (x && (x.what || x.text)) || ""), noteRow: true}));
  }
  if((R.trainer || []).length) rows.push(head(`🧑‍🏫 Trainer${t ? `: ${t.score}%${t.comment ? ` · “${String(t.comment).slice(0, 160)}”` : ""}` : ""}`), ...trainerRows(R.trainer, t));
  const comp = g && t ? Math.round(g.score * 0.6 + t.score * 0.4) : null;
  return {icon, kind, title, block: b.id, score: g ? g.score : t.score, pts: g ? `${g.score} / 100` : "",
    at: (g && g.at) || (t && t.at) || "", rows,
    sub: [g && g.tier ? g.tier : "", g && g.tries ? `best grade · ${g.tries} of 3 attempts used` : "", comp != null ? `with the trainer: ${comp}% (AI × 0.60 + trainer × 0.40)` : (R.trainer || []).length ? "the trainer's 40% is awaited" : ""].filter(Boolean).join(" · ")};
}
/* 📋 the Action Plan: its required steps, one point each */
function planCards(c){
  const N = ((window.CM_CF_EXHIBITS || {}).notes) || {}, R = (((c.data || {})["case-flow"]) || {}).notes || {}, out = [];
  Object.entries(N).forEach(([b, n]) => { const req = ((n && n.plan) || {}).required || []; if(!req.length) return;
    const r = R[b] || {}, title = String(n.title || "Action Plan").replace(/^Notes & Action Plan — /, "Action Plan: "), day = dayOfBlock(b);
    if(!r.planAt){ out.push({day, muted: true, icon: "📋", kind: "Action Plan", title, why: "not handed in yet"}); return; }
    const got = req.map((q, i) => !!(r.planGot || [])[i]), n1 = got.filter(Boolean).length;
    out.push({day, icon: "📋", kind: "Action Plan", title, score: Math.round(100 * n1 / req.length), pts: `${n1} / ${req.length}`, at: r.planAt,
      rows: req.map((q, i) => ({crit: q.label, pts: 1, earned: got[i] ? 1 : 0, note: got[i] ? "In the plan" : `Missing${q.hint ? ": " + plain(q.hint) : ""}`}))}); });
  return out;
}
/* 🔎 Attention to Detail: the evaluator's grade of the cross-document check (the work log's latest), its four parts */
function atdCards(c){
  const w = ((c.data || {})["work-log"] || []).filter(x => x && x.kind === "lab" && fin(x.score) && /attention to detail/i.test(x.label || ""))
    .sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")));
  const byLabel = {}; w.forEach(x => { const k = String(x.label).replace(/^Day \d+ · /, ""); if(!byLabel[k]) byLabel[k] = x; });
  return Object.entries(byLabel).map(([label, x]) => { const n = (v => v >= 11 && v <= 15 ? v - 10 : v >= 1 && v <= 5 ? v : null)(parseInt(x.dayId, 10));
    return {day: n, icon: "🔎", kind: "Attention to Detail", title: label.replace(/^.*?(Attention to Detail)/i, "$1"), score: Math.round(x.score), pts: `${Math.round(x.score)} / 100`, at: x.at,
      rows: [head(`🤖 AI Grader: its four parts${x.subs ? "" : " (this grade kept its total only)"}`)].concat(partsRows(x.subs)), sub: x.tier || ""}; });
}

/* ---------- 📂 the Backup Drive: the report that holds each day's rows ---------- */
const idOf = c => (c && c.rec && c.rec.id) || (typeof state === "object" && !isAdmin() ? state.traineeId : "");
// (a trainer's Backup Drive report of every trainee: index.html loadDriveReports, asked for here once a minute at most)
let repAsked = 0;
function askReports(){
  if(typeof loadDriveReports !== "function" || state.driveReportsLoading || Date.now() - repAsked < 60000) return;
  repAsked = Date.now(); const was = state.driveReportsAt;
  Promise.resolve(loadDriveReports(false)).catch(() => {}).then(() => { if(state.driveReportsAt !== was && /^(scorecard|admin)$/.test(state.view || "") && typeof render === "function" && !(typeof isTyping === "function" && isTyping())) render(); });
}
function report(c){
  const id = idOf(c);
  if(isAdmin()){ if(!state.driveReportsAt) askReports(); return ((typeof state === "object" && state.driveReports) || {})[id] || null; }
  if(typeof state === "object" && id === state.traineeId && window.CMDrive && typeof CMDrive.status === "function"){ const D = CMDrive.status(); return D && D.configured ? D : null; }
  return null;
}
/* the days' grades for 🏅 Scores (js/cm-scorecard.js "bd"), where the trainee's progress hasn't them: the Worker's report */
function driveGrades(c){
  const g = (report(c) || {}).grades; if(!g || typeof g !== "object") return null;
  const out = {}; Object.entries(g).forEach(([n, x]) => { if(x && fin(x.score)) out[n] = {score: x.score, passed: !!x.passed, at: x.at || null, names: x.names || null, dims: x.dims || null, filings: x.filings || null}; });
  return Object.keys(out).length ? out : null;
}
function driveSetup(c){
  const R = report(c); if(!R) return null;
  if(fin(R.setupScore)) return {score: R.setupScore, ok: !!R.passed, attempts: R.attempts || 1, at: R.builtAt || R.foundAt || null};
  const s = R.setup; return s && fin(s.score) ? s : null;
}
function linkLine(c, me){
  const R = report(c);
  if(!R) return `<p class="gc-src">📂 ${me ? "Your Backup Drive's report isn't here yet." : "The Backup Drive report isn't read yet, or the Backup Drive isn't switched on."}</p>`;
  const on = R.connected === true || (R.connected && R.connected !== false), name = R.folder || R.folderName || R.rootName || "", url = R.rootUrl || "";
  return on ? `<p class="gc-src">📂 Drive link: <b class="gc-ok">✓ Linked</b>${name ? `: ${url ? `<a href="${E(url)}" target="_blank" rel="noopener noreferrer">${E(name)} ↗</a>` : `<b>${E(name)}</b>`}` : ""}${R.connectedAt ? ` · since ${E(new Date(R.connectedAt).toLocaleDateString())}` : ""}</p>`
    : `<p class="gc-src">📂 Drive link: <b class="gc-no">✗ Not linked</b>${me ? ": 🔗 Link Backup on Day 1 links it, and every practical activity files to it." : ""}</p>`;
}
/* 📂 a day's filings row (worker-drive-filings.js): the rubric it was graded with, then each document the course expects filed
   that day as a row of its own: document · folder · ✓ filed / ◐ to put right / ✗ missing / ○ still to do */
const docTitle = id => { const d = (window.CM_CF_DOCS || []).find(x => x && x.id === id); return d ? `${d.title} (${id})` : id; };
function filingRows(x){
  const f = x.filings || {}, R = f.rubric || {}, M = R.marks || {}, items = f.items || [], per = items.length ? (x.max || R.points || 0) / items.length : 0;
  const out = [head(`${x.label}: ${f.filed || 0} of ${f.total || items.length} on the Drive · ${x.got} / ${x.max} points${(R.checks || []).length ? ` · each checked: ${R.checks.join(", ")}` : ""}`)];
  items.forEach(([id, mark, folder, note, share]) => { const m = M[mark] || ["", mark, 0], k = fin(share) ? share : fin(m[2]) ? m[2] : 0;   // (◐: the share of its checks it passed, sent with it)
    out.push({crit: docTitle(id), pts: r1(per), earned: mark === "todo" ? null : r1(per * k), wait: mark === "todo" ? "still to do" : "", note: `📁 ${folder} · ${m[0]} ${m[1]}${note ? `: ${note}` : ""}`, filing: mark}); });
  if(R.how) out.push({crit: "How it's scored", pts: null, earned: null, wait: "", note: R.how, noteRow: true});
  return out;
}
const filingRowOf = g => ((g && g.rows) || []).find(x => x && x.filings);
const checkedSub = g => { const f = filingRowOf(g); return f && f.filings && f.filings.at ? `📂 checked ${when(f.filings.at)}` : ""; };
function driveCards(c){
  const out = [], R = report(c) || {}, G = R.grades || {}, saved = (c.data || {})["drive-grades"] || {};
  // Day 1: the firm's folders (the setup's grade) and 🔗 Link Backup's 📤 Submit for grading
  const s = (c.data || {})["drive-setup"] || driveSetup(c);
  out.push(s && fin(s.score) ? {day: 1, icon: "📂", kind: "Backup", title: "Day 1: the firm's folders", score: s.score, pts: `${s.score} / 100`, at: s.at,
      rows: [{crit: "Every folder of the firm's standard, named, numbered and nested", pts: 100, earned: s.score, note: (R.problems || s.problems || []).slice(0, 3).map(plain).join(" · ") || (s.ok ? `Built on attempt ${s.attempts || 1}` : "")}]}
    : {day: 1, muted: true, icon: "📂", kind: "Backup", title: "Day 1: the firm's folders", why: "not built yet"});
  const lk = (c.data || {})["backup-link-grade"];
  if(lk && fin(lk.score)){ const m = lk.measures || {}, M = [["accuracy", "🎯 Accuracy"], ["detail", "🔍 Attention to detail"], ["instructions", "📋 Following instructions"], ["compliance", "⚖️ Compliance"]];
    out.push({day: 1, icon: "🔗", kind: "Backup", title: "Day 1: Backup Drive submitted for grading", score: lk.score, pts: `${lk.score} / 100`, at: lk.at, sub: `attempt ${lk.attempts || 1} · each measure a share of its checks`,
      rows: M.map(([k, l]) => ({crit: l, pts: 100, earned: fin(m[k]) ? m[k] : null, wait: fin(m[k]) ? "" : "n/a", pctRow: true}))}); }
  // 📂 Day 1's filings: a grade of its own (worker-drive-filings.js), the folders above being the day's maintenance
  const g1 = G[1] || G["1"], s1 = saved[1] || saved["1"], f1 = filingRowOf(g1);
  if(f1) out.push({day: 1, icon: "📂", kind: "Backup", title: "Day 1: 📂 Day 1 filings", score: g1.score, pts: `${f1.got} / ${f1.max}`, at: g1.at || "", rows: filingRows(f1),
    sub: [f1.filings.todo ? `still to do: ${f1.filings.filed} of ${f1.filings.total} filed` : "", checkedSub(g1)].filter(Boolean).join(" · ")});
  else if(s1 && fin(s1.score)) out.push({day: 1, icon: "📂", kind: "Backup", title: "Day 1: 📂 Day 1 filings", score: s1.score, pts: s1.filings ? `${s1.filings.filed} of ${s1.filings.total} filed` : "", at: s1.at || "",
    rows: ((s1 && s1.issues) || []).slice(0, 3).map(x => ({crit: "To put right", pts: null, earned: null, note: plain(x), noteRow: true}))});
  // Days 2–5: each day's Backup File Maintenance (the drive's own rows, then the trainer's)
  [2, 3, 4, 5].forEach(n => {
    const blk = (actsOf(n).find(a => a.kind === "drive") || {}).b, g = G[n] || G[String(n)], sv = saved[n] || saved[String(n)], t = blk ? trOf(c, blk.id) : null, ai = blk ? aiOf(c, blk.id) : null;
    const title = `Day ${n}: ${plain((blk && blk.title) || "Backup File Maintenance")}`;
    if(!(g && fin(g.score)) && !(sv && fin(sv.score)) && !t && !ai) { out.push({day: n, muted: true, icon: "📂", kind: "Backup", title, why: "not graded yet"}); return; }
    const rows = [], RA = (blk && blk.rubric && blk.rubric.ai) || [];
    if(g && Array.isArray(g.rows) && g.rows.length){
      rows.push(head("📂 Checked on your Drive"), ...g.rows.filter(x => !x.filings).map(x => ({crit: x.label, pts: x.max, earned: x.got, note: (x.notes || []).slice(0, 2).map(plain).join(" · ")})));
      g.rows.filter(x => x.filings).forEach(x => rows.push(...filingRows(x)));
      const rest = RA.filter(([l]) => !g.rows.some(x => x.label === l));
      if(rest.length) rows.push(head(`🤖 Graded by the AI Grader with the activity's written work${ai ? ` (${ai.score}/100)` : ": not graded yet"}`), ...rest.map(([crit, pts, what]) => ({crit, pts, earned: null, wait: ai ? "in the AI total" : "not graded yet", note: plain(what)})));
    } else if(RA.length){
      const tot = sv && fin(sv.score) ? sv.score : g && fin(g.score) ? g.score : null;
      rows.push(head(`📋 The activity's rubric: this grade kept its total only${tot != null ? ` (${tot}%)` : ""}`), ...RA.map(([crit, pts, what]) => ({crit, pts, earned: null, wait: "in the total", note: plain(what)})));
      ((sv && sv.issues) || []).slice(0, 3).forEach(x => rows.push({crit: "To put right", pts: null, earned: null, note: plain(x), noteRow: true}));
    }
    if(blk && (blk.rubric || {}).trainer) rows.push(head(`🧑‍🏫 Trainer${t ? `: ${t.score}%` : ""}`), ...trainerRows(blk.rubric.trainer, t));
    const score = g && fin(g.score) ? g.score : sv && fin(sv.score) ? sv.score : null;
    const got = g && Array.isArray(g.rows) ? g.rows.reduce((a, x) => a + (x.got || 0), 0) : null, max = g && Array.isArray(g.rows) ? g.rows.reduce((a, x) => a + (x.max || 0), 0) : null;
    out.push({day: n, icon: "📂", kind: "Backup", title, score, pts: got != null && max ? `${got} / ${max}` : "", at: (g && g.at) || (sv && sv.at) || "", rows,
      sub: [score == null ? "" : (score >= 70 ? "Passed" : "Below 70%: not passed yet"), g && g.names && g.names.wrong ? `🏷 ${g.names.wrong} name${g.names.wrong === 1 ? "" : "s"} wrong` : "",
        (f => f && f.todo ? `still to do: ${f.filed} of ${f.total} filed` : "")((g && g.filings) || (sv && sv.filings)), checkedSub(g)].filter(Boolean).join(" · ")});
  });
  return out;
}

/* ---------- 🗂 the CMS file ---------- */
// the day's points as 🏅 Scores and the feedback count them: the read's core items and the documents filed (js/cm-cms-read.js
// ptsPct); a 💡 optional item is never counted
// (the Worker marks each 5-point item optional as it serves the read, a result kept before too: worker-cms-file.js coreRule)
const optional = i => !!i && (i.optional === true || (i.optional !== false && i.pts != null && Number(i.pts) < 10));
const dayPts = (rd, d) => { const its = rd && rd.areas ? [].concat(...rd.areas.map(a => a.items)).filter(i => !i.optional) : null; if(!its || !its.length) return {earned: d.earned, due: d.due};
  let due = 0, earned = 0; its.forEach(i => { const w = Number(i.pts) || 5; due += w; earned += w * (Number(i.pct) || 0) / 100; }); return {earned, due}; };
const caseIdSaved = c => { const v = (c.data || {})["cms-case-id"]; return v && v.id ? String(v.id) : ""; };
function cmsCards(c, me){
  const res = window.cmCmsFile ? cmCmsFile.compute(c) : null, R = res && res.cms;
  const out = [];
  if(!R || R.status !== "graded" || !Array.isArray(R.days)) return {res, R, out};
  R.days.forEach(d => {
    const rd = (res.days || []).find(x => x.n === d.n), docs = rd && (rd.areas || []).find(a => a.a.id === "docs");
    // (grouped by the file's tabs: a sub-header row where the tab changes)
    const rows = [];
    (d.items || []).forEach((i, k, a) => { if(i.tabLabel && (!k || a[k - 1].tabLabel !== i.tabLabel)) rows.push(head(i.tabLabel));
      // (💡 an optional item: shown, marked optional, never points: it never lowers the score)
      if(optional(i)){ rows.push({crit: `💡 Optional: ${me ? (i.hint || i.name) : i.name}`, opt: true, done: i.pct >= 100, note: plain(me ? (i.noteMe || i.note) : i.note), where: i.screen}); return; }
      rows.push({crit: me ? (i.hint || i.name) : i.name, pts: i.pts || 5, earned: i.pct == null ? null : fin(i.earned) ? i.earned : r1((i.pts || 5) * i.pct / 100),
        wait: i.pct == null ? "still to do" : "", note: plain(me ? (i.noteMe || i.note) : i.note), where: i.screen}); });
    if(docs && docs.items.length) rows.push(head(`📤 Documents filed: the course's own check (${docs.pct == null ? "none due yet" : docs.pct + "%"})`),
      ...docs.items.map(i => ({crit: i.name, pts: null, earned: i.pct, wait: i.pct == null ? "still to do" : "", note: plain(i.note), pctRow: true})));
    out.push({day: d.n, icon: "🗂", kind: "CMS", title: `Day ${d.n}: John Doe's file by the end of the day`, score: rd && rd.pct != null ? rd.pct : d.pct,
      pts: (p => p.due ? `${r1(p.earned)} / ${p.due} points` : "")(dayPts(rd, d)), at: R.readAt || R.at, rows,
      sub: `${d.closed ? "day passed: a missing core item counts 0" : "day open: a core item still to do counts 0 until it is in the file"} · core items only: 💡 optional items are good practice, never counted`});
  });
  return {res, R, out};
}
function cmsHead(c, me, R, res){
  const run = !me && window.cmCmsRead ? cmCmsRead.run() : null, pasted = (R && R.pastedCaseId) || caseIdSaved(c);
  const idLine = pasted ? `🔗 Case ID ${me ? "you pasted" : "pasted"}: <b>${E(pasted)}</b>${R && R.pastedFound === true ? ` <span class="gc-ok">✓ found in CaseWorX</span>` : R && R.pastedFound === false ? ` <span class="gc-no">✗ not found among ${me ? "your" : "their"} cases</span>` : " · not read from CaseWorX yet"}`
    : `🔗 ${me ? "No Case ID pasted yet: paste it in Day 1's Skill Building (🔗 Paste your CMS Case ID)." : "No Case ID pasted"}`;
  let read = "";
  if(R && R.status === "graded") read = `📥 Read from LSH CaseWorX: case <b>${E(R.caseId || "")}</b>${R.clientName ? ` (${E(R.clientName)})` : ""}${R.updatedAt ? ` · saved ${E(new Date(R.updatedAt).toLocaleDateString())}` : ""} · read ${E(when(R.readAt || R.at))}`;
  else if(R && R.status === "no-case") read = `📭 No John Doe case in the CMS yet${me ? ": open John Doe with 📝 New Intake in 🗂 LSH CaseWorX; it's read every hour" : ""} · read ${E(when(R.at))}`;
  else if(R && R.status === "not-found") read = me ? "📭 Your LSH CaseWorX account hasn't been found yet: open 🗂 LSH CaseWorX once from the course." : `⚠ No CMS account found: ${E(R.why || "")}`;
  else read = me ? "🗂 Your file is read from LSH CaseWorX every hour." : "🗂 Not read from LSH CaseWorX yet: the file is read every hour.";
  const fail = run && !run.ok && run.why ? `<p class="gc-warn">⚠ The CMS couldn't be read on the last run${run.at ? ` (${E(when(run.at))})` : ""}: ${E(run.why)}</p>` : "";
  // (a trainer's buttons: this trainee's file read now, or every trainee's: the hourly read, on demand)
  const id = idOf(c), btns = !me && isAdmin() && window.cmCmsRead ? `<p class="gc-btns"><button type="button" class="btn btn-navy btn-sm" onclick="cmCmsRead.readFor('${E(String(id).replace(/\\/g, "\\\\").replace(/'/g, "\\'"))}').catch(e=>typeof toast==='function'&&toast(e.message))">🗂 Read their file from the CMS now</button>
    <button type="button" class="btn btn-sm" onclick="cmCmsRead.runNow().then(r=>typeof toast==='function'&&toast(cmCmsRead.runText(r))).catch(e=>typeof toast==='function'&&toast(e.message))">🗂 Read every John Doe file now</button></p>` : "";
  return `<p class="gc-src">${idLine}</p><p class="gc-src">${read}</p>${fail}${btns}`;
}

/* ---------- the cards ---------- */
function model(c, me){
  const days = {}, put = (n, k) => { const d = n >= 1 && n <= 5 ? n : 0; (days[d] = days[d] || []).push(k); };
  // 🧪 Practice Lab: each day's activities (the Backup File Maintenance is 📂 Backup Grading's)
  [1, 2, 3, 4, 5].forEach(n => actsOf(n).forEach(({b, kind}) => { if(kind === "drive") return;
    put(n, aiCard(c, b, kind === "skill" ? "🎯" : "🧪", kind === "skill" ? "Skill Building" : "Skill Activity")); }));
  // (registered extras: 🧠 Think It Through, Day 5's build, … ; one that is also a lesson's block is that block's card)
  const shown = new Set(); [1, 2, 3, 4, 5].forEach(n => actsOf(n).forEach(({b}) => shown.add(b.id)));
  Object.entries(window.CM_AIG_EXTRA || {}).forEach(([id, X]) => { if(!X || !X.b || shown.has(id)) return; const think = /think/i.test(id), comp = /companion/i.test(id);
    put(dayOfBlock(id), aiCard(c, Object.assign({id}, X.b), think ? "🧠" : comp ? "🧩" : "🧪", think ? "Critical Thinking" : comp ? "Full Application Practice" : "Skill Activity")); });
  planCards(c).forEach(k => put(k.day, k));
  atdCards(c).forEach(k => put(k.day, k));
  return days;
}
function rowHtml(x){
  if(x.head) return `<tr class="gc-sub"><th colspan="5">${E(x.head)}</th></tr>`;
  if(x.opt) return `<tr class="gc-opt"><th scope="row">${E(x.crit)}</th><td class="gc-n">optional</td><td class="gc-n"><i>not graded</i></td>
    <td class="gc-m">${x.done ? "✓" : "💡"}</td><td class="gc-note">${E(x.note || "")}${x.where ? `<small>CMS → ${E(x.where)}</small>` : ""}</td></tr>`;
  const full = x.pts != null && x.earned != null && (x.pctRow ? x.earned >= 100 : x.earned >= x.pts), none = x.earned != null && x.earned <= 0;
  const mark = x.noteRow ? "💬" : x.earned == null ? "○" : full ? "✓" : none ? "✗" : "◐";
  const pts = x.pts == null ? "" : x.pctRow ? "" : E(x.pts), got = x.earned == null ? `<i>${E(x.wait || "—")}</i>` : x.pctRow ? `${E(x.earned)}%` : E(r1(x.earned));
  return `<tr class="${x.tr ? "gc-tr " : ""}${x.earned == null ? "gc-wait" : full ? "gc-full" : none ? "gc-zero" : "gc-part"}"><th scope="row">${E(x.crit)}</th><td class="gc-n">${pts}</td><td class="gc-n">${got}</td>
    <td class="gc-m">${mark}</td><td class="gc-note">${E(x.note || "")}${x.where ? `<small>CMS → ${E(x.where)}</small>` : ""}</td></tr>`;
}
function cardHtml(k){
  if(k.muted) return `<div class="gc-muted">○ ${k.icon} <b>${E(k.title)}</b> <span>· ${E(k.kind)} · ${E(k.why || "not graded yet")}</span></div>`;
  return `<div class="gc-card" data-kind="${E(k.kind)}"${k.block ? ` data-block="${E(k.block)}"` : ""}><div class="gc-h"><span class="gc-i">${k.icon}</span><b>${E(k.title)}</b><i class="gc-kind">${E(k.kind)}</i>
      <span class="gc-score ${tone(k.score)}">${k.score == null ? "—" : k.score + "%"}</span>${k.pts ? `<span class="gc-pts">${E(k.pts)}</span>` : ""}${k.at ? `<span class="gc-at">graded ${E(when(k.at))}</span>` : ""}</div>
    ${k.sub ? `<p class="gc-subl">${E(k.sub)}</p>` : ""}
    ${(k.rows || []).length ? `<table class="gc-t"><colgroup><col class="gc-c1"><col class="gc-c2"><col class="gc-c3"><col class="gc-c4"><col></colgroup><thead><tr><th>Criterion</th><th>Points</th><th>Earned</th><th></th><th>Note</th></tr></thead><tbody>${k.rows.map(rowHtml).join("")}</tbody></table>` : ""}</div>`;
}
function daysHtml(byDay, openDay){
  return Object.keys(byDay).map(Number).sort((a, b) => (a || 9) - (b || 9)).map(n => { const ks = byDay[n], g = ks.filter(k => !k.muted && k.score != null);
    const avg = g.length ? Math.round(g.reduce((a, k) => a + k.score, 0) / g.length) : null;
    return `<details class="gc-day" data-day="${n}"${n === openDay ? " open" : ""}><summary><b>${n ? `Day ${n}` : "Other practice"}</b>${n ? `<span>${E(dayTitle(n))}</span>` : ""}
        <em class="${tone(avg)}">${avg == null ? "nothing graded yet" : avg + "%"}</em><i>${g.length} of ${ks.length} graded</i></summary>${ks.map(cardHtml).join("")}</details>`; }).join("");
}
const section = (id, title, inner, score, note) => `<section class="gc-sec" data-gc="${id}"><div class="gc-sec-h"><b>${title}</b>${score === undefined ? "" : `<span class="gc-score ${tone(score)}">${score == null ? "—" : score + "%"}</span>`}${note ? `<small>${E(note)}</small>` : ""}</div><div class="gc-sec-b">${inner}</div></section>`;
const lastDay = byDay => { const ns = Object.keys(byDay).map(Number).filter(n => n && byDay[n].some(k => !k.muted)); return ns.length ? Math.max(...ns) : null; };
function html(r, me){
  const c = r && r.c; if(!c) return "";
  let out = "";
  try{
    const {res, R, out: cms} = cmsCards(c, me), byCms = {}; cms.forEach(k => (byCms[k.day] = byCms[k.day] || []).push(k));
    // (the section's score: its day cards' points, a still-to-do item counting 0)
    const cmsPct = res && res.pct != null ? res.pct : (s => s.length ? Math.round(s.reduce((a, b) => a + b, 0) / s.length) : null)(cms.map(k => k.score).filter(fin));   // (the 🗂 CMS file % column's own number)
    out += section("cms", "🗂 CMS Grading", cmsHead(c, me, R, res) + (cms.length ? daysHtml(byCms, lastDay(byCms)) : ""), cmsPct,
      "John Doe's file graded against what a correct file holds by each day: each item's points, earned of due.");
  }catch(e){}
  try{
    const dc = driveCards(c), byDr = {}; dc.forEach(k => (byDr[k.day] = byDr[k.day] || []).push(k)); const g = dc.filter(k => !k.muted && k.score != null);
    out += section("backup", "📂 Backup Grading", linkLine(c, me) + daysHtml(byDr, byDr[window.cmGcBackupDay] ? window.cmGcBackupDay : lastDay(byDr)), g.length ? Math.round(g.reduce((a, k) => a + k.score, 0) / g.length) : null,
      "Read from the Drive itself, each day's rows with their points; the trainer's rows once scored.");
  }catch(e){}
  try{
    const byDay = model(c, me);
    out += section("lab", "🧪 Practice Lab grading", daysHtml(byDay, lastDay(byDay)), undefined,
      "Every graded activity, by day: 🎯 Skill Building, 🧪 Skill Activities, 🧠 Critical Thinking, 📋 Action Plan, 🔎 Attention to Detail.");
  }catch(e){}
  return out ? `<div class="gc-wrap">${out}</div>` : "";
}

/* the CMS read graded this trainee's file: 🗂 CMS Grading shows it, in place of the course's own 🗂 CMS Case File table */
const hasCms = c => { try{ const res = window.cmCmsFile ? cmCmsFile.compute(c) : null; return !!(res && res.cms && res.cms.status === "graded"); }catch(e){ return false; } };
window.cmGradeCards = {html, model, driveGrades, driveSetup, hasCms, caseId: caseIdSaved, cards: (c, me) => ({cms: cmsCards(c, me).out, backup: driveCards(c), lab: model(c, me)})};

const css = document.createElement("style"); css.id = "cm-grade-cards";
css.textContent = `
.gc-wrap{margin-top:14px;display:flex;flex-direction:column;gap:14px;}
.gc-sec{border:2px solid #1E2340;border-radius:12px;overflow:hidden;background:#fff;}
.gc-sec-h{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px;padding:10px 14px;background:#1E2340;color:#fff;}
.gc-sec-h > b{font:800 18px 'Poppins','Inter',Arial,sans-serif;} .gc-sec-h small{flex-basis:100%;font:700 16px 'Inter',Arial,sans-serif;color:#E6E9F2;}
.gc-sec-h .gc-score{background:#fff;}
.gc-sec-b{padding:10px 12px;}
.gc-src,.gc-warn,.gc-subl{margin:4px 0;font:700 16px/1.45 'Inter',Arial,sans-serif;color:#1E2340;}
.gc-src a{color:#1E2340;text-decoration-color:#DB8437;font-weight:800;}
.gc-warn{padding:6px 10px;border-radius:8px;background:#FEF2F2;border-left:5px solid #D93025;color:#7F1D1D;}
.gc-btns{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0;} .gc-btns .btn{font-size:16px;font-weight:800;}
.gc-ok{color:#0B5D1E;font-weight:800;} .gc-no{color:#A50E0E;font-weight:800;}
.gc-day{border:1px solid #C9D1E6;border-radius:10px;margin:8px 0;background:#F7F8FC;}
.gc-day > summary{cursor:pointer;display:flex;flex-wrap:wrap;gap:6px 12px;align-items:baseline;padding:9px 12px;font:700 16px 'Inter',Arial,sans-serif;color:#1E2340;list-style:none;}
.gc-day > summary::-webkit-details-marker{display:none;} .gc-day > summary::before{content:"▸";} .gc-day[open] > summary::before{content:"▾";}
.gc-day > summary b{font:800 17px 'Poppins','Inter',Arial,sans-serif;} .gc-day > summary em{font-style:normal;font-weight:800;padding:1px 10px;border-radius:999px;border:2px solid #C9D1E6;background:#fff;}
.gc-day > summary i{font-style:normal;color:#4A5068;}
.gc-card{margin:8px 10px 10px;border:1px solid #C9D1E6;border-left:5px solid #1E2340;border-radius:10px;background:#fff;padding:8px 10px;}
.gc-h{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;font:700 16px 'Inter',Arial,sans-serif;color:#1E2340;}
.gc-h > b{font:800 17px 'Poppins','Inter',Arial,sans-serif;flex:1 1 320px;min-width:0;} .gc-i{font-size:18px;}
.gc-kind{font-style:normal;padding:1px 9px;border-radius:999px;background:#EEF1F8;}
.gc-score{font-weight:900;padding:1px 10px;border-radius:999px;border:2px solid #C9D1E6;color:#1E2340;}
.gc-hi{border-color:#1E8E3E;color:#0B5D1E;} .gc-mid{border-color:#DB8437;color:#8A4B0F;} .gc-lo{border-color:#D93025;color:#A50E0E;}
.gc-pts,.gc-at{color:#4A5068;}
.gc-t{width:100%;border-collapse:collapse;table-layout:fixed;margin-top:6px;font:700 16px/1.4 'Inter',Arial,sans-serif;color:#1F2433;}
.gc-t col.gc-c1{width:34%;} .gc-t col.gc-c2{width:72px;} .gc-t col.gc-c3{width:96px;} .gc-t col.gc-c4{width:36px;}
.gc-t th,.gc-t td{border:1px solid #DDE2EE;padding:5px 8px;text-align:left;vertical-align:top;overflow-wrap:anywhere;}
.gc-t thead th{background:#EEF1F8;font-weight:800;color:#1E2340;}
.gc-t tbody th{font-weight:800;color:#1E2340;}
.gc-t .gc-n{text-align:right;font-variant-numeric:tabular-nums;} .gc-t .gc-m{text-align:center;font-weight:900;font-size:19px;line-height:1.1;}
.gc-t .gc-n i{font-style:normal;color:#5F6368;font-size:16px;}
.gc-t tr.gc-sub th{background:#1E2340;color:#fff;font:800 16px 'Inter',Arial,sans-serif;}
.gc-t tr.gc-opt th,.gc-t tr.gc-opt td{color:#475569;} .gc-t tr.gc-opt .gc-m{color:#8A6D00;}
.gc-t tr.gc-full .gc-m{color:#0B5D1E;} .gc-t tr.gc-zero .gc-m{color:#A50E0E;} .gc-t tr.gc-part .gc-m{color:#8A4B0F;} .gc-t tr.gc-wait .gc-m{color:#5F6368;}
.gc-t tr.gc-tr th{color:#5A3A0A;}
.gc-note small{display:block;color:#4A5068;font-size:16px;}
.gc-muted{margin:6px 10px;font:700 16px 'Inter',Arial,sans-serif;color:#5F6368;} .gc-muted b{color:#4A5068;}
@media (max-width:760px){ .gc-t col.gc-c1{width:40%;} .gc-t col.gc-c2{width:56px;} .gc-t col.gc-c3{width:70px;} }
@media print{ .gc-sec-h,.gc-t tr.gc-sub th{-webkit-print-color-adjust:exact;print-color-adjust:exact;} .gc-day{break-inside:auto;} }
`;
document.head.appendChild(css);
})();
