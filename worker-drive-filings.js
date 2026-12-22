/* ============================================================
   📂 Day N filings: what the course expects filed by each day, checked on the trainee's Backup Drive
   (worker.js driveGrade and worker-drive-work.js gradeStructure import this; js/cm-grade-cards.js and js/cm-drive-day-chip.js show it)

   The owner: "The back up drive should also be automatically checked and should have the scores showing in the dashboard
   automatically based on what is expected to be filed on a specific day of training."

   WHAT IS EXPECTED, AND WHERE THAT COMES FROM. The course's own filing plan, the one the 🗂 CMS Case File grade uses
   (js/cm-cms-file.js plan(): a case document is due on the first Case Flow day a taught activity's 📤 panel offers it, never
   earlier than its own day; an amended version or an unlocked one is not in the plan; one only in the packets of cut or
   merged activities can't be filed, so it is never expected). Every document filed in the CMS from a 📤 panel is copied to
   the trainee's Drive (js/cm-drive.js saveFiled → "put"), so the same list is what the Drive must hold. Nothing is copied
   here: the plan is worked out from the course's own files, read through the ASSETS binding as the Worker reads them
   elsewhere (js/cm-case-flow-data.js for the sequence, js/cm-case-flow-docs.js for CM_CF_DOCS and CM_CF_DOC_PACKETS),
   once per Worker instance, by filingPlan below: the same rule as cm-cms-file.js, and .github/scripts/drive-filings.mjs
   fails when the two lists differ on any day.

   EACH DOCUMENT, CHECKED ON THE DRIVE (from the listing the run already took: driveSnapshot, no Google request of its own):
     ✓ filed          its copy is on the Drive, in its numbered folder (CM_CF_DOCS folder → DRIVE_HOMES), named the firm's
                      way (worker.js driveNaming, the 🏷 File names check), one copy only;
     ◐ to put right   on the Drive, but out of its folder, misnamed (a name the trainee is charged for), or there twice;
     ✗ missing        not on the Drive, on a day that is closed (its Knowledge Check passed);
     ○ still to do    not on the Drive yet, on a day still open: it counts 0 and is labelled so.
   A Day's filings score is out of ALL the documents expected that day; a filings score is never 100% while one of them
   isn't ✓ (the owner: "it should not show 100 % if the work is incomplete").

   HOW IT IS SCORED WITH BACKUP FILE MAINTENANCE. Days 2–5: one more automated row on the day's 📂 Backup grade, worth
   FILINGS_POINTS, beside Backup File Maintenance's automated rows (worker.js gradeDay: 60 points on Days 2–4, 48 on Day 5),
   so Day 2's Backup grade is out of 100: 60 for the maintenance, 40 for the filings. The activity's AI-graded and trainer
   rows stay where they were (the AI Grader's and the trainer's). Day 1, whose maintenance is the folder set-up (graded on its
   own), gets a grade of its own: the filings alone. The rubric (FILINGS_RUBRIC) is defined here once and travels with
   each result, so the Scorecard shows exactly the rubric the grade was given with.
   ============================================================ */
import { jsToJson } from "./worker-drive-work.js";

