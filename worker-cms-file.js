/* ============================================================
   🗂 John Doe's file, read from the CMS and graded (worker.js imports this; js/cm-cms-read.js shows it)

   The 🗂 CMS Case File grade (js/cm-cms-file.js) graded the file only from what the course heard: the Check Your Work
   items of the CMS activities and the case the CMS reported open. Most trainees showed "not done yet" though their file
   in LSH CaseWorX had plenty in it. This reads the file itself, from the CMS, and grades it against what a correct
   John Doe file holds by each Case Flow day the trainee has reached.

   THE READ (readCms). POST <CMS_ORIGIN>/api/course-cases (env.CMS_ORIGIN overrides the origin, for a preview), with
     Authorization: Bearer <system ticket>
     ticket = base64url(JSON payload) + "." + base64url(HMAC-SHA256, key "portal-sso:" + PORTAL_SSO_SECRET, over the payload text)
     payload {"r":"s","p":"course-cases","exp":now + 5 min,"j":<random>}   (the same signing as /api/auth/tool-ticket)
   and the body {"trainees":[{key, first, last, batch, u}]}, at most CMS_BATCH (200) to a call. The CMS answers
   {"success":true,"at":ms,"results":[{key, found, username, why, cases:[{id, caseId, clientName, phase, isDraft, updatedAt,
   content}]}]}: each trainee's John Doe cases, newest first. No secret, a 404 (the endpoint not deployed yet), a 401/403
   (the secret differs), a network failure or an answer that isn't the protocol's: nothing is graded, the reason is kept
   (cms-read-run.why) and the trainer's view says it; no trainee is ever shown an error.

   THE GRADE (gradeCase). The newest John Doe case, against RUBRIC: what a correct file holds by the end of each day
   (from curriculum/5-day-flow/case-file.md, the course's facts), each item read from the CMS screen it belongs on
   (the case content's own fields: dateOfLoss, solBar/solLitigation, complaintFiled, discoveryCutoff, trialDate; the
   html of Insurance, Parties, Treatment, Notes, Tasks, Liens, Litigation; the keyed sections: Parties Involved,
   Settlement, Demand, ADR, Opposing Counsel …). Matching is tolerant: case and spacing ignored, a name in either order,
   money in any form ($10,000 · 10000.00 · 10k), a date in any common form (02/06/2026 · 2/6/26 · 2026-02-06 · Feb 6, 2026).
   Dates are the trainee's own: the case year on their Case Flow record (caseYear: whole weeks, js/cm-case-dates.js) and
   the CMS Date of Loss offset (dolOffset, for the year it was taken in) move every date as the course moves them; the
   claim numbers' year moves with the case year. An item found in the file but not on its screen counts half; a value
   that is there but wrong (a limit, the Date of Loss, the SOL) counts 0 and says what it reads. A day whose Knowledge
   Check is passed (closed) counts a missing item 0; on the open day a missing item is "still to do" and also counts 0
   (the score is out of the whole day, never only what is in the file so far). Once a closed day's item has been in the file it stays
   credited (Track A's settlement figures, replaced by Track B's on Days 4–5, aren't lost).

   WHEN. Every hour, from worker.js scheduled() (cmsFileHourly), before the Drive work: within CMS_READ_KV_BUDGET KV
   operations (default 150, beside the Drive work's 800 under the 1,000 an invocation) and CMS_READ_CALLS calls to the CMS
   (default 2, 400 trainees). The roster (who to read, their name, batch, Portal id, case year, offset and days closed) is
   kept in cms-read-run and refreshed a few dozen trainees an hour from their trainee: and progress: records (new ones
   first), so a quiet hour is a handful of KV operations and one call to the CMS. A trainee's result (cmsread:<id>) is
   written only when it changed. On demand: a trainer's ⚡ Run now (action "runNow": the same run with a bigger budget,
   CMS_READ_KV_BUDGET_NOW, default 600) or for one trainee ("readFor"); and a trainee opening their scorecard ("mine",
   refreshed at most every 10 minutes).
   Who: approved, not archived trainees who have started Case Flow (a Case Flow record on their progress).

   /api/cms-file actions: "mine" (a trainee: their own result), "reportAll" (a trainer: {results, run} for the ids given),
   "runNow" and "readFor" (a trainer).
   ============================================================ */

export const CMS_ORIGIN = "https://lshcasemanagementtraining-trainingcrm.pages.dev";   // LSH CaseWorX (js/lsh-tool-links.js CMS_HOSTS)
export const CMS_PATH = "/api/course-cases";
export const CMS_BATCH = 50;   // (the CMS takes 200; its answers carry each case's content, so 50 to a call)
export const RUN_KEY = "cms-read-run";
export const READ_KEY = (id) => `cmsread:${id}`;
/* 🔗 the Case ID a trainee pasted in Day 1's Skill Building (js/cm-cms-case-id.js, their progress "cms-case-id": {id, at}):
   sent with them, and the CMS puts that case first (pasted: true) when it is one of their own */
export const CASE_ID_KEY = "cms-case-id";
export const okCaseId = (v) => { const t = String(v || "").trim().toUpperCase(); return /^[A-Z0-9][A-Z0-9-]{4,38}[A-Z0-9]$/.test(t) ? t : ""; };
// (or, pasted nowhere, the CMS Case ID logged on the first CMS activity's 🧾 Log Your Work: case-flow work[<block>].ref)
const caseIdOf = (prog) => { const d = (prog && prog.data) || {}, p = okCaseId((d[CASE_ID_KEY] || {}).id); if (p) return p;
  const w = Object.values(((d["case-flow"] || {}).work) || {}).filter((x) => x && x.tool === "cms" && okCaseId(x.ref)).sort((a, b) => String(b.at || "").localeCompare(String(a.at || "")))[0];
  return w ? okCaseId(w.ref) : ""; };
export const PASTE_EVERY_MS = 60 * 1000;   // (a Case ID just pasted is read at once, once a minute at most)
export const SELF_EVERY_MS = 10 * 60 * 1000;          // a trainee's own refresh, at most this often
const DEFAULT_KV = 100, DEFAULT_KV_NOW = 600, DEFAULT_CALLS = 2;   // (the hourly run shares the invocation with the Drive work: 800 of the 1,000 KV operations and 40 of the 50 subrequests are its)
const enc = new TextEncoder();
const clip = (s, n = 200) => { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n - 1) + "…" : s; };
const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

/* ---------- the system ticket ---------- */
export async function hmacB64(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64url(new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(msg))));
}
export async function systemTicket(secret, now = Date.now()) {
  const t = { r: "s", p: "course-cases", exp: now + 5 * 60 * 1000, j: b64url(crypto.getRandomValues(new Uint8Array(6))) };
  const payload = b64url(enc.encode(JSON.stringify(t)));
  return `${payload}.${await hmacB64("portal-sso:" + secret, payload)}`;
}
const secretOf = (env) => String(env.PORTAL_SSO_SECRET || "").trim();
const originOf = (env) => { const o = String(env.CMS_ORIGIN || "").trim().replace(/\/+$/, ""); return /^https:\/\/[a-z0-9.-]+$/i.test(o) ? o : CMS_ORIGIN; };

