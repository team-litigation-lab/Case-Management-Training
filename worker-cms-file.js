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
   CORE ITEMS ONLY (the owner: "let's go easy on the case files, trainees find it hard to comply in a timely manner"). A
   day's score counts its core items alone: the 10-point items (CRITICAL), whose wrong value costs the client money or a
   deadline. Every 5-point item is optional good practice: still read and shown, marked "💡 Optional", never counted in
   the score (not lowering it, nor added on top: the score stays out of the core points), never "missing", never an alert.
   Results kept before (cmsread:<id>) are scored by this rule as they are served (coreRule, on "mine", "reportAll") and
   written again by the next hourly read.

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
const claimFor = (c, T) => c.replace(/^([A-Z]{2,4}-)(2[4-9])(-\d{4,6})(?=$|-[A-Z])/, (a, p, yy, s) => `${p}${String((+yy + T.K) % 100).padStart(2, "0")}${s}`);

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
   The owner: "I need the CMS Check ... as thorough as possible - each of the filled in tabs should be checked for correctness
   of entry, all treatment amounts chronology, all insurances property damage input (at this point there should be a note there
   that margaret doe is the owner of the car ...)". So every tab of the file is graded, field by field, against the course's
   own facts, by the end of the Case Flow day that puts them in the file (the day the course TEACHES the activity:
   CM_CASE_FLOW.sequence, the same reading as js/cm-cms-file.js plan()).
   Each item names where its fact comes from (src): "cf §n" = curriculum/5-day-flow/case-file.md, section n; "RSnn" =
   the case document (js/cm-case-flow-docs.js); an activity id = its checkpoints (act.checkpoints in js/cm-case-flow-data.js);
   "case.*" = CM_CASE_FLOW.case. A trainer checks an item there.
   An item: {id, day, tab, screen, pts, label (the trainer's, with the answer), hint (the trainee's, without it), src, kind, …}.
   Kinds:
     · obj   one record of the file (the profile, the police card, a keyed section): each of its fields (subs) checked;
     · row   a row of a list (a party, an insurance card, a lien, a provider, a demand, an ADR session), found by its name,
             each field checked; the best of the rows that carry the name is graded;
     · rows  several rows at once (the case costs, the UM demands): the mean;
     · note  a note that says what the course requires: every group of words (a name, a date, a figure) in one note;
     · chrono / order   the Medical Chronology: each date of service under its provider; the rows in date order;
     · fn    a check of its own (the client's position, the Civic's owner, PIP and MedPay);
     · and the older single-value kinds: name · text · re · money · date (in any of `where`) · field (a header date field) ·
             sol · card ({carrier, limit}) · phase · caseType.
   A sub is [label, key (a regex on the field's label or data-k; null: the whole record), matcher, crit]. A matcher says OK,
   MISS (empty) or BAD (there, and wrong: the trainer's note says what it reads and what it should be; the trainee's only that
   it doesn't match the records). A record's score is its subs' share right; a BAD on a `crit` sub (a figure that costs the
   client money, a deadline) makes the whole item ✗ 0. A record with none of its fields filled is missing (still to do).
   Dates, claim numbers and vehicle years are the course's (2026); each trainee's are worked out from them (datesOf). */
/* 📐 the points: an item whose wrong value costs the client money or a deadline (the dates that bar or set the case, the
   limits, the bills, the lien and settlement figures, the docketed deadlines) is worth 10: a core item; every other item 5:
   optional good practice, shown as a tip and never counted. A day's score is the points earned of ALL the day's core
   points (a core item still to do counts 0, so an unfinished file is never 100%). The
   result carries each item's points and tab, so 🏅 Scorecard's 🗂 CMS Grading shows the rubric the grade was made with,
   grouped by the file's tabs (js/cm-grade-cards.js). */
const P = "parties", INS = "ins", TR = "treat", N = "notes", TK = "tasks", L = "liens", ST = "settle", LIT = "lit";
/* the file's tabs, in the order the card shows them: [id, label, the 🗂 CMS Case File area it counts under (js/cm-cms-file.js AREAS)] */
export const TABS = [
  ["header", "📋 Case header", "open"], ["client", "👤 Client profile", "parties"], ["parties", "👥 Parties Involved", "parties"],
  ["auth", "🔐 Authorized contacts", "parties"], ["police", "🚓 Police report", "parties"], ["ins", "🛡 Insurance", "ins"],
  ["pd", "🚗 Vehicles & property damage", "ins"], ["treat", "🩺 Treatment: providers & chronology", "notes"],
  ["liens", "⚖ Liens & subrogation", "liens"], ["wages", "💼 Wages", "liens"], ["costs", "🧾 Case costs", "liens"],
  ["demand", "✉ Demands", "ins"], ["settle", "🤝 Settlement", "liens"], ["lit", "🏛 Litigation", "lit"], ["adr", "🕊 ADR", "lit"],
  ["notes", "📝 Case notes", "notes"], ["tasks", "📅 Tasks & calendar", "cal"]];
const TAB = Object.fromEntries(TABS.map(([id, label, area], i) => [id, { id, label, area, i }]));

/* ---------- reading the named fields ---------- */
const arr = (x) => (Array.isArray(x) ? x : []);
const fK = (F, id) => (F && F.keyed && F.keyed[id] && typeof F.keyed[id] === "object" ? F.keyed[id] : null);
const fR = (F, id) => (F && F.keyedRows ? arr(F.keyedRows[id]) : []);
const cardsOf2 = (F) => arr(F.biClaims).concat(arr(F.pipUmClaims), fR(F, "kx-insurance-extra"));
/* a field of a record by its label (a regex on the lower-cased label or data-k), as text; key null: the whole record */
export function pick(o, key) {
  if (o == null) return "";
  if (!key) return flat(o);
  if (typeof o !== "object" || Array.isArray(o)) return "";
  return Object.entries(o).filter(([k]) => key.test(String(k).toLowerCase())).map(([, v]) => flat(v)).filter(Boolean).join("\n");
}
const filled = (o) => !!flat(o).trim();
/* a row's values only, never its labels ("Mediator / Arbitrator" names no one): what a row is found by */
const vals = (r) => (r && typeof r === "object" && !Array.isArray(r) ? Object.values(r).map((x) => flat(x)).filter(Boolean).join("\n") : flat(r));
const noteText = (n) => (n && typeof n === "object" && !Array.isArray(n) && n.text != null ? [n.date, n.text].map((x) => flat(x)).filter(Boolean).join(" · ") : flat(n));
const notesOf = (F) => arr(F.notes).map(noteText).concat([flat(F.critical), pick(fK(F, "kx-critical"), /note/)]).filter(Boolean);
const treatNotesOf = (F) => [flat(F.otherTreatmentNotes)].concat(arr(F.chronology).map((r) => pick(r, /note/)), [flat(fK(F, "kx-injury"))]).filter(Boolean);
const pdNotesOf = (F) => { const pd = fK(F, "kx-pd-claim"); return [pick(pd, /^notes?$/), pick(pd, /outcome/)].filter(Boolean); };
const tasksOf = (F) => arr(F.tasks).map(noteText).concat(arr((F.litigation || {}).tracker).map((t) => flat(t))).filter(Boolean);

/* ---------- matchers: what one field should hold ---------- */
const OK = { s: 1 }, MISS = { s: 0, miss: true };
const BAD = (v, why) => ({ s: 0, bad: clip(String(v).replace(/\s+/g, " ").trim(), 60), why: why || "" });
const whyOf = (bad, x) => { for (const [t, w] of bad || []) if (t instanceof RegExp ? t.test(String(x)) : String(t) === String(x)) return w; return ""; };
const digits = (s) => String(s || "").replace(/\D/g, "");
const vehYear = (y, T) => y + (T ? T.K : 0);
export const mx = {
  name: (n, bad) => ({ want: () => n, run: (v) => (hasName(v, n) ? OK : v ? BAD(v, whyOf(bad, v)) : MISS) }),
  re: (re, want, bad) => ({ want: () => want, run: (v) => (re.test(v) ? OK : v ? BAD(v, whyOf(bad, v)) : MISS) }),
  text: (want, bad) => ({ want: (T) => claimFor(want, T), run: (v, T) => { const a = alnum(v); return a.includes(alnum(claimFor(want, T))) ? OK : v ? BAD(v, whyOf(bad, v)) : MISS; } }),
  phone: (p) => ({ want: () => p, run: (v) => (digits(v).includes(digits(p).slice(-10)) ? OK : v ? BAD(v) : MISS) }),
  money: (x, bad, alt) => ({ want: () => fmtMoney(Math.round(x * 100)), run: (v) => {
    const c = Math.round(x * 100), got = [...moneyIn(v)];
    if (got.includes(c) || (alt && alt(v))) return OK;
    if (!v) return MISS;
    const big = got.filter((g) => g >= 100);
    return BAD(big.length ? fmtMoney(big[0]) : v, whyOf(bad, big.length ? big[0] / 100 : v)); } }),
  date: (d, bad) => ({ want: (T) => fmtDay(expectDay(d, T)), run: (v, T) => {
    const n = expectDay(d, T), ds = datesIn(v);
    if (ds.includes(n)) return OK;
    if (!v) return MISS;
    if (!ds.length) return BAD(v);
    const w = (bad || []).find(([b]) => ds.includes(expectDay(b, T)));
    return BAD(fmtDay(w ? expectDay(w[0], T) : ds[0]), w ? w[1] : ""); } }),
  veh: (y, mm, bad) => ({ want: (T) => `${vehYear(y, T)} ${mm}`, run: (v, T) => {
    if (!v) return MISS;
    const ys = (String(v).match(/\b(19|20)\d\d\b/g) || []).map(Number), yr = vehYear(y, T);
    const okY = ys.includes(yr), okM = hasName(v, mm) || hasName(v, mm.split(" ").slice(-1)[0]);
    if (okY && okM) return OK;
    if (ys.length && !okY) return BAD(v, whyOf(bad, ys[0] - (T ? T.K : 0)));
    return okM ? { s: 0.5, part: true, why: `no model year (${yr})`, whyMe: "the model year is missing" } : BAD(v); } }),
  any: (...ms) => ({ want: (T) => ms[0].want(T), run: (v, T) => { let first = null; for (const m of ms) { const r = m.run(v, T); if (r.s === 1) return OK; if (!first && !r.miss) first = r; } return first || MISS; } }),
  // a gap recorded as it stands (d1m1-open: "claim not yet opened", "limit not yet reported", "to follow", "No adjuster assigned yet")
  gap: (m) => mx.any(m, mx.re(/not yet|pending|to follow|tbd|unknown|requested|awaiting|not (reported|assigned|opened)|no adjuster/i, "")),
};

/* ---------- groups: what one note has to say (all in the same note) ---------- */
const gRe = (re, label) => [label, (t) => re.test(t)];
const gName = (n) => [n, (t) => hasName(t, n)];
const gDate = (d) => [d, (t, T) => datesIn(t).includes(expectDay(d, T))];
const gMoney = (x) => [fmtMoney(Math.round(x * 100)), (t) => moneyIn(t).has(Math.round(x * 100))];
const gAny = (label, ...gs) => [label, (t, T) => gs.some((g) => g[1](t, T))];

/* ---------- the items ---------- */
const it = (id, day, tab, screen, pts, label, hint, src, spec) => Object.assign({ id, day, tab, screen, pts, label, hint, src, where: [] }, spec);
const row = (rows, key, subs, o = {}) => Object.assign({ kind: "row", rows, key, subs }, o);
const obj = (get, subs, o = {}) => Object.assign({ kind: "obj", get, subs }, o);
const note = (lists, groups, o = {}) => Object.assign({ kind: "note", lists, groups }, o);
const old = (kind, want, where) => ({ kind, want, where: where || [] });
const ROLE = /^role/, INSR = /insurance|carrier/, VEH = /^(?!.*owner).*(vehicle|year|make|model)/, ADDR = /address|street|city|location/;
const OWNS = /\b(owner|owns|owned|registered|belongs?|titled?)\b|margaret(\s+doe)?('|’)?s\s+(20\d\d\s+)?(honda|civic|car|vehicle|auto|pd|property)|\bher\s+(own\s+)?(car|civic|vehicle|honda)/i;
const CIVIC = /civic|honda|\bcar\b|vehicle|\bpd\b|property damage/i;
const NOT_HIS = /\b(never|not|no)\b[^.\n]{0,70}\bclaim\b|\bclaim\b[^.\n]{0,30}\b(is|are)\s+(not|never)\b|\bowns no\b|\b(isn'?t|is not|not)\s+(john|the client|our client|his)\b/i;
/* the health plan's lien: its row on the Liens tab, or else the Subrogation record */
const pshRows = (F) => { const l = liensOf(F).filter((r) => hasName(vals(r), "Peach State")); return l.length ? l : F.subrogation ? [F.subrogation] : []; };
const providers = (F) => arr(F.providers), parties = (F) => fR(F, "kx-parties"), liensOf = (F) => arr(F.liens);
const demandsOf = (F) => fR(F, "kx-demand"), adrOf = (F) => fR(F, "kx-adr");
const isRow = (re) => (r) => re.test(vals(r));
const prov = (name) => (r) => hasName(pick(r, /facility|provider|name/) || flat(r), name);
const SPEC = /special|type|kind/, DOS = /date|treatment/, CHG = /charge|bill|amount/;

export const RUBRIC = [
  /* ================= Day 1: the file opened (d1m1-open), the packet (d1m3-a1), Claim Set-Up and the LORs (d2m1-a1),
     the LOP (d2m2-a1), the near-drop (d2m2-a2), the Case Plan (d1m4-a2): the file as it stands in April 2026 ========== */
  // 📋 header
  it("d1-client", 1, "header", "📝 New Intake → Client's Name", 5, "Client: John Doe", "The client's name", "case.client.name · RS01", old("name", "John Doe", ["client"])),
  it("d1-dol", 1, "header", "Case header → Date of Loss", 10, "Date of Loss 02/06/2026", "The Date of Loss", "cf §1 DOL / SOL · RS07", old("field", ["dol", "02/06/2026"])),
  it("d1-sol", 1, "header", "Case header → SOL", 10, "SOL 02/06/2028 (the Date of Loss + 2 years)", "The Statute of Limitations", "cf §1 DOL / SOL · d1m1-open (SOL docketed)", old("sol", null)),
  it("d1-type", 1, "header", "Case header → Case Type", 5, "Case type: MVA", "The case type", "cf §1 Case (MVA, passenger injury)", old("caseType", /\bmva\b|motor|auto|vehicle/i)),
  it("d1-counsel", 1, "header", "Case header → Attorney", 5, "Lead counsel: Atty. Elijah Thorne", "The lead counsel", "case.counsel · cf §1 Lead Counsel",
    obj((F) => ({ attorney: F.attorney }), [["Attorney", null, mx.name("Elijah Thorne", [[/./, "the file's lead counsel is Atty. Elijah Thorne"]])]], { fb: [P, "all"] })),
  // 👤 the client's profile
  it("d1-dob", 1, "client", "Profile → DOB", 5, "DOB 08/14/1991 (the draft record's 08/14/1990 corrected)", "The client's date of birth", "cf §1 Client · RS03 (planted: DOB 08/14/1990)",
    obj((F) => F.profile, [["DOB", /^dob$|birth/, mx.date("08/14/1991", [["08/14/1990", "the draft record's planted error (RS03)"]]), true]], { fb: ["client"] })),
  it("d1-contact", 1, "client", "Profile → Contact", 5, "2214 Maple Hollow Rd, Riverton · (555) 010-2288 · john.doe@example.com", "The client's address, phone and email", "cf §1 Client · case.client",
    obj((F) => Object.assign({ phone: F.phone }, F.profile || {}), [["Address", /address/, mx.text("2214 Maple Hollow")], ["Phone", /^phone$/, mx.phone("(555) 010-2288")], ["Email", /email/, mx.text("john.doe@example.com")]], { fb: ["client"] })),
  it("d1-emergency", 1, "client", "Profile → Emergency Contact", 5, "Emergency contact: Margaret Doe, mother, (555) 010-2291", "The emergency contact: name, relationship, phone", "cf §2 People (Resident relative: emergency contact) · cf §6 The near-drop record (her phone)",
    obj((F) => (F.profile || {}).emergencyContact, [["Name", /name/, mx.name("Margaret Doe")], ["Relationship", /relation/, mx.re(/mother|mom|parent/i, "Mother")], ["Phone", /phone/, mx.phone("(555) 010-2291")]], { fb: ["parties"] })),
  it("d1-job", 1, "client", "Profile → Employment", 5, "Employer Northgate Distribution · warehouse shift lead", "The employer and the job", "cf §2 Employer · case.client.job",
    obj((F) => F.profile, [["Employer", /employer/, mx.name("Northgate Distribution")], ["Job title", /job|title|position/, mx.re(/shift lead|warehouse/i, "Warehouse shift lead")]], { fb: ["employment"] })),
  it("d1-position", 1, "client", "Profile → Narrative · Parties Involved", 10, "John Doe recorded as the front-seat passenger, not the driver", "The client's position in the vehicle", "cf §1 Position · d1m1-open · RS03 (planted: \"Driver\")", { kind: "fn", fn: positionOf }),
  // 👥 Parties Involved
  it("d1-smith", 1, "parties", "Parties Involved", 5, "Robert Smith: at-fault driver · his insurer (the liability carrier) and claim KM-26-440871 · 2017 Chevrolet Silverado · 118 Larkspur Ln", "The at-fault driver's row: role, insurer and claim, vehicle, address", "cf §2 Defendant · case.parties · RS07",
    row(parties, "Robert Smith", [["Role", ROLE, mx.re(/at.?fault|defend|tortfeas|adverse|third.?party|negligent/i, "At-Fault Driver", [[/witness|host|passenger|client/i, "another party's role"]])], ["Insurer", INSR, mx.name("Keystone")], ["Claim #", INSR, mx.text("KM-26-440871")], ["Vehicle", VEH, mx.veh(2017, "Chevrolet Silverado")], ["Address", ADDR, mx.any(mx.text("118 Larkspur"), mx.text("4410 Quarry Ridge"))]], { named: true, fb: [P] })),
  it("d1-alvarez", 1, "parties", "Parties Involved", 5, "Kevin Alvarez: host driver · Harbor Point, claim HP-26-7741 · 2020 Ford Escape", "The host driver's row: role, insurer and claim, vehicle", "cf §2 Host driver · cf §6 Harbor Point · RS07 (planted: Escape \"2021\")",
    row(parties, "Kevin Alvarez", [["Role", ROLE, mx.re(/host|driver|operator/i, "Host Driver", [[/at.?fault|defend|witness/i, "another party's role"]])], ["Insurer", INSR, mx.name("Harbor Point")], ["Claim #", INSR, mx.text("HP-26-7741")], ["Vehicle", VEH, mx.veh(2020, "Ford Escape", [[2021, "the Police Report's planted year; the Dec Page says 2020 (RS07)"]])]], { named: true, fb: [P] })),
  it("d1-margaret", 1, "parties", "Parties Involved", 5, "Margaret Doe: resident relative (mother) · (555) 010-2291 · Cardinal State, claim CS-26-20355 · owns the 2019 Honda Civic LX", "The resident relative's row: role, phone, insurer and claim, vehicle", "cf §2 Resident relative · The parked car · cf §6 Cardinal State",
    row(parties, "Margaret Doe", [["Role", ROLE, mx.re(/resident|relative|mother|household|emergency|owner/i, "Resident Relative", [[/driver|at.?fault|witness/i, "another party's role"]])], ["Phone", /phone/, mx.phone("(555) 010-2291")], ["Insurer", INSR, mx.name("Cardinal State")], ["Claim #", INSR, mx.text("CS-26-20355")], ["Vehicle", VEH, mx.veh(2019, "Honda Civic")]], { named: true, fb: [P] })),
  it("d1-witness", 1, "parties", "Parties Involved", 5, "Witness: Ruth Calloway, 2209 Maple Hollow Rd", "The independent witness's row", "cf §2 The collision · RS08",
    row(parties, "Ruth Calloway", [["Role", ROLE, mx.re(/witness/i, "Witness")], ["Address", ADDR, mx.text("2209 Maple Hollow")]], { named: true, fb: [P] })),
  // 🔐 authorized contacts
  it("d1-auth", 1, "auth", "Parties Involved → Authorized Contacts", 5, "Margaret Doe (mother, (555) 010-2291): a message only, no case details", "Who may be told what: the emergency contact", "cf §1 No contact (02/16: \"no case details shared\") · cf §2 drop-warning (04/10) · d5m4-a2",
    row((F) => fR(F, "kx-authorized"), "Margaret Doe", [["Relationship", /relation/, mx.re(/mother|mom|parent/i, "Mother")], ["Phone", /phone/, mx.phone("(555) 010-2291")],
      ["May discuss", /discuss|notes|authori/, mx.re(/message|contact only|no case|not .*case|schedul|logistic|limit|call|reach|whereabouts|none|^no\b/i, "A message only: no case details", [[/./, "she isn't authorized for the case's details"]])]], { named: true, fb: [P] })),
  // 🚓 police report
  it("d1-report", 1, "police", "Police Report → Report #", 5, "Report RPD-26-018842 (the intake sheet's transposed 018824 corrected)", "The police report number", "cf §2 The collision · RS07 · RS01 (planted: RPD-26-018824)",
    obj((F) => F.police, [["Report #", /report.?n|number|^all$/, mx.text("RPD-26-018842", [[/018824/, "transposed on the intake sheet (RS01)"]]), true]], { fb: [P, "all"] })),
  it("d1-police", 1, "police", "Police Report", 5, "Riverton PD · Officer Thomas Garner #2217 · 02/06/2026 · Smith cited: failure to stop at a stop sign", "The police report: agency, officer, date, the contributing cause", "cf §2 The collision · cf §6 Riverton PD · RS07",
    obj((F) => F.police, [["Agency", /agency|^all$/, mx.re(/riverton/i, "Riverton PD")], ["Officer", /officer|^all$/, mx.name("Garner")], ["Date", /date|^all$|narrative/, mx.date("02/06/2026")], ["Contributing cause", /narrative|cause|^all$/, mx.re(/stop|fail(ed|ure)? to|ran|cit(ed|ation)|yield/i, "Failure to stop at a stop sign (cited)")]], { fb: [P] })),
  // 🛡 insurance (the BI limit first: the card's first BI row). The Insurance tab is set up on Day 2 (d2m4-a2, before the
  //   pre-demand strategy session), no longer on Day 1 (the owner: Day 1 works from three documents and leaves coverage out),
  //   so these items are Day 2's; the LORs' date (d1-lor) stays with Day 1's claim set-up letters.
  it("d2-bi", 2, "ins", "Insurance → BI", 10, "BI: Keystone Mutual, limit $10,000", "The BI carrier and its limit", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §1 Recovery Stack · d2m1-a1 · RS27", old("card", { carrier: "Keystone", limit: 10000 })),
  it("d2-hum", 2, "ins", "Insurance → PIP / UM/UIM", 10, "Host UM: Harbor Point, limit $20,000", "The Host UM carrier and its limit", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §1 Recovery Stack · d2m1-a1 · RS28", old("card", { carrier: "Harbor Point", limit: 20000 })),
  it("d2-rum", 2, "ins", "Insurance → PIP / UM/UIM", 10, "Relative UM: Cardinal State Mutual, limit $10,000", "The Relative UM carrier and its limit", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §1 Recovery Stack · d2m1-a1 · RS29", old("card", { carrier: "Cardinal State", limit: 10000 })),
  it("d2-bi-claim", 2, "ins", "Insurance → BI → Claim #", 5, "Keystone claim # KM-26-440871", "Keystone's claim number", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §1 Recovery Stack · d2m1-a1",
    row(cardsOf2, "Keystone", [["Claim #", /claim/, mx.text("KM-26-440871"), true]], { fb: [INS] })),
  it("d2-hum-claim", 2, "ins", "Insurance → PIP / UM/UIM → Claim Number", 5, "Harbor Point claim # HP-26-7741", "Harbor Point's claim number", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §1 Recovery Stack · d2m1-a1",
    row(cardsOf2, "Harbor Point", [["Claim #", /claim/, mx.text("HP-26-7741"), true]], { fb: [INS] })),
  it("d2-rum-claim", 2, "ins", "Insurance → PIP / UM/UIM → Claim Number", 5, "Cardinal State claim # CS-26-20355", "Cardinal State's claim number", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §1 Recovery Stack · d2m1-a1",
    row(cardsOf2, "Cardinal State", [["Claim #", /claim/, mx.text("CS-26-20355"), true]], { fb: [INS] })),
  it("d2-bi-card", 2, "ins", "Insurance → BI", 5, "Keystone card: holder Robert Smith · policy KMI-PA-7731045 · adjuster Dana Whitfield", "The BI card: policy holder, policy number, adjuster", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §1 Recovery Stack · cf §6 Keystone · d2m1-a1 (insured named; policy number from the Dec Page 03/20/2026)",
    row(cardsOf2, "Keystone", [["Policy holder", /holder|insured/, mx.name("Robert Smith")], ["Policy #", /policy\s*(#|n)/, mx.gap(mx.text("KMI-PA-7731045"))], ["Adjuster", /adjuster/, mx.name("Dana Whitfield")]], { fb: [INS] })),
  it("d2-hum-card", 2, "ins", "Insurance → PIP / UM/UIM", 5, "Harbor Point card: Host UM · holder Kevin Alvarez · policy HPA-4402917 · adjuster Marcus Bell", "The Host UM card: coverage, holder, policy number, adjuster", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §1 Recovery Stack · cf §6 Harbor Point · d2m1-a1",
    row(cardsOf2, "Harbor Point", [["Policy holder", /holder|insured/, mx.name("Kevin Alvarez")], ["Policy #", /policy\s*(#|n)/, mx.gap(mx.text("HPA-4402917"))], ["Adjuster", /adjuster/, mx.name("Marcus Bell")], ["Coverage", /coverage|type/, mx.re(/\bum\b|uninsured|underinsured|uim|host/i, "Host UM")]], { fb: [INS] })),
  it("d2-rum-card", 2, "ins", "Insurance → PIP / UM/UIM", 5, "Cardinal State card: Relative UM · holder Margaret Doe · policy CSM-AU-5580213 · adjuster Teresa Okafor (assigned 03/03/2026)", "The Relative UM card: coverage, holder, policy number, adjuster", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §1 Recovery Stack · cf §6 Cardinal State · d1m1-open (\"No adjuster assigned yet\") · d2m1-a1",
    row(cardsOf2, "Cardinal State", [["Policy holder", /holder|insured/, mx.name("Margaret Doe")], ["Policy #", /policy\s*(#|n)/, mx.gap(mx.text("CSM-AU-5580213"))], ["Adjuster", /adjuster/, mx.gap(mx.name("Teresa Okafor"))], ["Coverage", /coverage|type/, mx.re(/\bum\b|uninsured|underinsured|uim|relative/i, "Relative UM")]], { fb: [INS] })),
  it("d2-pip", 2, "ins", "Insurance → PIP / UM/UIM (outside the stack)", 10, "PIP: Harbor Point, $10,000 (outside the stack)", "The PIP coverage and its limit", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §1 PIP (Riverton's rule) · RS65 · PIP outside the stack", { kind: "fn", fn: covOf(/\bpip\b|personal injury protection/i, 10000, "PIP") }),
  it("d2-medpay", 2, "ins", "Insurance → PIP / UM/UIM (outside the stack)", 10, "MedPay: Harbor Point, $5,000", "The MedPay coverage and its limit", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §1 PIP (MedPay $5,000 each person) · RS28", { kind: "fn", fn: covOf(/med\s?-?pay|medical payments/i, 5000, "MedPay") }),
  it("d2-health", 2, "ins", "Insurance → Health Insurance", 5, "Peach State Health Plan · member PSH-55017742 · group GRP-41208", "The health plan: carrier, member and group numbers", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §1 Health Plan · cf §6 Peach State · RS01",
    obj((F) => F.healthInsurance, [["Carrier", /carrier/, mx.name("Peach State")], ["Member ID", /member/, mx.text("PSH-55017742"), true], ["Group #", /group/, mx.text("GRP-41208"), true]], { fb: [INS, L] })),
  it("d2-bluewater", 2, "ins", "Insurance → Additional Coverage", 5, "Bluewater Auto (the Civic): holder Margaret Doe · policy BWA-209-66184 · UM/UIM rejected in writing 03/14/2024 · collision $500 deductible", "The Civic's own policy, on notice", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · cf §2 The parked car · cf §6 Bluewater · RS30 · d2m1-a1 (the Bluewater notice)",
    row((F) => cardsOf2(F), "Bluewater", [["Policy holder", /holder|insured/, mx.name("Margaret Doe")], ["Policy #", /policy\s*(#|n)/, mx.text("BWA-209-66184")], ["UM rejected", null, mx.re(/reject/i, "UM/UIM rejected in writing (03/14/2024)")]], { fb: [INS] })),
  it("d1-lor", 1, "ins", "Insurance · Notes", 5, "LORs and notices sent 02/17/2026", "The date the letters of representation went out", "d2m1-a1 (all five sent 02/17/2026)", old("date", "02/17/2026", [N, INS, TK, "docs"])),
  it("d2-verified", 2, "ins", "Insurance → verification", 5, "Coverage verified with its document and date: Harbor Point 03/02/2026 · Cardinal State 03/09/2026 · Keystone Dec Page 03/20/2026", "Each layer's verification, with its date", "d2m4-a2 (Day 2: CMS → Insurance set up before the strategy session) · d2m1-a1 (verification status) · cf §2 (03/02, 03/09, 03/20)",
    note((F) => [cardsOf2(F).map(flat).join("\n") + "\n" + notesOf(F).join("\n")], [gDate("03/02/2026"), gDate("03/09/2026"), gDate("03/20/2026")], { fb: [INS, N] })),
  // 🚗 vehicles & property damage (Margaret's Civic: her claim, never John's)
  it("d1-pd-note", 1, "pd", "Property Damage → Notes · Case Notes", 5, "PD note: the Civic (2019 Honda Civic LX) is Margaret Doe's: she owns it; the PD claim and its rental are hers", "A PD note saying whose car it is", "cf §2 The parked car (\"owned outright\") · cf §2 Why passenger status matters (\"The Civic, its PD claim and its rental are Margaret's, never John's\") · d1m3-a1 (the packet's PD section: the claim belongs to the Civic's owner) · RS01 (the intake sheet: the Civic's owner)",
    note((F) => pdNotesOf(F).concat(notesOf(F)), [gRe(/margaret/i, "Margaret Doe"), gRe(OWNS, "owner / owns / registered"), gRe(CIVIC, "the Civic")],
      { about: /civic|honda|property damage|\bpd\b|rental|(car|vehicle)('s)? damage|damage to the (car|vehicle)/i, need: 1, fb: [N, INS], why: "The PD note doesn't say that Margaret Doe owns the Civic", whyMe: "Your PD note doesn't say whose car the Civic is" })),
  it("d1-pd-answer", 1, "pd", "Property Damage → Notes · Case Notes", 5, "The PD note's last line: PD touches John Doe's case as evidence of the impact and through his rides, never as a claim of his", "The PD note's answer: does it touch our case?", "d1m3-l2 (\"Close every PD note with one line\") · d1m3-a1 · Day 1's output (PD items sorted)",
    note((F) => pdNotesOf(F).concat(notesOf(F)), [gRe(NOT_HIS, "not a claim of his"), gRe(/evidence|impact|severity|structural/i, "evidence of the impact"), gRe(/ride|transport|treatment|calendar|rental/i, "his rides to treatment")], { about: /civic|property damage|\bpd\b/i, fb: [N] })),
  // (optional: no Day 1 activity asks for the PD claim, so it is good practice, not graded)
  it("d1-pd-claim", 1, "pd", "Property Damage → PD Claim", 5, "PD claim against Robert Smith with Keystone Mutual · adjuster Leah Moran · liability accepted 02/17/2026 · PD limit $25,000 · rental $42.00/day (02/18–03/19/2026, 30-day cap)", "The PD claim: carrier, adjuster, liability, limit, rental", "cf §2 Property Damage · cf §2 Defendant (PD liability $25,000) · d1m3-l2 · RS32",
    obj((F) => fK(F, "kx-pd-claim"), [["Against / carrier", /against|carrier/, mx.name("Keystone")], ["Adjuster", /adjuster/, mx.name("Leah Moran")], ["Liability", /liab/, mx.re(/accept|yes|admitted/i, "Accepted 02/17/2026")], ["PD limit", /limit/, mx.money(25000), true], ["Rental", /rental/, mx.money(42, [], (v) => moneyIn(v).has(126000))]], { fb: [INS] })),
  it("d1-pd-owner", 1, "pd", "Parties Involved → Vehicle Owner · Property Damage", 5, "The Civic recorded as Margaret Doe's (vehicle owner), not the client's", "Whose vehicle the PD claim is for", "cf §2 The parked car · RS01 · RS07 · RS30", { kind: "fn", fn: civicOf }),
  it("d1-veh-client", 1, "pd", "Vehicles → Client Vehicle", 5, "The vehicle John rode in: 2020 Ford Escape · owner and driver Kevin Alvarez", "The vehicle the client rode in: year/make/model, owner, driver", "cf §2 Host driver · RS07 (planted \"2021\") · RS28",
    obj((F) => F.clientVehicle, [["Vehicle", /year|make|model/, mx.veh(2020, "Ford Escape", [[2021, "the Police Report's planted year; the Dec Page says 2020 (RS07)"]])], ["Owner", /owner/, mx.name("Kevin Alvarez", [[/john/i, "John owns no car"], [/margaret/i, "Margaret owns the Civic, not the Escape"]])], ["Driver", /driver/, mx.name("Kevin Alvarez", [[/john/i, "John was the passenger"]]), true]], { fb: [P] })),
  it("d1-veh-third", 1, "pd", "Vehicles → Third-Party Vehicle", 5, "Third-party vehicle: 2017 Chevrolet Silverado · owner and driver Robert Smith · Keystone Mutual", "The at-fault vehicle: year/make/model, owner, driver, insurer", "cf §2 Defendant · RS07 · RS27",
    obj((F) => F.thirdPartyVehicle, [["Vehicle", /^(year|make|model)$/, mx.veh(2017, "Chevrolet Silverado")], ["Owner", /^owner$/, mx.name("Robert Smith")], ["Driver", /^driver$/, mx.name("Robert Smith")], ["Insurer", /policy|insurance|carrier/, mx.name("Keystone")]], { fb: [P] })),
  // 🩺 treatment, as far as April 2026
  it("d1-urgent", 1, "treat", "Treatment → Providers", 5, "Riverton Urgent Care: urgent care · first seen 02/20/2026", "The first provider seen: specialty, first date", "cf §2 Injury and treatment (02/20/2026) · RS12",
    row(providers, prov("Riverton Urgent Care"), [["Specialty", SPEC, mx.re(/urgent|walk.?in|primary|clinic/i, "Urgent care")], ["First date", DOS, mx.date("02/20/2026")]], { named: true, fb: [TR] })),
  it("d1-ems", 1, "treat", "Treatment → Providers", 5, "Riverton Fire EMS: ambulance transport 02/20/2026", "The ambulance transport", "cf §2 Injury and treatment · RS98",
    row(providers, prov("Riverton Fire EMS"), [["Specialty", SPEC, mx.re(/ems|ambulance|transport|emergency|paramedic/i, "EMS / ambulance")], ["Date", DOS, mx.date("02/20/2026")]], { named: true, fb: [TR] })),
  it("d1-hospital", 1, "treat", "Treatment → Providers", 5, "Riverton General Hospital: emergency department · 02/20–02/21/2026", "The hospital: specialty, dates", "cf §2 Injury and treatment · RS97",
    row(providers, prov("Riverton General Hospital"), [["Specialty", SPEC, mx.re(/emergency|hospital|\ber\b|\bed\b/i, "Emergency department")], ["Dates", DOS, mx.date("02/20/2026")]], { named: true, fb: [TR] })),
  it("d1-rsr", 1, "treat", "Treatment → Providers", 5, "Riverton Spine & Rehab: chiropractic + PT · from 02/24/2026 (LOP 02/23/2026)", "The chiropractic and PT clinic: specialty, first date", "cf §2 Injury and treatment · RS13 · d2m2-a1",
    row(providers, prov("Riverton Spine Rehab"), [["Specialty", SPEC, mx.re(/chiro|physical therap|\bpt\b|rehab/i, "Chiropractic + PT")], ["First date", DOS, mx.date("02/24/2026")]], { named: true, fb: [TR, L] })),
  it("d1-chrono", 1, "treat", "Treatment → Medical Chronology", 5, "Chronology opens 02/20/2026 (Urgent Care, EMS, the ED to 02/21) and 02/24/2026 (Spine & Rehab)", "The first dates of service, each under its provider", "cf §2 Injury and treatment · cf §1 No contact (02/23 call: urgent care, ambulance, overnight)",
    { kind: "chrono", want: [["02/20/2026", "Riverton Urgent Care"], ["02/20/2026", "Riverton General Hospital"], ["02/21/2026", "Riverton General Hospital"], ["02/24/2026", "Riverton Spine Rehab"]], where: [TR] }),
  it("d1-gap", 1, "treat", "Notes → Case Notes · Other Treatment Notes", 5, "The 14-day treatment gap flagged (02/06 → 02/20/2026)", "The treatment gap flagged", "cf §1 Critical fact · cf §5 (Day 1: flagged during intake) · d1m4-a2",
    note((F) => notesOf(F).concat(treatNotesOf(F)), [gRe(/\bgap\b|no treatment|delay/i, "the gap"), gAny("14 days (02/06 → 02/20/2026)", gRe(/\b14\b|fourteen/i), gDate("02/20/2026"))], { fb: [N, TR] })),
  it("d1-disrupt", 1, "treat", "Treatment → Other Treatment Notes · Case Notes", 5, "The disrupted care recorded: 19 days, 04/02 → 04/21/2026 (missed 04/03, 04/07, 04/09, 04/14)", "The disrupted care recorded", "cf §2 Injury and treatment (04/02 → 04/21/2026) · d2m2-a2 (missed visits exact)",
    note((F) => notesOf(F).concat(treatNotesOf(F)), [gRe(/disrupt|missed|no.?show|no visits|break|gap|stopp/i, "the disruption"), gDate("04/02/2026"), gAny("04/21/2026 (19 days)", gDate("04/21/2026"), gRe(/\b19\b|nineteen/i))], { fb: [TR, N] })),
  // ⚖ liens as Day 1 leaves them
  it("d1-lien-rsr", 1, "liens", "Liens", 5, "Lien: Riverton Spine & Rehab, LOP signed 02/23/2026", "The LOP provider's lien: type, date signed", "d2m2-a1 (LOP register entry) · RS13",
    row(liensOf, "Riverton Spine", [["Type", /type/, mx.re(/\blop\b|letter of protection|provider/i, "LOP")], ["Date", /date|notes?/, mx.date("02/23/2026")]], { named: true, fb: [L] })),
  it("d1-lien-psh", 1, "liens", "Liens · Insurance → Subrogation", 5, "Lien: Peach State Health Plan, notice of reimbursement rights 02/27/2026", "The health plan's lien: type, date of its notice", "cf §2 Peach State's lien (notice 02/27/2026) · RS40 (flag the lien on Day 1)",
    row(pshRows, "Peach State", [["Type", /type|agency/, mx.re(/health|plan|subro|reimburs|insur|erisa/i, "Health plan reimbursement")], ["Notice date", /date|notes?/, mx.date("02/27/2026")]], { named: true, fb: [L, INS] })),
  // 📝 notes
  it("d1-conflict", 1, "notes", "Notes → Case Notes", 5, "Conflict Check documented on full legal names (Robert Smith, Kevin Alvarez, Margaret Doe …)", "The Conflict Check documented", "d1m1-open (Conflict Check documented, on full legal names)",
    note(notesOf, [gRe(/conflict/i, "Conflict Check"), gRe(/clear|no conflict|check(ed)?|run/i, "its result"), gName("Robert Smith")], { fb: [N] })),
  it("d1-corrections", 1, "notes", "Notes → Case Notes", 5, "Corrections noted to Atty. Thorne with their source: passenger (not driver), DOB 08/14/1991, report RPD-26-018842", "The corrections noted to Atty. Thorne", "d1m1-open (errors corrected with their source; corrections summarized to Atty. Thorne) · RS01 · RS03",
    note(notesOf, [gRe(/correct|amend|fix|chang/i, "corrected"), gRe(/passenger/i, "the position"), gAny("the DOB", gRe(/\bdob\b|birth/i), gDate("08/14/1991")), gRe(/018842|report/i, "the report number"), gRe(/thorne/i, "to Atty. Thorne")], { fb: [N] })),
  it("d1-retainer", 1, "notes", "Notes → Case Notes", 5, "Retainer logged, signed 02/09/2026 (the HIPAA authorization signed with it)", "The retainer logged with its signing date", "d1m1-open (the retainer logged with its signing date; the HIPAA authorization noted as signed with it) · RS05",
    note(notesOf, [gRe(/retainer|fee agreement|hipaa/i, "the retainer / HIPAA"), gDate("02/09/2026")], { fb: [N, "docs"] })),
  it("d1-adverse", 1, "notes", "Notes → Case Notes", 5, "Keystone's adjuster told in writing the firm represents John (no direct contact); Atty. Thorne told the same day", "The adverse carrier's contact with the client logged and routed", "d1m3-a1 (Dana Whitfield told in writing; Atty. Thorne told the same day)",
    note(notesOf, [gRe(/whitfield|keystone|adjuster|adverse/i, "the adverse adjuster"), gRe(/represent|direct contact|recorded statement|through the firm/i, "represented: no direct contact"), gRe(/thorne/i, "Atty. Thorne told")], { fb: [N] })),
  it("d1-neardrop", 1, "notes", "Notes → Case Notes", 5, "The near-drop logged: Final Warning Letter 04/10/2026 (respond by 04/20), Drop Warning, John back 04/17, file restored 04/20/2026", "The No Contact Protocol's record in April", "d2m2-a2 · cf §2 drop-warning protocol · RS75 · RS76",
    note(notesOf, [gRe(/final warning|drop warning|no contact/i, "the warning"), gDate("04/10/2026"), gAny("John's call 04/17/2026", gDate("04/17/2026"), gRe(/girp/i)), gDate("04/20/2026")], { fb: [N] })),
  // 📅 tasks & calendar
  it("d1-sol-cal", 1, "tasks", "Tasks / Calendar", 10, "SOL 02/06/2028 docketed with reminders", "The SOL on the calendar", "d1m1-open (SOL docketed with reminders)", old("date", "02/06/2028", [TK])),
  it("d1-ack", 1, "tasks", "Tasks / Calendar", 5, "Acknowledgement follow-up calendared for 02/20/2026", "The LORs' acknowledgement follow-up", "d2m1-a1 (acknowledgement due 02/19; follow-up 02/20/2026)", old("date", "02/20/2026", [TK])),
  it("d1-rental", 1, "tasks", "Tasks / Calendar", 5, "The rental's last covered day 03/19/2026 calendared as a treatment risk", "The rental's end on the calendar", "d2m2-a1 (Assessment: rental ends 03/19/2026, calendared) · d1m3-l2 (the coordinate lane)", old("date", "03/19/2026", [TK, N])),
  it("d1-fwl", 1, "tasks", "Tasks / Calendar", 5, "Final Warning Letter response date 04/20/2026 calendared", "The Final Warning Letter's response date", "d2m2-a2 (Drop Warning with 04/20 on the calendar)", old("date", "04/20/2026", [TK, N])),

  /* ================= Day 2: the BI demand (d3m1-a1), the strategy session (d2m4-a2), the files (d2m2-files),
     the adjuster's offer (d3m2-a1), the release review (d3m2-rel), the gap probe (d2m3-a1) ================= */
  it("d2-pd-claimno", 2, "pd", "Property Damage → Claim", 5, "PD claim # KM-26-440871-PD (Margaret's, with Leah Moran)", "The PD claim number", "cf §6 Keystone (PD claim KM-26-440871-PD) · d3m2-rel",
    obj((F) => fK(F, "kx-pd-claim"), [["Claim #", /claim/, mx.text("KM-26-440871-PD", [[/./, "the PD claim carries the -PD suffix"]]), true]], { fb: [INS] })),
  it("d2-lakeside", 2, "treat", "Treatment → Providers", 5, "Lakeside Orthopedics (Dr. Alana Reyes): orthopedics · 03/05/2026", "The orthopedist: specialty, first date", "cf §2 Injury and treatment · RS15",
    row(providers, prov("Lakeside Orthopedics"), [["Specialty", SPEC, mx.re(/ortho/i, "Orthopedics")], ["First date", DOS, mx.date("03/05/2026")]], { named: true, fb: [TR] })),
  it("d2-summit", 2, "treat", "Treatment → Providers", 5, "Summit Imaging Center: imaging (cervical MRI) · 03/13/2026", "The imaging center: specialty, date", "cf §2 Injury and treatment · RS16 · RS25",
    row(providers, prov("Summit Imaging"), [["Specialty", SPEC, mx.re(/imag|radiol|mri/i, "Imaging")], ["Date", DOS, mx.date("03/13/2026", [["03/12/2026", "the wage draft's planted MRI date (RS94)"], ["02/16/2026", "the MRI history's planted injury date (RS16)"]])]], { named: true, fb: [TR] })),
  it("d2-crescent", 2, "treat", "Treatment → Providers", 5, "Crescent Pain & Spine (Dr. Omar Haddad): pain management · ESI 05/15/2026", "The pain management provider: specialty, date", "cf §2 Injury and treatment · RS17",
    row(providers, prov("Crescent Pain Spine"), [["Specialty", SPEC, mx.re(/pain|interventional|anesth/i, "Pain management")], ["Date", DOS, mx.date("05/15/2026")]], { named: true, fb: [TR] })),
  // each provider's bill, billed (the Specials), money-normalized
  ...[["urgent", "Riverton Urgent Care", 685, "RS22", []], ["ems", "Riverton Fire EMS", 2182.6, "RS98", [[1150, "PIP's payment, not the bill"]]], ["hospital", "Riverton General Hospital", 24400, "RS98", [[8850, "PIP's payment, not the bill"]]],
    ["rsr", "Riverton Spine Rehab", 6105, "RS23 (34 lines, one a duplicate)", [[6290, "the 05/04/2026 duplicate is still in (RS23)"]]], ["lakeside", "Lakeside Orthopedics", 1920, "RS24 (3 × $640.00)", [[640, "one visit; three were billed"]]],
    ["summit", "Summit Imaging", 2395, "RS25", []], ["crescent", "Crescent Pain Spine", 3400, "RS26 (billed; Peach State paid $1,860.00)", [[1860, "the plan's payment, not the bill"], [1540, "the write-off, not the bill"]]], ["drug", "Riverton Drug", 312.4, "RS21", [[38.6, "one receipt; the total is $312.40"]]]]
    .map(([k, name, amt, rs, bad]) => it(`d2-bill-${k}`, 2, "treat", "Treatment → Providers → Charges", 10, `${name.replace("Spine Rehab", "Spine & Rehab").replace("Pain Spine", "Pain & Spine")}: charges ${fmtMoney(Math.round(amt * 100))}`, `${name.replace("Spine Rehab", "Spine & Rehab").replace("Pain Spine", "Pain & Spine")}'s charges`, `cf §2 Injury and treatment (Billed) · ${rs}`,
      row(providers, prov(name), [["Charges", CHG, mx.money(amt, bad, k === "lakeside" ? (v) => (String(v).match(/\b640(\.00)?\b/g) || []).length >= 3 : null), true]], { fb: [TR, ST] }))),
  it("d2-status", 2, "treat", "Treatment → Providers → Status", 5, "Each provider's status: treatment ended (MMI 06/12/2026; Spine & Rehab's last visit 06/05/2026)", "Each provider's treatment status", "cf §2 Injury and treatment (06/12/2026 MMI) · RS18", { kind: "fn", fn: statusOf }),
  it("d2-chrono", 2, "treat", "Treatment → Medical Chronology", 10, "Every date of service under its provider: 02/20 Urgent Care · 02/20–02/21 ED · 02/24–04/02 and 04/21–06/05 Spine & Rehab · 03/05, 03/27, 04/20, 06/12 Lakeside · 03/13 Summit · 05/15 Crescent", "Every date of service, each under its provider", "cf §2 Injury and treatment (the table) · RS14 · RS15 · RS18",
    { kind: "chrono", want: [["02/20/2026", "Riverton Urgent Care"], ["02/20/2026", "Riverton General Hospital"], ["02/21/2026", "Riverton General Hospital"], ["02/24/2026", "Riverton Spine Rehab"], ["03/05/2026", "Lakeside Orthopedics"],
      ["03/13/2026", "Summit Imaging"], ["03/27/2026", "Lakeside Orthopedics"], ["04/02/2026", "Riverton Spine Rehab"], ["04/20/2026", "Lakeside Orthopedics"], ["04/21/2026", "Riverton Spine Rehab"], ["05/15/2026", "Crescent Pain Spine"], ["06/05/2026", "Riverton Spine Rehab"], ["06/12/2026", "Lakeside Orthopedics"]], where: [TR] }),
  it("d2-order", 2, "treat", "Treatment → Medical Chronology", 5, "The chronology in date order", "The chronology in date order", "cf §2 Injury and treatment · d3m1-a1 (the Gap Explanation Record: exact dates)", { kind: "order" }),
  it("d2-specials", 2, "treat", "Treatment → Total Medical Specials", 10, "Medical Specials $41,400.00 (duplicate removed)", "The audited Medical Specials", "cf §2 Medical Specials · d3m1-a1",
    Object.assign(old("money", 41400, [ST, TR]), { bad: [[41585, "billed before the audit: the 05/04/2026 duplicate is still in"]] })),
  // ⚖ the liens audited (d3m1-a1: both liens listed)
  it("d2-lien-psh", 2, "liens", "Liens", 10, "Peach State: recovery file SRU-26-03318 · $1,860.00 (what the plan paid; confirmed 06/24/2026)", "The health plan's lien: claim number and amount", "cf §2 Peach State's lien (RS90 → RS91) · d3m1-a1",
    row(pshRows, "Peach State", [["Claim / file #", /claim|file/, mx.text("SRU-26-03318")], ["Amount", /amount/, mx.money(1860, [[3618, "the interim itemization's figure (RS90)"], [3400, "billed, not what the plan paid"]]), true]], { named: true, fb: [L, INS] })),
  it("d2-lien-rsr", 2, "liens", "Liens", 10, "Riverton Spine & Rehab: $6,105.00 audited ($6,290.00 billed, the 05/04/2026 duplicate removed)", "The LOP lien's audited amount", "cf §2 (34 lines × $185.00; one a duplicate) · d3m1-a1 · RS23",
    row(liensOf, "Riverton Spine", [["Amount", /amount|payoff|notes?/, mx.money(6105, [[6290, "the 05/04/2026 duplicate is still in (RS23)"]]), true]], { named: true, fb: [L] })),
  it("d2-subro", 2, "liens", "Insurance → Subrogation", 5, "Subrogation: Peach State · SRU-26-03318 · $1,860.00", "The health plan's subrogation record", "cf §6 Peach State · RS91",
    obj((F) => F.subrogation, [["Holder", /agency|holder/, mx.name("Peach State")], ["Claim #", /claim/, mx.text("SRU-26-03318")], ["Amount", /amount/, mx.money(1860, [[3618, "the interim itemization's figure (RS90)"], [3400, "billed, not what the plan paid"]]), true]], { fb: [INS, L] })),
  // 💼 wages, verified
  it("d2-wages", 2, "wages", "Profile → Lost Wages", 10, "Lost wages: Northgate · $22.00/hour · 8-hour shifts · 9 shifts · $1,584.00 · verified 06/30/2026", "The verified lost wages", "cf §2 Lost wages, verified · RS43 · RS93 · RS95 · RS94 (planted draft $1,760.00)",
    obj((F) => fK(F, "kx-wages") || fK(F, "kx-employment"), [["Employer", /employer$|^employer/, mx.name("Northgate")], ["Rate", /rate|pay/, mx.money(22)], ["Days missed", /missed|days|time/, mx.re(/\b9\b|nine|72/i, "9 shifts (72 hours)")],
      ["Lost wages", /lost/, mx.money(1584, [[1760, "the draft worksheet's figure (RS94)"], [1267.2, "PIP's 80% wage benefit, never paid"]]), true], ["Verified", /verif|notes?/, mx.any(mx.date("06/30/2026"), mx.name("Angela Ruiz"))]], { fb: ["employment", ST] })),
  it("d2-total", 2, "wages", "Settlement (BI/UM)", 10, "Total specials $42,984.00", "The total specials", "cf §2 Total specials · d2m4-a2", old("money", 42984, [ST, TR])),
  // ✉ the BI demand
  it("d2-demand", 2, "demand", "Demand", 10, "BI Time-Limited Demand: Keystone (Dana Whitfield, KM-26-440871) · sent 07/20/2026 · $10,000 · response due 08/21/2026", "The BI demand: to whom, when, how much, its deadline", "cf §3 (07/20/2026; acknowledged 07/22 → 08/21/2026) · d3m1-a1 · RS33 (planted: 08/19/2026)",
    row(demandsOf, isRow(/keystone|whitfield|440871/i), [["Sent to", /sent to|carrier/, mx.name("Keystone")], ["Adjuster", /adjuster/, mx.name("Dana Whitfield")], ["Claim #", /claim/, mx.text("KM-26-440871")], ["Date sent", /date sent/, mx.date("07/20/2026")],
      ["Amount", /amount/, mx.money(10000), true], ["Response due", /response due|due/, mx.date("08/21/2026", [["08/19/2026", "30 days from the letter, not from her acknowledgement (RS33)"]]), true]], { fb: [ST, INS] })),
  it("d2-offer", 2, "demand", "Demand → Offer / Response · Case Notes", 5, "Keystone's offer logged: $3,500 on 08/05/2026, in Dana Whitfield's words", "The adjuster's offer logged", "cf §3 (08/05/2026 Keystone offers $3,500) · d3m2-a1 · RS35",
    note((F) => demandsOf(F).map(flat).concat(notesOf(F), [pick(fK(F, "kx-settlement"), /offer/)]), [gMoney(3500), gDate("08/05/2026")], { fb: [N, ST] })),
  it("d2-tld", 2, "tasks", "Tasks / Calendar", 10, "BI Time-Limited Demand deadline 08/21/2026 docketed", "The BI demand's deadline docketed", "cf §3 · d3m1-a1 (docketed 08/21/2026 with reminders)", old("date", "08/21/2026", [TK, LIT])),
  it("d2-girp", 2, "notes", "Notes → Case Notes", 5, "The recorded gap call's GIRP note: 03/04/2026, privileged", "The gap call's note", "d2m3-a1 (GIRP note filed 03/04/2026, labelled privileged)",
    note(notesOf, [gRe(/girp|recorded|goal/i, "a GIRP note"), gDate("03/04/2026"), gRe(/privilege/i, "privileged")], { fb: [N] })),
  it("d2-decision", 2, "notes", "Notes → Case Notes", 5, "Atty. Thorne's decision recorded: a time-limited BI demand for the $10,000 limits, served 07/20/2026", "The strategy session's decision record", "d2m4-a2 (decision recorded, dated, attributed)",
    note(notesOf, [gRe(/thorne/i, "Atty. Thorne"), gRe(/time.?limited|demand/i, "the demand"), gDate("07/20/2026")], { fb: [N] })),
  it("d2-release", 2, "notes", "Notes → Case Notes · Doc Hub", 5, "The release review routed to Atty. Thorne 08/14/2026 and his approval 08/17/2026 (a Limited Release)", "The release review and Atty. Thorne's approval", "d3m2-rel · RS82",
    note(notesOf, [gRe(/release/i, "the release"), gRe(/limited|thorne/i, "Limited / Atty. Thorne"), gAny("08/17/2026", gDate("08/17/2026"), gDate("08/14/2026"))], { fb: [N, "docs"] })),

  /* ================= Day 3: Track A, the file settles: the Net Sheet (d3m4-a1), the liens reduced (d3m3-a1, d3m3-a2),
     the prior-attorney lien (d3m4-pal), Stream 1 at the tender (d3m2-bins) ================= */
  it("d3-um-demands", 3, "demand", "Demand", 10, "UM demands 08/31/2026: Harbor Point $20,000 (Marcus Bell) · Cardinal State $10,000 (Teresa Okafor)", "The two UM demands", "cf §3 (08/31/2026 Host UM and Relative UM demands)",
    { kind: "rows", parts: [row(demandsOf, isRow(/harbor/i), [["Amount", /amount/, mx.money(20000), true], ["Date sent", /date sent/, mx.date("08/31/2026")]], { label: "Harbor Point" }),
      row(demandsOf, isRow(/cardinal/i), [["Amount", /amount/, mx.money(10000), true], ["Date sent", /date sent/, mx.date("08/31/2026")]], { label: "Cardinal State" })], where: [ST, INS] }),
  it("d3-bi-settle", 3, "settle", "Settlement (BI/UM)", 10, "BI settled with Keystone: $10,000.00 tendered 08/12/2026 · Limited Release 08/28/2026 · check no. 0048213 received 09/04/2026", "The BI settlement record", "cf §3 Track A · d3m2-bins · RS81",
    obj((F) => fK(F, "kx-settlement"), [["Settled with", /settled-with|carrier/, mx.name("Keystone")], ["Gross", /gross/, mx.money(10000, [[40000, "the total, not the BI stream"]]), true], ["Date", /date|release|check/, mx.any(mx.date("08/12/2026"), mx.date("08/28/2026"))], ["Check received", /check/, mx.any(mx.date("09/04/2026"), mx.text("0048213"))]], { fb: [ST] })),
  it("d3-um-settle", 3, "settle", "Settlement (UM)", 10, "UM settled: Harbor Point $20,000 (paid 09/29/2026) + Cardinal State $10,000 (tendered 10/06/2026) = $30,000.00", "The UM settlement record", "cf §3 Track A (Harbor Point 09/29, Cardinal State 10/06)",
    obj((F) => fK(F, "kx-settlement-um"), [["Carriers", /settled-with|carrier|coverage/, mx.any(mx.name("Harbor Point"), mx.name("Cardinal State"))], ["Gross", /gross/, mx.money(30000, [[20000, "Harbor Point's alone"]], (v) => moneyIn(v).has(2000000) && moneyIn(v).has(1000000)), true], ["Dates", /date|check/, mx.any(mx.date("09/29/2026"), mx.date("10/06/2026"), mx.date("10/05/2026"), mx.date("10/13/2026"))]], { fb: [ST] })),
  it("d3-gross", 3, "settle", "Settlement (BI/UM) → Gross Settlement", 10, "Gross recovery $40,000.00", "The gross recovery", "cf §3 Net Sheet (Track A)", old("money", 40000, [ST])),
  it("d3-fee", 3, "settle", "Settlement (BI/UM) → Attorney Fee", 10, "Fee 33⅓%: $13,333.33", "The pre-suit fee", "cf §3 Net Sheet · RS05", Object.assign(old("money", 13333.33, [ST]), { bad: [[13332, "typing 33.33% gives $13,332.00"]] })),
  it("d3-net", 3, "settle", "Settlement (BI/UM) → Net to Client", 10, "Net to John Doe $20,359.92", "The client's net", "cf §3 Net Sheet · d3m4-a1", old("money", 20359.92, [ST])),
  it("d3-check", 3, "settle", "Settlement (BI/UM) → Check Received", 5, "Keystone check no. 0048213 received", "Keystone's check recorded", "cf §3 (09/01/2026 check no. 0048213; received 09/04) · RS81", old("text", "0048213", [ST, N, "docs"])),
  it("d3-psh", 3, "liens", "Liens → Final Payoff", 10, "Peach State reduced to $1,240.00, accepted 10/09/2026", "The health plan's reduced lien", "cf §3 Liens · d3m3-a1 · RS41",
    row(pshRows, "Peach State", [["Final payoff", /payoff|reduc|amount|notes?|status/, mx.money(1240, [[620, "the reduction, not the payoff"]]), true], ["Accepted", /date|status|notes?/, mx.date("10/09/2026")]], { fb: [L, ST] })),
  it("d3-rsr", 3, "liens", "Liens → Final Payoff", 10, "Riverton Spine & Rehab accepts $4,580.00, Payoff Letter 10/12/2026", "The LOP provider's reduced payoff", "cf §3 Liens · d3m3-a2 · RS42",
    row(liensOf, "Riverton Spine", [["Final payoff", /payoff|reduc|amount|notes?|status/, mx.money(4580), true], ["Accepted", /date|status|notes?/, mx.date("10/12/2026")]], { fb: [L, ST] })),
  it("d3-costs-lines", 3, "costs", "Case Costs", 10, "Case costs: Police Report $25.00 · medical records & billing $214.75 · certified mail $72.00 · MRI images on disc $25.00 · postage & copies $150.00", "Each case cost and its amount", "cf §2 Retainer and costs · RS44 · d3m2-bins",
    { kind: "rows", parts: [[/police/i, 25, "Police Report"], [/medical record|records|billing/i, 214.75, "Medical records & billing"], [/certified mail|mail/i, 72, "Certified mail"], [/mri|disc|image/i, 25, "MRI images on disc"], [/postage|cop(y|ies)/i, 150, "Postage & copies"]]
      .map(([re, amt, lab]) => row((F) => arr(F.caseCosts), (r) => re.test(pick(r, /desc/) || flat(r)), [["Amount", /amount/, mx.money(amt), true]], { label: lab })), where: [ST] }),
  it("d3-costs", 3, "costs", "Case Costs → Total", 10, "Case costs $486.75", "The case costs' total", "cf §2 Retainer and costs · RS44", old("money", 486.75, [ST])),
  it("d3-vance", 3, "notes", "Notes → Case Notes · Liens", 5, "Vance & Kettering's charging lien logged 10/14/2026: $6,666.67 held on Atty. Thorne's instruction, withdrawn in writing 10/19/2026", "The prior-attorney lien logged and resolved", "cf §3 The prior-attorney lien · d3m4-pal · RS84 · RS86",
    note((F) => notesOf(F).concat(liensOf(F).map(flat)), [gName("Vance Kettering"), gMoney(6666.67), gAny("withdrawn 10/19/2026", gDate("10/19/2026"), gRe(/withdr/i))], { fb: [N, L] })),
  it("d3-disb", 3, "tasks", "Tasks / Notes", 10, "Disbursement 10/22/2026", "The disbursement date", "cf §3 (disbursement 10/22/2026)", old("date", "10/22/2026", [ST, N, TK])),

  /* ================= Day 4: Track B, suit and ADR: the mediation binder (d4m3-a1), the arbitration calendar (d4m2-arbcal),
     the bottleneck (d4m4-a2), the UM route (d4m2-a3), the court's hard rules (d4m2-a1) ================= */
  it("d4-phase", 4, "lit", "Case Status", 5, "Case status: Litigation", "The case status", "cf §4 (09/10/2026 CMS status → Litigation)", old("phase", /litig/i)),
  it("d4-caseno", 4, "lit", "Litigation → Discovery & Filing Tracker", 5, "State Court of Riverton County · Civil Action No. 26-CV-04417", "The court and the case number", "cf §4 (complaint filed) · RS51",
    { kind: "note", lists: (F) => [flat(F.litigation), flat(fR(F, "kx-counsel")), notesOf(F).join("\n")], groups: [gRe(/26.?cv.?04417/i, "No. 26-CV-04417"), gRe(/riverton county|state court/i, "State Court of Riverton County")], where: [LIT] }),
  it("d4-filed", 4, "lit", "Litigation → Complaint Filed", 10, "Complaint filed 09/24/2026", "The date the complaint was filed", "cf §4 · RS51", old("field", ["complaintFiled", "09/24/2026"], [LIT])),
  it("d4-mercer", 4, "lit", "Litigation → Opposing Counsel", 5, "Opposing counsel: Atty. Grant Mercer, Mercer & Hale LLP, 10 Court Sq, for Robert Smith", "Defense counsel's row", "cf §4 (11/12/2026 Answer) · cf §6 Litigation · d4m3-a1",
    row((F) => fR(F, "kx-counsel"), "Grant Mercer", [["Law firm", /firm/, mx.name("Mercer Hale")], ["Represents", /represent/, mx.re(/smith|defend/i, "Robert Smith (defendant)")], ["Address", /address|notes/, mx.text("10 Court Sq")]], { named: true, fb: ["counsel", LIT] })),
  it("d4-service", 4, "tasks", "Litigation / Tasks", 10, "Service deadline 01/22/2027", "The service deadline", "cf §4 (120 days from filing → 01/22/2027)", old("date", "01/22/2027", [LIT, TK, N])),
  it("d4-rogs", 4, "tasks", "Litigation / Tasks", 10, "Discovery responses (and the 15 RFAs) due 01/04/2027", "The discovery responses' due date", "cf §4 (12/01 + 30 + 3 = 01/03, a Sunday → 01/04/2027) · d4m2-a1 · RS54 (planted 12/31/2026)",
    Object.assign(old("date", "01/04/2027", [LIT, TK, N]), { bad: [["12/31/2026", "the cover letter's planted date (RS54)"]] })),
  it("d4-sched", 4, "tasks", "Litigation / Calendar", 10, "Scheduling Order dates calendared: CMC 12/10/2026 · plaintiff's experts 03/15/2027 · defense experts 04/15/2027 · pretrial 08/12/2027", "The Scheduling Order's dates", "cf §4 (12/10/2026 Scheduling Order) · RS55 · d4m2-a1",
    note((F) => [flat(F.litigation) + "\n" + tasksOf(F).join("\n") + "\n" + notesOf(F).join("\n")], [gDate("12/10/2026"), gDate("03/15/2027"), gDate("04/15/2027"), gDate("08/12/2027")], { fb: [LIT, TK, N] })),
  it("d4-cutoff", 4, "lit", "Litigation → Discovery Cut-off", 10, "Discovery closes 05/28/2027", "The discovery cut-off", "cf §4 Scheduling Order · RS55", old("field", ["discoveryCutoff", "05/28/2027"], [LIT])),
  it("d4-trial", 4, "lit", "Litigation → Trial Date", 10, "Trial calendar 09/13/2027", "The trial date", "cf §4 Scheduling Order · RS55", old("field", ["trialDate", "09/13/2027"], [LIT])),
  it("d4-sol-int", 4, "tasks", "Litigation / Calendar", 10, "Internal hard date 02/04/2028 and filing cutoff 11/05/2027 (never 02/06/2028, a Sunday)", "The SOL's internal dates", "cf §4 SOL calendar · d4m2-a1 (cutoff corrected from 11/08/2027)",
    note((F) => [flat(F.litigation) + "\n" + tasksOf(F).join("\n") + "\n" + notesOf(F).join("\n")], [gDate("02/04/2028"), gDate("11/05/2027")], { fb: [LIT, TK, N] })),
  it("d4-mediation", 4, "adr", "ADR", 10, "Mediation: Hon. Carla Benton (Ret.) · 03/18/2027, 9:30 a.m. · statement and binder due 03/11/2027 · client must attend", "The mediation session", "cf §4 (Notice of Mediation 01/08/2027) · RS57 · d4m3-a1",
    row(adrOf, isRow(/mediat|benton/i), [["Mediator", /mediator|arbitrator/, mx.name("Carla Benton")], ["Date", /^date$/, mx.date("03/18/2027"), true], ["Time", /^time$/, mx.re(/9:30/, "9:30 a.m.")], ["Brief due", /brief|summary/, mx.date("03/11/2027"), true], ["Client attends", /client/, mx.re(/yes|required|must/i, "Yes")]], { fb: ["adr", TK, N] })),
  it("d4-medbrief", 4, "tasks", "ADR / Tasks", 10, "Mediation statement and binder due 03/11/2027 on the calendar", "The mediation statement's due date", "cf §4 (03/11/2027) · RS57", old("date", "03/11/2027", [TK, N, "adr"])),
  it("d4-arb", 4, "adr", "ADR", 10, "UM arbitration: Laura Whitcomb, Esq. · 06/22/2027, 9:00 a.m. · brief 06/11/2027 · set by the policy's arbitration clause", "The arbitration hearing", "cf §4 (Notice of Hearing 04/26/2027) · RS58 (planted: brief 06/12/2027, a Saturday) · d4m2-arbcal · d4m2-a3",
    row(adrOf, isRow(/arbitr|whitcomb/i), [["Arbitrator", /mediator|arbitrator/, mx.name("Laura Whitcomb")], ["Date", /^date$/, mx.date("06/22/2027"), true], ["Time", /^time$/, mx.re(/9:00|9\s?a/i, "9:00 a.m.")], ["Brief due", /brief|summary/, mx.date("06/11/2027", [["06/12/2027", "a Saturday: count back to Friday 06/11/2027 (RS58)"]]), true], ["How set", /how it/, mx.re(/policy|contract|clause|required|invoked/i, "Required by the policy")]], { fb: ["adr", TK, N] })),
  it("d4-exchange", 4, "tasks", "ADR / Tasks", 10, "Arbitration exhibit exchange 06/02/2027", "The exhibit exchange date", "cf §4 (20 days before → 06/02/2027) · d4m2-arbcal", old("date", "06/02/2027", ["adr", TK, N])),
  it("d4-um-route", 4, "notes", "Notes → Case Notes", 5, "The UM impasse recorded: Harbor Point $8,000 against $20,000, Cardinal State $6,000 against $10,000, routed to arbitration for Atty. Thorne", "The UM impasse and its route", "cf §4 (03/31 and 04/02/2027 offers; 04/05, 04/12 arbitration) · d4m2-a3",
    note((F) => notesOf(F).concat(adrOf(F).map(flat)), [gRe(/arbitrat/i, "arbitration"), gMoney(8000), gMoney(6000)], { fb: [N, "adr"] })),

  /* ================= Day 5: the pleadings log (d5m1-a1), the deposition (d5m3-a1), the skip-trace (d5m4-a2), and
     Track B's end: the award, the Net Sheet, Margaret's PD claim (d5m2) ================= */
  it("d5-skip", 5, "parties", "Parties Involved", 5, "Robert Smith's new address: 4410 Quarry Ridge Ct, Millbrook (skip-trace 10/09/2026)", "The defendant's address after the skip-trace", "cf §4 Service · d5m4-a2 · RS52",
    row(parties, "Robert Smith", [["Address", ADDR, mx.text("4410 Quarry Ridge", [[/larkspur/i, "the stale address; Smith moved in August"]])]], { fb: [P, N] })),
  it("d5-tracker", 5, "lit", "Litigation → Discovery & Filing Tracker", 10, "Tracker: served 10/14/2026 (Allied Process Services) · affidavit filed 10/16/2026 · Answer filed 11/12/2026 (due 11/13/2026)", "The service and Answer rows", "cf §4 Service · d5m1-a1 · RS52 · RS53",
    note((F) => [flat((F.litigation || {}).tracker) + "\n" + tasksOf(F).join("\n") + "\n" + notesOf(F).join("\n")], [gDate("10/14/2026"), gDate("10/16/2026"), gDate("11/12/2026")], { fb: [LIT, TK] })),
  it("d5-smith-resp", 5, "tasks", "Litigation / Calendar", 10, "Smith's discovery responses due 01/13/2027", "The defendant's responses' due date", "cf §4 (12/14/2026 + 30 → 01/13/2027) · d5m1-a1", old("date", "01/13/2027", [LIT, TK, N])),
  it("d5-depo", 5, "tasks", "Litigation / Tasks", 10, "John's deposition 02/18/2027, 10:00 a.m., by videoconference", "The client's deposition", "cf §4 (Notice 01/20/2027) · RS56 · d5m3-a1", old("date", "02/18/2027", [LIT, TK, N, "adr"])),
  it("d5-testcall", 5, "tasks", "Tasks", 5, "Technology test call 02/16/2027", "The deposition's test call", "d5m3-a1 (test call 02/16/2027)", old("date", "02/16/2027", [TK, N])),
  it("d5-margaret", 5, "notes", "Notes → Case Notes", 5, "John reached through Margaret Doe (emergency contact) on 02/03/2027, told only that the firm needs him to call", "John's return through his emergency contact", "cf §4 (01/22–02/03/2027) · d5m4-a2",
    note(notesOf, [gName("Margaret Doe"), gDate("02/03/2027")], { fb: [N] })),
  it("d5-mediated", 5, "adr", "ADR → Settlement / Award", 10, "Mediation 03/18/2027: Keystone tenders the $10,000 BI limits", "The mediation's outcome", "cf §4 (03/18/2027) · RS59",
    row(adrOf, isRow(/mediat|benton/i), [["Outcome", /settlement|award|outcome|notes|status/, mx.money(10000), true]], { fb: ["adr", ST] })),
  it("d5-award", 5, "adr", "ADR → Settlement / Award", 10, "Arbitration award 07/06/2027: Harbor Point $20,000 + Cardinal State $10,000", "The arbitration award", "cf §4 (07/06/2027 award)",
    row(adrOf, isRow(/arbitr|whitcomb/i), [["Award date", /date|award|outcome|notes/, mx.date("07/06/2027"), true], ["Award", /settlement|award|outcome|notes/, mx.money(30000, [], (v) => moneyIn(v).has(2000000) && moneyIn(v).has(1000000)), true]], { fb: ["adr", N, ST] })),
  it("d5-fee", 5, "settle", "Settlement (BI/UM) → Attorney Fee", 10, "Fee at 40%: $16,000.00", "The fee once suit is filed", "cf §4 Fee · RS05", old("money", 16000, [ST])),
  it("d5-psh", 5, "liens", "Liens → Final Payoff", 10, "Peach State $1,116.00, accepted 07/14/2027", "The health plan's lien at the litigation fee", "cf §4 Liens",
    row(pshRows, "Peach State", [["Final payoff", /payoff|reduc|amount|notes?|status/, mx.money(1116, [[1240, "Track A's figure; the fee is now 40%"]]), true], ["Accepted", /date|status|notes?/, mx.date("07/14/2027")]], { fb: [L, ST] })),
  it("d5-rsr", 5, "liens", "Liens → Final Payoff", 10, "Riverton Spine & Rehab $4,275.00, Payoff Letter 07/16/2027", "The LOP provider's payoff", "cf §4 Liens",
    row(liensOf, "Riverton Spine", [["Final payoff", /payoff|reduc|amount|notes?|status/, mx.money(4275, [[4580, "Track A's figure"]]), true], ["Accepted", /date|status|notes?/, mx.date("07/16/2027")]], { fb: [L, ST] })),
  it("d5-costs-lines", 5, "costs", "Case Costs", 10, "Litigation costs: filing fee & summons $218.00 (09/24/2026) · Allied Process Services $285.00 · mediation $1,200.00 · arbitration $900.00 · Riverton Court Reporting $645.50 · certified records $160.00", "Each litigation cost and its amount", "cf §4 Costs (receipted)",
    { kind: "rows", parts: [[/filing|summons/i, 218, "Filing fee & summons"], [/allied|process|serv/i, 285, "Process server"], [/mediat|benton/i, 1200, "Mediation"], [/arbitrat|whitcomb/i, 900, "Arbitration"], [/court report|depos|transcript/i, 645.5, "Court reporter"], [/certified record|records/i, 160, "Certified records"]]
      .map(([re, amt, lab]) => row((F) => arr(F.caseCosts), (r) => re.test(pick(r, /desc/) || flat(r)), [["Amount", /amount/, mx.money(amt), true]], { label: lab })), where: [ST] }),
  it("d5-costs", 5, "costs", "Case Costs → Total", 10, "Costs $3,895.25", "The litigation costs' total", "cf §4 Costs", old("money", 3895.25, [ST])),
  it("d5-net", 5, "settle", "Settlement (BI/UM) → Net to Client", 10, "Net to John Doe $14,713.75", "The client's net", "cf §4 Net to John Doe", old("money", 14713.75, [ST])),
  it("d5-disb", 5, "tasks", "Tasks / Notes", 10, "Disbursement 07/30/2027", "The disbursement date", "cf §4 (07/30/2027)", old("date", "07/30/2027", [ST, N, TK])),
  it("d5-pd", 5, "pd", "Property Damage → PD Claim", 5, "Margaret's PD claim: estimate $6,940.00 + supplement $2,315.00 = $9,255.00 (Riverton Collision Center) · rental $1,260.00 paid · disputed: Loss of Use $2,016.00, Diminished Value $3,600.00 vs $792.00 · outcome open", "Margaret's PD claim: repair, rental and what is disputed", "cf §2 Property Damage · profile \"Property Damage: Margaret's Civic\" · RS45 · RS46 · RS47 · d5m2-l1",
    obj((F) => fK(F, "kx-pd-claim"), [["Repair estimate", /estimate/, mx.money(9255, [[6940, "the first estimate only; the supplement adds $2,315.00"]])], ["Shop", /shop/, mx.name("Riverton Collision")], ["Rental", /rental/, mx.money(1260, [], (v) => moneyIn(v).has(4200))], ["Disputed", null, mx.any(mx.money(2016), mx.money(3600))]], { fb: [INS, N] })),
];
/* the 10-point items: a wrong value costs the client money or a deadline. Only these are graded (the core items); a
   5-point item is optional: shown as a tip, never counted (isOptional: an item of a result, kept before or now) */
export const CRITICAL = new Set(RUBRIC.filter((x) => x.pts === 10).map((x) => x.id));
export const isOptional = (i) => !!i && (i.optional === true || (i.optional !== false && Number(i.pts || 5) < 10));
export const OPTIONAL_NOTE = "💡 Optional: good practice, not graded";
// (shown grouped by tab: the rubric is kept in the card's order, day by day and tab by tab)
RUBRIC.forEach((x, i) => { x.n = i; x.area = (TAB[x.tab] || TAB.notes).area; x.tabLabel = (TAB[x.tab] || TAB.notes).label; });
RUBRIC.sort((a, b) => a.day - b.day || TAB[a.tab].i - TAB[b.tab].i || a.n - b.n);

/* ---------- the checks of their own ---------- */
function positionOf(F, S) {
  if (!F) return /passenger/i.test(S.client + "\n" + S.parties + "\n" + S.notes) ? { pct: 100 } : null;
  const john = parties(F).find((r) => hasName(flat(r), "John Doe")), role = pick(john, /^role|vehicle|location/);
  const drove = (john && /\bdriver\b/i.test(role) && !/passenger/i.test(role)) || hasName(pick(F.clientVehicle, /driver/), "John Doe");
  if (drove) return { pct: 0, wrong: true, note: "John Doe is recorded as the driver; he was the Escape's front-seat passenger (RS03's planted error)", noteMe: "The client's position doesn't match the Police Report" };
  return /passenger/i.test([role, pick(F.profile, /narrative/), flat(F.passengers), flat(F.clientVehicle)].join("\n")) ? { pct: 100 } : null;
}
function civicOf(F, S) {
  if (!F) return /civic|honda/i.test(S.parties + S.ins) && /margaret/i.test(S.parties + S.ins) ? { pct: 100 } : null;
  const cv = flat(F.clientVehicle), mine = /civic|honda/i.test(cv) || parties(F).some((r) => hasName(flat(r), "John Doe") && /civic|honda/i.test(pick(r, /vehicle/)));
  if (mine || /john/i.test(pick(fK(F, "kx-pd-claim"), /owner/))) return { pct: 0, wrong: true, note: "The Civic is recorded as the client's; it is Margaret Doe's (John owns no car)", noteMe: "The Civic is recorded as the client's vehicle: check whose it is" };
  const m = parties(F).find((r) => hasName(flat(r), "Margaret Doe")), pd = flat(fK(F, "kx-pd-claim"));
  if ((m && (/civic|honda/i.test(pick(m, /vehicle/)) || hasName(pick(m, /owner/), "Margaret Doe"))) || (/civic|honda/i.test(pd) && /margaret/i.test(pd))) return { pct: 100 };
  return /civic|honda/i.test(S.all) ? { pct: 50, note: "The Civic is in the file, but not recorded as Margaret Doe's vehicle (Parties Involved → Vehicle Owner)", noteMe: "The Civic is in your file, but its owner isn't recorded" } : null;
}
function covOf(re, amt, what) {
  return (F, S) => {
    const cs = F ? cardsOf2(F).map(flat).filter((t) => re.test(t)) : S.ins.split(/\n(?=[^\n]*:)/).filter((t) => re.test(t));
    const c = Math.round(amt * 100);
    if (!cs.length) return re.test(S.all) ? { pct: 50, note: `${what} is in the file, but has no card on CMS → Insurance`, noteMe: `${what} is in your file, but has no card on CMS → Insurance` } : null;
    if (cs.some((t) => moneyIn(t).has(c))) return { pct: 100 };
    return { pct: 50, note: `${what}'s card has no ${fmtMoney(c)} limit`, noteMe: `${what}'s card has no limit that matches the policy` };
  };
}
function statusOf(F) {
  if (!F) return null;
  const ps = providers(F).filter((r) => filled(pick(r, /status/)));
  if (!ps.length) return null;
  const okRe = /discharg|complet|clos|mmi|releas|finish|ended|done|paid|inactive|maximum/i, bad = ps.filter((r) => /\bactive\b|ongoing|current|in treatment|open|scheduled/i.test(pick(r, /status/)) && !okRe.test(pick(r, /status/)));
  const n = providers(F).length, ok = ps.filter((r) => okRe.test(pick(r, /status/))).length;
  return { pct: Math.round((100 * ok) / Math.max(n, 1)), wrong: bad.length > 0,
    note: bad.length ? `Still marked active: ${bad.map((r) => clip(pick(r, /facility|provider|name/), 30)).join(", ")} (treatment ended at MMI 06/12/2026)` : ok < n ? `${n - ok} of ${n} providers have no status` : "In the file",
    noteMe: bad.length ? `${bad.length} provider${bad.length > 1 ? "s are" : " is"} still marked active: check the treatment record` : ok < n ? `${n - ok} of ${n} providers have no status` : "In the file" };
}

/* ---------- grading one item ---------- */
const sayT = (x) => (x.r.miss ? `no ${x.label} (${x.want})` : x.r.bad != null ? `${x.label} reads "${x.r.bad}"; it should be ${x.want}${x.r.why ? `: ${x.r.why}` : ""}` : x.r.part ? `${x.label}: ${x.r.why}` : "");
const sayMe = (x) => (x.r.miss ? `${x.label} missing` : x.r.bad != null ? `${x.label} doesn't match the records` : x.r.part ? `${x.label}: ${x.r.whyMe || "incomplete"}` : "");
/* a record's fields against the subs: {pct, wrong, note, noteMe} or null (none of its fields filled) */
function scoreSubs(o, subs, T, named) {
  const res = subs.map(([label, key, m, crit]) => ({ label, crit, want: m.want(T), r: m.run(pick(o, key), T) }));
  if (!named && res.every((x) => x.r.miss)) return null;
  const critBad = res.find((x) => x.crit && x.r.bad != null), wrong = res.some((x) => x.r.bad != null);
  const sum = res.reduce((n, x) => n + x.r.s, 0) + (named ? 1 : 0), of = res.length + (named ? 1 : 0);
  const pct = critBad ? 0 : Math.round((100 * sum) / of), probs = res.filter((x) => x.r.s < 1);
  return { pct, wrong, note: probs.length ? probs.map(sayT).join(" · ") : "In the file", noteMe: probs.length ? probs.map(sayMe).join(" · ") : "In the file" };
}
const fbText = (it, S) => (it.fb || it.where || []).map((k) => (k === "all" ? S.all : Array.isArray(S[k]) ? S[k].join("\n") : S[k] || "")).join("\n");
/* the older positional case (no named fields): the subs' expected values found in the item's screens, never "wrong" */
function fallback(it, S, T) {
  const t = fbText(it, S); if (!t.trim()) return null;
  const subs = it.subs || [], ok = subs.filter(([, , m]) => m.run(t, T).s === 1).length;
  return ok ? { pct: Math.round((100 * ok) / subs.length), note: `Read from the file's text: ${ok} of ${subs.length} found` } : null;
}
function rowCheck(it, F, S, T) {
  const rows = arr(it.rows(F)).filter((r) => r && typeof r === "object");
  const keyName = typeof it.key === "string" ? it.key : "";
  const match = rows.filter((r) => (keyName ? hasName(vals(r), keyName) : it.key(r)));
  if (!match.length) {
    if (keyName && hasName(S.all, keyName)) return { pct: 25, note: `${keyName} is in the file, but has no row under CMS → ${it.screen}`, noteMe: `${keyName} is in your file, but has no row under CMS → ${it.screen}` };
    return null;
  }
  let best = null;
  match.forEach((r) => { const s = scoreSubs(r, it.subs, T, it.named); if (s && (!best || s.pct > best.pct)) best = s; });
  return best;
}
function noteCheck(it, F, S, T) {
  const texts = F ? arr(it.lists(F)).map((t) => (typeof t === "string" ? t : flat(t))).filter((t) => t && t.trim()) : [fbText(it, S)];
  const gs = it.groups; let best = null;
  texts.forEach((t) => { const hit = gs.map((g) => !!g[1](t, T)); const n = hit.filter(Boolean).length; if (!best || n > best.n) best = { n, hit, t }; });
  // (a note that must say one thing above all, e.g. whose car the Civic is: a note on the subject that doesn't say it is ✗)
  if (it.need != null && F) {
    const on = texts.filter((t) => it.about.test(t));
    if (!on.length) return null;
    if (on.some((t) => gs.every((g) => g[1](t, T)))) return { pct: 100, note: "In the file" };
    const hits = (t) => gs.filter((g) => g[1](t, T)).length, best2 = on.find((t) => gs[it.need][1](t, T)) || on.slice().sort((a, b) => hits(b) - hits(a))[0], hit = gs.map((g) => !!g[1](best2, T));
    if (hit[it.need]) return { pct: Math.round((100 * hit.filter(Boolean).length) / gs.length), note: `The note doesn't have: ${gs.filter((g, i) => !hit[i]).map((g) => g[0]).join(", ")}`, noteMe: "Your note is missing part of what it should say" };
    return { pct: 0, wrong: true, note: `${it.why}: it reads "${clip(best2.replace(/\s+/g, " "), 90)}"`, noteMe: it.whyMe };
  }
  if (!best || !best.n) return null;
  const miss = gs.filter((g, i) => !best.hit[i]).map((g) => g[0]);
  return { pct: Math.round((100 * best.n) / gs.length), note: miss.length ? `The note doesn't have: ${miss.join(", ")}` : "In the file", noteMe: miss.length ? `Your note is missing ${miss.length} of ${gs.length} things it should say` : "In the file" };
}
function chronoCheck(it, F, S, T) {
  const rows = F ? arr(F.chronology).map((r) => ({ fac: pick(r, /facility|provider/) || flat(r), ds: datesIn(pick(r, /date/) || flat(r)) })).filter((r) => r.ds.length) : [];
  if (!rows.length) { const t = fbText(it, S), ds = datesIn(t), got = it.want.filter(([d]) => ds.includes(expectDay(d, T))).length; return got ? { pct: Math.round((100 * got) / it.want.length), note: `Read from the file's text: ${got} of ${it.want.length} dates of service` } : null; }
  // (a row with a span of dates, "02/24/2026–04/02/2026", covers the dates inside it)
  const covers = (r, n) => r.ds.includes(n) || (r.ds.length >= 2 && n > Math.min(...r.ds) && n < Math.max(...r.ds));
  const miss = [], wrongAt = [];
  it.want.forEach(([d, fac]) => { const n = expectDay(d, T);
    if (rows.some((r) => hasName(r.fac, fac) && covers(r, n))) return;
    const other = rows.find((r) => r.ds.includes(n) && !rows.some((q) => hasName(q.fac, fac) && covers(q, n)));
    if (other && !hasName(other.fac, fac)) wrongAt.push([fmtDay(n), fac, other.fac]); else miss.push([fmtDay(n), fac]); });
  const got = it.want.length - miss.length - wrongAt.length, nm = (f) => f.replace("Spine Rehab", "Spine & Rehab").replace("Pain Spine", "Pain & Spine");
  const note = [wrongAt.length ? wrongAt.map(([d, f, o]) => `${d} is under ${clip(o, 30)} (it is ${nm(f)}'s)`).join(" · ") : "", miss.length ? `Missing: ${miss.slice(0, 5).map(([d, f]) => `${d} ${nm(f)}`).join(", ")}${miss.length > 5 ? ` and ${miss.length - 5} more` : ""}` : ""].filter(Boolean).join(" · ");
  const noteMe = [wrongAt.length ? `${wrongAt.length} date${wrongAt.length > 1 ? "s" : ""} of service under the wrong provider` : "", miss.length ? `${miss.length} date${miss.length > 1 ? "s" : ""} of service missing` : ""].filter(Boolean).join(" · ");
  return { pct: Math.round((100 * got) / it.want.length), wrong: wrongAt.length > 0, note: note || "In the file", noteMe: noteMe || "In the file" };
}
function orderCheck(it, F) {
  const firsts = F ? arr(F.chronology).map((r) => datesIn(pick(r, /date/) || flat(r))).filter((ds) => ds.length).map((ds) => Math.min(...ds)) : [];
  if (firsts.length < 3) return null;
  const up = firsts.every((d, i) => !i || d >= firsts[i - 1]), down = firsts.every((d, i) => !i || d <= firsts[i - 1]);
  if (up || down) return { pct: 100 };
  const at = firsts.findIndex((d, i) => i && d < firsts[i - 1] && firsts.slice(0, i).every((x, j) => !j || x >= firsts[j - 1]));
  return { pct: 0, wrong: true, note: `Out of date order: row ${at + 1} (${fmtDay(firsts[at])}) comes after ${fmtDay(firsts[at - 1])}`, noteMe: "The chronology isn't in date order" };
}
/* one item, against the case: {pct (0–100, or null: not there), note, noteMe, wrong} */
function check(it, S, T, F) {
  if (it.kind === "fn") return it.fn(F, S, T);
  if (it.kind === "obj") { if (!F) return fallback(it, S, T); const o = it.get(F); return o && filled(o) ? scoreSubs(o, it.subs, T, it.named) : null; }
  if (it.kind === "row") return F ? rowCheck(it, F, S, T) : fallback(it, S, T);
  if (it.kind === "rows") {
    if (!F) return fallback({ subs: it.parts.flatMap((p) => p.subs), where: it.where }, S, T);
    const rs = it.parts.map((p) => ({ p, r: rowCheck(Object.assign({ screen: it.screen }, p), F, S, T) }));
    if (rs.every((x) => !x.r)) return null;
    const pct = Math.round(rs.reduce((n, x) => n + (x.r ? x.r.pct : 0), 0) / rs.length), bad = rs.filter((x) => x.r && x.r.wrong), miss = rs.filter((x) => !x.r);
    return { pct, wrong: bad.length > 0, note: [bad.map((x) => `${x.p.label}: ${x.r.note}`).join(" · "), miss.length ? `Missing: ${miss.map((x) => x.p.label).join(", ")}` : ""].filter(Boolean).join(" · ") || "In the file",
      noteMe: [bad.length ? `${bad.map((x) => x.p.label).join(", ")}: doesn't match the records` : "", miss.length ? `${miss.length} of ${rs.length} missing` : ""].filter(Boolean).join(" · ") || "In the file" };
  }
  if (it.kind === "note") return noteCheck(it, F, S, T);
  if (it.kind === "chrono") return chronoCheck(it, F, S, T);
  if (it.kind === "order") return orderCheck(it, F);
  return checkOld(it, S, T);
}
/* the single-value kinds */
function checkOld(it, S, T) {
  const anywhere = (fn) => fn(S.all);
  const inWhere = (fn) => it.where.some((k) => fn(Array.isArray(S[k]) ? S[k].join("\n") : S[k] || ""));
  const found = (fn) => inWhere(fn) ? { pct: 100 } : anywhere(fn) ? { pct: 50, note: `In the file, but not under CMS → ${it.screen}`, noteMe: `It's in your file, but not under CMS → ${it.screen}` } : null;
  const want = it.want;
  // a known wrong value where the right one isn't: ✗ with what it is (the trainee is told only that it doesn't match)
  const badOf = (has) => { for (const [b, why] of it.bad || []) if (inWhere((t) => has(t, b))) return { pct: 0, wrong: true, note: `It reads ${typeof b === "number" ? fmtMoney(Math.round(b * 100)) : fmtDay(expectDay(b, T))}: ${why}`, noteMe: "What's in the file doesn't match the records: check it" }; return null; };
  if (it.kind === "name") return found((t) => hasName(t, want));
  if (it.kind === "re") return found((t) => want.test(t));
  if (it.kind === "text") { const ws = [alnum(claimFor(want, T)), alnum(want)]; return found((t) => { const a = alnum(t); return ws.some((w) => a.includes(w)); }); }
  if (it.kind === "money") { const c = Math.round(want * 100), f = found((t) => moneyIn(t).has(c)); return f && f.pct === 100 ? f : badOf((t, b) => moneyIn(t).has(Math.round(b * 100))) || f; }
  if (it.kind === "date") { const d = expectDay(want, T), f = found((t) => datesIn(t).includes(d)); return f && f.pct === 100 ? f : badOf((t, b) => datesIn(t).includes(expectDay(b, T))) || f; }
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
/* the label with this trainee's own dates, claim numbers and vehicle years in it */
// (a date without its year, "02/24–04/02", is one of 2026: the labels write the year wherever it is another)
const own = (s, T) => String(s).replace(/(?<![\d/])(\d{2})\/(\d{2})(?:\/(\d{4}))?(?![\d/])/g, (a, m, d, y) => { const x = fmtDay(expectDay(`${m}/${d}/${y || 2026}`, T)); return y ? x : x.slice(0, 5); })
  .replace(/\b[A-Z]{2,4}-2[4-9]-\d{4,6}\b/g, (a) => claimFor(a, T)).replace(/\b(20[0-2]\d)(\s+(?:Ford|Honda|Chevrolet))/g, (a, y, r) => `${+y + T.K}${r}`);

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
  const cs = cases[0], S = screensOf(cs), F = cs.fields && typeof cs.fields === "object" ? cs.fields : null;
  const cmsStatus = clip(read.status, 40);   // (the CMS account's status: shown, never graded)
  const upto = Math.max(D.open || 0, ...D.closed, 1);
  const days = [];
  for (let n = 1; n <= upto; n++) {
    const shut = D.closed.includes(n);
    if (!shut && n !== D.open) continue;
    const items = RUBRIC.filter((it) => it.day === n).map((it) => {
      let r = null; try { r = check(it, S, T, F); } catch (e) { r = null; }
      const o = { id: it.id, area: it.area, tab: it.tab, tabLabel: it.tabLabel, screen: it.screen, name: own(it.label, T), hint: it.hint, pts: it.pts, src: it.src };
      if (!CRITICAL.has(it.id)) o.optional = true;   // 💡 a 5-point item: a tip, never counted
      if (r) return Object.assign(o, { pct: r.pct }, r.note ? { note: r.note, noteMe: r.noteMe || r.note } : { note: r.pct === 100 ? "In the file" : "" }, r.wrong ? { wrong: true } : {});
      if (o.optional) return Object.assign(o, { pct: null, pending: true, note: `${OPTIONAL_NOTE}: not in the file`, noteMe: `${OPTIONAL_NOTE}: worth adding when you can` });
      return shut ? Object.assign(o, { pct: 0, note: `Missing: Day ${n} is passed without it`, noteMe: `Missing: Day ${n} is passed without it` })
        : Object.assign(o, { pct: null, pending: true, note: "Still to do", noteMe: "Still to do" });
    });
    items.forEach((i) => { i.earned = i.pct == null ? null : Math.round(i.pts * i.pct) / 100; });
    days.push(Object.assign({ n, closed: shut, items }, ptsOf(items)));
  }
  const g = days.filter((d) => d.pct != null);
  return Object.assign(base, { status: "graded", cmsStatus, pasted: !!(cs.pasted && read.pastedFound === true), username: clip(read.username, 80), caseId: clip(cs.caseId || cs.id, 60), clientName: clip(cs.clientName, 80), phase: clip(cs.phase, 40),
    isDraft: !!cs.isDraft, updatedAt: cs.updatedAt || null, cases: cases.length, days, pct: mean(g.map((d) => d.pct)), graded: g.length });
}
/* a day's points: {pct: earned of every core item of the day, earned, due (= total), total, missing (core items to do or
   at 0), optional (the optional items, their tips: not in the file or not right)} */
export function ptsOf(items) {
  // out of EVERY core item of the day, one still to do counting 0: a file with one item in it is not 100% (the owner:
  // "it should not show 100% if the work is incomplete"); an optional item is left out, so it never lowers the score
  const core = items.filter((i) => !isOptional(i));
  const total = core.reduce((t, i) => t + (i.pts || 5), 0), earned = Math.round(core.reduce((t, i) => t + (i.pts || 5) * (i.pct || 0), 0)) / 100;
  // (and never rounded up to 100 while a point is missing)
  const pct = total ? Math.round((100 * earned) / total) : null;
  return { pct: pct === 100 && earned < total ? 99 : pct, earned, due: total, total, missing: core.filter((i) => i.pending || i.pct === 0).length,
    optional: items.filter((i) => isOptional(i) && !(i.pct >= 100)).length };
}
/* a result, kept before or now, scored by the core-items rule as it is served: each 5-point item marked optional (a tip:
   not "missing", not "still to do" on a closed day), each day's points over its core items, the file's mean */
export function coreRule(result) {
  if (!result || result.status !== "graded" || !Array.isArray(result.days)) return result;
  result.days.forEach((d) => {
    d.items = (d.items || []).map((i) => {
      if (!isOptional(i)) return i;
      // (a result kept before said "Missing: Day n is passed without it" or "Still to do": now a tip)
      const k = Object.assign({}, i, { optional: true }), tip = { note: `${OPTIONAL_NOTE}: not in the file`, noteMe: `${OPTIONAL_NOTE}: worth adding when you can` };
      if (i.pct === 0 && !i.wrong && /^Missing: Day/.test(i.note || "")) Object.assign(k, { pct: null, earned: null, pending: true }, tip);
      else if (i.pending && i.note === "Still to do") Object.assign(k, tip);
      return k;
    });
    Object.assign(d, ptsOf(d.items));
  });
  const g = result.days.filter((d) => d.pct != null); result.pct = mean(g.map((d) => d.pct)); result.graded = g.length;
  return result;
}
/* a closed day's item once in the file stays credited (prev: the result kept before), even when the file now reads
   otherwise: Track A's settlement figures, replaced by Track B's on Days 4–5, aren't lost */
export function keepBest(next, prev) {
  if (!prev || !Array.isArray(prev.days) || !next || !Array.isArray(next.days)) return next;
  next.days.forEach((d) => {
    if (!d.closed) return; const pd = prev.days.find((x) => x.n === d.n); if (!pd) return;
    d.items = d.items.map((i) => { const p = (pd.items || []).find((x) => x.id === i.id);
      if (!(p && typeof p.pct === "number" && (i.pct == null || p.pct > i.pct))) return i;
      if (isOptional(i) && !(p.pct > 0)) return i;   // (an optional item kept at 0 is no credit: it stays a tip)
      const k = Object.assign({}, i, { pct: p.pct, note: p.note, noteMe: p.noteMe || p.note, earned: Math.round(i.pts * p.pct) / 100, kept: p.kept || prev.readAt || prev.at || true });
      delete k.wrong; delete k.pending; return k; });
    Object.assign(d, ptsOf(d.items));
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

/* ---------- 🧭 the Conflict Check walkthrough's step checks (js/cm-conflict-check.js) ----------
   The walkthrough on Day 1's Conflict Check lesson checks each of its CaseWorX steps against the trainee's own John Doe
   file, read from the CMS the way the hourly grade reads it (readCms, the same case gradeCase picks, its Case Notes as
   notesOf reads them, hasName and datesIn). It only tells the trainee whether the step is right and what is missing:
   it writes NOTHING (no cmsread:<id>, no run, no progress), so the 🗂 CMS Case File grade, the Scorecard and the day's
   score are exactly what they were (.github/scripts/conflict-check-steps.mjs proves it). Action "conflictSteps". */
export const CC_PEOPLE = [
  { name: "John Doe", role: "the client" },
  { name: "Robert Smith", role: "the at-fault driver (Police Report, Unit 1)" },
  { name: "Kevin Alvarez", role: "the host driver (Police Report, Unit 2)" },
  { name: "Margaret Doe", role: "the resident relative (the intake sheet's household)" }
];
const CC_CARRIERS = [{ re: /keystone/i, role: "the at-fault driver's carrier" }, { re: /harbor\s*point/i, role: "the host driver's carrier" }, { re: /cardinal/i, role: "the resident relative's carrier" }];
const CC_RESULT = /no (?:files?|cases?|matches?|match(?:es)?) (?:match|found)|no files match|no match(?:es)?|\bclear(?:ed)?\b|no conflicts?|none found|nothing found|not a match/i;
// a note that reports a hit (js/cm-conflict-check.js reportsHit): on John Doe's file every name is clear, and on a hit nothing is opened
const CC_HIT = /\bhits?\b|possible conflict|escalat\w*|conflicts? found|\bmatch(?:es)? found|\bis a (?:current |former )?client\b/i;
const CC_NOT_HIT = /\b(?:no|not(?: a)?|none|nothing|never|without)\s+(?:\S+\s+){0,3}?(?:hits?|possible conflicts?|escalat\w*|conflicts?(?: found)?|match(?:es)? found)\b/gi;
const ccHit = (t) => CC_HIT.test(String(t || "").replace(CC_NOT_HIT, " "));
const CC_WHO = /\bby\b|\binitials?\b/i;
const CC_AUTO = /^\s*new intake \(/i;   // the Case Note CaseWorX writes itself when 💾 Save Intake creates the case (intake-form.js)
export function conflictStepsOf(F, meta = {}) {
  const rows = arr(F && F.notes).map((n, i) => ({ i, date: flat(n && typeof n === "object" && !Array.isArray(n) ? n.date : ""), text: flat(n && typeof n === "object" && !Array.isArray(n) && n.text != null ? n.text : n) }))
    .filter((r) => r.text);
  const on = rows.filter((r) => /conflict/i.test(r.text));
  const score = (r) => CC_PEOPLE.filter((p) => hasName(r.text, p.name)).length * 4 + (CC_RESULT.test(r.text) ? 2 : 0) + (CC_WHO.test(r.text) ? 1 : 0);
  const note = on.slice().sort((a, b) => score(b) - score(a) || a.i - b.i)[0] || null;
  const opened = { id: "open", ok: !!meta.caseId, caseId: meta.caseId || "",
    say: meta.caseId ? `Your John Doe matter is in CaseWorX: ${meta.caseId}.` : "No John Doe matter in CaseWorX yet: once every name is clear, create it with 📝 New Intake → 💾 Save Intake." };
  if (!note) {
    const none = { ok: false, say: "There is no Conflict Check in your Case Notes yet. In Notes → Case Notes, + Add Case Note: write “Conflict Check”, the date, every name you searched, the result and who ran and cleared it." };
    return [opened, Object.assign({ id: "names", missing: CC_PEOPLE.map((p) => p.role) }, none), Object.assign({ id: "record", missing: ["the note itself"] }, none), Object.assign({ id: "first", missing: ["the note itself"] }, none)];
  }
  const missingNames = CC_PEOPLE.filter((p) => !hasName(note.text, p.name)).map((p) => p.role);
  const names = { id: "names", ok: !missingNames.length, missing: missingNames,
    say: !missingNames.length ? "Your Conflict Check note names every party's full legal name." : `Your Conflict Check note is missing the full legal name of ${missingNames.join("; ")}. Search it in Search cases and add it to the note.` };
  const dated = !!note.date && datesIn(note.date).length > 0 || datesIn(note.text).length > 0;
  const hit = ccHit(note.text), result = CC_RESULT.test(note.text), who = CC_WHO.test(note.text);
  const carriers = CC_CARRIERS.filter((c) => !c.re.test(note.text)).map((c) => c.role);
  const recMiss = [].concat(dated ? [] : ["the date it was run"], missingNames.length ? ["every name searched"] : [], carriers.length ? [`each carrier checked by hand, by name, with its result (missing: ${carriers.join("; ")})`] : [], hit || result ? [] : ["the result for each name (No files match: clear, or what came up and how it was ruled out)"], who ? [] : ["who ran it and who cleared it (run by …, cleared by …)"]);
  const record = { id: "record", ok: !hit && !recMiss.length, missing: hit ? ["a hit reported on an opened file"].concat(recMiss) : recMiss,
    say: hit ? "Your Conflict Check note reports a hit. On a hit the matter is not opened, so there would be no file to log it on: re-read what Search cases showed for each name on John Doe's file, and log what it showed." + (recMiss.length ? ` It also doesn't have ${recMiss.join("; ")}.` : "")
      : !recMiss.length ? "Your note has the date, every name and carrier, the result and who cleared it." : `Your Conflict Check note doesn't have ${recMiss.join("; ")}.` };
  // the first note YOU write: before it only CaseWorX's own New intake note, and no note dated earlier than it
  const day = (r) => { const d = datesIn(r.date)[0]; return d == null ? datesIn(r.text)[0] : d; };
  const mine = day(note), before = rows.filter((r) => r.i < note.i && !CC_AUTO.test(r.text)), earlier = mine == null ? [] : rows.filter((r) => r !== note && day(r) != null && day(r) < mine);
  const waiting = on.filter((r) => /escalated to the attorney/i.test(r.text) && !on.some((x) => /cleared by the attorney|not the same person/i.test(x.text)));
  const firstMiss = [].concat(before.length ? [`${before.length} other note${before.length > 1 ? "s" : ""} written above it`] : [], earlier.length ? [`a note dated before it`] : [], waiting.length ? ["a ⚖ possible conflict escalated to the attorney and not yet cleared"] : []);
  const first = { id: "first", ok: !!opened.ok && !firstMiss.length, missing: opened.ok ? firstMiss : ["the matter itself"],
    say: !opened.ok ? opened.say : !firstMiss.length ? "The Conflict Check is the first note you wrote on the file, and nothing is waiting for the attorney." : `The Conflict Check should be logged before anything else on the file: ${firstMiss.join("; ")}.` };
  return [opened, names, record, first];
}
const CC_LAST = new Map(), CC_EVERY_MS = 15 * 1000;   // a trainee's last step check (this isolate's memory, never stored): one CMS read each 15 s at most
async function conflictStepsApi(env, D, kv, tok) {
  if (tok.role !== "t") return D.json({ steps: null, why: "The step checks read a trainee's own John Doe file." });
  const last = CC_LAST.get(tok.id);
  if (last && Date.now() - last.t < CC_EVERY_MS) return D.json(last.body);
  const res = await conflictStepsRead(env, D, kv, tok);
  if (res.steps) { CC_LAST.set(tok.id, { t: Date.now(), body: res }); if (CC_LAST.size > 500) CC_LAST.delete(CC_LAST.keys().next().value); }
  return D.json(res);
}
async function conflictStepsRead(env, D, kv, tok) {
  const rec = await readJson(kv, `trainee:${tok.id}`), prog = await readJson(kv, `progress:${tok.id}`), r = rosterOf(tok.id, rec, prog);
  if (!r || !r.f || !r.l) return { steps: null, why: "Your account isn't set up to read a CaseWorX file yet." };
  const read = await readCms(env, [whoOf(tok.id, r)], { maxCalls: 1 });
  if (!read.ok) return { steps: null, why: "CaseWorX couldn't be read right now. Try again in a minute." };
  const one = read.results[tok.id] || {};
  if (one.found === false) return { steps: null, why: "CaseWorX has no account for you yet: open 🗂 LSH CaseWorX once from the course." };
  const all = Array.isArray(one.cases) ? one.cases : [], pasted = one.pastedFound === true ? all.find((c) => c && c.pasted) : null;
  const cs = pasted || all.find((c) => c && !((c.content || {}).trainingLibraryId) && isJohnDoe((c.fields && c.fields.clientName) || c.clientName)) || null;
  const F = cs && cs.fields && typeof cs.fields === "object" ? cs.fields : null;
  return { steps: conflictStepsOf(F, { caseId: cs ? clip(cs.caseId || cs.id, 60) : "" }), at: new Date().toISOString() };
}

/* ---------- /api/cms-file ---------- */
export async function cmsFileApi(env, D, tok, b) {
  const kv = D.kvOf(env);
  if (!kv) return D.json({ error: "Storage (LSH_KV) isn't bound to this Worker." }, 503);
  const action = String((b && b.action) || "mine");
  if (action === "conflictSteps") return conflictStepsApi(env, D, kv, tok);   // 🧭 the Conflict Check walkthrough's step checks: reads, never writes
  if (action === "mine") {
    if (tok.role !== "t") return D.json({ result: null });
    let result = await readJson(kv, READ_KEY(tok.id));
    // (opening the scorecard reads the file again, at most every 10 minutes; a failure is the trainer's to see, never the trainee's)
    // (and at once, once a minute at most, when the trainee has just pasted a Case ID: b.pasted)
    const age = result && result.at ? Date.now() - Date.parse(result.at) : Infinity;
    if (b.refresh && (age > SELF_EVERY_MS || (b.pasted && age > PASTE_EVERY_MS))) {
      try { const r = await readOne(env, D, tok.id, { by: "trainee" }); if (r.result) result = r.result; } catch (e) { /* the last result stands */ }
    }
    return D.json({ result: coreRule(result) || null });   // (scored by the core-items rule, a result kept before too)
  }
  if (tok.role !== "a") return D.json({ error: "Only a trainer can read every trainee's CMS file." }, 403);
  if (action === "reportAll") {
    const ids = Array.isArray(b.traineeIds) ? b.traineeIds.filter((x) => typeof x === "string").map((x) => x.slice(0, 120)).slice(0, 500) : [];
    const results = {};
    await Promise.all(ids.map(async (id) => { const r = await readJson(kv, READ_KEY(id)); if (r) results[id] = coreRule(r); }));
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
    return D.json(r.result ? { result: coreRule(r.result) } : { result: null, why: r.why, code: r.code || "" });
  }
  return D.json({ error: "Unknown action." }, 400);
}