export const FILINGS_POINTS = 40;
export const FILINGS_RUBRIC = {
  points: FILINGS_POINTS,
  checks: ["on the Drive, a real file (not empty, not a placeholder)", "in its exact numbered folder", "named the firm's way, every part", "the right version label (DRAFT, SUPERSEDED-date)", "one copy only, none stray"],
  // mark: [symbol, label, the share of the document's points it earns (◐: the share of its four checks it passes, sent with each item)]
  marks: { ok: ["✓", "filed", 1], part: ["◐", "partly right", null], miss: ["✗", "missing or wrong", 0], todo: ["○", "still to do", 0] },
  how: "Each document the course expects filed that day is an equal share of the points. On the Drive as a real file, it is checked four ways (its folder, its name, its version label, one copy): ✓ all four in full, ◐ the share it passes, ✗ none. Not on the Drive: ✗ once the day is closed, ○ still to do while it is open (0 until it is filed). Never 100% while any document isn't ✓.",
};
const label = (n) => `📂 Day ${n} filings`;
const short = (p) => String(p || "").split("/").pop();
const clip = (s, n = 200) => { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

/* ---------- the plan: the same rule as js/cm-cms-file.js plan() ---------- */
/* {n: [{id, title, cms, folder}]}: each document by the Case Flow day it is due. `sequence`: CM_CASE_FLOW.sequence,
   `docs`: CM_CF_DOCS, `packets`: CM_CF_DOC_PACKETS. */
export function filingPlan(sequence, docs, packets) {
  const taught = {};
  (sequence || []).forEach((sd) => (sd.phases || []).forEach((ph) => (ph.blocks || []).forEach((b) => { taught[b] = sd.n; })));
  const offered = {};
  Object.entries(packets || {}).forEach(([k, ids]) => { if (taught[k]) (ids || []).forEach((id) => { offered[id] = Math.min(offered[id] || Infinity, taught[k]); }); });
  const inPacket = new Set(); Object.values(packets || {}).forEach((ids) => (ids || []).forEach((id) => inPacket.add(id)));
  const days = {};
  (docs || []).forEach((x) => {
    if (!x || !inPacket.has(x.id) || x.amends || x.unlock || !offered[x.id]) return;   // (an "old" document: never expected)
    const n = Math.max(x.day || 0, offered[x.id]);
    (days[n] = days[n] || []).push({ id: x.id, title: String(x.title || x.id), cms: String(x.cms || ""), folder: String(x.folder || "") });
  });
  return days;
}
/* The array or object literal that opens at src[i], as text (strings and comments skipped), or null. */
export function literalAt(src, i) {
  if (i < 0) return null;
  let d = 0, q = "";
  for (let j = i; j < src.length; j++) {
    const c = src[j];
    if (q) { if (c === "\\") j++; else if (c === q) q = ""; continue; }
    if (c === '"' || c === "'" || c === "`") { q = c; continue; }
    if (c === "/" && src[j + 1] === "/") { const e = src.indexOf("\n", j); j = e < 0 ? src.length : e; continue; }
    if (c === "/" && src[j + 1] === "*") { const e = src.indexOf("*/", j + 2); j = e < 0 ? src.length : e + 1; continue; }
    if (c === "[" || c === "{") d++;
    else if (c === "]" || c === "}") { d--; if (!d) return src.slice(i, j + 1); }
  }
  return null;
}
const literal = (src, re) => { const m = re.exec(src); if (!m) return null; const t = literalAt(src, m.index + m[0].length - 1); return t ? JSON.parse(jsToJson(t)) : null; };
/* The plan from the two course files' text. */
export function parseFilingPlan(dataSrc, docsSrc) {
  const sequence = literal(String(dataSrc || ""), /^\s*sequence\s*:\s*\[/m);
  const docs = literal(String(docsSrc || ""), /window\.CM_CF_DOCS\s*=\s*\[/);
  const packets = literal(String(docsSrc || ""), /window\.CM_CF_DOC_PACKETS\s*=\s*\{/);
  if (!Array.isArray(sequence) || !Array.isArray(docs) || !packets) throw new Error("The course's filing plan couldn't be read.");
  return filingPlan(sequence, docs, packets);
}
let PLAN = null;
export async function courseFilingPlan(env) {
  if (PLAN) return PLAN;
  if (!env || !env.ASSETS || typeof env.ASSETS.fetch !== "function") throw new Error("The course data can't be read here (no ASSETS binding).");
  const get = async (p) => { const r = await env.ASSETS.fetch(new Request("https://assets.local/js/" + p)); if (!r.ok) throw new Error(`${p} couldn't be read (${r.status}).`); return r.text(); };
  const [data, docs] = await Promise.all([get("cm-case-flow-data.js"), get("cm-case-flow-docs.js")]);
  PLAN = parseFilingPlan(data, docs);
  return PLAN;
}
export const _resetFilingPlan = (p) => { PLAN = p || null; };

/* ---------- one day's filings, from the Drive as the snapshot read it ---------- */
/* Each document expected that day, checked on the Drive (the owner: "as thorough as possible"):
     present      a copy of it is on the Drive (the platform's copy of what was filed in the CMS, or one filed by hand and
                  known for certain), and it is a real file: not empty or a placeholder (under MIN_BYTES, where the listing
                  gives a size) and not a shortcut. Not present, or not real: ✗, and nothing else is checked;
   then four checks, each an equal share of the document's points:
     folder       in its exact numbered folder (CM_CF_DOCS folder → DRIVE_HOMES), in that folder itself, not a subfolder
                  of it and not the drive's top folder;
     name         every part of the firm's convention (<Case ID>_<Last-First>_<Type>_<YYYY-MM-DD>.<ext>, worker.js
                  driveNaming / nameCheck): which part is off is said, never the answer itself;
     version      the version label the course requires (_DRAFT on a draft, _SUPERSEDED-<date> on a replaced version kept
                  beside the one that replaced it), from the same check;
     one copy     no second copy of it anywhere on the drive (a stray copy in another folder or the top folder counts).
   All four: ✓; some: ◐ with that share; none: ✗. A name the platform itself gave (not the trainee's doing, driveNaming
   `scored: false`) is said and never charged.
   `S`: worker.js driveSnapshot (S.files, S.where(fid) → {id, name, path}, S.copyOf(docId), S.readingOf(docId));
   `N`: driveNaming (N.byFile[fid] → {ok, scored, want, parts}); `homes`: DRIVE_HOMES; `open`: the day isn't closed yet. */
export const MIN_BYTES = 1024;
const PART_WORD = { "Case ID": "the Case ID", "Last-First": "the client (Last-First)", Type: "the Type", "YYYY-MM-DD": "the date", ext: "the extension", parts: "its pieces (four, joined by underscores)" };
const PATTERN = "<Case ID>_<Last-First>_<Type>_<YYYY-MM-DD>.<ext>";
const words = (xs) => (xs.length < 2 ? xs.join("") : xs.slice(0, -1).join(", ") + " and " + xs[xs.length - 1]);
export function gradeFilings(n, list, S, rec, N, { open, homes }) {
  list = list || [];
  if (!list.length) return null;
  const byFile = (N && N.byFile) || {}, sure = [].concat((rec && rec.saved) || [], (rec && rec.handFiled) || []);
  const folderIds = (rec && rec.folders) || {}, fileOf = (fid) => (S.files && S.files[fid]) || null, real = new Set();
  const items = list.map((d) => {
    const home = homes[d.folder] || "", c = S.copyOf(d.id);
    const fold = short(home) || d.folder;
    if (!c) {
      const r = S.readingOf && S.readingOf(d.id);
      if (r) return [d.id, "miss", fold, `"${clip(r.name, 80)}" is read as it, but isn't the course's file of it`, 0];
      return open ? [d.id, "todo", fold, "not on the Drive yet", 0] : [d.id, "miss", fold, "not on the Drive: file it in the CMS so its copy lands in its folder", 0];
    }
    const f = fileOf(c.id) || {};
    if (f.mimeType === "application/vnd.google-apps.shortcut") return [d.id, "miss", fold, "only a shortcut is on the Drive, not the document itself", 0];
    if (f.size != null && f.size !== "" && Number(f.size) < MIN_BYTES) return [d.id, "miss", fold, `the file on the Drive is empty or a placeholder (${Number(f.size)} bytes): file the document itself`, 0];
    real.add(d.id);
    const wrong = [];
    // folder: the exact numbered folder, the file in it itself
    if (c.path !== home) wrong.push(`in ${c.path == null ? "a folder outside the firm's structure" : short(c.path) || "the drive's top folder"}, not in its numbered folder`);
    else if (folderIds[home] && f.parent && f.parent !== folderIds[home]) wrong.push(`in a subfolder of ${fold}: keep it in ${fold} itself`);
    // name and version (only what the trainee is charged for: a name the platform gave is said, never charged)
    const nm = c.id ? byFile[c.id] : null, parts = (nm && !nm.ok && nm.parts) || [];
    const nameParts = parts.filter((p) => p !== "label"), label = parts.includes("label");
    const note = [];
    if (nameParts.length) (nm.scored ? wrong : note).push(`named "${clip(c.name, 70)}": ${words([...new Set(nameParts.map((p) => PART_WORD[p] || p))])} ${nameParts.length === 1 ? "isn't" : "aren't"} the firm's convention (${PATTERN})${nm.scored ? "" : " (not charged: the name it was uploaded under)"}`);
    if (label) (nm.scored ? wrong : note).push(`the version label isn't the course's: a draft carries _DRAFT, a version a newer one replaced _SUPERSEDED- and that version's date${nm.scored ? "" : " (not charged)"}`);
    // one copy: every copy of it on the drive, wherever it is
    const copies = [...new Set(sure.filter((x) => x && x.docId === d.id && x.id && S.where(x.id)).map((x) => x.id))];
    if (copies.length > 1) wrong.push(`${copies.length} copies on the Drive (${[...new Set(copies.map((id) => { const w = S.where(id) || {}; return w.path == null ? "outside the firm's folders" : short(w.path) || "the top folder"; }))].join(", ")}): keep one, in its folder`);
    const failed = (c.path !== home || (folderIds[home] && f.parent && f.parent !== folderIds[home]) ? 1 : 0) + (nameParts.length && nm.scored ? 1 : 0) + (label && nm.scored ? 1 : 0) + (copies.length > 1 ? 1 : 0);
    const credit = (4 - failed) / 4;
    if (!failed) return [d.id, "ok", fold, clip(note.join("; "), 240), 1];
    return [d.id, failed === 4 ? "miss" : "part", fold, clip(wrong.concat(note).join("; "), 300), credit];
  });
  const credit = items.reduce((t, it) => t + (typeof it[4] === "number" ? it[4] : FILINGS_RUBRIC.marks[it[1]][2] || 0), 0), total = items.length;
  const count = (m) => items.filter((it) => it[1] === m).length;
  const todo = count("todo"), miss = count("miss"), part = count("part"), filed = real.size;
  let score = Math.round((100 * credit) / total);
  if (score >= 100 && count("ok") < total) score = 99;
  const got = Math.floor((FILINGS_POINTS * credit) / total + 1e-9);
  const name = (id) => (list.find((d) => d.id === id) || {}).title || id;
  const notes = [];
  if (todo) notes.push(`📂 Still to do: ${filed} of ${total} of Day ${n}'s documents are on the Drive (${todo} to file today).`);
  if (miss) notes.push(`📂 Missing from the Drive: ${items.filter((it) => it[1] === "miss").slice(0, 3).map((it) => `${name(it[0])} (${it[3]})`).join("; ")}${miss > 3 ? ` and ${miss - 3} more` : ""}.`);
  if (part) notes.push(`📂 To put right: ${items.filter((it) => it[1] === "part").slice(0, 2).map((it) => `${name(it[0])} (${it[3]})`).join("; ")}${part > 2 ? ` and ${part - 2} more` : ""}.`);
  const at = new Date().toISOString();
  return { label: label(n), max: FILINGS_POINTS, got, notes: notes.map((x) => clip(x, 320)), dim: "compliance",
    filings: { n, open: !!open, total, filed, ok: count("ok"), part, miss, todo, score, at, rubric: FILINGS_RUBRIC, items } };
}
/* What a day's grade says of its filings, in short (the page's progress copy keeps this: js/cm-drive.js dayRecord). */
export const filingsBrief = (f) => (f ? { total: f.total, filed: f.filed, ok: f.ok, todo: f.todo, miss: f.miss, part: f.part, score: f.score, open: f.open, at: f.at } : null);

/* ---------- the hook for both graders (worker.js driveGrade, worker-drive-work.js gradeStructure) ----------
   dayFilings(env, {kv, homes}, id, rec, S, N, days) → {
     grade(n, gradeDay): Day n's grade, gradeDay(extraRows) with the filings row added, and its brief as `filings`;
     one: Day 1's grade (the filings alone), or null }
   One KV read (the trainee's progress, for which days are closed); the plan is read once per Worker instance. A plan
   that can't be read leaves every grade as it was. */
export async function dayFilings(env, { kv, homes }, id, rec, S, N, days) {
  let plan = null;
  try { plan = await courseFilingPlan(env); } catch (e) { console.error(e && e.message); }
  let dp = {};
  try { const p = JSON.parse((await kv.get(`progress:${id}`)) || "null"); dp = (p && p.data && p.data["day-progress"]) || {}; }
  catch (e) { if (/limit|too many/i.test(String((e && e.message) || e))) throw e; }
  const closed = (n) => !!(dp[10 + n] && dp[10 + n].done);
  const rowOf = (n) => (plan ? gradeFilings(n, plan[n], S, rec, N, { open: !closed(n), homes }) : null);
  const withBrief = (g, row) => (row && g ? Object.assign(g, { filings: filingsBrief(row.filings) }) : g);
  const one = (() => {
    const row = rowOf(1); if (!row) return null;
    const f = row.filings;
    return { score: f.score, passed: f.score >= 70, rows: [row], dims: { compliance: f.score }, issues: row.notes.slice(0, 6), filings: filingsBrief(f), at: f.at };
  })();
  return {
    one,
    grade(n, gradeDay) { const row = rowOf(n); return withBrief(gradeDay(row ? [row] : []), row); },
    days: [1].concat(days || []),
  };
}