/* ---------- the read: {ok, at, results: {key: result}, why, code, status, calls} ---------- */
export async function readCms(env, trainees, opts = {}) {
  const doFetch = opts.fetch || fetch, maxCalls = opts.maxCalls || Infinity, out = { ok: false, at: new Date().toISOString(), results: {}, why: "", code: "", status: 0, calls: 0, asked: 0 };
  const secret = secretOf(env);
  if (!secret) return Object.assign(out, { code: "no-secret", why: "PORTAL_SSO_SECRET isn't set on this Worker, so the CMS can't be asked for the trainees' files (the same secret as the Portal's and the CMS's)." });
  const list = (trainees || []).filter((t) => t && t.key);
  if (!list.length) return Object.assign(out, { ok: true, why: "" });
  for (let i = 0; i < list.length; i += CMS_BATCH) {
    if (out.calls >= maxCalls) { out.why = out.why || `Read ${out.asked} of ${list.length} trainees this run (the rest on the next).`; out.code = out.code || "partial"; break; }
    const batch = list.slice(i, i + CMS_BATCH);
    let r, j = null;
    try {
      out.calls++;
      r = await doFetch(originOf(env) + CMS_PATH, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${await systemTicket(secret)}` },
        body: JSON.stringify({ trainees: batch.map((t) => ({ key: t.key, first: t.first || "", last: t.last || "", batch: t.batch || "", u: t.u || "", caseId: okCaseId(t.caseId) })) }) });
    } catch (e) { return Object.assign(out, { ok: false, code: "unreachable", why: `The CMS couldn't be reached (${clip((e && e.message) || e, 120)}).` }); }
    out.status = r.status;
    if (r.status === 404) return Object.assign(out, { ok: false, code: "not-deployed", why: "The CMS doesn't have /api/course-cases yet (404): its course-cases endpoint has to be deployed first." });
    if (r.status === 503) return Object.assign(out, { ok: false, code: "unreachable", why: "The CMS couldn't check this course's ticket right now (503: it has no secret and the Portal can't be reached). It's tried again next hour." });
    if (r.status === 401) { let c = ""; try { c = ((await r.json()) || {}).code || ""; } catch (e) {}
      if (c === "expired") return Object.assign(out, { ok: false, code: "refused", why: "The CMS said this course's ticket had expired (401 expired): check the Worker's clock; it's tried again next hour." });
      if (c === "wrong-purpose" || c === "not-system" || c === "format" || c === "missing") return Object.assign(out, { ok: false, code: "refused", why: `The CMS refused this course's ticket (401 ${c}): the ticket's form doesn't match the CMS's /api/course-cases.` }); }
    if (r.status === 401 || r.status === 403) return Object.assign(out, { ok: false, code: "refused", why: `The CMS refused this course's ticket (${r.status}): PORTAL_SSO_SECRET here must be the same as the CMS's.` });
    try { j = await r.json(); } catch (e) { j = null; }
    if (!r.ok || !j || j.success !== true || !Array.isArray(j.results)) return Object.assign(out, { ok: false, code: "bad-answer", why: `The CMS answered ${r.status}${j && j.error ? `: ${clip(j.error, 160)}` : " without the trainees' cases"}.` });
    j.results.forEach((x) => { if (x && typeof x.key === "string") out.results[x.key] = x; });
    out.asked += batch.length;
    if (j.at) out.cmsAt = j.at;
  }
  out.ok = true;
  return out;
}

/* ---------- the trainee's own dates (js/cm-case-dates.js, on the server) ---------- */
const DAY = 864e5, utc = (y, m, d) => Date.UTC(y, m - 1, d), BASE = 2026, BASE_DOL = utc(2026, 2, 6), BASE_DAY1_END = utc(2026, 4, 8);
const leap = (y) => (y % 4 === 0 && y % 100 !== 0) || y % 400 === 0;
export function shiftFor(Y) { if (!(Y >= BASE) || leap(Y) || leap(Y + 1)) return null; const d = Math.round((utc(Y, 2, 6) - BASE_DOL) / DAY); return d - (d % 7); }
export function freshYear(t) { let best = BASE; for (let Y = BASE; Y <= new Date(t).getUTCFullYear() + 1; Y++) { const s = shiftFor(Y); if (s != null && BASE_DAY1_END + s * DAY <= t) best = Y; } return best; }
const validYear = (y) => { y = parseInt(y, 10); return shiftFor(y) != null ? y : null; };
const okDays = (n) => { n = parseInt(n, 10); return Number.isFinite(n) && Math.abs(n) <= 3650 ? n : 0; };
/* {year, S (days), O (days), K (years)} from the trainee's Case Flow record (progress data "case-flow") */
export function datesOf(cf, now = Date.now()) {
  cf = cf || {};
  const worked = (cf.modules && Object.values(cf.modules).some((m) => m && ((m.answers || []).some(Boolean) || (m.kc || []).some(Boolean) || m.quiz || m.ai || m.savedAt))) || cf.ticks || cf.calls;
  const year = validYear(cf.caseYear) || (worked ? BASE : freshYear(now));
  return { year, S: shiftFor(year), O: Number(cf.dolYear) === year ? okDays(cf.dolOffset) : 0, K: year - BASE };
}
const dayNo = (y, m, d) => { if (m < 1 || m > 12 || d < 1 || d > 31) return null; const t = utc(y, m, d), x = new Date(t); return x.getUTCMonth() === m - 1 && x.getUTCDate() === d ? Math.round(t / DAY) : null; };
const fmtDay = (n) => { const x = new Date(n * DAY); return `${String(x.getUTCMonth() + 1).padStart(2, "0")}/${String(x.getUTCDate()).padStart(2, "0")}/${x.getUTCFullYear()}`; };
const plusYears = (n, k) => { const x = new Date(n * DAY), y = x.getUTCFullYear() + k, m = x.getUTCMonth() + 1; return dayNo(y, m, x.getUTCDate()) ?? dayNo(y, m, x.getUTCDate() - 1); };
/* a base (2026) date "MM/DD/YYYY" as this trainee's day number */
export function expectDay(mdY, T) {
  const [m, d, y] = mdY.split("/").map(Number), base = Math.round(utc(y, m, d) / DAY), rolledDol = Math.round(BASE_DOL / DAY) + T.S;
  const n = base + T.S;
  return n >= rolledDol ? n + T.O : n;
}
const claimFor = (c, T) => c.replace(/^([A-Z]{2,4}-)(2[4-9])(-\d{4,6})$/, (a, p, yy, s) => `${p}${String((+yy + T.K) % 100).padStart(2, "0")}${s}`);

/* ---------- reading the case content as text ---------- */
const ENT = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ndash: "–", mdash: "—", rsquo: "’", lsquo: "‘", ldquo: "“", rdquo: "”", hellip: "…" };
export function textOf(html) {
  return String(html == null ? "" : html)
    .replace(/<(select|button|script|style|template)\b[\s\S]*?<\/\1\s*>/gi, " ")
    .replace(/<br\s*\/?>|<\/(div|p|td|th|tr|li|h\d|label)\s*>/gi, " \n ")
    .replace(/<[^>]*>/g, " ")
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (a, e) => e[0] === "#" ? String.fromCodePoint(parseInt(e[1] === "x" || e[1] === "X" ? e.slice(2) : e.slice(1), e[1] === "x" || e[1] === "X" ? 16 : 10) || 32) : (ENT[e.toLowerCase()] || " "))
    .replace(/[ \t\u00a0]+/g, " ").replace(/\s*\n\s*/g, "\n").trim();
}
const keyedText = (k) => { if (!k || typeof k !== "object") return ""; if (k.html != null) return textOf(k.html); return Object.values(k.fields || {}).map(textOf).join("\n"); };
const allStrings = (v, out = []) => { if (typeof v === "string") out.push(textOf(v)); else if (Array.isArray(v)) v.forEach((x) => allStrings(x, out)); else if (v && typeof v === "object") Object.values(v).forEach((x) => allStrings(x, out)); return out; };
const cardsOf = (html) => String(html || "").split(/(?=<div\b[^>]*class="[^"]*\bpdf-card\b)/i).map(textOf).filter(Boolean);
/* the case's screens as text */
/* any value of the CMS's named fields as text: a row as "Label: value" lines, a list one entry after another */
export function flat(v, label) {
  if (v == null || v === "") return "";
  if (typeof v === "string" || typeof v === "number" || typeof v === "boolean") { const t = String(v).trim(); return t ? (label ? `${label}: ${t}` : t) : ""; }
  if (Array.isArray(v)) return v.map((x) => flat(x)).filter(Boolean).join("\n");
  if (typeof v === "object") return Object.entries(v).map(([k, x]) => flat(x, /^\d+$/.test(k) ? "" : k)).filter(Boolean).join("\n");
  return "";
}
/* the case's screens as text, from the CMS's named fields (cases[].fields, functions/_case-fields.js in the CMS) */
export function screensOfFields(cs) {
  const f = cs.fields || {}, P = f.profile || {}, L = f.litigation || {}, K = f.keyed || {}, R = f.keyedRows || {};
  const k = (...ids) => ids.map((id) => flat(K[id])).filter(Boolean).join("\n"), rows = (...ids) => ids.map((id) => flat(R[id])).filter(Boolean).join("\n");
  const j = (...xs) => xs.map((x) => flat(x)).filter(Boolean).join("\n");
  const card = (x) => flat(x);
  const S = {
    client: j(f.clientName || cs.clientName, f.phone, P.dob, P.email, P.address, k("kx-client-id", "kx-intake")),
    dol: flat(f.dateOfLoss), sol: j(f.sol, L.sol),
    complaintFiled: flat(L.complaintFiled), discoveryCutoff: flat(L.discoveryCutoff), trialDate: flat(L.trialDate),
    parties: j(rows("kx-parties", "kx-authorized"), f.passengers, f.police, f.thirdPartyVehicle, f.clientVehicle, P.emergencyContact),
    employment: j(P.employer, P.jobTitle, P.employmentStatus, k("kx-employment", "kx-wages")),
    ins: j(f.biClaims, f.pipUmClaims, rows("kx-insurance-extra"), k("kx-ins-call", "kx-pd-claim"), f.healthInsurance, f.subrogation),
    insCards: [].concat(f.biClaims || [], f.pipUmClaims || [], R["kx-insurance-extra"] || []).map(card).filter(Boolean),
    treat: j(f.chronology, f.providers, k("kx-injury"), f.otherTreatmentNotes),
    notes: j(f.notes, f.critical, k("kx-critical"), P.narrative),
    tasks: j(f.tasks, L.tracker), liens: j(f.liens, f.subrogation, f.healthInsurance),
    settle: j(k("kx-settlement", "kx-settlement-um", "kx-wages", "kx-noneconomic"), rows("kx-demand"), f.caseCosts, f.targetSettlement, P.nonEconomicDamages),
    lit: j(L, rows("kx-counsel")),
    counsel: rows("kx-counsel"), adr: rows("kx-adr"), docs: j(f.documents),
    phase: flat(f.phase || cs.phase),
    caseType: j(f.caseType, f.caseTypeOther).replace(/\n/g, " "),
  };
  S.all = j(f, cs.clientName, cs.phase);
  return S;
}
export function screensOf(cs) {
  if (cs && cs.fields && typeof cs.fields === "object") return screensOfFields(cs);
  const c = (cs && cs.content) || {}, H = c.html || {}, K = c.keyed || {}, I = c.intake || {};
  const k = (...ids) => ids.map((id) => keyedText(K[id])).join("\n");
  const S = {
    client: [cs && cs.clientName, k("kx-client-id", "kx-intake")].join("\n"),
    dol: String(c.dateOfLoss || ""), sol: [c.solBar, c.solLitigation].filter(Boolean).join("\n"),
    complaintFiled: String(c.complaintFiled || ""), discoveryCutoff: String(c.discoveryCutoff || ""), trialDate: String(c.trialDate || ""),
    parties: [k("kx-parties", "kx-authorized"), textOf(H.pass), textOf(H.police)].join("\n"),
    employment: k("kx-employment", "kx-wages"),
    ins: [textOf(H.bi), textOf(H.pipum), k("kx-insurance-extra", "kx-ins-call", "kx-pd-claim")].join("\n"),
    insCards: cardsOf(H.bi).concat(cardsOf(H.pipum), cardsOf((K["kx-insurance-extra"] || {}).html)),
    treat: [textOf(H.facs), textOf(H.chrono), k("kx-injury")].join("\n"),
    notes: [textOf(H.notes), k("kx-critical"), String(I.narrative || "")].join("\n"),
    tasks: textOf(H.tasks), liens: textOf(H.liens),
    settle: [k("kx-settlement", "kx-settlement-um", "kx-demand", "kx-wages", "kx-noneconomic"), textOf(H.fin)].join("\n"),
    lit: [textOf(H.lit), c.complaintFiled, c.discoveryCutoff, c.trialDate, c.solLitigation, k("kx-counsel")].filter(Boolean).join("\n"),
    counsel: k("kx-counsel"), adr: k("kx-adr"), docs: textOf(H.docs),
    phase: [cs && cs.phase].concat(c.sels || []).filter((x) => typeof x === "string").join("\n"),
    caseType: [c.caseType, c.caseTypeOtherVisible ? textOf(c.caseTypeOther) : ""].filter(Boolean).join(" "),
  };
  S.all = [cs && cs.clientName, cs && cs.phase].concat(allStrings(c)).filter(Boolean).join("\n");
  return S;
}

/* ---------- tolerant matching ---------- */
const low = (s) => String(s || "").toLowerCase();
const alnum = (s) => low(s).replace(/[^a-z0-9]/g, "");
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
/* a name: every word of it, as a word, within a few words of each other, in any order ("Doe, John") */
export function hasName(text, name) {
  const t = low(text), words = low(name).replace(/&/g, " ").split(/[^a-z0-9']+/).filter((w) => w.length > 1 && !/^(and|of|the|llc|inc)$/.test(w));
  if (!words.length) return false;
  const at = words.map((w) => { const re = new RegExp(`(^|[^a-z0-9])${esc(w)}(?=$|[^a-z0-9])`, "g"), xs = []; let m; while ((m = re.exec(t))) xs.push(m.index); return xs; });
  if (at.some((xs) => !xs.length)) return false;
  if (words.length === 1) return true;
  return at[0].some((p) => at.every((xs) => xs.some((q) => Math.abs(q - p) <= 40 + name.length)));
}
/* every amount of money in a text, in cents */
export function moneyIn(text) {
  const out = new Set(), re = /(?<![\w./-])\$?\s?(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?(?:\s?([kK])\b)?(?![\w-]|\/\d|\.\d)/g;
  let m; while ((m = re.exec(String(text || "")))) { let v = Number(m[1].replace(/,/g, "")) * 100 + (m[2] ? Number(m[2].padEnd(2, "0")) : 0); if (m[3]) v *= 1000; out.add(v); }
  return out;
}
const fmtMoney = (c) => "$" + (c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const MON = { jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12 };
/* every date in a text, as day numbers */
export function datesIn(text) {
  const s = String(text || ""), out = [];
  const y4 = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y));
  let m; const a = /(?<![\d/.-])(\d{1,2})[/.-](\d{1,2})[/.-](\d{4}|\d{2})(?![\d/])/g;
  while ((m = a.exec(s))) { const n = dayNo(y4(m[3]), +m[1], +m[2]); if (n != null) out.push(n); }
  const b = /(?<!\d)(\d{4})-(\d{1,2})-(\d{1,2})(?!\d)/g;
  while ((m = b.exec(s))) { const n = dayNo(+m[1], +m[2], +m[3]); if (n != null) out.push(n); }
  const c = /\b(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?\s+(\d{1,2})(?:st|nd|rd|th)?,?\s+(\d{4})\b/gi;
  while ((m = c.exec(s))) { const n = dayNo(+m[3], MON[m[1].toLowerCase()], +m[2]); if (n != null) out.push(n); }
  const d = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*\.?,?\s+(\d{4})\b/gi;
  while ((m = d.exec(s))) { const n = dayNo(+m[3], MON[m[2].toLowerCase()], +m[1]); if (n != null) out.push(n); }
  return out;
}

/* ---------- the rubric: what a correct CMS file holds by the end of each Case Flow day ----------
   [id, day, area, screen, kind, want, label (the trainer's, with the answer), hint (the trainee's, without it), where]
   kind: name · text (alphanumerics only, any of the alternatives) · re · money · date (any of `where`) · field (a single
   date field: dol, complaintFiled, discoveryCutoff, trialDate) · sol (the SOL field: the Date of Loss + 2 years) ·
   card ({carrier, limit}: the Insurance card naming the carrier holds the limit) · phase · caseType.
   Dates and claim numbers are the course's (2026); each trainee's are worked out from them (datesOf). */
const P = "parties", INS = "ins", TR = "treat", N = "notes", TK = "tasks", L = "liens", ST = "settle", LIT = "lit";
/* 📐 the points: an item a wrong value of which costs the client money or a deadline (the dates that bar or set the case,
   the limits, the lien and settlement figures, the docketed deadlines) is worth 10; every other item 5. A day's score is
   the points earned of ALL the day's points (an item still to do counts 0, so an unfinished file is never 100%). The result carries each
   item's points, so 🏅 Scorecard's 🗂 CMS Grading shows the rubric the grade was made with (js/cm-cms-read.js). */
export const CRITICAL = new Set(["d1-dol", "d1-sol", "d1-bi", "d1-hum", "d1-rum", "d2-lien-amt", "d2-specials", "d2-total", "d2-tld", "d3-gross", "d3-psh", "d3-rsr", "d3-net", "d3-disb",
  "d4-filed", "d4-service", "d4-rogs", "d4-cutoff", "d4-trial", "d4-mediation", "d5-award", "d5-psh", "d5-rsr", "d5-net"]);
export const RUBRIC = [
  // Day 1: the file opened, intake to the first weeks of treatment
  ["d1-client", 1, "open", "📝 New Intake", "name", "John Doe", "Client: John Doe", "The client's name", ["client"]],
  ["d1-dol", 1, "open", "Case header → Date of Loss", "field", ["dol", "02/06/2026"], "Date of Loss 02/06/2026", "The Date of Loss", []],
  ["d1-type", 1, "open", "Case header → Case Type", "caseType", /\bmva\b|motor|auto|vehicle/i, "Case type: MVA", "The case type", []],
  ["d1-smith", 1, "parties", "Parties Involved", "name", "Robert Smith", "At-fault driver: Robert Smith", "The at-fault driver", [P]],
  ["d1-alvarez", 1, "parties", "Parties Involved", "name", "Kevin Alvarez", "Host driver: Kevin Alvarez", "The driver of the car John rode in", [P]],
  ["d1-margaret", 1, "parties", "Parties Involved", "name", "Margaret Doe", "Margaret Doe (resident relative, emergency contact)", "The resident relative", [P]],
  ["d1-witness", 1, "parties", "Parties Involved", "name", "Ruth Calloway", "Witness: Ruth Calloway", "The independent witness", [P]],
  ["d1-bi", 1, "ins", "Insurance → BI", "card", { carrier: "Keystone", limit: 10000 }, "BI: Keystone Mutual, limit $10,000", "The BI carrier and its limit", []],
  ["d1-hum", 1, "ins", "Insurance → PIP / UM/UIM", "card", { carrier: "Harbor Point", limit: 20000 }, "Host UM: Harbor Point, limit $20,000", "The Host UM carrier and its limit", []],
  ["d1-rum", 1, "ins", "Insurance → PIP / UM/UIM", "card", { carrier: "Cardinal State", limit: 10000 }, "Relative UM: Cardinal State Mutual, limit $10,000", "The Relative UM carrier and its limit", []],
  ["d1-bi-claim", 1, "ins", "Insurance → BI", "claim", "KM-26-440871", "Keystone claim # KM-26-440871", "Keystone's claim number", [INS]],
  ["d1-hum-claim", 1, "ins", "Insurance → PIP / UM/UIM", "claim", "HP-26-7741", "Harbor Point claim # HP-26-7741", "Harbor Point's claim number", [INS]],
  ["d1-rum-claim", 1, "ins", "Insurance → PIP / UM/UIM", "claim", "CS-26-20355", "Cardinal State claim # CS-26-20355", "Cardinal State's claim number", [INS]],
  ["d1-sol", 1, "cal", "Case header → SOL", "sol", null, "SOL 02/06/2028 (the Date of Loss + 2 years)", "The Statute of Limitations", []],
  ["d1-gap", 1, "notes", "Notes → Case Notes", "re", /\bgap\b/i, "The 14-day treatment gap flagged (02/06 → 02/20/2026)", "The treatment gap flagged", [N]],
  ["d1-urgent", 1, "notes", "Treatment → Providers", "name", "Riverton Urgent Care", "Provider: Riverton Urgent Care", "The first provider seen", [TR]],
  ["d1-hospital", 1, "notes", "Treatment → Providers", "name", "Riverton General Hospital", "Provider: Riverton General Hospital", "The hospital", [TR]],
  ["d1-rsr", 1, "notes", "Treatment → Providers", "name", "Riverton Spine Rehab", "Provider: Riverton Spine & Rehab (LOP)", "The chiropractic and PT clinic", [TR, L]],
  // Day 2: coverage verified, the liens flagged, the gap explained, the specials audited, the BI demand docketed
  ["d2-member", 2, "ins", "Insurance → Health Plan", "text", "PSH-55017742", "Peach State member PSH-55017742", "The health plan's member number", [INS, L]],
  ["d2-group", 2, "ins", "Insurance → Health Plan", "text", "GRP-41208", "Peach State group GRP-41208", "The health plan's group number", [INS, L]],
  ["d2-medpay", 2, "ins", "Insurance → PIP / UM/UIM", "re", /med\s?-?pay/i, "MedPay $5,000 on Harbor Point's policy", "The MedPay coverage", [INS]],
  ["d2-lien-psh", 2, "liens", "Liens", "name", "Peach State", "Lien: Peach State Health Plan", "The health plan's lien", [L]],
  ["d2-lien-amt", 2, "liens", "Liens", "money", 1860, "Peach State's lien $1,860.00 (what the plan paid)", "The health plan's lien amount", [L]],
  ["d2-lien-rsr", 2, "liens", "Liens", "name", "Riverton Spine", "Lien: Riverton Spine & Rehab (LOP)", "The LOP provider's lien", [L]],
  ["d2-lakeside", 2, "notes", "Treatment → Providers", "name", "Lakeside Orthopedics", "Provider: Lakeside Orthopedics", "The orthopedist", [TR]],
  ["d2-summit", 2, "notes", "Treatment → Providers", "name", "Summit Imaging", "Provider: Summit Imaging Center", "The imaging center", [TR]],
  ["d2-crescent", 2, "notes", "Treatment → Providers", "name", "Crescent Pain Spine", "Provider: Crescent Pain & Spine", "The pain management provider", [TR]],
  ["d2-disrupt", 2, "notes", "Treatment → Other Treatment Notes", "date", "04/21/2026", "The disrupted care recorded (04/02 → 04/21/2026)", "The disrupted care recorded", [TR, N]],
  ["d2-employer", 2, "parties", "Profile → Employment", "name", "Northgate", "Employer: Northgate Distribution", "The employer", ["employment", P]],
  ["d2-specials", 2, "liens", "Treatment → Total Medical Specials", "money", 41400, "Medical Specials $41,400.00 (duplicate removed)", "The audited Medical Specials", [ST, TR]],
  ["d2-wages", 2, "liens", "Settlement (BI/UM) → Lost Wages", "money", 1584, "Lost wages $1,584.00", "The verified lost wages", [ST, "employment"]],
  ["d2-total", 2, "liens", "Settlement (BI/UM)", "money", 42984, "Total specials $42,984.00", "The total specials", [ST]],
  ["d2-tld", 2, "cal", "Tasks / Calendar", "date", "08/21/2026", "BI Time-Limited Demand deadline 08/21/2026 docketed", "The BI demand's deadline docketed", [TK, N, ST]],
  // Day 3: Track A: the BI tender, the UM limits, the liens reduced, the Net Sheet and the disbursement
  ["d3-gross", 3, "liens", "Settlement (BI/UM) → Gross Settlement", "money", 40000, "Gross recovery $40,000.00", "The gross recovery", [ST]],
  ["d3-check", 3, "liens", "Settlement (BI/UM) → Check Received", "text", "0048213", "Keystone check no. 0048213 received", "Keystone's check recorded", [ST, N, "docs"]],
  ["d3-fee", 3, "liens", "Settlement (BI/UM)", "money", 13333.33, "Fee 33⅓%: $13,333.33", "The pre-suit fee", [ST]],
  ["d3-costs", 3, "liens", "Case Costs", "money", 486.75, "Case costs $486.75", "The case costs", [ST]],
  ["d3-psh", 3, "liens", "Liens", "money", 1240, "Peach State reduced to $1,240.00", "The health plan's reduced lien", [L, ST]],
  ["d3-rsr-audit", 3, "liens", "Liens", "money", 6105, "Riverton Spine & Rehab audited to $6,105.00", "The LOP balance after the audit", [L, ST]],
  ["d3-rsr", 3, "liens", "Liens", "money", 4580, "Riverton Spine & Rehab accepts $4,580.00", "The LOP provider's reduced payoff", [L, ST]],
  ["d3-net", 3, "liens", "Settlement (BI/UM) → Net to Client", "money", 20359.92, "Net to John Doe $20,359.92", "The client's net", [ST]],
  ["d3-vance", 3, "notes", "Notes → Case Notes", "name", "Vance Kettering", "Prior-attorney lien (Vance & Kettering) logged", "The prior-attorney lien logged", [N, L]],
  ["d3-disb", 3, "cal", "Tasks / Notes", "date", "10/22/2026", "Disbursement 10/22/2026", "The disbursement date", [ST, N, TK]],
  // Day 4: Track B: suit filed, served, answered; the court's dates; mediation and arbitration calendared
  ["d4-phase", 4, "notes", "Case Status", "phase", /litig/i, "Case status: Litigation", "The case status", []],
  ["d4-caseno", 4, "lit", "Litigation → Discovery & Filing Tracker", "text", "26-CV-04417", "Civil Action No. 26-CV-04417", "The court case number", [LIT]],
  ["d4-filed", 4, "lit", "Litigation → Complaint Filed", "field", ["complaintFiled", "09/24/2026"], "Complaint filed 09/24/2026", "The date the complaint was filed", [LIT]],
  ["d4-mercer", 4, "lit", "Litigation → Opposing Counsel", "name", "Grant Mercer", "Opposing counsel: Atty. Grant Mercer, Mercer & Hale", "Defense counsel", ["counsel", LIT]],
  ["d4-service", 4, "cal", "Litigation / Tasks", "date", "01/22/2027", "Service deadline 01/22/2027", "The service deadline", [LIT, TK, N]],
  ["d4-rogs", 4, "cal", "Litigation / Tasks", "date", "01/04/2027", "Discovery responses due 01/04/2027", "The discovery responses' due date", [LIT, TK, N]],
  ["d4-cutoff", 4, "lit", "Litigation → Discovery Cut-off", "field", ["discoveryCutoff", "05/28/2027"], "Discovery closes 05/28/2027", "The discovery cut-off", [LIT]],
  ["d4-trial", 4, "lit", "Litigation → Trial Date", "field", ["trialDate", "09/13/2027"], "Trial calendar 09/13/2027", "The trial date", [LIT]],
  ["d4-mediation", 4, "lit", "ADR", "date", "03/18/2027", "Mediation 03/18/2027 (Hon. Carla Benton)", "The mediation session", ["adr", TK, N]],
  ["d4-medbrief", 4, "cal", "ADR / Tasks", "date", "03/11/2027", "Mediation statement and binder due 03/11/2027", "The mediation statement's due date", ["adr", TK, N]],
  ["d4-arb", 4, "lit", "ADR", "date", "06/22/2027", "Arbitration hearing 06/22/2027 (Laura Whitcomb)", "The arbitration hearing", ["adr", TK, N]],
  // Day 5: the deposition, the skip-trace, the award and the litigation Net Sheet
  ["d5-depo", 5, "lit", "Litigation / Tasks", "date", "02/18/2027", "John's deposition 02/18/2027", "The client's deposition", [LIT, TK, N, "adr"]],
  ["d5-skip", 5, "parties", "Parties Involved", "text", "4410 Quarry Ridge", "Robert Smith's new address: 4410 Quarry Ridge Ct (skip-trace)", "The defendant's address after the skip-trace", [P, N]],
  ["d5-award", 5, "lit", "ADR", "date", "07/06/2027", "Arbitration award 07/06/2027", "The arbitration award", ["adr", N, ST]],
  ["d5-fee", 5, "liens", "Settlement (BI/UM)", "money", 16000, "Fee at 40%: $16,000.00", "The fee once suit is filed", [ST]],
  ["d5-costs", 5, "liens", "Case Costs", "money", 3895.25, "Costs $3,895.25", "The litigation costs", [ST]],
  ["d5-psh", 5, "liens", "Liens", "money", 1116, "Peach State $1,116.00", "The health plan's lien at the litigation fee", [L, ST]],
  ["d5-rsr", 5, "liens", "Liens", "money", 4275, "Riverton Spine & Rehab $4,275.00", "The LOP provider's payoff", [L, ST]],
  ["d5-net", 5, "liens", "Settlement (BI/UM) → Net to Client", "money", 14713.75, "Net to John Doe $14,713.75", "The client's net", [ST]],
].map(([id, day, area, screen, kind, want, label, hint, where]) => ({ id, day, area, screen, kind, want, label, hint, where, pts: CRITICAL.has(id) ? 10 : 5 }));

/* one item, against the case's screens: {pct (100, 50, 0 or null: not there), note, noteMe, wrong} */
function check(it, S, T) {
  const anywhere = (fn) => fn(S.all);
  const inWhere = (fn) => it.where.some((k) => fn(Array.isArray(S[k]) ? S[k].join("\n") : S[k] || ""));
  const found = (fn) => inWhere(fn) ? { pct: 100 } : anywhere(fn) ? { pct: 50, note: `In the file, but not under CMS → ${it.screen}`, noteMe: `It's in your file, but not under CMS → ${it.screen}` } : null;
  const want = it.want;
  if (it.kind === "name") return found((t) => hasName(t, want));
  if (it.kind === "re") return found((t) => want.test(t));
  if (it.kind === "text") { const w = alnum(want); return found((t) => alnum(t).includes(w)); }
  if (it.kind === "claim") { const ws = [alnum(claimFor(want, T)), alnum(want)]; return found((t) => { const a = alnum(t); return ws.some((w) => a.includes(w)); }); }
  if (it.kind === "money") { const c = Math.round(want * 100); return found((t) => moneyIn(t).has(c)); }
  if (it.kind === "date") { const d = expectDay(want, T); return found((t) => datesIn(t).includes(d)); }
  if (it.kind === "phase") return want.test(S.phase) ? { pct: 100 } : null;
  if (it.kind === "caseType") return !S.caseType ? null : want.test(S.caseType) ? { pct: 100 } : { pct: 0, wrong: true, note: `The case type reads "${clip(S.caseType, 40)}"`, noteMe: `The case type reads "${clip(S.caseType, 40)}": check it` };
  if (it.kind === "field" || it.kind === "sol") {
    const raw = it.kind === "sol" ? S.sol : S[want[0]], ds = datesIn(raw);
    const d = it.kind === "sol" ? plusYears(expectDay("02/06/2026", T), 2) : expectDay(want[1], T);
    const alt = it.kind === "sol" ? expectDay("02/06/2028", T) : d;   // (the SOL moved with the offset, as the course's dates move it)
    if (ds.includes(d) || ds.includes(alt)) return { pct: 100 };
    if (ds.length) return { pct: 0, wrong: true, note: `It reads ${fmtDay(ds[0])}; it should be ${fmtDay(d)}`, noteMe: `It reads ${fmtDay(ds[0])}: check it against the file` };
    if (String(raw || "").trim()) return { pct: 0, wrong: true, note: `It reads "${clip(raw, 30)}", not a date`, noteMe: `It reads "${clip(raw, 30)}", not a date (MM/DD/YYYY)` };
    if (it.where.length) { const f = found((t) => datesIn(t).includes(d)); if (f) return { pct: 50, note: `${fmtDay(d)} is in the file, but the ${it.screen.replace(/^.*→\s*/, "")} field is empty`, noteMe: `The date is in your file, but the ${it.screen.replace(/^.*→\s*/, "")} field is empty` }; }
    return null;
  }
  if (it.kind === "card") {
    const cards = S.insCards.filter((t) => hasName(t, want.carrier)), c = Math.round(want.limit * 100);
    if (!cards.length) return hasName(S.all, want.carrier) ? { pct: 50, note: `${want.carrier} is in the file, but has no card on CMS → Insurance`, noteMe: `${want.carrier} is in your file, but has no card on CMS → Insurance` } : null;
    if (cards.some((t) => moneyIn(t).has(c))) return { pct: 100 };
    const got = [...new Set(cards.flatMap((t) => [...moneyIn(t)]))].filter((v) => v >= 100000);
    if (got.length) return { pct: 0, wrong: true, note: `${want.carrier}'s limit reads ${fmtMoney(got[0])}; the policy limit is ${fmtMoney(c)}`, noteMe: `${want.carrier}'s limit reads ${fmtMoney(got[0])}: check it against the policy` };
    return { pct: 50, note: `${want.carrier}'s card has no limit entered`, noteMe: `${want.carrier}'s card has no limit entered` };
  }
  return null;
}
/* the label with this trainee's own dates and claim numbers in it */
const own = (s, T) => String(s).replace(/\b(\d{2})\/(\d{2})\/(\d{4})\b/g, (a) => fmtDay(expectDay(a, T))).replace(/\b[A-Z]{2,4}-2[4-9]-\d{4,6}\b/g, (a) => claimFor(a, T))
  .replace(/\((\d{2})\/(\d{2}) → /g, (a, m, d) => { const x = fmtDay(expectDay(`${m}/${d}/2026`, T)); return `(${x.slice(0, 5)} → `; });

/* ---------- which days: closed ones and the open one ---------- */
export function daysOf(rec) {
  rec = rec || {};
  const cfd = (rec.caseFlow && rec.caseFlow.days) || {}, dp = rec.dayProgress || {}, closed = [];
  for (let n = 1; n <= 5; n++) { const x = cfd[n] || cfd[String(n)] || {}; if (x.passed || (x.id != null && (dp[x.id] || {}).done)) closed.push(n); }
  let open = 1; while (closed.includes(open) && open <= 5) open++;
  return { closed, open: open <= 5 ? open : null };
}

/* ---------- the grade of one trainee's read ---------- */
export const isJohnDoe = (n) => /(^|[^a-z])john([^a-z]|$)/i.test(String(n || "")) && /(^|[^a-z])doe([^a-z]|$)/i.test(String(n || ""));
const mean = (a) => (a.length ? Math.round(a.reduce((n, x) => n + x, 0) / a.length) : null);
export function gradeCase(read, who, now = Date.now()) {
  const T = datesOf(who.cf, now), D = { closed: who.closed || [], open: who.open == null ? null : who.open };
  const base = { v: 1, key: who.key, year: T.year, offset: T.O, closed: D.closed, open: D.open };
  if (!read || read.found === false) return Object.assign(base, { status: "not-found", why: clip((read && read.why) || "The CMS has no account for this trainee yet.", 200), days: [], pct: null });
  // a John Doe case: its client's name has the words john and doe (the trainee opens it with 📝 New Intake; a Training Library file never counts)
  // (the case the trainee pasted, when the CMS found it among their own: graded whatever its client name)
  const all = Array.isArray(read.cases) ? read.cases : [], pasted = read.pastedFound === true ? all.find((c) => c && c.pasted) : null;
  base.pastedCaseId = clip(read.pastedCaseId || who.caseId || "", 60); base.pastedFound = read.pastedFound === true ? true : read.pastedFound === false ? false : null;
  const cases = (pasted ? [pasted] : []).concat(all.filter((c) => c && c !== pasted && !((c.content || {}).trainingLibraryId) && isJohnDoe((c.fields && c.fields.clientName) || c.clientName)));
  if (!cases.length) return Object.assign(base, { status: "no-case", cmsStatus: clip(read.status, 40), username: clip(read.username, 80), why: "No John Doe case in the CMS yet.", days: [], pct: null });
  const cs = cases[0], S = screensOf(cs);
  const cmsStatus = clip(read.status, 40);   // (the CMS account's status: shown, never graded)
  const upto = Math.max(D.open || 0, ...D.closed, 1);
  const days = [];
  for (let n = 1; n <= upto; n++) {
    const shut = D.closed.includes(n);
    if (!shut && n !== D.open) continue;
    const items = RUBRIC.filter((it) => it.day === n).map((it) => {
      const r = check(it, S, T);
      const o = { id: it.id, area: it.area, screen: it.screen, name: own(it.label, T), hint: it.hint, pts: it.pts };
      if (r) return Object.assign(o, { pct: r.pct }, r.note ? { note: r.note, noteMe: r.noteMe || r.note } : { note: r.pct === 100 ? "In the file" : "" }, r.wrong ? { wrong: true } : {});
      return shut ? Object.assign(o, { pct: 0, note: `Missing: Day ${n} is passed without it`, noteMe: `Missing: Day ${n} is passed without it` })
        : Object.assign(o, { pct: null, pending: true, note: "Still to do", noteMe: "Still to do" });
    });
    const sc = items.filter((i) => i.pct != null);
    items.forEach((i) => { i.earned = i.pct == null ? null : Math.round(i.pts * i.pct) / 100; });
    days.push(Object.assign({ n, closed: shut, missing: items.filter((i) => i.pending || i.pct === 0).length, items }, ptsOf(items)));
  }
  const g = days.filter((d) => d.pct != null);
  return Object.assign(base, { status: "graded", cmsStatus, pasted: !!(cs.pasted && read.pastedFound === true), username: clip(read.username, 80), caseId: clip(cs.caseId || cs.id, 60), clientName: clip(cs.clientName, 80), phase: clip(cs.phase, 40),
    isDraft: !!cs.isDraft, updatedAt: cs.updatedAt || null, cases: cases.length, days, pct: mean(g.map((d) => d.pct)), graded: g.length });
}
/* a day's points: {pct: earned of every item of the day, earned, due (= total), total} */
export function ptsOf(items) {
  // out of EVERY item of the day, an item still to do counting 0: a file with one item in it is not 100% (the owner:
  // "it should not show 100% if the work is incomplete")
  const total = items.reduce((t, i) => t + (i.pts || 5), 0), earned = Math.round(items.reduce((t, i) => t + (i.pts || 5) * (i.pct || 0), 0)) / 100;
  return { pct: total ? Math.round((100 * earned) / total) : null, earned, due: total, total };
}
/* a closed day's item once in the file stays credited (prev: the result kept before) */
export function keepBest(next, prev) {
  if (!prev || !Array.isArray(prev.days) || !next || !Array.isArray(next.days)) return next;
  next.days.forEach((d) => {
    if (!d.closed) return; const pd = prev.days.find((x) => x.n === d.n); if (!pd) return;
    d.items = d.items.map((i) => { const p = (pd.items || []).find((x) => x.id === i.id);
      return p && typeof p.pct === "number" && (i.pct == null || p.pct > i.pct) && !i.wrong ? Object.assign({}, p, { pts: i.pts, earned: Math.round(i.pts * p.pct) / 100, kept: p.kept || prev.readAt || prev.at || true }) : i; });
    Object.assign(d, ptsOf(d.items)); d.missing = d.items.filter((i) => i.pending || i.pct === 0).length;
  });
  const g = next.days.filter((d) => d.pct != null); next.pct = mean(g.map((d) => d.pct)); next.graded = g.length;
  return next;
}
export const hashOf = (r) => { const s = JSON.stringify(r); let h = 5381; for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0; return h.toString(36); };

/* ---------- who: the roster entry of one trainee, from their records ---------- */
export function rosterOf(id, rec, prog) {
  if (!rec || rec.approved !== true || rec.archived || rec.rejected) return null;
  const cf = prog && prog.data && prog.data["case-flow"];
  const started = !!(cf && typeof cf === "object") || Object.values((rec.caseFlow && rec.caseFlow.days) || {}).some((d) => d && (d.kc != null || d.passed));
  if (!started) return null;
  const words = String(rec.name || "").trim().split(/\s+/).filter(Boolean);
  const D = daysOf(rec), c = cf || {};
  return { f: String(rec.firstName || words[0] || "").trim(), l: String(rec.lastName || words.slice(1).join(" ") || "").trim(), b: String(rec.batch || ""),
    u: typeof rec.portalUid === "string" ? rec.portalUid.trim().slice(0, 80) : "", k: caseIdOf(prog),
    cf: { caseYear: c.caseYear, dolOffset: c.dolOffset, dolYear: c.dolYear, w: !!datesOfWorked(c) }, closed: D.closed, open: D.open };
}
const datesOfWorked = (c) => (c.modules && Object.values(c.modules).some((m) => m && ((m.answers || []).some(Boolean) || (m.kc || []).some(Boolean) || m.quiz || m.ai || m.savedAt))) || c.ticks || c.calls;
const whoOf = (id, r) => ({ key: id, first: r.f, last: r.l, batch: r.b, u: r.u, caseId: r.k || "", cf: Object.assign({}, r.cf, r.cf && r.cf.w ? { ticks: true } : {}), closed: r.closed, open: r.open });

/* ---------- a budget of KV operations ---------- */
function counted(kv, budget) {
  const n = () => { budget.used++; if (budget.used > budget.max) { const e = new Error("KV budget"); e.budget = true; throw e; } };
  return { get: (k) => { n(); return kv.get(k); }, put: (k, v) => { n(); return kv.put(k, v); } };
}
const readJson = async (kv, k) => { try { return JSON.parse((await kv.get(k)) || "null"); } catch (e) { if (e && e.budget) throw e; return null; } };

/* ---------- the run: refresh some of the roster, read the CMS for all of it, keep what changed ---------- */
export async function runRead(env, D, opts = {}) {
  const raw = D.kvOf(env); if (!raw) return { skipped: "no storage" };
  const budget = { used: 0, max: Math.max(10, Number(opts.kvBudget) || DEFAULT_KV) }, kv = counted(raw, budget);
  const run = (await readJson(kv, RUN_KEY)) || {}, roster = Object.assign({}, run.roster || {});
  const out = { at: new Date().toISOString(), by: opts.by || "hourly", ok: false, why: "", code: "", refreshed: 0, asked: 0, found: 0, graded: 0, noCase: 0, written: 0, calls: 0 };
  let ids = [];
  try { ids = (await D.listAll(env, "trainee:")).map((k) => k.slice("trainee:".length)).filter(Boolean).sort(); budget.used += Math.max(1, Math.ceil(ids.length / 1000)); }
  catch (e) { out.why = `The trainee list couldn't be read (${clip(e && e.message, 100)}).`; }
  const have = new Set(ids);
  Object.keys(roster).forEach((id) => { if (!have.has(id)) delete roster[id]; });
  // refresh: new trainees first, then from the cursor on; half the budget at most (the rest is for the writes)
  const fresh = ids.filter((id) => !(id in roster)), start = run.cursor ? ids.findIndex((x) => x > run.cursor) : 0;
  const order = fresh.concat(ids.slice(Math.max(0, start)), ids.slice(0, Math.max(0, start))).filter((id, i, a) => a.indexOf(id) === i);
  let cursor = run.cursor || "";
  try {
    for (const id of order) {
      if (budget.used + 2 > budget.max / 2) break;
      const rec = await readJson(kv, `trainee:${id}`), prog = rec && rec.approved === true && !rec.archived ? await readJson(kv, `progress:${id}`) : null;
      const r = rosterOf(id, rec, prog);
      if (r) roster[id] = Object.assign(r, { h: (roster[id] || {}).h || "" }); else roster[id] = 0;   // 0: looked at, not one to read
      out.refreshed++; if (!fresh.includes(id)) cursor = id;
    }
  } catch (e) { if (!e.budget) out.why = clip(e && e.message, 120); }
  // (more trainees than the run's calls take: it starts after the last one asked, so every trainee's turn comes round)
  const all = Object.entries(roster).filter(([, r]) => r && r.f && r.l).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const from = run.askAfter ? all.findIndex(([id]) => id > run.askAfter) : 0;
  const who = from > 0 ? all.slice(from).concat(all.slice(0, from)) : all;
  const read = await readCms(env, who.map(([id, r]) => whoOf(id, r)), { fetch: opts.fetch, maxCalls: Number(env.CMS_READ_CALLS) || opts.maxCalls || DEFAULT_CALLS });
  Object.assign(out, { ok: read.ok, why: read.why || out.why, code: read.code, status: read.status, calls: read.calls, asked: read.asked });
  if (read.ok) {
    for (const [id, r] of who) {
      const x = read.results[id]; if (!x) continue;
      if (x.found !== false) out.found++;
      const g = gradeCase(x, whoOf(id, r));
      if (g.status === "graded") out.graded++; else if (g.status === "no-case") out.noCase++;
      const h = hashOf(g);
      if (h === r.h) continue;
      try {
        const prev = await readJson(kv, READ_KEY(id));
        await kv.put(READ_KEY(id), JSON.stringify(Object.assign(keepBest(g, prev), { at: out.at, readAt: out.at })));
        r.h = h; out.written++;
      } catch (e) { if (e.budget) break; }
    }
  }
  const askAfter = read.ok && read.code === "partial" && read.asked ? who[read.asked - 1][0] : "";
  const save = Object.assign({}, out, { cursor, roster, askAfter, last: read.ok ? out.at : run.last || null });
  // (a quiet hour writes nothing: the run's record is saved only when what it says changed, or once a day to say it ran)
  save.sig = JSON.stringify([out.ok, out.code, out.why, out.status || 0, cursor, askAfter, roster]);
  const same = run.sig === save.sig && run.at && Date.now() - Date.parse(run.at) < 24 * 3600000 && !out.written && out.by === "hourly";
  if (!same) { try { budget.max += 1; await kv.put(RUN_KEY, JSON.stringify(save)); } catch (e) { /* the platform's limit: next time */ } }
  out.saved = !same;
  out.kvOps = budget.used; out.trainees = all.length; out.last = save.last;
  return out;
}
/* one trainee, now: {result, run} */
export async function readOne(env, D, id, opts = {}) {
  const kv = D.kvOf(env);
  const rec = await readJson(kv, `trainee:${id}`), prog = await readJson(kv, `progress:${id}`), r = rosterOf(id, rec, prog);
  if (!r || !r.f || !r.l) return { result: null, why: rec ? "Not one to read: not approved, archived, or not started on Case Flow yet." : "No such trainee." };
  const read = await readCms(env, [whoOf(id, r)], { fetch: opts.fetch, maxCalls: 1 });
  if (!read.ok) return { result: null, why: read.why, code: read.code };
  const g = gradeCase(read.results[id] || { found: false, why: "The CMS didn't answer for this trainee." }, whoOf(id, r)), at = new Date().toISOString();
  const prev = await readJson(kv, READ_KEY(id)), result = Object.assign(keepBest(g, prev), { at, readAt: at, by: opts.by || "on demand" });
  await kv.put(READ_KEY(id), JSON.stringify(result));
  return { result };
}

/* ---------- the hourly run (worker.js scheduled) ---------- */
export async function cmsFileHourly(env, D, event) {
  if (!env.LSH_KV || String((event && event.cron) || "") === "") return null;
  return runRead(env, D, { kvBudget: Number(env.CMS_READ_KV_BUDGET) || DEFAULT_KV, by: "hourly" });
}
/* the run as the trainer's view reads it: never the roster */
const runView = (run) => (run ? { at: run.at || null, last: run.last || null, ok: !!run.ok, why: run.why || "", code: run.code || "", status: run.status || 0, by: run.by || "", trainees: run.trainees != null ? run.trainees : Object.values(run.roster || {}).filter(Boolean).length, asked: run.asked || 0, found: run.found || 0, graded: run.graded || 0, noCase: run.noCase || 0, written: run.written || 0 } : null);

/* ---------- /api/cms-file ---------- */
export async function cmsFileApi(env, D, tok, b) {
  const kv = D.kvOf(env);
  if (!kv) return D.json({ error: "Storage (LSH_KV) isn't bound to this Worker." }, 503);
  const action = String((b && b.action) || "mine");
  if (action === "mine") {
    if (tok.role !== "t") return D.json({ result: null });
    let result = await readJson(kv, READ_KEY(tok.id));
    // (opening the scorecard reads the file again, at most every 10 minutes; a failure is the trainer's to see, never the trainee's)
    // (and at once, once a minute at most, when the trainee has just pasted a Case ID: b.pasted)
    const age = result && result.at ? Date.now() - Date.parse(result.at) : Infinity;
    if (b.refresh && (age > SELF_EVERY_MS || (b.pasted && age > PASTE_EVERY_MS))) {
      try { const r = await readOne(env, D, tok.id, { by: "trainee" }); if (r.result) result = r.result; } catch (e) { /* the last result stands */ }
    }
    return D.json({ result: result || null });
  }
  if (tok.role !== "a") return D.json({ error: "Only a trainer can read every trainee's CMS file." }, 403);
  if (action === "reportAll") {
    const ids = Array.isArray(b.traineeIds) ? b.traineeIds.filter((x) => typeof x === "string").map((x) => x.slice(0, 120)).slice(0, 500) : [];
    const results = {};
    await Promise.all(ids.map(async (id) => { const r = await readJson(kv, READ_KEY(id)); if (r) results[id] = r; }));
    return D.json({ results, run: runView(await readJson(kv, RUN_KEY)) });
  }
  if (action === "runNow") {
    const out = await runRead(env, D, { kvBudget: Number(env.CMS_READ_KV_BUDGET_NOW) || DEFAULT_KV_NOW, by: "trainer", maxCalls: 3 });
    return D.json({ run: Object.assign(runView(out), { refreshed: out.refreshed }) });
  }
  if (action === "readFor") {
    const id = typeof b.traineeId === "string" ? b.traineeId.slice(0, 120) : "";
    if (!id) return D.json({ error: "Which trainee?" }, 400);
    const r = await readOne(env, D, id, { by: "trainer" });
    return D.json(r.result ? { result: r.result } : { result: null, why: r.why, code: r.code || "" });
  }
  return D.json({ error: "Unknown action." }, 400);
}
