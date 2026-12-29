/**
 * LSH Case Management Training — Cloudflare Worker (secured)
 *
 * Same engine as the EA/PA portal worker. All storage lives in the shared
 * LSH_KV namespace under a "cm:" key prefix, so the CM and EA/PA portals can
 * use one KV namespace without their trainee/progress records colliding.
 *
 * Secrets (set once with `wrangler secret put <NAME>`):
 *   GEMINI_API_KEY     — the reviewer behind every AI feature (Google Gemini). Required. More keys (GEMINI_API_KEY1,
 *                        GEMINI_API_KEY14, GEMINI_API_KEY15, GEMINI_API_KEY16 …) join the pool: they take turns, and a key that
 *                        runs out of quota or credits rests while the next one answers.
 *   GEMINI_MODEL       — optional, default "gemini-3.8-flash" (falls back to gemini-3.5-flash-lite)

 *   MASTER_ADMIN_PASSWORD — admin sign-in (the LSH Training Portal's master admin password: one password on every platform). Setting this switches the portal
 *                        into SECURE MODE: every storage and AI request must carry
 *                        a signed session token.
 *   SESSION_SECRET     — optional; signs session tokens (defaults to MASTER_ADMIN_PASSWORD)
 *
 * Without MASTER_ADMIN_PASSWORD the Worker runs in the old open mode so nothing breaks
 * before you've configured it (the Admin screen shows a warning).
 */
// ✍ the trainee's written work on their Backup Drive, AI-graded nightly, and a trainer's override (worker-drive-work.js)
import { DRIVE_WORK_ACTIONS, driveWorkApi, driveWorkNightly, driveWorkActive, cronRun, workBrief, workView, withDayOverrides, withOverrides, OV_KEY } from "./worker-drive-work.js";
import { keyPrint, refused as gatewayRefused, refusalMark, lastRefusal } from "./worker-ai-key.js";   // 🔑 the AI check's key fingerprint
import { viaClaude, claudeOn, claudeModel, claudeMark, claudeFailure } from "./worker-claude.js";   // 🤖 Claude answers first when ANTHROPIC_API_KEY is set
import { courseDocs, credited, driveFind, knownFor, listedOf, setupOf, startsDay } from "./worker-drive-found.js";
import { walkDrive, homeFinder, walkNote, walkSettled } from "./worker-drive-walk.js";
import { driveToProgress, keepNewerDriveGrades } from "./worker-drive-progress.js";
import { dayFilings } from "./worker-drive-filings.js";   // 📂 Day N filings: what the course expects filed by each day, checked on the Drive   // 📂 the drive grades onto the trainee's progress, where the Scorecard reads them
import { accountMergeApi, kcRestoreApi, finishPendingMerges } from "./worker-account-repair.js";   // 👥 two accounts of one trainee merged on the Worker (/api/account-merge); 🛠 one account's missing KC scores restored (/api/kc-restore)
import { shareGet, shareAdmin, shareKey } from "./worker-share.js";   // 🔗 the 🏆 Rankings & Progress Report as a public, read-only link (share:<token>, /api/share/*)
import { identity, uidKey, afterMerge, afterMergeProgress, keepMergeStored, orphanWrite, aliasKey, aliasAtSignIn, aliasPlan, aliasApply, kcExtras, scoredAttempt, trainerScoresAt, layTrainerScores } from "./worker-identity.js";   // 🪪 who a sign-in opens (the uid index, merged: redirects) and what keeps a trainee's records whole
import { certNameOf } from "./worker-cert-name.js";   // 🎓 the name a trainee's own certificate record is issued in: the one the certificate shows
import { cmsFileApi, cmsFileHourly } from "./worker-cms-file.js";   // 🗂 each trainee's John Doe file read from the CMS every hour and graded (/api/cms-file)
import { keepAttemptResets } from "./worker-attempt-reset.js";   // ↺ a trainer's Reset attempts on one graded activity (trainee:<id>.aigReset): stamped by the Worker, its log never shortened
/* ---------- KV with the "cm:" namespace prefix ---------- */
const KV_PREFIX = "cm:";
/* ---------- what the trainer owns in a trainee's records ----------
   A trainee's page saves whole records it read a moment before, and a KV read elsewhere can be up to a minute stale,
   so a save could land on top of a trainer's change made in between: an approval undone, a review or a focus item
   lost. So the trainer's part of each record below is also kept in its own key, <type>-admin:<id>, which only an
   admin's save or the Worker writes (ownerPut) and the trainee never can, and every read lays it back over the record.
   A record no admin has saved since reads exactly as it is.
     trainee:<id>   approval, rejection, archive, unlocks, assignments, and who they are (name and batch)
     feedback:<id>  a trainer's review of a day (and its read mark stays the trainee's), a trainer's note on an auto-review,
                    the trainer's 40% per Case Flow module (caseFlow)
                    a trainer's note on each graded activity (activities), the trainer's summary feedback (summary)
     focus:<id>     the focus items themselves (seen and done stay the trainee's)
     actsub:<id>    a trainer's feedback on an activity, for the submission it was written for: a new submission
                    retires it to prevFeedback, as the trainee's own save does */
const isTrainerReview = (v) => !!(v && typeof v === "object" && (v.editedByTrainer || (v.status === "sent" && !v.auto)));
const OWNED = {
  trainee: {
    split: (rec) => { const own = {}; ADMIN_OWNED_TRAINEE_FIELDS.forEach((f) => { if (f in rec) own[f] = rec[f]; }); return own; },
    overlay: (rec, own) => { ADMIN_OWNED_TRAINEE_FIELDS.forEach((f) => { if (f in own) rec[f] = own[f]; else delete rec[f]; }); }
  },
  feedback: {
    split: (rec) => {
      const days = {};
      Object.entries((rec && rec.days) || {}).forEach(([d, v]) => {
        if (isTrainerReview(v)) days[d] = { review: v };
        else if (v && v.trainerNote) days[d] = { note: v.trainerNote };
      });
      // 🏅 the trainer's 40% per Case Flow module (feedback:<id>.caseFlow): the record's t and Composite come only from here
      // (caseFlowAt: which trainer's save of it this is, stamped by the Worker: layTrainerScores)
      // 📤 the progress reports a trainer sent (js/cm-send-progress.js) are the trainer's too, and so are the 🧑‍🏫 notes on
      // graded activities (js/cm-trainer-notes.js)
      const own = Object.assign({ days, caseFlow: (rec && rec.caseFlow && typeof rec.caseFlow === "object") ? rec.caseFlow : {} }, typeof (rec && rec.caseFlowAt) === "string" ? { caseFlowAt: rec.caseFlowAt } : {}, Array.isArray(rec && rec.reports) ? { reports: rec.reports } : {});
      if (rec && rec.activities && typeof rec.activities === "object" && !Array.isArray(rec.activities)) own.activities = rec.activities;
      if (rec && rec.summary && typeof rec.summary === "object" && !Array.isArray(rec.summary)) own.summary = rec.summary;   // 💬 the trainer's summary feedback (js/cm-summary-feedback.js)
      return own;
    },
    overlay: (rec, own) => {
      if (!rec.days || typeof rec.days !== "object") rec.days = {};
      Object.entries(own.days || {}).forEach(([d, o]) => {
        const cur = rec.days[d];
        if (o.review) { const readAt = cur && cur.readAt; rec.days[d] = Object.assign({}, o.review); if (readAt && !rec.days[d].readAt) rec.days[d].readAt = readAt; }
        else if (o.note && cur && typeof cur === "object") cur.trainerNote = o.note;
      });
      if (own.caseFlow && typeof own.caseFlow === "object") rec.caseFlow = own.caseFlow;   // (a copy saved before this was kept has none: left as it is)
      if (typeof own.caseFlowAt === "string") rec.caseFlowAt = own.caseFlowAt; else delete rec.caseFlowAt;
      if (Array.isArray(own.reports)) rec.reports = own.reports;
      if (own.activities && typeof own.activities === "object") rec.activities = own.activities;
      if (own.summary && typeof own.summary === "object") rec.summary = own.summary;
    }
  },
  focus: {
    split: (rec) => ({ items: (Array.isArray(rec.items) ? rec.items : []).filter((x) => x && typeof x === "object").map((x) => { const y = Object.assign({}, x); delete y.seenAt; delete y.doneAt; return y; }) }),
    overlay: (rec, own) => {
      const mine = Object.fromEntries((Array.isArray(rec.items) ? rec.items : []).filter((x) => x && typeof x === "object").map((x) => [x.id, x]));
      rec.items = (own.items || []).map((x) => { const m = mine[x.id] || {}; return Object.assign({}, x, { seenAt: m.seenAt || null, doneAt: m.doneAt || null }); });
    }
  },
  actsub: {
    split: (rec) => {
      const items = {};
      Object.entries((rec && rec.items) || {}).forEach(([aid, v]) => {
        if (v && typeof v === "object" && (v.feedback || v.prevFeedback)) items[aid] = { feedback: v.feedback || null, prevFeedback: v.prevFeedback || null, forSubmittedAt: v.submittedAt || null };
      });
      return { items };
    },
    overlay: (rec, own) => {
      if (!rec.items || typeof rec.items !== "object") rec.items = {};
      Object.entries(own.items || {}).forEach(([aid, o]) => {
        const cur = rec.items[aid];
        if (!cur || typeof cur !== "object") return;
        if ((cur.submittedAt || null) === o.forSubmittedAt) {
          if (o.feedback) cur.feedback = o.feedback; else delete cur.feedback;
          if (o.prevFeedback && !cur.prevFeedback) cur.prevFeedback = o.prevFeedback;
        } else if (o.feedback && o.feedback.status === "sent" && !cur.prevFeedback) cur.prevFeedback = o.feedback;   // resubmitted since: retired
      });
    }
  }
};
const OWNED_KEY = /^(trainee|feedback|focus|actsub):([^:]+)$/;
const ownedType = (k) => { const m = OWNED_KEY.exec(k); return m ? m[1] : null; };
const ownerKey = (k) => k.replace(/^([a-z]+):/, "$1-admin:");
// An admin's (or the Worker's) save of one of these records: the record, and the trainer's part in its own key.
async function ownerPut(kv, key, value) {
  await kv.put(key, value);
  const t = ownedType(key);
  if (!t) return;
  let rec = null; try { rec = JSON.parse(value); } catch (e) { /* not a record: stored as given */ }
  if (!rec || typeof rec !== "object") return;
  await kv.put(ownerKey(key), JSON.stringify(OWNED[t].split(rec)));
}
function kvOf(env) {
  const raw = env.LSH_KV;
  if (!raw) return null;
  return {
    get: async (k) => {
      const t = ownedType(k);
      if (!t) return raw.get(KV_PREFIX + k);
      // (🏅 trainee:<id> also reads feedback-admin:<id>, the trainer's 40%: layTrainerScores)
      const [base, owner, fbOwner] = await Promise.all([raw.get(KV_PREFIX + k), raw.get(KV_PREFIX + ownerKey(k)), t === "trainee" ? raw.get(KV_PREFIX + "feedback-admin:" + k.slice("trainee:".length)) : null]);
      if (base == null || (owner == null && fbOwner == null)) return base;
      try {
        const rec = JSON.parse(base), own = owner == null ? null : JSON.parse(owner);
        if (!rec || typeof rec !== "object") return base;
        let laid = false;
        if (own && typeof own === "object") { OWNED[t].overlay(rec, own); laid = true; }
        if (fbOwner != null) { try { if (layTrainerScores(rec, JSON.parse(fbOwner))) laid = true; } catch (e) { /* a damaged copy: not laid */ } }
        return laid ? JSON.stringify(rec) : base;
      } catch (e) { return base; }
    },
    put: (k, v, o) => raw.put(KV_PREFIX + k, v, o),
    delete: (k) => raw.delete(KV_PREFIX + k),
    list: async (opts = {}) => {
      const r = await raw.list(Object.assign({}, opts, { prefix: KV_PREFIX + (opts.prefix || "") }));
      return Object.assign({}, r, { keys: r.keys.map((x) => Object.assign({}, x, { name: x.name.slice(KV_PREFIX.length) })) });
    }
  };
}

const JSON_HEADERS = { "Content-Type": "application/json", "Cache-Control": "no-store" };
// 🔒 the admin sign-in's lockout (/api/auth/admin): this many wrong passwords from one address, then refused this long
const ADMIN_FAILS = 10, ADMIN_LOCK_S = 15 * 60;
const ADMIN_LOCK_MSG = "Too many incorrect admin passwords from this connection. Admin sign-in is paused for 15 minutes; try again after that.";
const json = (obj, status = 200) => new Response(JSON.stringify(obj), { status, headers: JSON_HEADERS });
// A request's JSON body as an object: {} for a body that isn't JSON, and for JSON that isn't an object (`null` read a field off null: a 500)
const bodyOf = async (r) => { const v = await r.json().catch(() => null); return v && typeof v === "object" ? v : {}; };
const enc = new TextEncoder();

/* ---------- tokens: "<role>.<subject>.<expiry>.<hmac>" ---------- */
async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(msg));
  return btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
// The admin password: MASTER_ADMIN_PASSWORD, the LSH Training Portal's master admin password (one password signs an admin in on the Portal and on every platform).
function adminPass(env) { return env.MASTER_ADMIN_PASSWORD || ""; }
// The admin password is compared as a person types it. Both the stored and the typed password are read without spaces or line
// breaks around them, quotes pasted around the whole password, invisible characters (zero-width spaces, soft hyphens) or curly
// quotes and long dashes: a secret pasted into Cloudflare with any of these signs in from a saved (autofilled) password but could
// never be typed.
const PASS_INVISIBLE = /[\u00AD\u180E\u200B-\u200F\u2028-\u202F\u205F-\u206F\uFEFF]/g;
const PASS_CURLY = /[\u2018\u2019\u201A\u201B\u2032\u201C\u201D\u201E\u201F\u2033\u2010-\u2015\u2212]/;
function cleanPass(v) {
  return String(v || "").normalize("NFKC").replace(PASS_INVISIBLE, "")
    .replace(/[\u2018\u2019\u201A\u201B\u2032]/g, "'").replace(/[\u201C\u201D\u201E\u201F\u2033]/g, '"').replace(/[\u2010-\u2015\u2212]/g, "-").trim();
}
const PASS_QUOTED = /^(["'`])([\s\S]*)\1$/;
function normPass(v) { const t = cleanPass(v), q = t.match(PASS_QUOTED); return q ? q[2].trim() : t; }
// What /version says about the stored password (never the password itself).
function adminPassStatus(env) {
  const raw = String(env.MASTER_ADMIN_PASSWORD || "");
  if (!raw) return "not set (open mode)";
  if (!normPass(raw)) return "MASTER_ADMIN_PASSWORD is set but holds no password, only quotes, spaces or invisible characters: not accepted";
  const ignored = [];
  if (raw !== raw.trim()) ignored.push("spaces or a line break around it");
  if (new RegExp(PASS_INVISIBLE.source).test(raw)) ignored.push("invisible characters");
  if (PASS_CURLY.test(raw)) ignored.push("curly quotes or long dashes");
  if (PASS_QUOTED.test(cleanPass(raw))) ignored.push("quotes around it");
  const odd = /[^\x20-\x7E]/.test(normPass(raw)) ? "; it has a character that isn't on a standard keyboard (an accented or look-alike letter): it must be typed exactly" : "";
  return "MASTER_ADMIN_PASSWORD" + (ignored.length ? ` (had ${ignored.join(", ")}: ignored)` : "") + odd;
}
function secretOf(env) { return env.SESSION_SECRET || adminPass(env); }
/* 🔓 A trainee is never signed out for being idle (the same rule as the CMS): their token runs 30 days and is renewed each
   time the course is open. A trainer's sign-in ends after 8 hours with no activity: their token runs 8 hours from when it
   was made. An open page asks for a fresh one every few minutes (/api/auth/refresh, index.html refreshTokens), so closing
   the tab or the browser doesn't sign anyone out. An expired token is never renewed (a sign-in again: from the Portal).
   🚪 Log out and a revoked access end it at once, as before. */
const SESSION_IDLE_HOURS = 8;
const TRAINEE_SESSION_HOURS = 30 * 24;
/* ---------- 🧑‍💼 the staff edition: the same course, self-paced, for LSH staff ----------
   Staff open it from the course's Staff card on the LSH Training Portal, whose ticket names STAFF_TOPIC. Their records are kept
   apart from the trainees' under STAFF_PREFIX, and so are the admin's lists when an admin opens that card: the whole request runs
   on a storage that reads and writes there. A staff session's token is signed with its own key and its signature starts "staff-",
   so a trainee's token never opens a staff record nor the other way round. The page takes out what a trainer runs
   (js/lsh-staff.js). A request that is neither goes through exactly as before. */
const STAFF_PREFIX = "cmstaff:", STAFF_TOPIC = "STAFF CM TRAINING", STAFF_SIG = "staff-";
const SHARED_KEYS = ["settings:tools", "settings:cms", "settings:certificate", "settings:feedback-style"];   // the course's own links and certificate: one set for both
function staffStore(kv) {
  if (!kv) return kv;
  const own = KV_PREFIX, at = (k) => (SHARED_KEYS.includes(String(k).slice(own.length)) ? String(k) : String(k).startsWith(own) ? STAFF_PREFIX + String(k).slice(own.length) : STAFF_PREFIX + "other:" + k);
  // no trainer opens days or videos here: they read as open
  const OPEN = JSON.stringify({ all: Array.from({ length: 31 }, (_, i) => i), batches: {} }), open = [own + "settings:openvideos", own + "settings:opendays"];
  return { get: async (k, o) => (open.includes(k) ? OPEN : kv.get(at(k), o)), put: (k, v, o) => kv.put(at(k), v, o), delete: (k) => kv.delete(at(k)),
    list: async (o = {}) => { const l = await kv.list(Object.assign({}, o, { prefix: at(o.prefix || own) }));
      return Object.assign({}, l, { keys: l.keys.map((x) => Object.assign({}, x, { name: own + x.name.slice(STAFF_PREFIX.length) })) }); } };
}
async function editionEnv(request, env) {
  const asStaff = () => Object.assign({}, env, { LSH_STAFF: true, LSH_KV: staffStore(env.LSH_KV) });
  const parts = (request.headers.get("Authorization") || "").replace(/^Bearer /, "").split(".");
  if (parts.length === 4) return parts[3].startsWith(STAFF_SIG) ? asStaff() : env;
  if (request.method === "POST" && new URL(request.url).pathname === "/api/auth/portal") {
    // only which edition the ticket asks for: readPortalTicket checks its signature
    try { const { ticket } = await request.clone().json();
      const t = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(String(ticket).split(".")[0].replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0))));
      if (t && t.p === STAFF_TOPIC) return asStaff(); } catch (e) {}
  }
  return env;
}
async function signToken(env, body) { return env.LSH_STAFF ? STAFF_SIG + await hmac("staff:" + secretOf(env), body) : hmac(secretOf(env), body); }
async function makeToken(env, role, subject, hours) {
  const exp = Date.now() + hours * 3600 * 1000;
  const body = `${role}.${encodeURIComponent(subject)}.${exp}`;
  return `${body}.${await signToken(env, body)}`;
}
async function readToken(env, request) {
  const h = request.headers.get("Authorization") || "";
  const t = h.startsWith("Bearer ") ? h.slice(7) : "";
  const parts = t.split(".");
  if (parts.length !== 4) return null;
  const [role, subj, exp, sig] = parts;
  if (Date.now() > Number(exp)) return null;
  const good = await signToken(env, `${role}.${subj}.${exp}`);
  if (!safeEqual(good, sig)) return null;
  return { role, id: decodeURIComponent(subj) };
}
function safeEqual(a, b) {
  a = String(a); b = String(b);
  if (a.length !== b.length) return false;
  let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

/* ---------- Main Portal sign-in: the LSH Training Portal signs a trainee in, this site trusts its ticket ----------
   ticket = "<base64url JSON {first, last, b, exp}>.<HMAC-SHA256 of that text, keyed with PORTAL_SSO_SECRET>"
   (an administrator's ticket is {r: "a", exp}: they were signed in on the Portal with the master admin password).
   exp is epoch milliseconds; a ticket is good for a few minutes, so a copied link is no use later. */
const PORTAL_TICKET_MAX_MS = 10 * 60 * 1000;
// The Portal secret, without any space or line break pasted around it (the Portal does the same).
function portalSecret(env) { return String(env.PORTAL_SSO_SECRET || "").trim(); }
/* Single sign-on: the LSH Training Portal is the only way a trainee gets in, on every LSH platform. The same
   rule as the CMS (portalOnly in its functions/_portal.js): on as soon as this program has an admin password,
   whether or not the Portal secret is set yet. A name + batch typed at /api/auth/trainee is refused — the
   sign-in screen hasn't offered that form since js/portal-gate.js took it over — and only a trainee already
   signed in on this device can renew their session that way.
   PORTAL_SSO_SECRET (the same value as the Portal's) is what lets a Portal ticket be checked, so until it is
   set here no trainee can be signed in at all: /api/auth/portal says so plainly (portal-secret-missing) and
   /api/auth/status reports portalSecret false, which the sign-in screen shows an administrator.
   PORTAL_ONLY=off is the way back to the old name + batch sign-in; leave it unset in production. */
function portalOnly(env) { return !!(adminPass(env) && String(env.PORTAL_ONLY || "").trim().toLowerCase() !== "off"); }
// why (optional) gets why a ticket was refused: "format", "signature" (the Portal and this program don't share the same secret) or "expired".
// An administrator's Portal ticket signs in once. KV can't answer "first use?" atomically (a read, then a write, and
// a write takes up to a minute to be seen elsewhere), so two uses of a copied link close together could both get in.
// TicketLedger, a Durable Object per ticket, answers it: one instance in the world per ticket, which checks and marks
// it in one step. Without the binding (a local stand-in, the tests) the KV check is the fallback, as it was before.
async function useTicketOnce(env, kv, ticket) {
  const sig = String(ticket || "").split(".").pop().slice(0, 43);
  if (env && env.TICKET_LEDGER) {
    try {
      const ns = env.TICKET_LEDGER;
      const r = await ns.get(ns.idFromName("sso:" + sig)).fetch("https://ledger/use", { method: "POST" });
      if (r.status === 409) return false;
      if (r.status === 200) {
        // the KV mark too, so a later use that finds the ledger unreachable (the KV check below) still knows of this one
        if (kv) { try { await kv.put("sso-used:" + sig, "1", { expirationTtl: TICKET_NONCE_TTL_S }); } catch (e) { /* the ledger's own mark stands */ } }
        return true;
      }
    } catch (e) { /* the ledger couldn't be reached: the KV check below */ }
  }
  if (!kv) return true;
  const key = "sso-used:" + sig;
  if (await kv.get(key)) return false;
  await kv.put(key, "1", { expirationTtl: TICKET_NONCE_TTL_S });
  return true;
}
// (the mark outlives any ticket it refuses: a ticket lives at most PORTAL_TICKET_MAX_MS, the mark 5 minutes more, as the ledger's)
const TICKET_NONCE_TTL_S = Math.ceil(PORTAL_TICKET_MAX_MS / 1000) + 300;
// One instance per ticket. A Durable Object handles one request's storage step at a time (its input gate), so a
// second request for the same ticket always sees the first one's mark. The mark is cleared after 15 minutes, when
// the ticket (good for at most 10) can no longer be used anyway.
export class TicketLedger {
  constructor(state) { this.state = state; }
  async fetch() {
    return this.state.blockConcurrencyWhile(async () => {
      if (await this.state.storage.get("used")) return new Response("used", { status: 409 });
      await this.state.storage.put("used", Date.now());
      await this.state.storage.setAlarm(Date.now() + 15 * 60 * 1000);
      return new Response("ok", { status: 200 });
    });
  }
  async alarm() { await this.state.storage.deleteAll(); }
}
/* 🎯 A Portal ticket names the program it was made for (p: the topic key, functions/api/launch.js makeTicket). This
   program refuses a ticket whose p is another program, a tool, or a course's tool link (p "tool"): why.r "audience", so
   Program Access on the Portal stays the one gate. A ticket with no p is still taken, so nobody is locked out whichever
   side deploys first: tickets are signed by the Portal and the courses only and live 5 minutes, and once the Portal and
   the courses' tool tickets carry p, no ticket without one is made any more.
   SSO_REQUIRE_AUDIENCE = "1" ends the rollout: a ticket with no p is refused too (why.r "audience"). */
const PORTAL_TOPIC = "CM TRAINING";
function ticketAudienceOk(env, t) {
  if (!t || t.p == null) return String((env && env.SSO_REQUIRE_AUDIENCE) || "").trim() !== "1";
  return String(t.p) === (env && env.LSH_STAFF ? STAFF_TOPIC : PORTAL_TOPIC);
}
async function readPortalTicket(env, ticket, why = {}) {
  if (!portalSecret(env)) { why.r = "format"; return null; }
  const parts = String(ticket || "").split(".");
  if (parts.length !== 2) { why.r = "format"; return null; }
  const good = await hmac("portal-sso:" + portalSecret(env), parts[0]);
  if (!safeEqual(good, parts[1])) { why.r = "signature"; return null; }
  let t; try { t = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(parts[0].replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0)))); } catch (e) { why.r = "format"; return null; }
  const exp = Number(t && t.exp);
  if (!exp || Date.now() > exp || exp - Date.now() > PORTAL_TICKET_MAX_MS) { why.r = "expired"; return null; }
  if (!ticketAudienceOk(env, t)) { why.r = "audience"; return null; }
  if (t.r === "s") return { system: true };   // the Portal's own server-side tools (sign-in check, registration import): never given to a person
  if (t.r === "a") return { admin: true, name: String(t.n || "").trim().slice(0, 60) };   // an administrator signed in on the Portal (their own admin account)
  const first = String(t.first || "").trim(), last = String(t.last || "").trim(), batch = String(t.b || "").trim();
  if (!first || !last || !batch) return null;
  // u: the Portal's own id for the trainee, when the ticket carries one (it stays the same when their Batch ID is corrected)
  const uid = String(t.u || "").trim().slice(0, 80);
  // full: the whole name as registered on the Portal (a middle initial, a suffix), shown as the trainee's fullName; the
  // ID stays first + last name + batch, so a trainee never gets a second account from it
  const full = String(t.full || "").replace(/\s+/g, " ").trim().slice(0, 120);
  return { name: `${first} ${last}`, first, last, batch, uid, full };
}
// Like readToken, for a trainee's token only (same signature, same trainee). It used to take a token up to 60 days past its
// expiry; now no grace: a token that has run out means 30 days without opening the course (TRAINEE_SESSION_HOURS), and the name + batch
// renewal must not bring that session back (an open page never lets its token run out: /api/auth/refresh).
const TOKEN_GRACE_MS = 0;
async function readTraineeTokenGrace(env, request) {
  const h = request.headers.get("Authorization") || "";
  const parts = (h.startsWith("Bearer ") ? h.slice(7) : "").split(".");
  if (parts.length !== 4 || parts[0] !== "t") return null;
  const [role, subj, exp, sig] = parts;
  if (Date.now() > Number(exp) + TOKEN_GRACE_MS) return null;
  if (!safeEqual(await signToken(env, `${role}.${subj}.${exp}`), sig)) return null;
  return { role, id: decodeURIComponent(subj) };
}

/* ---------- 🔖 SCRIPT VERSIONS, AUTOMATIC ----------
   The pages load their scripts and stylesheets with no version in the address (<script src="/js/cm-case-flow.js">). As the
   Worker serves a page it adds ?v=<fingerprint> to each local one: the file's content hash (the ETag Cloudflare keeps for
   every asset), or, where there isn't one, the deployment's id. A browser fetches a script again exactly when its content
   changed, and no branch ever edits a version number — the lines every branch used to bump, and so collide on, are gone.
   Worked out once per deployment per Worker instance. .github/scripts/check-site.mjs fails a page that writes ?v= by hand. */
const STAMPS = new Map();
const LOCAL_ASSET = /(\b(?:src|href)\s*=\s*(["']))(\/?(?:js|css)\/[^"'?#]+\.(?:m?js|css))(?:\?v=[^"'#]*)?\2/g;
async function stampAssets(env, request, html) {
  const deploy = (env.CF_VERSION_METADATA && env.CF_VERSION_METADATA.id) || "dev";
  const files = [...new Set([...html.matchAll(LOCAL_ASSET)].map((m) => m[3]))];
  // (remembered per deployment; a local run, with no deployment id, works it out every time so an edited file shows at once)
  let known = deploy === "dev" ? new Map() : STAMPS.get(deploy);
  if (!known) { if (STAMPS.size > 4) STAMPS.clear(); known = new Map(); STAMPS.set(deploy, known); }
  await Promise.all(files.filter((f) => !known.has(f)).map(async (f) => {
    let v = "";
    try {
      const r = await env.ASSETS.fetch(new Request(new URL(f.startsWith("/") ? f : "/" + f, request.url), { method: "HEAD" }));
      v = String(r.headers.get("ETag") || "").replace(/^W\//, "").replace(/[^A-Za-z0-9]/g, "").slice(0, 16);
    } catch (e) { v = ""; }
    known.set(f, v || deploy.replace(/[^A-Za-z0-9]/g, "").slice(0, 16) || "dev");
  }));
  return html.replace(LOCAL_ASSET, (all, pre, q, f) => `${pre}${f}?v=${known.get(f)}${q}`);
}

/* ---------- trainee IDs (must match the portal's generateTraineeId) ---------- */
function slugPart(t) {
  return String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "");
}
/* A Batch ID is B + the date the batch started, as MMDDYY: B100926 for 9 October 2026. The same rule on every
   LSH platform (canonicalBatch in the CMS's functions/_utils.js). Whatever is typed — any capitals, spaces or
   dashes, the B left off, a four-digit year, or the older long forms B09102026 and B09102026-LSHTRAINEE-001 —
   reads as that one form, so B100926, "b 10-09-26" and B10092026 are the same batch. A Batch ID given out
   before as B + DDMMYY reads the same as before. "" when it isn't a real date. */
const batchRealDay = (mm, dd, yy) => { const d = new Date(Date.UTC(2000 + yy, mm - 1, dd)); return mm >= 1 && mm <= 12 && dd >= 1 && d.getUTCMonth() === mm - 1; };
function canonicalBatch(raw) {
  const v = String(raw || "").toUpperCase().replace(/[\s\-]/g, "");
  const m = /^B?(\d{2})(\d{2})(\d{4}|\d{2})(?:LSH[A-Z]*\d+)?$/.exec(v);
  if (!m) return "";
  const yy = m[3].slice(-2);
  if (!batchRealDay(+m[1], +m[2], +yy) && !batchRealDay(+m[2], +m[1], +yy)) return "";
  return `B${m[1]}${m[2]}${yy}`;
}
// The same Batch ID whatever its form. An older code that isn't a date (B1, a guest account's) compares as
// typed, so a trainee registered under one still matches their own records.
const batchKey = (s) => slugPart(canonicalBatch(s) || s);
// A trainee's record id. newId uses the Batch ID in its one form, so the same batch typed differently is the
// same record; rawId is the id a record made before this rule got from the batch exactly as it was typed, and
// legacyId the older name-only id. traineeSession tries all three, so nobody's records are left behind.
function candidateIds(name, batch) {
  let slug = slugPart(name).slice(0, 40);
  if (!slug) { let h = 0; for (const c of String(name || "")) h = (h * 31 + c.codePointAt(0)) >>> 0; slug = "trainee-" + h.toString(36); }
  const b = slugPart(canonicalBatch(batch) || batch).slice(0, 20), raw = slugPart(batch).slice(0, 20), alt = slugPart(otherBatchOrder(batch));
  return { newId: b ? `${slug}--${b}` : slug, rawId: raw ? `${slug}--${raw}` : slug, altId: alt ? `${slug}--${alt}` : (b ? `${slug}--${b}` : slug), legacyId: slugPart(name).slice(0, 40) || "trainee", slug };
}
// 🪪 The same day's Batch ID in its other order (altId above): B250926 (DDMMYY) and B092526 (MMDDYY) are both 25 September
// 2026, and batchShow (index.html) shows both as B092526. Only when the order can't be mistaken (one pair is over 12);
// B050626 stays as it is (5 June or 6 May are two batches). "" when there is no other order.
function otherBatchOrder(batch) {
  const c = canonicalBatch(batch);
  return !c || (+c.slice(1, 3) <= 12 && +c.slice(3, 5) <= 12) ? "" : "B" + c.slice(3, 5) + c.slice(1, 3) + c.slice(5);
}
// This trainee's own record under another batch: what a Batch ID corrected on the Portal looks like (/api/auth/portal).
// A name alone can't tell a correction from a namesake in another batch (two John Does are two trainees), so a record
// is theirs only when it carries the Portal's own id for them (portalUid, from the ticket's "u"), the same one this
// ticket carries. With no "u" in the ticket nothing is found, and the sign-in opens a new account as before (a trainer
// merges it: 👥 Duplicate accounts). Archived or rejected records don't count.
async function sameTraineeOtherBatch(kv, who, newId) {
  const { slug } = candidateIds(who.name, who.batch);
  if (!slug || !who.uid) return [];
  const keys = []; let cursor;
  do { const r = await kv.list({ prefix: `trainee:${slug}--`, cursor }); r.keys.forEach((k) => keys.push(k.name)); cursor = r.list_complete ? null : r.cursor; } while (cursor && keys.length < 200);
  const out = [];
  for (const k of keys) {
    const id = k.slice("trainee:".length);
    if (id === newId || id.slice(slug.length + 2).includes("--")) continue;   // another name that starts with this one
    let r = null; try { r = JSON.parse((await kv.get(k)) || "null"); } catch (e) { r = null; }
    if (!r || r.archived || r.rejected || r.portalUid !== who.uid) continue;
    if (batchKey(r.batch || "") === batchKey(who.batch)) continue;
    out.push({ id, rec: r });
  }
  return out;
}

/* ---------- what a trainee may touch ---------- */
// Daily Activities: activities:dayN and their attachments (actfile:*) are published by admins for everyone;
// settings:feedback-style is the facilitator voice the portal's AI feedback is written in;
// settings:opendays is which Case Flow days trainers have opened (Admin → 🔓 Open Lessons, js/cm-open-lessons.js).
// settings:openvideos is which days' narrated videos trainers have unlocked (Admin → 🔓 Open Lessons → 🎬 Unlock Videos, js/cm-day-video.js).
const PUBLIC_READ = [/^blueprint:meta$/, /^settings:(feedback|certificate|tools|feedback-style|opendays|openvideos)$/, /^activities:day\d+$/, /^actfile:[a-z0-9]{1,40}$/, /^surprise-task-day\d+$/, /^call-inject-day\d+$/, /^extralessons:day\d+$/, /^lessonx:day\d+$/, /^extraquiz:day\d+$/, /^handouts:links$/, /^task-inject-day\d+$/];
// case-alerts:resolved: the trainers' ✓ Resolved marks on the case-file alerts (js/cm-progress-log.js), {<traineeId>:
// {<alert key>: {at, by}}}. Admin-only on purpose, both ways: it is in neither OWN nor PUBLIC_READ, so a trainee can't
// read it, and traineeWrite refuses it, so a trainee can't mark their own alert resolved.
const OWN = (id) => [`trainee:${id}`, `progress:${id}`, `feedback:${id}`, `focus:${id}`, `actsub:${id}`];
const PROTECTED_TRAINEE_FIELDS = ["approved", "rejected", "archived", "labAttemptsResetAt", "certTrainer", "aiReview", "flaggedInvalidInput", "assignedRoleplay", "assignedCase", "registeredAt", "unlockedDays", "unlockedDaysAt", "unlockedCopies", "unlockedCopiesAt", "portalUid", "kcReset", "mergedAt", "name", "firstName", "lastName", "batch", "fullName", "unlockedVideos", "unlockedVideosAt", "aigReset"];
const IDENTITY_TRAINEE_FIELDS = ["name", "firstName", "lastName", "batch", "fullName"];
const ADMIN_OWNED_TRAINEE_FIELDS = PROTECTED_TRAINEE_FIELDS.concat(IDENTITY_TRAINEE_FIELDS);

// callsim:<id>: the trainee's graded calls from the Call Simulator (☎ LSH Ring Channel), kept by the Training Portal (its /api/call-results).
// labreview:<id>: the trainer's reviews of the trainee's Practice Lab (score, rating, comment per activity; js/cm-lab.js),
// written by admins only. simresults:<id>: the trainee's LSH Training Portal simulator results, written by the Portal
// ({traineeId, updatedAt, results, best:{<simulator>:{score, count, at}}}). The trainee reads all three, but never
// writes them (traineeWrite refuses keys it doesn't know).
function canRead(tok, key) {
  if (tok.role === "a") return true;
  // (rankshare:<id>: their own row of the trainer's Rankings & Progress Report, js/cm-rank-share.js; trainers write it, traineeWrite refuses it)
  return OWN(tok.id).includes(key) || key === `callsim:${tok.id}` || key === `labreview:${tok.id}` || key === `simresults:${tok.id}` || key === `rankshare:${tok.id}` || key.startsWith(`actup:${tok.id}:`) || PUBLIC_READ.some((re) => re.test(key));
}
// What a trainee reads of their own records leaves out what is for trainers only: the private trainer note on each day's
// feedback (the trainer's Feedback panel calls it "Private trainer note (not shown to trainee)").
function forTrainee(tok, key, raw) {
  if (tok.role === "a" || raw == null || !key.startsWith("feedback:")) return raw;
  try {
    const v = JSON.parse(raw);
    Object.values((v && v.days) || {}).forEach((d) => { if (d && typeof d === "object") delete d.trainerNote; });
    return JSON.stringify(v);
  } catch (e) { return raw; }
}
// ✍️ One attempt per Knowledge Check (js/cm-kc-once.js), held here too: on a trainee's own write to trainee:<id>, a day
// that already has an attempt on the stored record keeps it. Its first attempt (history[0]), and the score, done and
// date the record holds, stay as stored; the history stays as stored (never shorter, and a refused attempt isn't added).
// A trainer's write (an admin) isn't limited.
// 🔁 A trainer's "Reset Knowledge Check" (js/cm-kc-reset.js) is set here, by the Worker (kcResetApi, /api/kc-reset):
// kcReset[<dayId>] = {at, by, n, log: [{at, by, n}, …]} on the record (protected: a trainee can't write it). `at` is the
// Worker's clock, `by` the signed-in trainer, and `n` the number of attempts the day held when it was reset. Attempts
// are counted, never compared by date (a trainee's or a trainer's clock can be off): a reset is open while the day
// holds exactly `n` attempts, and it then allows exactly ONE new attempt (the trainee's write may add one history
// entry, which the Worker dates); the day keeps the best score (nothing recalculated) and is done if either passed.
// (A reset written before `n` was kept is judged by its date, as it was then.)
const kcAttempts = (p) => !p || typeof p !== "object" ? 0 : Array.isArray(p.history) && p.history.length ? p.history.length : typeof p.score === "number" ? 1 : 0;
// the stored history, or for a record from before history was kept, its one attempt as the first entry
const kcHistory = (p) => Array.isArray(p.history) && p.history.length ? p.history : typeof p.score === "number" ? [{ score: p.score, passed: !!p.done, date: p.date || null }] : [];
function kcResetOpen(rs, p) {
  if (!rs || typeof rs !== "object" || !kcAttempts(p)) return false;
  if (Number.isInteger(rs.n)) return kcAttempts(p) === rs.n;
  const rAt = Date.parse(rs.at); if (!Number.isFinite(rAt)) return false;
  const h = kcHistory(p), first = Date.parse((h[0] && h[0].date) || "");
  return !(Number.isFinite(first) && first >= rAt) && !h.some((x) => x && Date.parse(x.date) > rAt);
}
function kcRetake(p, prevH, n, rs, day, extras) {
  if (!kcResetOpen(rs, p)) return null;
  const seeded = kcHistory(p);   // (a legacy record's one attempt kept as history[0], so it is never lost)
  const h = Array.isArray(n.history) ? n.history : [];
  // exactly one new attempt: the stored ones and one more (a legacy record's page may send the new one alone)
  const legacyOne = !prevH.length && h.length === 1 && h[0] && h[0].date !== p.date;
  if (h.length !== seeded.length + 1 && !legacyOne) return null;
  // (scored by the Worker from its own picks, worker-identity.js scoredAttempt; dated by the Worker's clock, not the trainee's)
  const rAt = Date.parse(rs.at), add = scoredAttempt(day, h[h.length - 1], extras, new Date(Math.max(Date.now(), Number.isFinite(rAt) ? rAt + 1 : 0)).toISOString());
  if (!add) return null;
  const best = typeof p.score === "number" ? Math.max(p.score, add.score) : add.score;
  return { history: seeded.concat([add]), score: best, done: !!p.done || add.passed, date: add.date };
}
// who the signed-in trainer is: a trainer from the Portal by name (their token carries it), else the admin password
const trainerWho = (tok) => tok && /^admin:./.test(tok.id || "") ? String(tok.id).slice(6, 86) : tok && tok.id === "open-mode" ? "Trainer (open mode)" : "Trainer (admin password)";
// /api/kc-reset {traineeId, dayId}: a trainer's reset, set on the stored record here (read just before the write, and only
// kcReset changed), so a trainee's save meanwhile is not overwritten by a copy of the record the trainer's page held
async function kcResetApi(env, tok, b) {
  if (tok.role !== "a") return { status: 403, body: { error: "Only a trainer can reset a Knowledge Check." } };
  const id = typeof b.traineeId === "string" ? b.traineeId.slice(0, 120) : "", day = String(parseInt(b.dayId, 10));
  if (!id || day === "NaN") return { status: 400, body: { error: "traineeId and dayId are required." } };
  const kv = kvOf(env), key = `trainee:${id}`;
  let rec = null; try { rec = JSON.parse((await kv.get(key)) || "null"); } catch (e) { rec = null; }
  if (!rec || typeof rec !== "object") return { status: 404, body: { error: "No trainee with that id." } };
  const p = (rec.dayProgress || {})[day], n = kcAttempts(p);
  if (!n) return { status: 400, body: { error: "No Knowledge Check attempt on that day to reset." } };
  const cur = (rec.kcReset || {})[day];
  if (kcResetOpen(cur, p)) return { status: 409, body: { error: "Already reopened: waiting for the new attempt.", kcReset: cur } };
  const entry = { at: new Date().toISOString(), by: trainerWho(tok), n };
  const log = (cur && Array.isArray(cur.log) ? cur.log : cur ? [{ at: cur.at, by: cur.by }] : []).concat([entry]).slice(-50);
  rec.kcReset = Object.assign({}, rec.kcReset || {}, { [day]: Object.assign({}, entry, { log }) });
  await ownerPut(kv, key, JSON.stringify(rec));
  return { status: 200, body: { ok: true, kcReset: rec.kcReset[day], open: kcResetOpen(rec.kcReset[day], p) } };
}
// a trainer's write of a whole trainee record (approving, unlocking …) from a copy loaded earlier keeps the resets the
// Worker set since: a day's reset log is never shortened by it
async function keepKcResets(kv, key, value) {
  let inc, ex; try { inc = JSON.parse(value); ex = JSON.parse((await kv.get(key)) || "null"); } catch (e) { return value; }
  if (!inc || typeof inc !== "object" || !ex || !ex.kcReset || typeof ex.kcReset !== "object") return value;
  const len = (r) => r && Array.isArray(r.log) ? r.log.length : r ? 1 : 0;
  let changed = false; const out = Object.assign({}, inc.kcReset || {});
  // (a copy read before a 👥 merge, which sets kcReset[d].n again from the merged day: the stored reset stands)
  const preMerge = !!ex.mergedAt && !(inc.mergedAt && String(inc.mergedAt) >= String(ex.mergedAt));
  Object.entries(ex.kcReset).forEach(([d, r]) => { if (len(r) > len(out[d]) || (preMerge && len(r) === len(out[d]) && JSON.stringify(r) !== JSON.stringify(out[d]))) { out[d] = r; changed = true; } });
  if (!changed) return value;
  inc.kcReset = out; return JSON.stringify(inc);
}
function keepKcAttempts(existing, merged, extras) {
  const was = existing && existing.dayProgress;
  if (!was || typeof was !== "object") return;
  const now = merged.dayProgress && typeof merged.dayProgress === "object" ? Object.assign({}, merged.dayProgress) : {};
  for (const [d, p] of Object.entries(was)) {
    if (!p || typeof p !== "object") continue;
    const prevH = Array.isArray(p.history) ? p.history : [];
    if (!prevH.length && typeof p.score !== "number") continue;   // no attempt yet: the trainee's write stands
    const n = now[d] && typeof now[d] === "object" ? Object.assign({}, now[d]) : {};
    const retake = kcRetake(p, prevH, n, existing.kcReset && existing.kcReset[d], d, extras);
    if (p.kcUnverified) n.kcUnverified = true; else delete n.kcUnverified;   // (🛠 a score a trainer restored from the device: the label stays the Worker's)
    if (retake) { now[d] = Object.assign(n, retake); continue; }
    let h = Array.isArray(n.history) ? n.history.slice() : [];
    if (h.length < prevH.length) h = prevH.slice();
    // (the first attempt's own picks, for its Answer Review, may be added once: they change no score)
    const ans = h[0] && Array.isArray(h[0].answers) && h[0].answers.length <= 200 && h[0].answers.every((x) => x === null || Number.isInteger(x)) ? h[0].answers : null;
    if (prevH.length) h[0] = prevH[0] && typeof prevH[0] === "object" && !prevH[0].answers && ans ? Object.assign({}, prevH[0], { answers: ans }) : prevH[0];
    // (a refused attempt is not added: the history stays as stored, a reset's one retake comes through kcRetake)
    n.history = prevH.length ? [h[0]].concat(prevH.slice(1)) : h;
    ["score", "done", "date"].forEach((f) => { if (f in p) n[f] = p[f]; else delete n[f]; });
    now[d] = n;
  }
  merged.dayProgress = now;
}
// 🪪 worker-identity.js: resolveTrainee, mergedInto, the uid index, and keepKcStored / keepProgressAttempts
const { mergedInto, indexUid, uidOf, resolveTrainee, mergedAway, keepKcStored, keepProgressAttempts, dateFirstAttempts, officialCaseFlow } = identity({ kcHistory, kcAttempts, candidateIds, batchKey });
// 👥 what worker-account-repair.js uses of the Worker (/api/account-merge)
const accountMergeDeps = () => ({ kvOf, ownerPut, ownedType, ownerKey, candidateIds, canonicalBatch, resolveTrainee, mergedInto, uidKey, kcHistory, kcResetOpen, trainerWho, isTrainerReview, keepKcStored, keepProgressAttempts, aliasKey, aliasPlan, aliasApply });
// 🏅 A trainer's save of feedback:<id> is stamped (caseFlowAt) and never written back into trainee:<id>: every read of the
// record lays it over the Case Flow modules (layTrainerScores), and the trainee's next save records it. A trainer's own
// write of trainee:<id> names the save its t and c were read with (caseFlow.tFrom), so what the trainer wrote stands.
function stampTrainerScores(value, at) {
  let rec; try { rec = JSON.parse(value); } catch (e) { return value; }
  if (!rec || typeof rec !== "object" || !rec.caseFlow || typeof rec.caseFlow !== "object") return value;
  return JSON.stringify(Object.assign(rec, at ? { caseFlowAt: at } : {}));
}
async function trainerWroteCaseFlow(kv, id, value) {
  let rec; try { rec = JSON.parse(value); } catch (e) { return value; }
  if (!rec || typeof rec !== "object" || !rec.caseFlow || typeof rec.caseFlow !== "object") return value;
  const own = await kv.get(`feedback-admin:${id}`);
  let at = ""; try { const o = JSON.parse(own || "null"); at = o && typeof o.caseFlowAt === "string" ? o.caseFlowAt : ""; } catch (e) { /* none */ }
  rec.caseFlow = Object.assign({}, rec.caseFlow, { tFrom: at });
  return JSON.stringify(rec);
}
async function traineeWrite(env, tok, key, value) {
  const kv = kvOf(env);
  const id = tok.id;
  // 🧳 orphan:<own id>:<ms>: a device's backup of work its last save never got to the server (js/cm-safe-logout.js), for a trainer to fold back; written once, never overwritten, from a merged-away account too (orphanWrite)
  if (key.startsWith("orphan:")) return orphanWrite(kv, id, key, value);
  // (a page still open on an account a trainer merged into another can't bring it back by saving: it is signed in again)
  if (await mergedAway(kv, id)) return "This account was merged into your current one. Open the program again from the LSH Training Portal.";
  let incoming; try { incoming = JSON.parse(value); } catch (e) { return "Invalid JSON"; }
  const existingRaw = await kv.get(key);
  let existing = null; try { existing = existingRaw ? JSON.parse(existingRaw) : null; } catch (e) { /* a damaged record is replaced */ }
  if (key === `trainee:${id}`) {
    // Trainees keep their own record current, but can never change approval, attempts resets, etc.
    const merged = Object.assign({}, incoming);
    // (a brand-new record's first write still sets its own name and batch: IDENTITY_TRAINEE_FIELDS, kept from then on)
    PROTECTED_TRAINEE_FIELDS.forEach((f) => { if (existing && f in existing) merged[f] = existing[f]; else if (existing || !IDENTITY_TRAINEE_FIELDS.includes(f)) delete merged[f]; });
    // Who the trainee is (their name and batch) is set once, at registration or by the Portal's sign-in; after that
    // only an admin changes it. A Training Tools ticket is signed from these fields, so a trainee who renamed
    // themselves could otherwise sign in elsewhere as someone else.
    if (existing) IDENTITY_TRAINEE_FIELDS.forEach((f) => { if (f in existing) merged[f] = existing[f]; else delete merged[f]; });
    if (!existing) { merged.approved = false; merged.registeredAt = new Date().toISOString(); }
    // ✍️ a Knowledge Check attempt is scored here, from its own picks (worker-kc-key.js; a trainer's published extra questions)
    const extras = await kcExtras(kv, [existing && existing.dayProgress, merged.dayProgress]);
    // 🧑‍💼 staff may take a Knowledge Check again: every day reads as reopened by a trainer, so the best score stands
    const kcOpen = env.LSH_STAFF && existing ? Object.assign({}, existing, { kcReset: Object.fromEntries(Object.entries(existing.dayProgress || {}).map(([d, p]) => [d, { n: kcAttempts(p) }])) }) : existing;
    if (existing) keepKcAttempts(kcOpen, merged, extras);
    const kcRejected = dateFirstAttempts(existing, merged, new Date(), extras);   // (a day's first attempt: dated and scored by the Worker; [days] it couldn't score)
    const fold = await afterMerge(kv, id, existing, merged, incoming);   // 👥 a device that hasn't restored a merge yet can't drop what it folded in
    // 🏅 caseFlow.days[n].kc / passed from the record's own dayProgress, never the device's; each module's {a, t, c} worked
    // out here, its trainer's 40% (t) from feedback:<id> only
    const tr = merged.caseFlow ? await trainerScoresAt(kv, id) : { scores: {}, at: "" };
    officialCaseFlow(existing, merged, tr.scores, extras, tr.at);
    merged.id = id;
    await kv.put(key, JSON.stringify(merged));
    const rej = kcRejected && kcRejected.length ? { kcRejected } : null;   // (js/cm-kc-rejected.js reopens those days' Knowledge Checks)
    return fold || rej ? Object.assign({ ok: true }, fold ? { mergePending: fold } : {}, rej || {}) : null;
  }
  if (key === `progress:${id}`) {
    if (String(value).length > 2000000) return "Too large";
    const fold = incoming && typeof incoming === "object" && !Array.isArray(incoming) ? await afterMergeProgress(kv, id, existing, incoming) : { value: incoming, pending: "" };
    const kept = incoming && typeof incoming === "object" && !Array.isArray(incoming) ? keepNewerDriveGrades(existing, keepProgressAttempts(existing, fold.value)) : incoming;
    await kv.put(key, kept && typeof kept === "object" && !Array.isArray(kept) ? JSON.stringify(Object.assign({}, kept, { serverAt: new Date().toISOString() })) : value); return fold.pending ? { ok: true, mergePending: fold.pending } : fold.skipped ? { ok: true, mergeFoldSkipped: fold.skipped } : null;
  }
  if (key === `feedback:${id}`) {
    // Trainees (auto-review) may add days and mark reviews read — never rewrite a trainer's review.
    const out = existing && existing.days ? JSON.parse(JSON.stringify(existing)) : { days: {} };
    const inDays = (incoming && incoming.days) || {};
    for (const [d, v] of Object.entries(inDays)) {
      const cur = out.days[d];
      const trainerOwned = cur && (cur.editedByTrainer || (cur.status === "sent" && !cur.auto));
      if (trainerOwned) { if (v && v.readAt && !cur.readAt) cur.readAt = v.readAt; continue; }
      if (v && typeof v === "object") {
        delete v.editedByTrainer;
        delete v.rubric;   // a 📐 rubric score is the trainer's (js/cm-rubric.js): a trainee's own review never carries one
        v.auto = true;   // what a trainee writes is the auto-review, so it can never pass for a trainer's sent review
        if (cur && cur.trainerNote) v.trainerNote = cur.trainerNote;   // the trainee never sees it (forTrainee), so never drops or rewrites it
        out.days[d] = v;
      }
    }
    await kv.put(key, JSON.stringify(out)); return null;
  }
  if (key === `focus:${id}`) {
    // Trainees may only mark trainer focus items as seen/done.
    const out = existing && Array.isArray(existing.items) ? existing : { items: [] };
    const byId = Object.fromEntries((Array.isArray(incoming && incoming.items) ? incoming.items : []).filter((x) => x && typeof x === "object").map((x) => [x.id, x]));
    out.items.forEach((x) => { const u = byId[x.id]; if (u) { x.seenAt = u.seenAt || x.seenAt || null; x.doneAt = u.doneAt || null; } });
    await kv.put(key, JSON.stringify(out)); return null;
  }
  if (key === `actsub:${id}`) {
    // Daily Activities submissions: a trainee writes their own answers and marks feedback read;
    // the trainer's feedback is never theirs to change. A new submission retires the old feedback.
    const out = existing && existing.items ? existing : { items: {} };
    for (const [aid, v] of Object.entries((incoming && incoming.items) || {})) {
      if (!/^[a-z0-9]{1,40}$/.test(aid) || !v || typeof v !== "object") continue;
      const cur = out.items[aid] || {};
      const next = Object.assign({}, cur);
      if (typeof v.answer === "string") next.answer = v.answer.slice(0, 20000);
      if ("file" in v) next.file = v.file && typeof v.file === "object" ? { name: String(v.file.name || "").slice(0, 200), type: String(v.file.type || "").slice(0, 100), size: Number(v.file.size) || 0 } : null;
      if (v.submittedAt && v.submittedAt !== cur.submittedAt) {
        next.submittedAt = String(v.submittedAt).slice(0, 40);
        next.attempts = (cur.attempts || 0) + 1;
        if (cur.feedback && cur.feedback.status === "sent") next.prevFeedback = cur.feedback;
        delete next.feedback; delete next.readAt;
      }
      if (v.readAt && cur.feedback && cur.feedback.status === "sent" && !cur.readAt) next.readAt = String(v.readAt).slice(0, 40);
      out.items[aid] = next;
    }
    const outStr = JSON.stringify(out);
    if (outStr.length > 1000000) return "Too large";
    await kv.put(key, outStr); return null;
  }
  if (key.startsWith(`actup:${id}:`) && /^actup:.+:[a-z0-9]{1,40}$/.test(key)) {
    // A file a trainee attached to an activity answer (a data URL, about 4 MB at most).
    if (String(value).length > 6000000) return "File too large";
    await kv.put(key, value); return null;
  }
  if (/^tfeedback:[a-z0-9]{6,40}$/.test(key)) {
    // A trainee's feedback on the program, read by trainers (Admin → Trainee Feedback). It is rebuilt here from what a
    // trainee may say, never stored as sent: who sent it comes from their own record (or "Anonymous"), the time is
    // the server's, ratings are 1 to 5 in the known areas, and it always starts "new" (only a trainer moves it on).
    if (existing) return "Already submitted";
    if (String(value).length > 20000) return "Too large";
    if (!incoming || typeof incoming !== "object") return "Invalid feedback";
    let me = null; try { me = JSON.parse((await kv.get(`trainee:${id}`)) || "null"); } catch (e) { /* no record */ }
    const anon = incoming.anonymous === true;
    const ratings = {};
    ["platform", "lessons", "facilitator", "practice", "assessment"].forEach((a) => {
      const v = Math.round(Number(incoming.ratings && incoming.ratings[a]));
      if (v >= 1 && v <= 5) ratings[a] = v;
    });
    const text = (v) => String(typeof v === "string" ? v : "").slice(0, 1500);
    const day = parseInt(incoming.dayId, 10);
    const rec = {
      id: key.slice("tfeedback:".length), at: new Date().toISOString(), dayId: day >= 1 && day <= 99 ? day : null, ratings,
      good: text(incoming.good), improve: text(incoming.improve), facilitator: text(incoming.facilitator), anonymous: anon,
      traineeId: anon ? null : id, name: anon ? "Anonymous" : String((me && me.name) || "Trainee").slice(0, 80),
      batch: anon ? "" : String((me && me.batch) || "").slice(0, 24), status: "new"
    };
    await kv.put(key, JSON.stringify(rec)); return null;
  }
  if (/^cert:LSH-CM-\d{4}-[A-Z0-9]{6}$/.test(key)) {
    // A trainee records their own certificate once, and only as an approved trainee: the name, batch and issuer
    // come from the server's own record, never from the request, and an issued certificate is never rewritten.
    if ((incoming && incoming.traineeId) !== id || existing) return "Not allowed";
    let who = null; try { who = JSON.parse((await kv.get(`trainee:${id}`)) || "null"); } catch (e) { /* no record */ }
    if (!who || who.approved !== true || who.archived) return "Not allowed";
    // (🎓 in the name the certificate shows, as a trainer's issue is: worker-cert-name.js)
    let cs = null; try { cs = JSON.parse((await kv.get("settings:certificate")) || "null"); } catch (e) { /* the default order */ }
    const rec = Object.assign({}, incoming, { traineeId: id, name: certNameOf(who, cs) || who.name || "", batch: who.batch || "", issuedBy: "self", issuedAt: new Date().toISOString() });
    await kv.put(key, JSON.stringify(rec)); return null;
  }
  return "Not allowed";
}

/* ---------- Google Gemini (free tier) ----------
   Gemini is the only reviewer. The portal sends a simple
   {messages, system, max_tokens} request; this translates it to Gemini's
   generateContent and the reply back. Model: GEMINI_MODEL (default gemini-3.8-flash),
   falling back to gemini-3.5-flash-lite / gemini-3.5-flash if busy or unavailable. */
/* Gemini refuses some regions ("User location is not supported for the API use"). The Worker is placed in
   the US (wrangler.json), but placement is best-effort: a request can still run near the trainee. A refused
   call is sent again from GeminiRelay, a Durable Object pinned to western North America, and that Worker
   instance keeps using the relay from then on. */
let geminiViaRelay = false;
async function geminiFetch(env, url, init) {
  const viaRelay = () => {
    const ns = env.GEMINI_RELAY, id = ns.idFromName("gemini-relay-" + Math.floor(Math.random() * 4));
    return ns.get(id, { locationHint: "wnam" }).fetch("https://relay/", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url, headers: init.headers, body: init.body })
    });
  };
  if (geminiViaRelay && env.GEMINI_RELAY) return viaRelay();
  const r = await fetch(url, init);
  if (r.status !== 400 || !env.GEMINI_RELAY) return r;
  const text = await r.text();
  if (!/location is not supported/i.test(text)) return new Response(text, { status: r.status, headers: { "Content-Type": "application/json" } });
  geminiViaRelay = true;
  return viaRelay();
}
export class GeminiRelay {
  constructor(state, env) {}
  async fetch(request) {
    const { url, headers, body } = await request.json();
    if (!/^https:\/\/generativelanguage\.googleapis\.com\//.test(String(url))) return new Response("Not allowed", { status: 403 });
    const r = await fetch(url, { method: "POST", headers, body });
    return new Response(await r.text(), { status: r.status, headers: { "Content-Type": "application/json" } });
  }
}

// The shared AI gateway (the Main Portal's /api/ai-gateway): when AI_GATEWAY_SECRET is set on this Worker, every AI call goes there
// and draws from the Portal's one master key pool and one shared budget (module "cms") with the other programs, the CMS and the
// Portal's simulators. Without the secret this Worker still uses its own GEMINI_API_KEY pool, as before.
const gatewayOn = (env) => !!String((env && env.AI_GATEWAY_SECRET) || "").trim();
// The gateway refuses a request of more than 40,000 characters (system and messages together: 413). An AI Grader submission
// carries everything the platform holds for the activity, so a long one is cut in the middle of its longest part (the head,
// what is being graded and how, and the tail, the rubric and the answer's shape, are kept) and graded instead of refused.
const GATEWAY_MAX_CHARS = 39000;
function fitGateway(system, messages) {
  const total = system.length + messages.reduce((a, m) => a + m.text.length, 0), over = total - GATEWAY_MAX_CHARS;
  if (over <= 0 || !messages.length) return messages;
  const out = messages.map((m) => Object.assign({}, m)), big = out.reduce((b, m, i) => (m.text.length > out[b].text.length ? i : b), 0), t = out[big].text;
  const cut = Math.min(t.length, over + 160), head = Math.floor((t.length - cut) * 0.55);
  out[big].text = t.slice(0, head) + `\n\n[… ${cut.toLocaleString("en-US")} characters left out here, so this fits the AI gateway's limit …]\n\n` + t.slice(head + cut);
  return out;
}
async function viaGateway(env, req, user) {
  const toText = (c) => typeof c === "string" ? c : (Array.isArray(c) ? c.map((p) => p && p.text ? p.text : "").join("\n") : "");
  const system = toText(req.system);
  const messages = fitGateway(system, (req.messages || []).filter((m) => m && typeof m === "object").map((m) => ({ role: m.role === "assistant" ? "model" : "user", text: toText(m.content) })));
  // a grading or a trainer tool's review (the page's callAIJson: feature "grading" or "trainer") goes as the gateway's JSON
  // request, as the Portal's own reviews do: its grading model, the day's review reserve, never held back by this flow's
  // share of the day (which live calls use up), and 45 s to answer instead of a chat line's 20
  const review = /^(grading|trainer)$/i.test(String(req.feature || ""));
  let r, data = null;
  try {
    r = await fetch(String(env.PORTAL_URL || "https://cm-training-activity.pages.dev").replace(/\/+$/, "") + "/api/ai-gateway", {
      method: "POST", headers: { "Content-Type": "application/json", "X-Gateway-Key": String(env.AI_GATEWAY_SECRET).trim() },
      body: JSON.stringify({ module: "cms", fast: isChat(req), json: review, user: String(user || "worker").slice(0, 80), system, messages, maxTokens: Math.min(Math.max(Number(req.max_tokens) || 1024, 128), 4096) })
    });
    data = await r.json().catch(() => null);
  } catch (e) { return json({ error: { message: "The shared AI gateway is unreachable: " + (e && e.message || e) } }, 502); }
  if (data && data.success) return json({ content: [{ type: "text", text: data.text }], model: data.model, stop_reason: "end_turn", provider: "gemini-gateway" });
  // 🔑 a refused key: this Worker's own Gemini keys, if it has any, carry the grading (callGemini); the AI check still says so
  if ((r.status === 401 || r.status === 403 || r.status === 501) && (gatewayRefused(r.status), geminiKeyNames(env).length)) return null;
  const status = r.status === 429 ? 429 : (r.status === 401 || r.status === 403 || r.status === 501) ? 502 : (r.status || 502);
  // a refused key says whose it is (the Portal counts nothing it refuses, so its 📊 AI usage shows no CMS calls at all)
  const hint = r.status === 401 ? " The Portal refused this site's key: AI_GATEWAY_SECRET must be the same on this Worker and on the Portal."
    : r.status === 501 ? " The Portal has no AI_GATEWAY_SECRET set yet." : "";
  return json({ error: { message: (status === 429 ? "rate limit (shared AI budget): " : "Portal AI gateway: ") + ((data && data.error) || "AI gateway error " + r.status) + hint } }, status);   // named, so the page can say where the keys live
}

/* The key pool: every GEMINI_API_KEY secret on this Worker is used, GEMINI_API_KEY and any numbered one (GEMINI_API_KEY1 …
   GEMINI_API_KEY14, GEMINI_API_KEY15, GEMINI_API_KEY16 …). They take turns: each request starts on the next key. A key that hits its
   limit rests (a minute for a per-minute limit, an hour for a daily one or when it is out of credits or has billing off, 10 minutes
   if Google rejects it) and the request moves on to the next key. Same rules as the CMS (functions/_ai.js) and the Training Portal's
   AI gateway (functions/_ai-gateway.js). The rests live in this Worker instance's memory. */
const geminiKeyNames = (env) => Object.keys(env || {}).filter((n) => /^GEMINI_API_KEY\d*$/.test(n) && String(env[n] || "").trim())
  .sort((a, b) => (Number(a.slice(14)) || 0) - (Number(b.slice(14)) || 0));
const geminiRest = new Map();   // key name -> resting until (ms)
let geminiTurn = 0;
function geminiKeyOrder(env) {
  const names = geminiKeyNames(env); if (!names.length) return [];
  const start = geminiTurn++ % names.length, now = Date.now();
  const turn = names.slice(start).concat(names.slice(0, start));
  const awake = turn.filter((n) => !(geminiRest.get(n) > now));
  return awake.length ? awake : turn;   // all resting: try them anyway, the soonest may be back
}
function restGeminiKey(name, status, msg) {
  const m = String(msg || "");
  let ms = 0;
  if (status === 429) ms = /per.?day|daily|PerDay/i.test(m) ? 3600e3 : 60e3;
  if (/credit|billing|quota exceeded for quota metric.*day|prepay/i.test(m)) ms = 3600e3;
  if ((status === 400 || status === 403) && /API key|permission|denied/i.test(m)) ms = 600e3;
  if (status === 401) ms = 600e3;   // Google refused the key itself (UNAUTHENTICATED: revoked, wrong kind of key): rest it, the next key takes over
  if (ms) geminiRest.set(name, Date.now() + ms);
  return !!ms;
}

// A live call's next line ("chat"): the quick model first, with as little thinking as the model allows and a short answer,
// so the caller answers in about a second instead of several. Reviews, grading and the rest keep the fuller settings.
const noThinking = new Set();   // models that refused a thinking setting: not sent to them again (no second request every turn)
const isChat = (req) => /^(chat|call)$/i.test(String((req && req.feature) || ""));
async function callGemini(env, rawBody, user) {
  let req; try { req = JSON.parse(rawBody); } catch (e) { return json({ error: "Invalid request" }, 400); }
  if (!req || typeof req !== "object" || (req.messages !== undefined && !Array.isArray(req.messages))) return json({ error: "Invalid request" }, 400);
  { const c = await viaClaude(env, req, user, !gatewayOn(env) && !geminiKeyNames(env).length); if (c) return c; }   // 🤖 Claude first (worker-claude.js); null: the gateway, then the Gemini keys
  if (gatewayOn(env)) { const g = await viaGateway(env, req, user); if (g) return g; }
  const toText = (c) => typeof c === "string" ? c : (Array.isArray(c) ? c.map((p) => p && p.text ? p.text : "").join("\n") : "");
  const contents = (req.messages || []).filter((m) => m && typeof m === "object").map((m) => ({ role: m.role === "assistant" ? "model" : "user", parts: [{ text: toText(m.content) }] }));
  const payload = {
    contents,
    // extra headroom: newer Gemini models may spend part of the budget "thinking" before answering
    generationConfig: { maxOutputTokens: isChat(req) ? 1024 : Math.min(Math.max((Number(req.max_tokens) || 1024) * 2, 2048), 16384), temperature: 0.7 }
  };
  if (req.system) payload.systemInstruction = { parts: [{ text: toText(req.system) }] };
  // Google limits the 2.5 models to accounts that already used them; new projects use 3.8 Flash / 3.5 Flash-Lite.
  const models = (isChat(req) ? ["gemini-3.5-flash-lite", env.GEMINI_MODEL || "gemini-3.8-flash", "gemini-3.5-flash"]
    : [env.GEMINI_MODEL || "gemini-3.8-flash", "gemini-3.5-flash-lite", "gemini-3.5-flash"]).filter((v, i, a) => a.indexOf(v) === i);
  const keys = geminiKeyOrder(env);
  if (!keys.length) return json({ error: "No AI key is configured on this Worker. Add GEMINI_API_KEY (or GEMINI_API_KEY1, GEMINI_API_KEY2, …) as a Secret in Cloudflare." }, 500);
  let last = null;
  for (const keyName of keys) {
  let nextKey = false;
  for (const model of models) {
    const p = JSON.parse(JSON.stringify(payload));
    if (noThinking.has(model)) delete p.generationConfig.thinkingConfig;
    else if (/2\.5-flash/.test(model)) p.generationConfig.thinkingConfig = { thinkingBudget: 0 };   // 2.5: thinking off
    else p.generationConfig.thinkingConfig = { thinkingLevel: isChat(req) ? "minimal" : "low" };   // 3.x: think briefly → much faster replies (a call's line: barely)
    const send = (body) => geminiFetch(env, `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": String(env[keyName]).trim() },
      body: JSON.stringify(body)
    });
    let r = await send(p);
    let data = await r.json().catch(() => ({}));
    if (r.status === 400 && /thinking/i.test((data.error && data.error.message) || "")) {   // model doesn't accept that setting → send without it
      noThinking.add(model); delete p.generationConfig.thinkingConfig; r = await send(p); data = await r.json().catch(() => ({}));
    }
    if (r.ok) {
      const cand = (data.candidates || [])[0] || {};
      const text = ((cand.content && cand.content.parts) || []).filter((x) => !x.thought).map((x) => x.text || "").join("");
      if (!text) { last = { status: 502, msg: `Gemini returned no text (${cand.finishReason || "blocked"})` }; continue; }
      return json({ content: [{ type: "text", text }], model, stop_reason: cand.finishReason === "MAX_TOKENS" ? "max_tokens" : "end_turn", provider: "gemini" });
    }
    const msg = (data.error && data.error.message) || `Gemini error ${r.status}`;
    last = { status: r.status, msg };
    if (restGeminiKey(keyName, r.status, msg)) { nextKey = true; break; }   // limit, credits or a rejected key: the next key takes over
    if (r.status === 400 && /API key/i.test(msg)) { nextKey = true; break; }
    if (![404, 429, 500, 503].includes(r.status)) break;
  }
  if (!nextKey) break;   // not a key problem: another key would get the same answer
  }
  // 502, never 401 or 403: Google refusing an AI key is not the trainee's sign-in. A 401 from this Worker always means
  // "Sign-in required" (readToken), so the page only ever tells someone their session ran out when it really did.
  const keyProblem = last.status === 401 || last.status === 403 || (last.status === 400 && /API key/i.test(last.msg));
  const status = keyProblem ? 502 : last.status;
  return json({ error: { message: (keyProblem ? "the AI key was refused (Gemini): " : status === 429 ? "rate limit (Gemini free tier): " : "") + last.msg } }, status);
}

async function listAll(env, prefix) {
  const kv = kvOf(env);
  const keys = []; let cursor;
  do { const r = await kv.list({ prefix, cursor }); r.keys.forEach((k) => keys.push(k.name)); cursor = r.list_complete ? null : r.cursor; } while (cursor);
  return withoutBlocked(env, keys);
}

/* ---------- 🚫 trainees whose access the LSH Training Portal closed ----------
   access:blocked = {ids: {"<trainee id>": {why: "offboarded", name, batch, at, by: "portal", reason, portalUser}}}, written by the
   Portal (its functions/_ft-block.js programBlock / programUnblock): a trainer revokes or suspends this program for a trainee on the
   Portal's Program Access, and it is taken off again when the access is granted or restored. The same list Standard Foundational
   Training keeps. A trainee on it leaves every list here: listAll drops every key of theirs, so every roster, Batch Sheet, ranking,
   Trainee Audit and scorecard leaves them out; a Portal ticket doesn't sign them in; and a session they already hold reads only their
   own record, shown not approved (rejected), so the page closes. The list is read at most once a minute per Worker instance.
   The same code is in every LSH course, and every new course keeps it: the contract is COURSE-PROGRAMS.md in the Training-Portal repo. */
const BLOCK_KEY = "access:blocked";
const BLOCK_MSG = "Your access to this program has been revoked. Contact your trainer if you believe this is a mistake.";
const BLOCKED_IN = { course: { at: 0, ids: {} }, staff: { at: 0, ids: {} } };
async function blockedIds(env, fresh) {
  const kv = kvOf(env), of = env.LSH_STAFF ? "staff" : "course";
  if (!kv) return {};
  if (fresh || Date.now() - BLOCKED_IN[of].at > 60000) {
    let v = null; try { v = JSON.parse((await kv.get(BLOCK_KEY)) || "null"); } catch (e) { v = null; }
    BLOCKED_IN[of] = { at: Date.now(), ids: (v && v.ids && typeof v.ids === "object") ? v.ids : {} };
  }
  return BLOCKED_IN[of].ids;
}
// the trainee id a key belongs to (trainee:<id>, progress:<id>, checkin:<day>:<id>…): its last part; but where more follows
// the id (actup:<id>:<file>, an activity upload; orphan:<id>:<ms>, a device's unsaved work; backup:<id>:<ts>[:redirects|:fresh],
// Account Repair's copies), its second part: those are the blocked trainee's too
const ID_SECOND = /^(actup|orphan|backup):([^:]+):/;
const keyTrainee = (k) => { const m = ID_SECOND.exec(String(k)); return m ? m[2] : String(k).slice(String(k).lastIndexOf(":") + 1); };
// (listAll's keys, without any of a blocked trainee's)
async function withoutBlocked(env, keys) {
  const b = await blockedIds(env);
  return Object.keys(b).length ? keys.filter((k) => k === BLOCK_KEY || !b[keyTrainee(k)]) : keys;
}

/* ============================================================
   📂 The trainee's Backup Drive (js/cm-drive.js, /api/drive)

   A firm keeps a backup drive of every case document, in one folder structure everybody knows by heart: a
   Case Manager covering someone else's file still finds the executed retainer, the demand package and the
   lien correspondence where they always are. A trainee practices that here on their own Google Drive:
   they link a folder of it once, lay the firm's structure out on Day 1 — graded, folder by folder — and every
   document they file in the CMS is kept in its folder on the drive as well.

   THE STRUCTURE IS THE CASE FILE THIS COURSE ALREADY TEACHES. `CM_CF_DOC_FOLDERS` in
   js/cm-case-flow-docs.js is the file the course works from, intake through litigation; FOLDER_STANDARD
   below is that same file as folders, numbered in the order the case runs, because on a backup drive the
   numbering is what teaches the lifecycle. DRIVE_HOMES maps each of those folder ids to its folder on the
   drive, so a document the course already knows the folder of needs no second decision: file it in the
   CMS and the copy lands in the right place.

   The standard lives here and nowhere else: the page draws from it, the Day 1 setup is graded against it,
   and the folder check reads from it. Paths are "/"-separated and in order; a trainee's layout is right
   when it is the same list, in the same order, spelled the same way.

   Google, the way the Foundations training does it (its worker.js, GDRIVE_SA_*): through the program's service
   account, with no Google sign-in for the trainee. The trainee makes one folder in their own Google Drive
   (LSH Case Backups), shares it with the platform's address as Editor and pastes its link ("link"); from then
   on the Worker works in that folder and nothing else in their Drive. Needs GDRIVE_SA_EMAIL (a plain variable)
   and GDRIVE_SA_KEY (a secret: the service account's JSON key, or its private_key) on this Worker, with the
   Google Drive API turned on in the service account's Google Cloud project. A service account has no storage
   of its own, so a copy written into a personal My Drive also needs GDRIVE_SA_SUBJECT: a Workspace user the
   account acts as by domain-wide delegation (the platform adds that user to the trainee's folder itself). The
   folders are made either way. Until the first two are set, /api/drive says so and the page says the Backup
   Drive isn't switched on yet. Nothing else is blocked either way. The link is kept in cm:drive:<trainee id>.
   ============================================================ */
const DRIVE_ROOT = "LSH Case Backups";
const FOLDER_MIME = "application/vnd.google-apps.folder";
const DRIVE_API = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD = "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name,webViewLink";
const DRIVE_MAX_BYTES = 4 * 1024 * 1024;

/* The firm's structure, in the order it is read. The client folder is the case this course runs (John
   Doe), named last name first so a drive of clients sorts by surname. */
const CLIENT_FOLDER = "01 Clients/Doe-John";
const FOLDER_STANDARD = [
  "01 Clients",
  CLIENT_FOLDER,
  `${CLIENT_FOLDER}/01 Intake & Retainer`,
  `${CLIENT_FOLDER}/02 Police, Witness & Video`,
  `${CLIENT_FOLDER}/03 Medical Records`,
  `${CLIENT_FOLDER}/04 Bills & Invoices`,
  `${CLIENT_FOLDER}/05 Insurance, Demands & Negotiation`,
  `${CLIENT_FOLDER}/06 Liens & Reimbursement`,
  `${CLIENT_FOLDER}/07 Wages & Costs`,
  `${CLIENT_FOLDER}/08 Property Damage`,
  `${CLIENT_FOLDER}/09 Litigation & ADR`,
  "02 Firm Administration",
  "02 Firm Administration/01 Policies & SOPs",
  "02 Firm Administration/02 Compliance & CLE",
  "03 Templates",
  "04 Closed Files",
];
/* Why each folder is there, so a setup that misses one is told the rule and not just the answer. */
const FOLDER_WHY = {
  "01 Clients": "Client work comes first and is numbered first: a drive is read top to bottom under pressure.",
  [CLIENT_FOLDER]: "A client folder is named last name first, so the clients sort by surname.",
  [`${CLIENT_FOLDER}/01 Intake & Retainer`]: "The intake sheet, the signed retainer and the authorizations — what proves the firm represents him.",
  [`${CLIENT_FOLDER}/02 Police, Witness & Video`]: "The crash itself: the report, the witnesses and anything recorded.",
  [`${CLIENT_FOLDER}/03 Medical Records`]: "The records, kept apart from the bills, because liability reads the records and damages read the bills.",
  [`${CLIENT_FOLDER}/04 Bills & Invoices`]: "The billed amounts, which the demand adds up and an adjuster checks line by line.",
  [`${CLIENT_FOLDER}/05 Insurance, Demands & Negotiation`]: "Coverage, the demand package and every offer and counter, in order.",
  [`${CLIENT_FOLDER}/06 Liens & Reimbursement`]: "Health plan, provider and statutory liens: what has to come off the top before he is paid.",
  [`${CLIENT_FOLDER}/07 Wages & Costs`]: "Lost wages and the firm's costs — the other half of the net sheet.",
  [`${CLIENT_FOLDER}/08 Property Damage`]: "The vehicle claim, which settles on its own track and must never be mixed into the injury file.",
  [`${CLIENT_FOLDER}/09 Litigation & ADR`]: "Filings, discovery, orders and mediation, where counsel looks for them in a hurry.",
  "02 Firm Administration": "The firm's own paperwork never sits inside a client's folder.",
  "02 Firm Administration/01 Policies & SOPs": "The procedures the desk runs on.",
  "02 Firm Administration/02 Compliance & CLE": "Compliance records and anything an auditor asks for.",
  "03 Templates": "Blank templates, so nobody edits a client's copy by mistake.",
  "04 Closed Files": "Disbursed and closed matters, moved out of the live folders but never deleted.",
};
/* Each of the course's own document folders (CM_CF_DOC_FOLDERS), and its folder on the backup drive. A
   document the course files already declares which of these it belongs to, so the copy needs no guess. */
const DRIVE_HOMES = {
  intake: `${CLIENT_FOLDER}/01 Intake & Retainer`,
  police: `${CLIENT_FOLDER}/02 Police, Witness & Video`,
  medical: `${CLIENT_FOLDER}/03 Medical Records`,
  bills: `${CLIENT_FOLDER}/04 Bills & Invoices`,
  insurance: `${CLIENT_FOLDER}/05 Insurance, Demands & Negotiation`,
  liens: `${CLIENT_FOLDER}/06 Liens & Reimbursement`,
  settlement: `${CLIENT_FOLDER}/07 Wages & Costs`,
  property: `${CLIENT_FOLDER}/08 Property Damage`,
  litigation: `${CLIENT_FOLDER}/09 Litigation & ADR`,
};

const b64url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
function unb64url(str) {
  str = String(str || "").replace(/-/g, "+").replace(/_/g, "/"); while (str.length % 4) str += "=";
  const bin = atob(str), out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}
/* ---------- 🔑 the program's Google service account (as the Foundations training's worker.js) ----------
   GDRIVE_SA_KEY, however it was pasted into Cloudflare: the PEM itself (with real line breaks or "\n"), the private_key
   value copied from the JSON file with its quotes, the "private_key": "…" line, or the whole JSON key file (whose
   client_email then signs in). Returns {der, email} or {why}: why it isn't a key, said plainly. */
const driveConfigured = (env) => !!(env && !env.LSH_STAFF && env.GDRIVE_SA_EMAIL && env.GDRIVE_SA_KEY);
/* For /version: whether trainees can link their Drive, and if not which half is missing. Names only, never a value. */
const driveConfigNote = (env) => driveConfigured(env)
  ? `ON (GDRIVE_SA_EMAIL and GDRIVE_SA_KEY are set${env.GDRIVE_SA_SUBJECT ? "; GDRIVE_SA_SUBJECT is set" : "; GDRIVE_SA_SUBJECT not set: folders only on a personal My Drive, no copies"}${trainerEmails(env).length ? `; GDRIVE_TRAINER_EMAILS: ${trainerEmails(env).length} trainer address(es) added to each folder` : "; GDRIVE_TRAINER_EMAILS not set: trainers can't open a trainee's folder"})`
  : `OFF (missing ${["GDRIVE_SA_EMAIL", "GDRIVE_SA_KEY"].filter((k) => !env[k]).join(" and ")})`;
function saKey(env) {
  let raw = String(env.GDRIVE_SA_KEY || "").trim(), email = "";
  if (raw.startsWith("{")) {
    let j = null; try { j = JSON.parse(raw); } catch (e) { j = null; }
    if (!j && !/"private_key"\s*:\s*"[^"]+"/.test(raw)) return { why: "GDRIVE_SA_KEY looks like the JSON key file but isn't complete JSON: paste the whole file, from { to }, or only its private_key" };
    if (j && !j.private_key) return { why: "GDRIVE_SA_KEY is a JSON file with no private_key in it: download a new JSON key for the service account" };
    if (j) { raw = String(j.private_key); email = String(j.client_email || ""); }
  }
  if (!email) {
    const line = raw.match(/"private_key"\s*:\s*"([^"]+)"/); if (line) raw = line[1];
    raw = raw.replace(/,\s*$/, "").replace(/^["']|["']$/g, "");
  }
  raw = raw.replace(/\\r\\n|\\n|\\r/g, "\n");
  if (/BEGIN RSA PRIVATE KEY/.test(raw)) return { why: "GDRIVE_SA_KEY is an RSA (PKCS#1) key; the platform needs the service account's JSON key: its private_key starts -----BEGIN PRIVATE KEY-----" };
  const body = raw.replace(/-----(BEGIN|END) PRIVATE KEY-----/g, "").replace(/\s+/g, "");
  if (/^[0-9a-f]{40}$/i.test(body)) return { why: "GDRIVE_SA_KEY holds the private_key_id, not the private_key: paste the private_key from the JSON file" };
  if (/[^A-Za-z0-9+/=]/.test(body)) return { why: "GDRIVE_SA_KEY has characters a key can't have: paste only the private_key, -----BEGIN PRIVATE KEY----- to -----END PRIVATE KEY-----" };
  let der; try { der = Uint8Array.from(atob(body), (c) => c.charCodeAt(0)); } catch (e) { der = null; }
  if (!der || body.length < 1500) return { why: `GDRIVE_SA_KEY is cut short (${body.length} characters of key; a service account's is about 1,600): paste the whole private_key` };
  return { der, email };
}
// one token per identity: the service account itself ("self"), and GDRIVE_SA_SUBJECT acting through it ("sub")
const SA_TOKENS = {};
async function saToken(env, asSub) {
  const slot = asSub ? "sub" : "self", held = SA_TOKENS[slot];
  if (held && Date.now() < held.exp) return held.token;
  const sk = saKey(env);
  if (sk.why) throw Object.assign(new Error(sk.why), { code: "DRIVE_SA_AUTH" });
  let key;
  try { key = await crypto.subtle.importKey("pkcs8", sk.der, { name: "RSASSA-PKCS1-v1_5", hash: "SHA-256" }, false, ["sign"]); }
  catch (e) { throw Object.assign(new Error("GDRIVE_SA_KEY isn't a valid private key: paste the whole private_key from the service account's JSON file."), { code: "DRIVE_SA_AUTH" }); }
  const now = Math.floor(Date.now() / 1000), text = (t) => b64url(enc.encode(t));
  const unsigned = text(JSON.stringify({ alg: "RS256", typ: "JWT" })) + "." + text(JSON.stringify(Object.assign(
    { iss: sk.email || env.GDRIVE_SA_EMAIL, scope: "https://www.googleapis.com/auth/drive", aud: "https://oauth2.googleapis.com/token", iat: now, exp: now + 3600 },
    asSub ? { sub: env.GDRIVE_SA_SUBJECT } : {})));
  const sig = new Uint8Array(await crypto.subtle.sign("RSASSA-PKCS1-v1_5", key, enc.encode(unsigned)));
  const res = await fetch("https://oauth2.googleapis.com/token", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: "grant_type=" + encodeURIComponent("urn:ietf:params:oauth:grant-type:jwt-bearer") + "&assertion=" + unsigned + "." + b64url(sig) });
  const j = await res.json().catch(() => ({}));
  if (!res.ok || !j.access_token) throw Object.assign(new Error(`The program's Google service account couldn't sign in${asSub ? ` as ${env.GDRIVE_SA_SUBJECT}` : ""}: ${j.error || "HTTP " + res.status}${j.error_description ? " (" + j.error_description + ")" : ""}`.slice(0, 300)), { code: "DRIVE_SA_AUTH", refused: !!j.error });
  SA_TOKENS[slot] = { token: j.access_token, exp: Date.now() + 50 * 60 * 1000 };
  return j.access_token;
}
/* GDRIVE_SA_SUBJECT refused by Google (the domain-wide delegation not authorized): remembered for 2 minutes, and meanwhile
   the platform works as the service account itself (folders are made; a new file needs storage it doesn't have). */
const SUB_DOWN = { until: 0 };
async function subjectToken(env) {
  if (!env.GDRIVE_SA_SUBJECT || Date.now() < SUB_DOWN.until) return null;
  try { return await saToken(env, true); }
  catch (e) { if (e.refused) SUB_DOWN.until = Date.now() + 2 * 60 * 1000; return null; }
}
// the address a trainee shares their folder with: the service account (every read and the link check use it)
const shareAddr = (env) => String(env.GDRIVE_SA_EMAIL || "");
/* GDRIVE_SA_SUBJECT on the trainee's folder as an Editor, added by the service account without an email (it is an Editor
   there itself), so the files the platform writes as that user land in the folder. Best effort: once per folder. */
async function addSubject(env, fid) {
  if (!env.GDRIVE_SA_SUBJECT || !fid) return false;
  try {
    const r = await fetch(`${DRIVE_API}/files/${encodeURIComponent(fid)}/permissions?sendNotificationEmail=false&supportsAllDrives=true`, { method: "POST",
      headers: { "Content-Type": "application/json", Authorization: "Bearer " + await saToken(env, false) },
      body: JSON.stringify({ role: "writer", type: "user", emailAddress: env.GDRIVE_SA_SUBJECT }) });
    return r.ok;
  } catch (e) { return false; }
}
/* 📁 The trainers, so they can open a trainee's Backup Drive from 🔗 Trainee Drives and check the day's work:
   GDRIVE_TRAINER_EMAILS (a plain variable: addresses split by commas or spaces; a Google Group as group:team@…) are added
   to the trainee's folder as Commenters, without an email. On each link, and on a ✓ Check (the trainee's, or a trainer's
   Check for them) when the list differs from what the folder was shared with: an address added since is shared, one taken
   off the list loses its access (its permission is deleted). Returns, in the list's order, only the addresses Google
   accepted (plus any it refused to take away), so a refused share (403, 400, 429, 5xx) differs from the list and the next
   Check tries it again. A trainer not on the list is asked by Google to request access. */
const trainerEmails = (env) => String((env && env.GDRIVE_TRAINER_EMAILS) || "").split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter((s) => /^(group:)?[^@\s:]+@[^@\s]+\.[^@\s]+$/.test(s)).slice(0, 20);
async function addTrainers(env, fid, prev = "") {
  const list = trainerEmails(env), had = String(prev || "").split(",").filter(Boolean);
  if (!fid || (!list.length && !had.length)) return "";
  let token; try { token = await saToken(env, false); } catch (e) { return had.join(","); }
  const H = { "Content-Type": "application/json", Authorization: "Bearer " + token }, base = `${DRIVE_API}/files/${encodeURIComponent(fid)}/permissions`;
  const add = list.filter((a) => !had.includes(a)), gone = had.filter((a) => !list.includes(a));
  const ok = new Set((await Promise.all(add.map((a) => fetch(`${base}?sendNotificationEmail=false&supportsAllDrives=true`, { method: "POST", headers: H,
    body: JSON.stringify({ role: "commenter", type: a.startsWith("group:") ? "group" : "user", emailAddress: a.replace(/^group:/, "") }) }).then((r) => r.ok ? a : "").catch(() => "")))).filter(Boolean));
  // a trainer taken off the list: their permission on this folder is deleted (one Google refuses to remove stays listed)
  const kept = [];
  if (gone.length) {
    let perms = null;
    try { const r = await fetch(`${base}?supportsAllDrives=true&fields=permissions(id,emailAddress)`, { headers: H }); perms = r.ok ? ((await r.json()).permissions || []) : null; } catch (e) { perms = null; }
    for (const a of gone) {
      const p = perms && perms.find((x) => String(x.emailAddress || "").toLowerCase() === a.replace(/^group:/, ""));
      if (!perms) { kept.push(a); continue; }
      if (!p) continue;   // already gone
      const r = await fetch(`${base}/${encodeURIComponent(p.id)}?supportsAllDrives=true`, { method: "DELETE", headers: H }).catch(() => null);
      if (!r || !(r.ok || r.status === 404)) kept.push(a);
    }
  }
  return list.filter((a) => had.includes(a) || ok.has(a)).concat(kept).join(",");
}
const folderUrl = (fid) => fid ? `https://drive.google.com/drive/folders/${encodeURIComponent(fid)}` : "";
/* A trainee's drive record is cm:drive:<id>, under this program's "cm:" prefix like every other record. It was once
   drive:<id> with no prefix, a key the Foundations training's own Backup Drive also uses for the same trainee ids,
   so the two programs overwrote each other's link, tokens and grades. That old key is read once, as a fallback, for
   a CM trainee with no record here yet, and is never written or deleted from here again: it stays Foundations'.
   A record taken away is kept as "null" (not deleted), so the old key isn't read back in its place. */
const driveKey = (id) => `drive:${id}`;
const LEGACY_DRIVE_PREFIX = "drive:";
async function driveRead(env, id) {
  const kv = kvOf(env);
  // ✍ a trainer's overrides are in a key of their own, only the admin writes it, laid over the record (worker-drive-work.js)
  const [raw, ov] = await Promise.all([kv.get(driveKey(id)), kv.get(OV_KEY(id))]);
  if (raw != null) return withOverrides(JSON.parse(raw), ov);
  if (!(await kv.get(`trainee:${id}`))) return null;   // not one of this program's trainees: never Foundations' record
  const legacy = await env.LSH_KV.get(LEGACY_DRIVE_PREFIX + id);
  return legacy ? withOverrides(JSON.parse(legacy), ov) : null;
}
// (✍ never the overrides read with it: they stay in their own key)
async function driveWrite(env, id, rec) { await kvOf(env).put(driveKey(id), JSON.stringify(rec && typeof rec === "object" ? Object.assign({}, rec, { overrides: undefined }) : rec)); return rec; }
// ✍ what worker-drive-work.js uses of the Backup Drive and the AI
const cmsFileDeps = () => ({ json, kvOf, listAll });   // 🗂 worker-cms-file.js
const driveWorkDeps = () => ({ json, kvOf, listAll, driveRead, driveWrite, driveLinked, driveConfigured, drive, driveMessage, saToken, callGemini, geminiKeyNames, gatewayOn,
  nameCheck, nameHint, fileType, driveCaseId, driveSnapshot, driveNaming, gradeDay, dayStarted, daysReached, filedFromProgress, FOLDER_STANDARD, DRIVE_HOMES, DRIVE_HOME_CATEGORY,
  driveList, FOLDER_WHY, DRIVE_PASS, DRIVE_DOC, DRIVE_DAY_DOCS, CLIENT_FOLDER, LABEL_DOCS, SUPERSEDED_BY, nameAsFiled, labelShape, R2_DOCS, driveFind: (env, id, rec, opts) => driveFind(env, driveWorkDeps(), id, rec, opts),
  dayFilings,   // 📂 Day N filings (worker-drive-filings.js)
  driveToProgress: (env, id, rec) => driveToProgress(kvOf(env), id, rec, withDayOverrides, DRIVE_PASS) });   // 🔎 and what worker-drive-found.js read
/* Linked: a folder of the trainee's own, shared with the service account and pasted in ("link"). A record from the old
   Google sign-in (a sealed refresh token, no linkedAt) is not linked: the trainee shares and pastes once. */
const driveLinked = (rec) => !!(rec && rec.rootId && rec.linkedAt);
/* The link goes; the Day 1 setup, its grade and the record of what was backed up are the trainee's and stay. Their
   folder and everything in it stay in their Drive too (re-linking the same folder finds the structure again). */
async function driveUnlink(env, id, rec) {
  const kept = {};
  if (rec) ["setup", "saved", "tries", "restoredCount", "connectedAt", "grades", "gradedAt", "checkLog", "restoreLog", "drills", "liensDrill", "naming", "rootId", "folders", "nameRule"].forEach((k) => { if (rec[k] !== undefined) kept[k] = rec[k]; });
  if (Object.keys(kept).length) return driveWrite(env, id, kept);
  await kvOf(env).put(driveKey(id), "null");
  return null;
}
/* One Drive call: as GDRIVE_SA_SUBJECT when the platform can work as it (a file it writes then has storage), else as the
   service account; a call the subject can't make in the trainee's folder (not on it yet) is tried as the account. */
async function drive(env, id, rec, method, url, body) {
  const sub = await subjectToken(env);
  const tokens = sub ? [sub, null] : [null];
  let last = null;
  for (let tk of tokens) {
    if (!tk) tk = await saToken(env, false);
    const headers = { Authorization: `Bearer ${tk}` };
    let payload;
    if (body && body.raw !== undefined) { headers["Content-Type"] = body.type; payload = body.raw; }
    else if (body) { headers["Content-Type"] = "application/json"; payload = JSON.stringify(body); }
    let u = url.startsWith("https://") ? url : DRIVE_API + url;
    if (!/[?&]supportsAllDrives=/.test(u)) u += (u.includes("?") ? "&" : "?") + "supportsAllDrives=true";
    const r = await fetch(u, { method, headers, body: payload });
    last = { ok: r.ok, status: r.status, data: r.status === 204 ? {} : await r.json().catch(() => ({})) };
    if (r.ok || (r.status !== 403 && r.status !== 404)) return last;
    if (/storageQuota/i.test(JSON.stringify(last.data || {}))) return last;
  }
  return last;
}
const driveMessage = (res) => /storageQuota/i.test(JSON.stringify((res && res.data) || {}))
  ? "Google Drive refused the file: the platform's service account has no storage of its own. A trainer sets GDRIVE_SA_SUBJECT on the Worker (or the folder is on a Shared Drive)."
  : (res && (res.status === 403 || res.status === 404)) ? "The platform can't open your Backup Drive folder. Check it is still shared with the platform as Editor, then try again."
  : (res && res.data && res.data.error && res.data.error.message) || `Google Drive error ${res ? res.status : ""}`.trim();
/* The folder id in a Drive folder link (…/drive/folders/<id>, …?id=<id>), or a bare id. */
const folderIdOf = (u) => { u = String(u || "").trim(); return (u.match(/folders\/([a-zA-Z0-9_-]+)/) || u.match(/[?&]id=([a-zA-Z0-9_-]+)/) || u.match(/^([a-zA-Z0-9_-]{20,})$/) || [])[1] || ""; };

async function folderLives(env, id, rec, fid) {
  if (!fid) return false;
  const res = await drive(env, id, rec, "GET", `/files/${encodeURIComponent(fid)}?fields=id,trashed`);
  return !!(res.ok && !res.data.trashed);
}
async function makeFolder(env, id, rec, name, parent) {
  // a folder of that name already in its place (made by hand, or before the drive was linked again) is taken, not doubled
  const q = encodeURIComponent(`'${parent}' in parents and name = '${String(name).replace(/\\/g, "\\\\").replace(/'/g, "\\'")}' and mimeType = '${FOLDER_MIME}' and trashed = false`);
  const found = await drive(env, id, rec, "GET", `/files?q=${q}&fields=files(id)&includeItemsFromAllDrives=true`);
  if (found.ok && (found.data.files || [])[0]) return found.data.files[0].id;
  const res = await drive(env, id, rec, "POST", "/files?fields=id", { name, mimeType: FOLDER_MIME, parents: [parent] });
  if (!res.ok || !res.data.id) throw new Error(driveMessage(res));
  return res.data.id;
}
/* The whole structure, made (or made again) in the trainee's Drive. Only what is missing is created, so
   running it twice costs nothing and a folder deleted in Drive comes back where it was. */
async function driveBuild(env, id, rec) {
  rec.folders = rec.folders || {};
  const made = [], restored = [];
  // the root is the trainee's own folder, linked by its link: the platform never makes it, and can't when it is gone
  if (!(await folderLives(env, id, rec, rec.rootId))) { const e = new Error("The platform can't open your Backup Drive folder. Check it is still in your Drive and shared with the platform as Editor, or link it again."); e.code = "DRIVE_RECONNECT"; throw e; }
  if (!rec.builtAt) rec.nameRule = NAME_RULE;          // 🏷 built once names are graded: a folder retyped in it is charged
  for (const path of FOLDER_STANDARD) {
    const had = rec.folders[path];
    if (had && (await folderLives(env, id, rec, had))) continue;
    const cut = path.lastIndexOf("/");
    const parent = cut < 0 ? rec.rootId : rec.folders[path.slice(0, cut)];
    rec.folders[path] = await makeFolder(env, id, rec, path.slice(cut + 1), parent || rec.rootId);
    (had ? restored : made).push(path);
  }
  rec.builtAt = new Date().toISOString();
  if (restored.length) {
    rec.restoredCount = (Number(rec.restoredCount) || 0) + restored.length;
    keepLiensDrill(rec);   // (before the log is cut: Day 4's drill must outlast its entries)
    rec.restoreLog = (rec.restoreLog || []).concat([{ at: rec.builtAt, restored }]).slice(-20);
    keepLiensDrill(rec);
  }
  await driveWrite(env, id, rec);
  return { made, restored };
}
/* 🗂 Day 4's drill, kept for good: when a ✓ Check my drive first found 06 Liens missing, when it was first put back after
   that, and the first clean check after that. checkLog and restoreLog keep only their latest entries, so without this a
   trainee who checks their drive forty more times on Day 5 would lose the drill they did on Day 4. Read from what is kept
   and from the logs as they are now; a record from before this was kept has its drill in its logs, or, once they were
   cut, in the full marks of the Day 4 grade given from them (its time unknown: ""). */
function liensDrill(rec) {
  const kept = (rec.liensDrill && typeof rec.liensDrill === "object") ? rec.liensDrill : {}, checks = rec.checkLog || [];
  const g = (rec.grades || {})[4], full = (label) => { const r = ((g && g.rows) || []).find((x) => x && x.label === label); return !!r && r.max > 0 && r.got >= r.max; };
  let { missingAt, restoredAt, cleanAt } = kept;
  if (missingAt == null) { const c = checks.find((x) => x && (x.missing || []).includes(LIENS_FOLDER)); if (c) missingAt = c.at || ""; else if (full("Missing folder found")) missingAt = ""; }
  if (missingAt != null && restoredAt == null) {
    const r = (rec.restoreLog || []).find((x) => x && (x.at || "") >= missingAt && (x.restored || []).includes(LIENS_FOLDER));
    if (r) restoredAt = r.at || ""; else if (full("Folder restored")) restoredAt = cleanAt = "";
  }
  if (restoredAt != null && cleanAt == null) { const c = checks.find((x) => x && (x.at || "") >= restoredAt && !(x.missing || []).length); if (c) cleanAt = c.at || ""; }
  return { missingAt, restoredAt, cleanAt };
}
function keepLiensDrill(rec) { const d = liensDrill(rec); if (d.missingAt != null) rec.liensDrill = d; }
/* Which of the structure's folders are no longer in the trainee's Drive. Keeping the drive is part of the
   job, so a folder someone deleted is reported rather than quietly made again. */
async function driveVerify(env, id, rec) {
  const missing = [];
  if (!(await folderLives(env, id, rec, rec.rootId))) {
    // The whole drive is gone (the root folder was deleted), so every folder is missing. Recorded like
    // any other check: without this the dashboard card would read "in order" for a drive that isn't there.
    rec.checkedAt = new Date().toISOString();
    rec.lastMissing = FOLDER_STANDARD.slice();
    keepLiensDrill(rec);
    rec.checkLog = (rec.checkLog || []).concat([{ at: rec.checkedAt, missing: rec.lastMissing }]).slice(-40);
    keepLiensDrill(rec);
    await driveWrite(env, id, rec);
    return { missing: [DRIVE_ROOT].concat(FOLDER_STANDARD), rootGone: true };
  }
  for (const path of FOLDER_STANDARD) if (!(await folderLives(env, id, rec, rec.folders && rec.folders[path]))) missing.push(path);
  rec.checkedAt = new Date().toISOString();
  rec.lastMissing = missing;
  keepLiensDrill(rec);   // (before the log is cut: Day 4's drill must outlast its entries)
  rec.checkLog = (rec.checkLog || []).concat([{ at: rec.checkedAt, missing }]).slice(-40);   // Day 4's drill is graded from it
  keepLiensDrill(rec);
  await driveWrite(env, id, rec);
  return { missing, rootGone: false };
}

/* Day 1 setup, graded: the layout the trainee typed against the firm's standard, in order. */
function gradeLayout(layout) {
  const want = FOLDER_STANDARD;
  const got = (Array.isArray(layout) ? layout : []).map((s) => String(s || "").replace(/^\/+|\/+$/g, "").replace(/\s+/g, " ").trim()).filter(Boolean);
  const problems = [], norm = (s) => s.toLowerCase();
  want.forEach((w) => {
    if (got.some((g) => g === w)) return;
    const near = got.find((g) => norm(g) === norm(w));
    if (near) problems.push(`"${near}" is spelled differently from the firm's "${w}" — a drive everybody shares is spelled one way. ${FOLDER_WHY[w] || ""}`.trim());
    else problems.push(`"${w}" is missing. ${FOLDER_WHY[w] || ""}`.trim());
  });
  got.forEach((g) => { if (!want.includes(g)) problems.push(`"${g}" isn't part of the firm's structure. A folder somebody invented is a folder nobody else looks in.`); });
  if (!problems.length) {
    const order = got.filter((g) => want.includes(g));
    for (let i = 0; i < order.length; i++) if (order[i] !== want[i]) { problems.push(`The folders are right but out of order: "${want[i]}" comes before "${order[i]}". The numbers follow the case from intake to close, which is how every drive in the firm reads.`); break; }
  }
  const score = Math.max(0, Math.round(((want.length - Math.min(problems.length, want.length)) / want.length) * 100));
  return { ok: !problems.length, problems, score, standard: want };
}

/* What the page is told about a trainee's Backup Drive. Never a token, sealed or not. */
function driveStatus(env, rec) {
  const configured = driveConfigured(env);
  return {
    configured,
    shareWith: configured ? shareAddr(env) : "",       // the address the trainee shares their folder with, as Editor
    standard: FOLDER_STANDARD,
    why: FOLDER_WHY,
    homes: DRIVE_HOMES,
    root: DRIVE_ROOT,
    connected: driveLinked(rec),
    relink: !!(rec && rec.refresh && !rec.linkedAt),   // linked once by the old Google sign-in: share the folder and paste it
    email: (rec && rec.email) || "",
    folderName: (rec && rec.rootName) || "",
    rootUrl: rec && rec.rootId ? `https://drive.google.com/drive/folders/${encodeURIComponent(rec.rootId)}` : "",
    caseUrl: rec && rec.rootId && (rec.builtAt || rec.foundAt) ? folderUrl((rec.folders || {})[CLIENT_FOLDER]) : "",   // 📁 John Doe's case folder in it
    built: !!(rec && rec.builtAt),
    builtAt: (rec && rec.builtAt) || null,
    checkedAt: (rec && rec.checkedAt) || null,
    lastMissing: (rec && rec.lastMissing) || [],
    walk: (rec && rec.walk) || null, walkNote: walkNote(rec && rec.walk),   // 📂 how much of the drive the last reading covered
    // ✍ a trainer's override is the grade (with the auto grade and the comment beside it): worker-drive-work.js withDayOverrides
    setup: withDayOverrides(rec, null, setupOf(rec), DRIVE_PASS).setup,   // 🔎 or Day 1 as found in a drive made by hand
    found: (rec && rec.found) || null,
    saved: (rec && rec.saved) || [],
    grades: withDayOverrides(rec, (rec && rec.grades) || {}, null, DRIVE_PASS).grades,
    gradedAt: (rec && rec.gradedAt) || null,
    drills: Object.keys((rec && rec.drills) || {}),
    naming: Object.assign(namingRule(rec), { report: (rec && rec.naming) || null }),   // 🏷 the convention, and the last check of the names
  };
}

/* What a trainer reads to gauge a trainee's systematized backup: connected, the graded setup and how it
   was reached, the last check, and the filed documents copied per folder. Never a token, sealed or not. */
function driveReport(id, rec, brief) {
  const saved = (rec && rec.saved) || [];
  const perFolder = {};
  let lastCopyAt = null;
  saved.forEach((s) => { perFolder[s.folder] = (perFolder[s.folder] || 0) + 1; if (!lastCopyAt || s.at > lastCopyAt) lastCopyAt = s.at; });
  const setup = setupOf(rec);   // 🔎 the setup typed on the platform, else Day 1 as found in a drive made by hand
  const tries = (rec && rec.tries) || (setup ? [{ at: setup.at, ok: !!setup.ok, n: (setup.problems || []).length }] : []);
  return {
    traineeId: id,
    connected: driveLinked(rec),
    email: (driveLinked(rec) && rec.email) || "",
    folder: (driveLinked(rec) && rec.rootName) || "",
    linkedBy: (driveLinked(rec) && rec.linkedBy) || "",
    rootUrl: (driveLinked(rec) && folderUrl(rec.rootId)) || "",   // 📁 Open Drive, for a trainer (js/cm-drive-admin.js)
    caseUrl: (driveLinked(rec) && (rec.builtAt || rec.foundAt) && folderUrl((rec.folders || {})[CLIENT_FOLDER])) || "",
    connectedAt: (rec && rec.connectedAt) || null,
    attempts: (setup && setup.attempts) || 0,
    passed: !!((withDayOverrides(rec, null, setup, DRIVE_PASS).setup || {}).ok),   // ✍ a trainer's Day 1 override decides it
    tries,
    problems: (setup && setup.problems) || [],
    builtAt: (rec && rec.builtAt) || null,
    foundAt: (rec && rec.foundAt) || null, found: (rec && rec.found) || null,   // 🔎 a structure made by hand, found in the drive
    walk: (rec && rec.walk) || null, walkNote: walkNote(rec && rec.walk),   // 📂 how much of the drive the last reading covered
    checkedAt: (rec && rec.checkedAt) || null,
    missing: (rec && rec.lastMissing) || [],
    restored: Number(rec && rec.restoredCount) || 0,
    copies: saved.length,
    perFolder,
    lastCopyAt,
    standard: FOLDER_STANDARD.length,
    grades: withDayOverrides(rec, (rec && rec.grades) || {}, null, DRIVE_PASS).grades,   // ✍ a trainer's override is the grade
    setupScore: (withDayOverrides(rec, null, setup, DRIVE_PASS).setup || {}).score ?? null,
    overrides: (rec && rec.overrides) || null,
    // 🏷 the last check of the names: how many files, how many wrong, and each wrong one. A list of trainees
    // (`brief`, reportAll) carries the counts and the time only; each wrong name is read in the trainee's own report.
    naming: brief ? namingCounts(rec && rec.naming) : (rec && rec.naming) || null,
  };
}

/* ============================================================
   🏅 The Backup Drive, auto-graded as the trainee goes (Days 2–5)

   Day 1's structure is graded when it is submitted (gradeLayout). Each later day has a Backup File Maintenance
   activity (d2-drive … d5-drive in js/cm-case-flow-data.js) whose rubric has automated rows; these grade those
   rows from the trainee's Drive itself, not from what the page says: where each of the day's documents actually
   is now, what it is called, whether the colleague's misfile was moved, whether a deleted folder was found and
   put back. The trainee's own written work (Case Notes) is the rubric's other rows, graded where it always was.

   One read of the Drive per grade: every file and folder in the trainee's linked folder (the only part of their Drive the platform reads), each
   with its name and folder, at any depth (worker-drive-walk.js: several folders to a list call; a file in a subfolder the trainee made is in the firm's folder above it). A copy knows which course document it is because the page sends
   the document's id with it (`docId` on "put"); a copy the trainee moved or renamed in Drive is still found.
   ============================================================ */
/* Each day's documents (CF_PACKETS["dN-drive"] in js/cm-case-flow-docs.js) and the course folder each belongs
   in (its `folder` there, DRIVE_HOMES above); .github/scripts/drive-grades.cjs keeps the two the same. */
const DRIVE_DAY_DOCS = {
  2: ["RS72", "RS16", "RS73", "RS26", "RS95", "RS94", "RS33", "RS66"],
  3: ["RS40", "RS90", "RS91", "RS13", "RS23", "RS39"],
  4: ["RS41", "RS42", "RS84", "RS85", "RS86", "RS44", "RS74"],
  5: ["RS51", "RS52", "RS53", "RS55", "RS59", "RS69", "RS70"],
};
/* Each graded document: the course folder it belongs in, what to call it in a note, and the CMS category it is
   filed under (its `cms` in js/cm-case-flow-docs.js, by the filing panel's own long names), which is its Type in a
   file name. .github/scripts/drive-grades.cjs keeps all three the same as the course's. */
const DRIVE_DOC = {
  RS12: ["medical", "Riverton Urgent Care's visit note", "Medical Records"], RS13: ["medical", "Riverton Spine & Rehab's evaluation and LOP", "Medical Records"],
  RS15: ["medical", "Lakeside Orthopedics' consult", "Medical Records"], RS25: ["bills", "Summit Imaging's invoice", "Invoices"],
  RS72: ["medical", "the MRI addendum", "Medical Records"], RS16: ["medical", "the cervical MRI report", "Medical Records"],
  RS73: ["bills", "Crescent's corrected $0.00 statement", "Bills"], RS26: ["bills", "Crescent's 07/01 statement", "Bills"],
  RS95: ["settlement", "the final lost wage record", "Case Files"], RS94: ["settlement", "the 06/23 lost wage worksheet", "Case Files"],
  RS33: ["insurance", "the draft BI demand", "Others"], RS66: ["insurance", "the demand's exhibit packet", "Others"],
  RS40: ["liens", "Peach State's notice of reimbursement rights", "Others"], RS90: ["liens", "Peach State's 06/10 interim itemization", "Others"],
  RS91: ["liens", "Peach State's corrected itemization", "Others"], RS23: ["bills", "Riverton Spine & Rehab's itemized LOP ledger", "Bills"],
  RS39: ["insurance", "the UM correspondence with the tender", "Others"],
  RS41: ["liens", "Peach State's reduction acceptance", "Others"], RS42: ["liens", "Riverton Spine & Rehab's Payoff Letter", "Others"],
  RS84: ["liens", "Vance & Kettering's charging lien", "Others"], RS85: ["liens", "the prior-attorney lien packet", "Others"],
  RS86: ["liens", "Atty. Thorne's repudiation of the prior-attorney lien", "Others"], RS44: ["settlement", "the Case Cost Ledger", "Case Files"],
  RS74: ["settlement", "the closing letter", "Case Files"], RS51: ["litigation", "the Complaint", "Litigation Documents"], RS52: ["litigation", "the service papers", "Litigation Documents"],
  RS53: ["litigation", "the Answer", "Litigation Documents"], RS55: ["litigation", "the Scheduling Order", "Litigation Documents"], RS59: ["litigation", "the mediation term sheet", "Litigation Documents"],
  RS69: ["litigation", "the mediation binder", "Litigation Documents"], RS70: ["litigation", "the arbitration binder", "Litigation Documents"],
};
/* For a copy of any other course document (Day 1's, or one backed up with ☁️ Add to GDrive): the CMS category most of
   the documents of its course folder are filed under. It is only ever a suggestion, in the name a copy should have:
   a name that already carries one of the firm's Types is never marked wrong for carrying a different one. */
const DRIVE_HOME_CATEGORY = {
  intake: "Case Files", police: "Police Report", medical: "Medical Records", bills: "Bills", insurance: "Others",
  liens: "Others", settlement: "Case Files", property: "Property Damage", litigation: "Litigation Documents",
};
const DRIVE_PASS = 70;
const DRILL_NAME = "Summit-Imaging_Invoice_filed-here-by-a-colleague.pdf";
const LIENS_FOLDER = DRIVE_HOMES.liens;
const shortPath = (p) => String(p || "").split("/").pop();
/* A string that is stored and sent back, cut to a length: a Drive name can be as long as Google lets it be. */
const clip = (s, n = 200) => { s = String(s == null ? "" : s); return s.length > n ? s.slice(0, n - 1) + "…" : s; };

/* ============================================================
   🏷 The firm's file naming convention, and the check of every name on the Backup Drive

   One rule, the one a document is filed under in the CMS (js/cm-doc-filing.js, the CMS's caseFileName):

       <Case ID>_<Last-First>_<Type>_<YYYY-MM-DD>.<ext>

   The CMS checks it once, when a document is filed. This is the same rule kept on the drive afterwards, where a
   name can still go wrong: a copy renamed by hand, a copy that never went through the CMS, a colleague's file, a
   folder somebody retyped. The pattern, its parts, the Types (the CMS's Doc Hub categories, words joined by a
   hyphen) and the two labels the drive activities teach live here and nowhere else; the page draws its 🏷 box
   from them (driveStatus / "standard"), and .github/scripts/drive-naming.cjs keeps the pattern and the
   categories the same as the filing panel's.

   What is checked (driveNaming), with no Google request of its own: the grade already lists every file and
   folder this platform can see (driveSnapshot), so every file in the firm's folders, and every copy the
   platform made wherever it has been moved, is read by its name as it is in Drive now.
     - A copy keeps the name it was filed under. That name stands as filed (nameAsFiled) when it is the trainee's
       own case and client in the convention's shape: its Type, its date and anything the CMS itself added after
       the date are the CMS's word and nothing here second-guesses them.
     - Any other name is read part by part: the trainee's Case ID, the client as the client folder is named, a
       Type the firm files under, a real date (2020 to next year), a document's extension in lower case.
     - A label is a fifth part: _DRAFT on a draft, _SUPERSEDED-<YYYY-MM-DD> (the replacing version's date) on a
       version a newer one replaced. Required on the documents the course marks so (LABEL_DOCS), allowed nowhere
       else unless it is one of the two.
     - A folder of the structure is read against the standard's own name.
   Each wrong name comes back with its folder, the name as it is, a complete name to copy (the Type from the
   document's CMS category, a SUPERSEDED date from the version that replaced it), every part that differs and a
   hint naming the first two (nameHint).

   WHAT A WRONG NAME COSTS, AND WHAT IT NEVER COSTS. File names is one row of each graded day (NAMING_POINTS).
     - A trainee is never marked down for a name the platform gave, and a day already passed does not drop
       because of a rule that came afterwards. So a wrong name is CHARGED only when it is on a copy filed, or a
       drill laid, or a structure built, once names were graded: `put`, the drill and the build stamp what they
       make with `rule: NAME_RULE`, and nothing made before carries the stamp. And never while a copy still has
       the exact name the platform uploaded it under (an old ☁️ Add to GDrive manifest name, a name the CMS gave
       for another case or client), nor on a copy whose record was lost or replaced.
       Every other wrong name is still LISTED, with the name it should have, as `scored: false`: the trainee
       renames it, and the row is not lowered by it. A trainee who did Day 2 as it was taught before (the
       colleague's invoice moved, not renamed) keeps the row whole, because that drill carries no stamp.
     - One wrong name is charged once. Each day's row reads the names of that day's own documents
       (DRIVE_DAY_DOCS; the colleague's invoice is Day 2's). A name that belongs to no graded day (Day 1's
       documents, any other copy, a folder) counts on the latest day the trainee has started, and only there:
       a misnamed Day 5 file never lowers Days 2, 3 and 4.
     - The row is NAMING_POINTS of the points the Worker grades that day (NAMING_OF_DAY): 12 of 60 on Days 2, 3
       and 4, and 12 of 48 on Day 5, where the rubric's fourth automated row (the closing checklist) is read
       from the trainee's Case Notes and not from the drive.

   What it cannot see: anything outside the folder the trainee linked (the only part of their Drive shared with the
   platform). A file uploaded by hand into one of the firm's folders is read like any other and listed when its name
   is wrong, but never charged: no copy record carries it. Except a course document filed by hand and known for certain
   (its RS code or its title in the name, or its bytes the course's own file: worker-drive-found.js, rec.handFiled):
   that is the trainee's own filing, and its name is charged on its day like a copy's (a CMS counter in it, 2026-11-16-2
   or _2 after the date, read past as on a copy). One known only by its Type and
   folder (`by: "type"`) is listed, never charged, and never starts a day. One named by a code or title over bytes
   that aren't that document's file (`by: "name"`) never starts a day either, but its name is charged: the trainee
   named it so, and a renamed or altered file must never be the way round the naming row.
   What it cannot know: the real CMS's caseFileName is not in this repository. Wherever that matters the reading
   here is the lenient one (a Type the CMS chose, a counter after the date written _2 or -2, an extension in the
   case the CMS left it).
   ============================================================ */
const FILE_NAME_PATTERN = "<Case ID>_<Last-First>_<Type>_<YYYY-MM-DD>.<ext>";
/* The CMS's Doc Hub categories (CATEGORIES in js/cm-doc-filing.js): the Type is the category, words joined by a hyphen. */
const FILE_CATEGORIES = ["Intake Documents", "Medical Records", "Police Report", "Case Files", "Invoices", "Bills", "Property Damage", "Litigation Documents", "Others"];
const fileType = (category) => String(category || "").trim().replace(/[^A-Za-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
const FILE_TYPES = FILE_CATEGORIES.map(fileType);
/* The document types a case file holds: the course's own (pdf, docx), office documents, scans and photographs,
   recordings and saved e-mail. On a name the CMS did not file, anything else (.exe, .js, .zip) is not a document. */
const FILE_EXTS = ["pdf", "doc", "docx", "xls", "xlsx", "csv", "ppt", "pptx", "txt", "rtf", "odt", "ods", "jpg", "jpeg", "png", "gif", "tif", "tiff", "heic", "bmp", "webp", "mp3", "m4a", "wav", "mp4", "mov", "msg", "eml"];
const NAME_CLIENT = shortPath(CLIENT_FOLDER);            // Doe-John: a file carries the client as the client folder is named
const NAME_EXAMPLE_CASE = "LSH-2026-MVA-000041";         // only for the example, until the trainee's own Case ID is known
const NAME_PARTS = [
  ["Case ID", "the Case ID the CMS gave your case, exactly as the CMS shows it"],
  ["Last-First", `the client, last name first, as the client folder is named: ${NAME_CLIENT}`],
  ["Type", "the CMS category the document is filed under, its words joined by a hyphen"],
  ["YYYY-MM-DD", "the day it was filed, year first"],
  ["ext", "the file's own extension, in lower case"],
];
const NAME_LABELS = [
  ["DRAFT", "_DRAFT", "a draft that has not gone out"],
  ["SUPERSEDED", "_SUPERSEDED-<YYYY-MM-DD>", "a version a newer one replaced, with the replacing version's date"],
];
/* The course documents that carry a label on the drive (Day 2's pre-demand audit teaches them, Day 3's lien file labels
   Peach State's interim itemization the same way, Day 5's final audit reads them again), and for a superseded one the
   version that replaced it: it is superseded once that version is on the drive too. */
const LABEL_DOCS = { RS33: "DRAFT", RS66: "DRAFT", RS26: "SUPERSEDED", RS94: "SUPERSEDED", RS90: "SUPERSEDED" };
const SUPERSEDED_BY = { RS26: "RS73", RS94: "RS95", RS90: "RS91" };
const DRILL_TYPE = fileType(DRIVE_DOC.RS25[2]);          // the colleague's file is Summit Imaging's invoice (RS25's category)
/* File names are one row of each graded day: NAMING_POINTS of the NAMING_OF points of the day's automated rubric rows.
   The Worker grades all 60 of them on Days 2, 3 and 4 and 48 on Day 5 (NAMING_OF_DAY), so there the row is 12 of 48. */
const NAMING_POINTS = 12, NAMING_OF = 60;
const NAMING_OF_DAY = { 2: 60, 3: 60, 4: 60, 5: 48 };
/* Stamped on a copy as it is filed, on the drill as it is laid and on a structure as it is built, from the day names
   were graded: a wrong name is charged only on what carries it (see WHAT A WRONG NAME COSTS above). */
const NAME_RULE = 1;

/* A calendar day the firm could have filed on: a real date, from 2020 to the end of next year. */
const NAME_YEAR_FROM = 2020;
const realDay = (s) => {
  s = String(s);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const d = new Date(s + "T00:00:00Z"), y = Number(s.slice(0, 4));
  return !isNaN(d) && d.toISOString().slice(0, 10) === s && y >= NAME_YEAR_FROM && y <= new Date().getUTCFullYear() + 1;
};
const caseIdShape = (s) => /^[A-Z0-9]+(?:-[A-Z0-9]+)+$/.test(String(s));
const typeShape = (s) => /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(String(s));
const wordsShape = (s) => /^[A-Za-z0-9]+(?:-[A-Za-z0-9]+)*$/.test(String(s));
const labelShape = (s) => s === "DRAFT" || (/^SUPERSEDED-\d{4}-\d{2}-\d{2}$/.test(String(s)) && realDay(String(s).slice(11)));
const looseKey = (s) => String(s || "").toLowerCase().replace(/[^a-z0-9]/g, "");
const nearType = (s) => FILE_TYPES.find((t) => looseKey(t) === looseKey(s)) || "";
/* SUPERSEDED with the replacing version's date beside it, as the audit's own row has always read it (any of the ways a
   date is written; a label in the convention's own form is one of them). The date has to follow the label: every
   name already carries its filing date, so "a date somewhere in the name" would pass a label with no date at all.
   And it has to be a date: a real day, 2020 to next year. Comes back as YYYY-MM-DD, or "" when there is none. */
function supersededDate(name) {
  const m = /superseded[\s_.()-]*(?:(\d{4})-(\d{2})-(\d{2})|(\d{1,2})[-._](\d{1,2})[-._](\d{2,4})|(\d{8}))/i.exec(String(name == null ? "" : name));
  if (!m) return "";
  const iso = (y, mo, d) => { const s = `${String(y).padStart(4, "0")}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`; return realDay(s) ? s : ""; };
  if (m[1]) return iso(m[1], m[2], m[3]);
  if (m[4]) { const y = m[6].length <= 2 ? 2000 + Number(m[6]) : m[6]; return iso(y, m[4], m[5]) || iso(y, m[5], m[4]); }   // month first, or day first
  return iso(m[7].slice(0, 4), m[7].slice(4, 6), m[7].slice(6)) || iso(m[7].slice(4), m[7].slice(0, 2), m[7].slice(2, 4));
}
const SUPERSEDED_OK = (name) => !!supersededDate(name);

/* A name as its pieces: what sits between the underscores, and the extension after the last dot. */
function nameSplit(name) {
  const s = String(name == null ? "" : name);
  const dot = s.lastIndexOf("."), hasExt = dot > 0 && dot < s.length - 1;
  return { parts: (hasExt ? s.slice(0, dot) : s).split("_"), ext: hasExt ? s.slice(dot + 1) : "" };
}
/* A name with its label (a last part that is _DRAFT or _SUPERSEDED-<date>) taken off, and the date a name carries. */
const unlabeled = (name) => { const { parts, ext } = nameSplit(name); return parts.length > 1 && labelShape(parts[parts.length - 1]) ? parts.slice(0, -1).join("_") + (ext ? "." + ext : "") : String(name); };
const dateIn = (name) => { const m = /^\d{4}-\d{2}-\d{2}/.exec(nameSplit(name).parts[3] || ""); return m && realDay(m[0]) ? m[0] : ""; };
/* The name a copy was filed under, when it is the CMS's own: the convention's shape, a Case ID of the right form
   that is the trainee's own (`caseId`, once one is known), and the client as the client folder is named. Then it is
   the firm's word for that file and its Type, its date and what the CMS added after the date stand as filed,
   whatever this Worker would have guessed: a Type that is no Doc Hub category, a counter (_2 after the date, or -2
   on it), an extension in the case the CMS left it. A name `put` was sent that is none of that is not exempt. */
function nameAsFiled(name, caseId) {
  const { parts, ext } = nameSplit(name);
  if (parts.length < 4) return null;
  const [id, client, type, date] = parts;
  const day = /^(\d{4}-\d{2}-\d{2})(?:-[A-Za-z0-9]+)*$/.exec(date);
  // `extra`: anything the CMS put after the date itself (a counter on a second document of one Type and day); a label isn't that
  const extra = parts.slice(4).filter((x, i, a) => !(i === a.length - 1 && labelShape(x)));
  return caseIdShape(id) && (!caseId || id === caseId) && client === NAME_CLIENT && typeShape(type) && !!day && realDay(day[1])
    && /^[A-Za-z0-9]{1,8}$/.test(ext) && extra.every(wordsShape) ? { caseId: id, client, type, date, ext, extra } : null;
}
/* The CMS's counter in a name of the firm's shape: {extra: ["2"] after the date, or [], date: "2026-11-16" or
   "2026-11-16-2"}, when it carries one (a number, once); null otherwise. */
function counterOf(name, caseId) {
  const f = nameAsFiled(name, caseId), num = (x) => /^\d{1,3}$/.test(x);
  if (!f) return null;
  const tail = f.date.slice(10);
  if ((tail && !num(tail.slice(1))) || f.extra.length > 1 || !f.extra.every(num) || (tail && f.extra.length) || (!tail && !f.extra.length)) return null;
  return { extra: f.extra, date: f.date };
}
/* One name against the convention. `ctx`: the name it was uploaded under (filed), the trainee's Case ID (caseId),
   the label this document must carry (label: "DRAFT" | "SUPERSEDED"), and what to suggest where the name itself
   gives no answer: its Type (type), the day it was made (date), the replacing version's date (supDate), its
   extension (ext). Comes back {ok, want, issues:[{n, part, got, should, why}]}: `want` is the whole name it should
   have, ready to copy, or "" when a part of it cannot be known; each issue is one part that differs, in reading
   order (n = its place between the underscores, EXT_PART for the extension, 0 for the name as a whole). */
function nameCheck(name, ctx = {}) {
  name = String(name == null ? "" : name);
  // 🔎 an extension written twice ("…_2026-11-12.pdf.pdf": a file saved as a PDF and given .pdf again by hand): the rest of
  // the name is read as if it had one, and the extension is said
  const dbl = !ctx.once && /^(.+)\.([A-Za-z0-9]{2,5})\.([A-Za-z0-9]{2,5})$/.exec(name);
  if (dbl && FILE_EXTS.includes(dbl[2].toLowerCase()) && FILE_EXTS.includes(dbl[3].toLowerCase())) {
    const c = nameCheck(`${dbl[1]}.${dbl[3]}`, Object.assign({}, ctx, { once: true })), one = c.want ? nameSplit(c.want).ext : dbl[3].toLowerCase();
    c.issues = c.issues.filter((i) => i.part !== "ext").concat([{ n: EXT_PART, part: "ext", got: `${dbl[2]}.${dbl[3]}`, should: one, why: `The extension is written twice (.${dbl[2]}.${dbl[3]}): a file has one, .${one}, after the date.` }]);
    return Object.assign(c, { ok: false });
  }
  const filed = ctx.filed ? nameAsFiled(ctx.filed, ctx.caseId) : null;
  // `counter`: a course document filed by hand, whose name may carry the CMS's counter on a second document of one Type
  // and day (2026-11-16-2, or _2 after the date): that counter is read past, as on a copy the CMS filed; nothing else
  // in the name is taken as filed
  const cnt = !filed && ctx.counter ? counterOf(name, ctx.caseId) : null;
  const split = nameSplit(name), ext = split.ext, extra = filed ? filed.extra : cnt ? cnt.extra : [];
  // what the CMS itself added after the date stays where it is, and is read past
  const kept = extra.length > 0 && extra.every((x, i) => split.parts[4 + i] === x);
  const parts = kept ? split.parts.slice(0, 4).concat(split.parts.slice(4 + extra.length)) : split.parts, k = parts.length;
  const need = ctx.label || "";
  const gotLabel = k >= 5 ? parts[4] : "";
  const supOk = /^SUPERSEDED-/.test(gotLabel) && labelShape(gotLabel);
  const at = 5 + (kept ? extra.length : 0);   // the label's place between the underscores
  const lowerExt = ext.toLowerCase();
  // the extension: as the CMS filed it, whatever its case; on any other name a document's, in lower case
  const extOk = filed ? lowerExt === filed.ext.toLowerCase() : FILE_EXTS.includes(ext);
  const want = {
    caseId: filed ? filed.caseId : ctx.caseId || (caseIdShape(parts[0]) ? parts[0] : ""),
    client: NAME_CLIENT,
    type: filed ? filed.type : FILE_TYPES.includes(parts[2]) ? parts[2] : ctx.type || nearType(parts[2]) || "",
    date: filed ? filed.date : realDay(parts[3]) || (cnt && cnt.date === parts[3]) ? parts[3] : ctx.date || "",
    label: need === "DRAFT" ? "DRAFT" : need === "SUPERSEDED" ? (supOk ? gotLabel : ctx.supDate ? `SUPERSEDED-${ctx.supDate}` : "") : (gotLabel === "DRAFT" || supOk) ? gotLabel : "",
    ext: extOk ? ext : filed ? filed.ext : FILE_EXTS.includes(lowerExt) ? lowerExt : FILE_EXTS.includes(ctx.ext) ? ctx.ext : "pdf",
  };
  const labelOk = need === "DRAFT" ? gotLabel === "DRAFT" : need === "SUPERSEDED" ? supOk : gotLabel === want.label;
  // complete, or nothing: a name with a hole in it can't be copied
  const whole = want.caseId && want.type && want.date && (need !== "SUPERSEDED" || want.label);
  const wantName = whole ? [want.caseId, want.client, want.type, want.date].concat(extra).concat(want.label ? [want.label] : []).join("_") + "." + want.ext : "";
  const issues = [];
  const say = (n, part, got, should, why) => issues.push({ n, part, got: String(got == null ? "" : got), should: String(should || ""), why });
  // (the reasons are short: the hint that carries one, with both names quoted, has to fit 200 characters)
  const labelWhy = need === "DRAFT" ? (gotLabel ? "The label of a draft is _DRAFT, in capitals, last." : "This document is a draft: add _DRAFT after the date, so nobody sends it out as final.")
    : need === "SUPERSEDED" ? (gotLabel ? "The label carries the date of the version that replaced it, year first."
      : `A newer version replaced this one: add _${want.label || "SUPERSEDED- and its date"} after the date, the date of the version that replaced it.`)
    : "The firm has two labels, in capitals: DRAFT, and SUPERSEDED- with the replacing version's date.";
  if (name.length > 200) {
    say(0, "parts", name, wantName, "The name is longer than 200 characters. The firm's names are short: the Case ID, the client (Last-First), the Type and the date, joined by underscores.");
  } else if (need === "SUPERSEDED" && k === 6 && /^superseded$/i.test(parts[4]) && want.label) {
    // the label the way the audit's Superseded row has always accepted it (_SUPERSEDED_<date>): one piece too many, and the reason is the underscore
    say(0, "parts", name, wantName, `The label is one piece, last: _${want.label}, with a hyphen before the date and not an underscore.`);
  } else if (k < 4 || k > 5) {
    say(0, "parts", name, wantName, `The name has ${split.parts.length} piece${split.parts.length === 1 ? "" : "s"} between underscores. The firm's names have four, joined by underscores: the Case ID, the client (Last-First), the Type and the date${want.label ? ", then the label" : ""}.`);
  } else {
    if (parts[0] !== want.caseId) say(1, "Case ID", parts[0], want.caseId, filed ? "It was filed in the CMS under that Case ID." : ctx.caseId ? "That is your case's ID, exactly as the CMS shows it." : "The Case ID is the one the CMS gave your case: capitals and digits, joined by hyphens.");
    if (parts[1] !== want.client) say(2, "Last-First", parts[1], want.client, looseKey(parts[1]) === looseKey(want.client) ? "Capitals and the hyphen count, as the client folder is named."
      : looseKey(parts[1]) === looseKey(want.client.split("-").reverse().join("-")) ? "Last name first, as the client folder is named, so a drive of clients sorts by surname."
      : "The second part is the client, last name first, as the client folder is named.");
    if (parts[2] !== want.type) say(3, "Type", parts[2], want.type, filed ? "It was filed in the CMS under that Type." : "The Type is the CMS category, its words joined by a hyphen.");
    if (parts[3] !== want.date) say(4, "YYYY-MM-DD", parts[3], want.date, filed ? "It was filed on that day: the date in the name is the day of filing." : "The date is the day it was filed, year first: YYYY-MM-DD.");
    if (!labelOk) { say(at, "label", gotLabel, want.label, labelWhy); if (need && !want.label) issues[issues.length - 1].open = true; }
    else if (!issues.length && extra.length && !kept) say(0, "parts", name, wantName, `It was filed in the CMS as "${clip(ctx.filed, 70)}": a copy keeps that name${want.label ? ", with its label added last" : ""}.`);
  }
  if (issues.every((x) => x.n) && !extOk) say(EXT_PART, "ext", ext, want.ext, !ext ? "The name has lost its extension: without it the file doesn't open as what it is."
    : filed ? "It was filed with that extension." : FILE_EXTS.includes(lowerExt) ? "The extension is the file's own, in lower case." : "That isn't a document's extension: a case file holds documents (pdf, docx, xlsx, jpg…).");
  return { ok: !issues.length, want: wantName, issues };
}
/* The differing parts, pointed out in one line that fits 200 characters: which piece of the name to look at, what it
   reads and what it should read, the reason, and the second piece that differs too. (Every differing part is in the
   report's `issues`; the hint names the first two.) */
const EXT_PART = 99;   // an issue's `n` is its place between the underscores; the extension is after the last dot
const quoted = (s) => `"${clip(s, 40)}"`;
function partSays(i) {
  if (i.part === "ext") return i.got ? `the extension: ".${clip(i.got, 12)}" should be ".${i.should}"` : `the extension: there is none, and it should be ".${i.should}"`;
  if (i.part === "label") return i.got ? `part ${i.n} (the label): ${quoted(i.got)} ${i.should ? `should be ${quoted(i.should)}` : i.open ? "isn't the label it needs" : "shouldn't be there"}` : `part ${i.n}: the label${i.should ? ` _${i.should}` : ""} is missing`;
  return `part ${i.n} (${i.part}): ${quoted(i.got)} ${i.should ? `should be ${quoted(i.should)}` : "isn't one"}`;
}
function nameHint(c) {
  const all = c.issues || [], i = all[0], j = all[1];
  if (!i) return "";
  if (i.n === 0) return clip(i.why);
  if (all.length >= 3) return clip(`${all.length} parts of this name differ, so rename it as shown. Start with ${partSays(i)}; then ${partSays(j)}.`);
  const also = j ? ` Also ${partSays(j)}.` : "";
  // where the name itself gives no answer (a Type that is no category and a document nobody can place), the rule is said
  if (i.part === "Type" && !i.should) return clip(`Part 3 isn't one of the firm's Types (the CMS categories): ${FILE_TYPES.join(", ")}.`);
  if (i.part === "label" && !i.got) return clip(i.why + also);
  // both parts before the reason, when all three don't fit
  const whole = `Look at ${partSays(i)}. ${i.why}${also}`;
  return clip(whole.length <= 200 || !j ? whole : `Look at ${partSays(i)}.${also}`);
}
/* The trainee's Case ID: the one most of their filed copies carry (the latest filed, when two are level). */
function driveCaseId(rec) {
  const count = {}, last = {};
  ((rec && rec.saved) || []).forEach((s) => { const f = nameAsFiled(s.name, ""); if (f) { count[f.caseId] = (count[f.caseId] || 0) + 1; if (!(last[f.caseId] > String(s.at || ""))) last[f.caseId] = String(s.at || ""); } });
  return Object.keys(count).sort((a, b) => count[b] - count[a] || last[b].localeCompare(last[a]))[0] || "";
}
/* Every name on the drive, from the snapshot the grade already took: {days, report}. `days[n]` is what Day n's
   File names row reads, one {ok, scored, why} per name that counts there (`started`: the days the trainee has
   started); `report` is what the page and a trainer read, every string in it cut to 200 characters. */
function driveNaming(rec, S, started) {
  // a record by every Drive id it has had: the copy it points at now, and the copies that one replaced (`was`)
  const byId = {};
  (rec.saved || []).forEach((s) => { (s.was || []).forEach((w) => { if (w && !byId[w]) byId[w] = s; }); });
  (rec.saved || []).forEach((s) => { if (s.id) byId[s.id] = s; });
  const hand = {}; (rec.handFiled || []).forEach((h) => { if (h.id && !byId[h.id]) hand[h.id] = h; });   // 🔎 filed by hand: the trainee's own name, charged
  const drill = (rec.drills && rec.drills[2]) || null, caseId = driveCaseId(rec);
  const typeOfDoc = {};   // the Type a course document was filed under, learned from any copy of it the CMS named
  (rec.saved || []).forEach((s) => { const f = s.docId && nameAsFiled(s.name, caseId); if (f) typeOfDoc[s.docId] = f.type; });
  const dayOfDoc = {};
  Object.entries(DRIVE_DAY_DOCS).forEach(([n, ids]) => ids.forEach((d) => { dayOfDoc[d] = Number(n); }));
  const days = (started || []).slice().sort((a, b) => a - b), latest = days.length ? days[days.length - 1] : 0;
  const homeType = {};    // the firm's folder a copy was filed to, and the Type most of its documents are filed under
  Object.entries(DRIVE_HOME_CATEGORY).forEach(([kind, category]) => { homeType[DRIVE_HOMES[kind]] = fileType(category); });
  const dayOf = (iso) => { const d = new Date(iso || ""); return isNaN(d) ? "" : etNow(d).date; };
  const order = (p) => (p == null ? 999 : p === "" ? -1 : FOLDER_STANDARD.indexOf(p));
  const label = (p) => (p == null ? "a folder outside the firm's structure" : shortPath(p) || DRIVE_ROOT);
  const rows = [];
  Object.entries(S.files).forEach(([fid, f]) => {
    const s = byId[fid] || null, isDrill = !!drill && drill.id === fid, replaced = !!s && s.id !== fid;
    const path = S.homeOf(f.parent);   // 📂 the firm's folder nearest above it (a trainee's own subfolder is in it)
    // only this drive: the firm's folders, and the platform's own copies wherever they were moved (the same Google
    // account may hold another LSH site's files, which are none of this check's business)
    if (!s && !isDrill && path == null) return;
    const h = hand[fid] || null, docId = (s && s.docId) || (h && h.docId) || "";
    const by = SUPERSEDED_BY[docId] ? S.copyOf(SUPERSEDED_BY[docId]) : null;   // the version that replaced it, once it is on the drive
    const need = LABEL_DOCS[docId] === "DRAFT" ? "DRAFT" : by ? "SUPERSEDED" : "";
    const made = dayOf(f.created || (s && s.at) || (isDrill && drill.at)) || etNow(new Date()).date;
    // A file in the firm's folders with no record (lost when a record was dropped): this platform made it, under a name
    // nobody can check any more, so its own name is read as the one it was filed under. The lenient reading.
    const c = nameCheck(f.name, { filed: s ? s.name : isDrill || h ? "" : f.name, counter: !s && !isDrill && !!h, caseId, label: need, date: made,
      type: isDrill ? typeOfDoc.RS25 || DRILL_TYPE : typeOfDoc[docId] || (DRIVE_DOC[docId] ? fileType(DRIVE_DOC[docId][2]) : "") || (h && h.type) || (s && homeType[s.folder]) || homeType[path] || "",
      supDate: by ? supersededDate(f.name) || dateIn(by.name) || dayOf(by.created) || made : "", ext: s ? nameSplit(s.name).ext.toLowerCase() : "" });
    // the platform's own name: the copy is still called what it was uploaded as, and that is not the firm's way
    const own = !!s && !nameAsFiled(s.name, caseId) && (f.name === s.name || unlabeled(f.name) === s.name);
    // (a hand-filed file read by its Type alone is never charged; one named by a code or title is, whatever its bytes)
    const scored = isDrill ? drill.rule === NAME_RULE : h ? h.by !== "type" : !!s && !replaced && s.rule === NAME_RULE && !own;
    const tied = isDrill ? 2 : dayOfDoc[docId] || 0;
    const hint = c.ok ? "" : own ? `This copy still has the name the platform uploaded it under, before the firm's convention was kept on the drive. ${c.want ? "Rename it as shown." : `Rename it the firm's way: ${FILE_NAME_PATTERN}`}`
      : isDrill && f.name === DRILL_NAME ? `The colleague's invoice arrived named off the convention. ${c.want ? "Rename it as shown" : "Rename it the firm's way"}: the Case ID, the client, the Type and the date.`
      : nameHint(c);
    // (a hand file that earns no place, its bytes not the course's file of it, never adds a good name to the row: junk
    // named the firm's way can't make up for the names that are wrong)
    rows.push({ kind: "file", fid, ok: c.ok, scored, free: !!h && !credited(h), day: tied && days.includes(tied) ? tied : latest, path, folder: label(path), name: f.name, want: c.want, hint, issues: c.issues });
  });
  // the folders of the structure, by the standard's own names (a missing folder is ✓ Check my drive's to report)
  [[DRIVE_ROOT, rec.rootId, null]].concat(FOLDER_STANDARD.map((p) => [shortPath(p), (rec.folders || {})[p], p])).forEach(([wantName, fid, p]) => {
    const f = fid && S.folders[fid];
    if (!f || f.name === wantName) return;
    const cut = p ? p.lastIndexOf("/") : -1, parent = p == null ? "your Drive" : cut < 0 ? DRIVE_ROOT : shortPath(p.slice(0, cut));
    // (the root is the trainee's own folder, named by them as the panel asks: listed when it differs, never charged)
    rows.push({ kind: "folder", ok: false, scored: rec.nameRule === NAME_RULE && p != null, day: latest, path: p == null ? "" : cut < 0 ? "" : p.slice(0, cut), folder: parent, name: f.name, want: wantName,
      issues: [{ n: 0, part: "folder", got: f.name, should: wantName }],
      hint: `This folder is "${wantName}" in the firm's structure${looseKey(f.name) === looseKey(wantName) ? ": the number, the spaces and the capitals count" : ""}. A folder everybody shares is spelled one way.` });
  });
  rows.sort((a, b) => order(a.path) - order(b.path) || (a.kind === b.kind ? 0 : a.kind === "folder" ? -1 : 1) || String(a.name).localeCompare(String(b.name)));
  const byDay = {};
  days.forEach((n) => { byDay[n] = []; });
  rows.forEach((x) => { if (!byDay[x.day] || (x.ok && x.free)) return; const nm = `"${clip(x.name, 80)}"`;
    byDay[x.day].push(x.ok ? { ok: true } : { ok: false, scored: x.scored, why: `🏷 In ${clip(x.folder, 60)}, ${x.kind === "folder" ? "the folder " : ""}${nm} ${x.want ? `should be named "${clip(x.want, 80)}"` : "isn't named the firm's way"}.` }); });
  const files = rows.filter((x) => x.kind === "file"), wrong = rows.filter((x) => !x.ok);
  const wrongFiles = wrong.filter((x) => x.kind === "file").length, wrongFolders = wrong.length - wrongFiles;
  // the list is kept to 40, in the drive's order; the names that cost points are kept first
  const keep = new Set(wrong.filter((x) => x.scored).concat(wrong.filter((x) => !x.scored)).slice(0, 40));
  // (📂 byFile: each file's name as checked, for the day's filings: worker-drive-filings.js)
  const byFile = {}; files.forEach((x) => { byFile[x.fid] = { ok: x.ok, scored: !!x.scored, want: x.want || "", parts: (x.issues || []).map((i) => i.part) }; });
  return { days: byDay, byFile, report: { at: new Date().toISOString(), checked: files.length, named: files.length - wrongFiles, wrong: wrong.length, wrongFiles, wrongFolders,
    unscored: wrong.filter((x) => !x.scored).length,   // of `wrong`: listed for the trainee to rename, and not charged
    list: wrong.filter((x) => keep.has(x)).map((x) => ({ kind: x.kind, folder: clip(x.folder), name: clip(x.name), want: clip(x.want), hint: clip(x.hint), scored: !!x.scored,
      issues: x.issues.slice(0, 8).map((i) => ({ n: i.n, part: i.part, got: clip(i.got), should: clip(i.should) })) })) } };
}
/* What a list of trainees is told of the names (reportAll): how many, and when. Each wrong name is in one trainee's report. */
const namingCounts = (N) => (N ? { at: N.at, checked: N.checked, named: N.named, wrong: N.wrong, wrongFiles: N.wrongFiles, wrongFolders: N.wrongFolders, unscored: N.unscored } : null);
/* File names as a rubric row for Day n: one item per name that counts on that day, every one weighing the same. A
   name that is listed but not charged (`scored: false`) is left out, so it can't lower the row; with nothing left
   to charge the row is whole. */
function namingRow(N, n) {
  const items = (N && N.days[n]) || [], counted = items.filter((x) => x.ok || x.scored);
  const row = gradeRow("File names", NAMING_POINTS, counted);
  if (!counted.length && items.length) row.got = NAMING_POINTS;
  // one line for the row (each wrong name, with the name it should have, is in the naming report itself)
  if (!items.length) row.notes = ["🏷 None of this day's files is on the drive yet, so there is no name to check."];
  else if (row.notes.length) row.notes = [`${row.notes[0]}${row.notes.length > 1 ? ` ${row.notes.length - 1} more name${row.notes.length === 2 ? " isn't" : "s aren't"} the firm's way: each one is listed under 🏷 File names.` : ""}`];
  row.wrong = counted.filter((x) => !x.ok).length;
  return row;
}
/* The convention as the page is told it: the pattern, its parts, the Types, the labels, an example Case ID, what a
   day's grade gives it, and what this check can and can't see. Never anything of a trainee's but their Case ID. */
function namingRule(rec) {
  return {
    pattern: FILE_NAME_PATTERN, parts: NAME_PARTS, client: NAME_CLIENT,
    types: Object.fromEntries(FILE_CATEGORIES.map((c) => [c, fileType(c)])),
    labels: NAME_LABELS, exampleCase: NAME_EXAMPLE_CASE, caseId: rec ? driveCaseId(rec) : "",
    points: NAMING_POINTS, of: NAMING_OF,
    ofDay: NAMING_OF_DAY,   // what the Worker itself grades each day: on Day 5 the names are 12 of 48, not of 60
    sees: "Every file in your Backup Drive folder (the copies of what you file in the CMS, ☁️ Add to GDrive copies, the colleague's invoice, anything you put there yourself) and the firm's folders, wherever in it you have moved or renamed them.",
    blind: "Anything outside your Backup Drive folder: the platform reads only the folder you linked. Keep every case document in it, named the same way.",
  };
}

/* A one-page PDF with a few lines of text: the colleague's misfiled invoice for Day 2's drill. */
function tinyPdf(lines) {
  const esc = (t) => String(t).replace(/[^\x20-\x7e]/g, "-").replace(/([\\()])/g, "\\$1");
  const text = lines.map((t, i) => `BT /F1 ${i ? 12 : 16} Tf 60 ${740 - i * 26} Td (${esc(t)}) Tj ET`).join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${text.length} >>\nstream\n${text}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const at = objs.map((o, i) => { const off = out.length; out += `${i + 1} 0 obj\n${o}\nendobj\n`; return off; });
  const xref = out.length;
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((o) => String(o).padStart(10, "0") + " 00000 n \n").join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return enc.encode(out);
}

/* One file into one of the trainee's folders (multipart upload). */
async function driveUpload(env, id, rec, parentId, name, mime, bytes, description) {
  const boundary = "lsh" + crypto.randomUUID().replace(/-/g, "");
  const meta = JSON.stringify({ name, parents: [parentId], description });
  const head = enc.encode(`--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${boundary}\r\nContent-Type: ${mime}\r\n\r\n`);
  const tail = enc.encode(`\r\n--${boundary}--`);
  const raw = new Uint8Array(head.length + bytes.length + tail.length);
  raw.set(head, 0); raw.set(bytes, head.length); raw.set(tail, head.length + bytes.length);
  return drive(env, id, rec, "POST", DRIVE_UPLOAD, { raw, type: `multipart/related; boundary=${boundary}` });
}

/* Everything in the trainee's linked folder and not trashed, at any depth: {files, folders, walk}, each
   {id: {name, parent, created, …}} (worker-drive-walk.js: bounded by a visited set, a folder ceiling and the run's
   request budget, carried on next run when cut short). (The service account sees only what is shared with it, and
   this reads only that folder.) */
async function driveList(env, id, rec, opts) {
  return walkDrive(env, { drive, driveMessage, kv: kvOf(env) }, id, rec, Object.assign({ rootName: rec.rootName || DRIVE_ROOT }, opts || {}));
}

/* The Drive as it is now: where each course document's copy sits, and the folders. */
async function driveSnapshot(env, id, rec, listed) {
  const { files, folders } = listed || await driveList(env, id, rec);   // (🔎 the listing driveFind just took, when there is one)
  const pathOf = {};
  Object.entries(rec.folders || {}).forEach(([p, fid]) => { if (folders[fid]) pathOf[fid] = p; });
  const homeOf = homeFinder(folders, rec);   // 📂 a file is in the firm's folder nearest above it, at any depth
  const where = (fid) => (files[fid] ? { id: fid, name: files[fid].name, created: files[fid].created, path: homeOf(files[fid].parent) } : null);
  // a course document's copies, newest first; the first one still in the Drive is the one that counts
  // (🔎 and the course documents the trainee filed by hand, worker-drive-found.js: only one that is credited, and one
  // known for certain before any reading of it, so a file read by its name or Type never stands in for, nor hides
  // the folder of, the document's own file)
  const copyOf = (docId) => {
    const sure = (s) => (s.by == null || knownFor(s) ? 0 : 1);
    const all = (rec.saved || []).concat((rec.handFiled || []).filter(credited)).filter((s) => s.docId === docId && s.id)
      .sort((a, b) => sure(a) - sure(b) || String(b.at).localeCompare(String(a.at)));
    for (const s of all) { const w = where(s.id); if (w) return w; }
    return null;
  };
  // a file read as that document whose bytes aren't the course's file of it (never credited): said, so the trainee knows
  const readingOf = (docId) => { for (const h of rec.handFiled || []) if (h && h.docId === docId && h.id && !credited(h)) { const w = where(h.id); if (w) return w; } return null; };
  const clientParent = folders[(rec.folders || {})[CLIENT_FOLDER]] ? folders[rec.folders[CLIENT_FOLDER]].parent : "";
  return { files, folders, pathOf, homeOf, where, copyOf, readingOf, clientInPlace: !!clientParent && clientParent === (rec.folders || {})["01 Clients"] };
}

/* One rubric row: {label, max, got, notes:[what is wrong, in words]} */
function gradeRow(label, max, items) {
  const done = items.filter((x) => x.ok).length;
  return { label, max, got: items.length ? Math.floor((max * done) / items.length) : 0, notes: items.filter((x) => !x.ok).map((x) => x.why) };
}
/* A row made of parts that weigh the same however many items each holds (the final audit: a missing client folder
   must cost as much as a missing document, not one sixtieth of the row). An empty part counts as done. */
function gradeParts(label, max, parts) {
  const ratio = parts.reduce((t, items) => t + (items.length ? items.filter((x) => x.ok).length / items.length : 1), 0) / parts.length;
  return { label, max, got: Math.floor(max * ratio + 1e-9), notes: [].concat(...parts.map((items) => items.filter((x) => !x.ok).map((x) => x.why))) };
}
/* Each of these documents in its folder: one item per document. */
function placed(S, docIds, extra) {
  return docIds.map((d) => {
    const [kind, label] = DRIVE_DOC[d], home = DRIVE_HOMES[kind], c = S.copyOf(d);
    const r = !c && S.readingOf && S.readingOf(d);
    if (r) return { ok: false, why: `"${clip(r.name, 80)}" is read as ${label}, but it isn't the course's file of it: back up the course's own file in ${shortPath(home)}.` };
    if (!c) return { ok: false, why: `${label} isn't on the drive: file it in the CMS so its copy lands in ${shortPath(home)}.` };
    if (c.path !== home) return { ok: false, why: `${label} is in ${c.path == null ? "a folder outside the firm's structure" : shortPath(c.path) || "the drive's top folder"}; it belongs in ${shortPath(home)}.` };
    const more = extra && extra(d, c);
    return more || { ok: true };
  });
}
/* Every filed document has a copy on the drive: backed up of filed. */
function backedUp(S, filed) {
  const list = filed.filter((d) => DRIVE_DOC[d]);
  return list.map((d) => S.copyOf(d) ? { ok: true } : { ok: false, why: `${DRIVE_DOC[d][1]} is filed in the CMS but not on the drive.` });
}
const lastCheck = (rec) => (rec.checkLog || [])[(rec.checkLog || []).length - 1] || null;
function cleanCheck(rec, since) {
  const c = lastCheck(rec);
  if (!c) return { ok: false, why: "✓ Check my drive hasn't been run yet." };
  if (since && c.at < since) return { ok: false, why: "Run ✓ Check my drive again: the last check was before today's work." };
  if ((c.missing || []).length) return { ok: false, why: `The last ✓ Check my drive found ${c.missing.length} folder${c.missing.length === 1 ? "" : "s"} missing.` };
  return { ok: true };
}

/* 📐 The four measures each day's Backup Drive grade is also given in (the Scorecard shows them beside the score):
   compliance (everything filed in the CMS is backed up, and the drive is confirmed with ✓ Check my drive), attention to
   detail (the misfile caught, versions labeled SUPERSEDED and DRAFT, the missing folder noticed), organization (each
   document in its folder, the structure kept whole) and naming convention (every file named the firm's way). */
const DRIVE_DIMS = {
  "Backup matches the CMS": "compliance", "Drive confirmed": "compliance", "Final audit": "compliance",
  "Misfile corrected": "detail", "Superseded versions": "detail", "Demand Package placed": "detail", "Missing folder found": "detail", "Superseded itemization": "detail",
  "Documents backed up": "organization", "Papers backed up": "organization", "Litigation file backed up": "organization", "Folder restored": "organization", "Lien papers backed up": "organization",
  "File names": "naming" };
/* The Case Flow days a trainee has reached (their saved progress, "day-progress": day ids 12–15 are Days 2–5): a day
   reached is graded every night whether or not anything of it is on the drive yet (nothing there scores what it earns: 0). */
async function daysReached(env, id) {
  try {
    const p = JSON.parse((await kvOf(env).get(`progress:${id}`)) || "null");
    const dp = (p && p.data && p.data["day-progress"]) || {};
    return [2, 3, 4, 5].filter((n) => dp[10 + n] && typeof dp[10 + n] === "object");
  } catch (e) { return []; }
}
/* The automated rows of each day's rubric, from the Drive. `filed` is every course document filed in the CMS. */
function gradeDay(n, rec, S, filed, N, extra) {
  const rows = [], drills = rec.drills || {};
  const lastPut = (ids) => (rec.saved || []).filter((s) => ids.includes(s.docId)).reduce((m, s) => (s.at > m ? s.at : m), "");
  if (n === 2) {
    // the pre-demand Backup Audit (d2-drive): backed up equals filed, the corrected versions current, the replaced ones
    // labeled SUPERSEDED with the replacing date, the demand drafts in 05 labeled DRAFT. (The colleague's misfiled
    // invoice, drills[2], is the Records and Bills side exercise's: its name still counts on Day 2's File names row.)
    rows.push(gradeRow("Backup matches the CMS", 20, backedUp(S, filed).concat(filed.length ? [] : [{ ok: false, why: "Nothing is filed in the CMS yet." }])));
    const sup = SUPERSEDED_BY;
    rows.push(gradeRow("Superseded versions", 16, placed(S, ["RS72", "RS73", "RS95", "RS26", "RS94"], (d, c) => sup[d] && !SUPERSEDED_OK(c.name)
      ? { ok: false, why: `${DRIVE_DOC[d][1]} is still called "${clip(c.name, 80)}": keep it beside ${DRIVE_DOC[sup[d]][1]}, renamed with SUPERSEDED and that version's date.` } : null)));
    rows.push(gradeRow("Demand Package placed", 12, placed(S, ["RS33", "RS66"], (d, c) => /draft/i.test(c.name) ? null
      : { ok: false, why: `${DRIVE_DOC[d][1]} is called "${clip(c.name, 80)}": label it DRAFT.` }).concat([cleanCheck(rec, lastPut(DRIVE_DAY_DOCS[2]))])));
  } else if (n === 3) {
    // the lien file behind the reductions (d3-drive): each lien's papers in their folders, Peach State's interim
    // itemization kept beside the corrected one and labeled SUPERSEDED, backed up equals filed and a clean check
    rows.push(gradeRow("Lien papers backed up", 20, placed(S, DRIVE_DAY_DOCS[3])));
    const sup = SUPERSEDED_BY;
    rows.push(gradeRow("Superseded itemization", 16, placed(S, ["RS91", "RS90"], (d, c) => sup[d] && !SUPERSEDED_OK(c.name)
      ? { ok: false, why: `${DRIVE_DOC[d][1]} is still called "${clip(c.name, 80)}": keep it beside ${DRIVE_DOC[sup[d]][1]}, renamed with SUPERSEDED and that version's date.` } : null)));
    const backed = backedUp(S, filed);
    rows.push(gradeParts("Drive confirmed", 12, [backed.length ? backed : [{ ok: false, why: "Nothing is filed in the CMS yet." }], [cleanCheck(rec, lastPut(DRIVE_DAY_DOCS[3]))]]));
  } else if (n === 4) {
    const drill = liensDrill(rec), found = drill.missingAt != null;   // 🗂 kept for good, not only in the logs
    rows.push(gradeRow("Missing folder found", 12, [found ? { ok: true } : { ok: false, why: "No ✓ Check my drive has reported 06 Liens & Reimbursement missing: delete it in Google Drive (the drill), then run the check." }]));
    const back = found && drill.restoredAt != null, after = back && drill.cleanAt != null;
    rows.push(gradeRow("Folder restored", 16, [back ? { ok: true } : { ok: false, why: "06 Liens & Reimbursement hasn't been put back with 🔁 Put the missing folders back." },
      after ? { ok: true } : { ok: false, why: "Run ✓ Check my drive again after putting it back, until nothing is missing." }]));
    rows.push(gradeRow("Papers backed up", 20, placed(S, DRIVE_DAY_DOCS[4]).concat(backedUp(S, filed))));
  } else if (n === 5) {
    rows.push(gradeRow("Litigation file backed up", 16, placed(S, DRIVE_DAY_DOCS[5])));
    // An empty part is no part done here: nothing filed, nothing on the drive or a label's document missing earns nothing
    // (each document on the drive, backed up or filed by hand, is checked in its folder; and each label on its document)
    const backed = backedUp(S, filed);
    const homes = Object.keys(DRIVE_DOC).map((d) => [d, S.copyOf(d)]).filter(([, c]) => c)
      .map(([d, c]) => c.path === DRIVE_HOMES[DRIVE_DOC[d][0]] ? { ok: true } : { ok: false, why: `${DRIVE_DOC[d][1]} is out of its folder.` });
    const labeled = Object.keys(LABEL_DOCS).map((d) => { const c = S.copyOf(d), word = LABEL_DOCS[d];
      return !c ? { ok: false, why: `${DRIVE_DOC[d][1]} isn't on the drive to be labeled ${word}.` } : new RegExp(word, "i").test(c.name) ? { ok: true } : { ok: false, why: `${DRIVE_DOC[d][1]} isn't labeled ${word}.` }; });
    rows.push(gradeParts("Final audit", 20, [
      backed.length ? backed : [{ ok: false, why: "Nothing is filed in the CMS yet." }],
      homes.length ? homes : [{ ok: false, why: "No course document is on the drive yet." }],
      labeled,
      [S.clientInPlace ? { ok: true } : { ok: false, why: "Doe-John isn't under 01 Clients: leave the client folder where it is in the training drive." }, cleanCheck(rec, lastPut(DRIVE_DAY_DOCS[5]))],
    ]));
  }
  const names = namingRow(N, n);   // 🏷 the names that count on this day: its own documents', and on the latest day whatever belongs to none
  (extra || []).forEach((r) => rows.push(r));   // 📂 the day's filings (worker-drive-filings.js), before the names row
  rows.push(names);
  const max = rows.reduce((t, r) => t + r.max, 0), got = rows.reduce((t, r) => t + r.got, 0);
  let score = max ? Math.round((100 * got) / max) : 0;
  if (score >= 100 && rows.some((r) => r.got < r.max)) score = 99;   // never 100% while a row isn't whole
  // 📐 the four measures of a Case Manager's file keeping, each from the rows that show it (DRIVE_DIMS)
  const dims = {};
  rows.forEach((r) => { const k = r.dim || DRIVE_DIMS[r.label]; if (!k) return; const x = dims[k] = dims[k] || { got: 0, max: 0 }; x.got += r.got; x.max += r.max; });
  Object.keys(dims).forEach((k) => { dims[k] = dims[k].max ? Math.round((100 * dims[k].got) / dims[k].max) : null; });
  // `names`: the File names row by itself, so the Scorecard and the Batch Sheet can say a lower score is the names';
  // `issues`: what to put right, the 🏷 note first (a list cut short must not be the one that drops it)
  const issues = names.notes.concat(...rows.slice(0, -1).map((r) => r.notes)).slice(0, 6).map((x) => clip(x, 320));
  return { score, passed: score >= DRIVE_PASS, rows, dims, names: { got: names.got, max: names.max, wrong: names.wrong }, issues, at: new Date().toISOString() };
}
/* A day is graded once the trainee has started it: one of its documents on the drive, or its drill begun. `docs`: the
   course's documents (courseDocs), so a document the course opens on an earlier day never starts a later one
   (startsDay: RS13 opens on Day 1, so backing it up then doesn't start Day 3; that day waits for daysReached). */
function dayStarted(n, rec, docs) {
  if ((rec.saved || []).concat(rec.handFiled || []).some((s) => DRIVE_DAY_DOCS[n].includes(s.docId) && knownFor(s) && startsDay(docs, s.docId, n))) return true;   // (🔎 or filed by hand, known for certain)
  if (n === 2 && rec.drills && rec.drills[2]) return true;
  if (n === 4 && liensDrill(rec).missingAt != null) return true;
  return false;
}
async function driveGrade(env, id, rec, filed, listed) {
  rec.grades = rec.grades || {};
  keepLiensDrill(rec);   // 🗂 a record from before the drill was kept: kept now, from its logs or its Day 4 grade, before that is regraded
  // 🔎 one listing of the drive: the folders and documents made and filed by hand are found in it (worker-drive-found.js)
  listed = listed || listedOf(rec) || await driveFind(env, driveWorkDeps(), id, rec);
  const reached = await daysReached(env, id), docs = await courseDocs(env, driveWorkDeps());
  const days = [2, 3, 4, 5].filter((n) => dayStarted(n, rec, docs) || reached.includes(n));
  // 📂 a drive not read to the end (cut short by the budget) is never graded as if it were: the last grades stand
  if (listed.walk && listed.walk.reason === "budget") { await driveWrite(env, id, rec); return rec.grades; }
  // Day 1's documents are on the drive before any later day starts, and their names are read all the same
  // (📂 and Day 1's filings are graded from the start: the snapshot is always read)
  {
    const S = await driveSnapshot(env, id, rec, listed);
    const N = driveNaming(rec, S, days);   // from the snapshot: no request of its own
    rec.naming = N.report;
    const F = await dayFilings(env, { kv: kvOf(env), homes: DRIVE_HOMES }, id, rec, S, N, days);   // 📂 each day's filings
    if (F.one) rec.grades[1] = F.one;
    days.forEach((n) => { rec.grades[n] = F.grade(n, (extra) => gradeDay(n, rec, S, filed, N, extra)); });
  }
  rec.gradedAt = new Date().toISOString();
  await driveWrite(env, id, rec);
  await walkSettled(kvOf(env), id, listed.walk);   // 📂 a reading finished over several runs, graded: done with
  return rec.grades;
}
/* The course documents a trainee has filed in the CMS, from their saved progress (doc-filing). */
async function filedFromProgress(env, id) {
  try {
    const p = JSON.parse((await kvOf(env).get(`progress:${id}`)) || "null");
    const log = (p && p.data && p.data["doc-filing"]) || {};
    return Object.keys(log).filter((k) => log[k] && log[k].filed);
  } catch (e) { return []; }
}
const cleanFiled = (list) => (Array.isArray(list) ? list : []).filter((x) => typeof x === "string" && /^[A-Za-z0-9_-]{1,40}$/.test(x)).slice(0, 400);

/* ---------- 🕘 automatic Time In (js/checkin.js; read by the Training Portal /attendance.html) ----------
   A trainee's course calls /api/checkin on their first visit each day (Eastern time). The first call records
   checkin:<YYYY-MM-DD>:<id> = {timeIn, at, name, batch, training}, with the same in its KV metadata
   ({t, at, n, b, tr}) so the LSH Training Portal reads a whole day from one key list; kept 40 days. Each
   trainee has their own key, so a room signing in at once never overwrites one another. The attendance
   tab shows it until a trainer sets a Time In, and the Google Sheet gets it through the portal. */
function etNow(d) {
  const p = new Intl.DateTimeFormat("en-CA", { timeZone: "America/New_York", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(d);
  const g = (t) => (p.find((x) => x.type === t) || {}).value;
  return { date: `${g("year")}-${g("month")}-${g("day")}`, time: `${g("hour")}:${g("minute")}` };
}
async function checkIn(kv, id, training) {
  const now = new Date(), et = etNow(now), key = `checkin:${et.date}:${id}`;
  const had = JSON.parse((await kv.get(key)) || "null");
  if (had) return { ok: true, date: et.date, timeIn: had.timeIn, already: true };
  const rec = JSON.parse((await kv.get(`trainee:${id}`)) || "null");
  if (!rec || rec.approved !== true || rec.archived) return { ok: false, error: "Not an approved trainee" };
  const v = { timeIn: et.time, at: now.toISOString(), name: String(rec.name || id).slice(0, 80), batch: String(rec.batch || "").slice(0, 24), training: String(training || "").slice(0, 160) };
  await kv.put(key, JSON.stringify(v), { expirationTtl: 40 * 86400, metadata: { t: v.timeIn, at: v.at, n: v.name, b: v.batch, tr: v.training } });
  return { ok: true, date: et.date, timeIn: v.timeIn };
}

/* ---------- documents in R2 ---------- */
// The document-heavy folders (decks/, documents/) are served from R2: the DOCUMENTS binding,
// bucket lshtraining, under courses/cm/ (uploaded by .github/workflows/r2-docs.yml on every push to main).
// wrangler.json's assets.run_worker_first sends these paths through the Worker. A file that isn't in R2
// (not uploaded yet, or no DOCUMENTS binding) still comes from the Worker's static assets, as before.
const R2_DOCS = "courses/cm";
const R2_DOC_DIRS = ["/decks/", "/documents/"];
async function docFromR2(env, request, path) {
  if (!env.DOCUMENTS || (request.method !== "GET" && request.method !== "HEAD") || !R2_DOC_DIRS.some((d) => path.startsWith(d))) return null;
  try {
    const obj = await env.DOCUMENTS.get(R2_DOCS + decodeURIComponent(path), { onlyIf: request.headers, range: request.headers });
    if (!obj) return null;
    const h = new Headers();
    obj.writeHttpMetadata(h);
    h.set("ETag", obj.httpEtag);
    h.set("Accept-Ranges", "bytes");
    // The browser may keep a copy but re-checks it (a cheap 304), so an updated document shows at once.
    h.set("Cache-Control", "no-cache");
    if (!("body" in obj)) {
      // A failed precondition: If-None-Match / If-Modified-Since mean "you already have it" (304); a failed
      // If-Match / If-Unmodified-Since means the copy the client holds is stale (412), never a 304.
      const q = request.headers, ifMatch = q.get("If-Match");
      const matchFailed = ifMatch && ifMatch.trim() !== "*" && !ifMatch.split(",").map((t) => t.trim().replace(/^W\//, "")).includes(obj.httpEtag.replace(/^W\//, ""));
      const freshness = q.has("If-None-Match") || q.has("If-Modified-Since");
      return new Response(null, { status: matchFailed || !freshness ? 412 : 304, headers: h });
    }
    let status = 200;
    if (obj.range && request.headers.has("Range")) {
      const r = obj.range;
      const start = r.suffix !== undefined ? Math.max(0, obj.size - r.suffix) : r.offset || 0;
      const len = r.suffix !== undefined ? obj.size - start : r.length !== undefined ? r.length : obj.size - start;
      h.set("Content-Range", `bytes ${start}-${start + len - 1}/${obj.size}`);
      h.set("Content-Length", String(len));
      status = 206;
    } else h.set("Content-Length", String(obj.size));
    return new Response(request.method === "HEAD" ? null : obj.body, { status, headers: h });
  } catch (e) {
    return null; // R2 unavailable or a bad path: fall back to the static assets
  }
}

/* 🤖 The AI check: one small grading, sent as a trainee's is → {ok, via, host, key, status, ms, model, error, claude}.
   Run every 2 hours by the cron (scheduled) and by a trainer's 🤖 Run it now; each result is kept (cm:ai-check:last,
   with the day's runs in cm:ai-check:day), so ⚙ Settings shows the latest without running it again. */
const AI_CHECK_LAST = "ai-check:last", AI_CHECK_DAY = "ai-check:day";
async function aiCheckRun(env) {
  const via = gatewayOn(env) ? "gateway" : geminiKeyNames(env).length ? "gemini" : "none", cMark = claudeMark();
  let host = ""; try { host = via === "gateway" ? new URL(String(env.PORTAL_URL || "https://cm-training-activity.pages.dev")).host : ""; } catch (e) { host = String(env.PORTAL_URL || ""); }
  if (via === "none" && !claudeOn(env)) return ({ ok: false, via, error: "No AI is set up on this Worker: add ANTHROPIC_API_KEY (Claude), AI_GATEWAY_SECRET (the Portal's AI gateway) or GEMINI_API_KEY in Cloudflare." });
  const t0 = Date.now(), mark = refusalMark();
  const res = await callGemini(env, JSON.stringify({ model: "gemini", feature: "grading", max_tokens: 128, messages: [{ role: "user", content: 'A connection check from the Case Management course. Reply with only this JSON object: {"ok": true}' }] }), "ai-check");
  const b = await res.json().catch(() => ({}));
  const text = (((b.content || [])[0]) || {}).text || "";
  // 🤖 Claude answered (worker-claude.js); or it failed, and what follows says what answered instead, with claude: {model, status, reason}
  if (b.provider === "anthropic") return ({ ok: res.ok && !!text, via: "anthropic", status: res.status, ms: Date.now() - t0, model: b.model || "", error: text ? "" : "Claude gave no answer." });
  const claude = claudeOn(env) ? Object.assign({ model: claudeModel(env) }, claudeFailure(cMark) || { reason: "no answer" }) : undefined;
  const key = via === "gateway" ? await keyPrint(env.AI_GATEWAY_SECRET) : null, refusedNow = via === "gateway" ? lastRefusal(mark) : null;
  if (refusedNow && res.ok && text) return ({ ok: false, via, host, key, fallback: true, status: refusedNow.status, ms: Date.now() - t0, model: b.model || "", error: `Portal AI gateway: Not allowed (${refusedNow.status}). Grading carries on with this site's own Gemini keys for now.`, claude });
  return ({ ok: res.ok && !!text, via, host, key, status: res.status, ms: Date.now() - t0, model: b.model || "", error: res.ok && text ? "" : String((b.error && (b.error.message || b.error)) || b.error || "The AI gave no answer (" + res.status + ")."), claude });
}
async function aiCheckSave(env, r, by) {
  const out = Object.assign({}, r, { at: new Date().toISOString(), by });
  const kv = kvOf(env);
  try {
    await kv.put(AI_CHECK_LAST, JSON.stringify(out));
    const day = out.at.slice(0, 10), prev = JSON.parse((await kv.get(AI_CHECK_DAY)) || "null");
    const runs = prev && prev.day === day ? prev.runs : [];
    runs.push({ at: out.at, ok: !!out.ok, by, via: out.via || "", error: String(out.error || "").slice(0, 200) });
    await kv.put(AI_CHECK_DAY, JSON.stringify({ day, runs: runs.slice(-24) }));   // (a count to show: two runs at the same moment may keep one)
  } catch (e) {}
  return out;
}
async function aiCheckLatest(env) {
  try { const kv = kvOf(env); return { last: JSON.parse((await kv.get(AI_CHECK_LAST)) || "null"), day: JSON.parse((await kv.get(AI_CHECK_DAY)) || "null") }; } catch (e) { return { last: null, day: null }; }
}

export default {
  async fetch(request, env0) {
    const env = await editionEnv(request, env0);
    const kv = kvOf(env);
    try {
      const url = new URL(request.url);
      const path = url.pathname;
      const secure = !!adminPass(env);
      if (path === "/blueprint.pdf") {
        // The Platform Blueprint PDF, rebuilt automatically by the portal after each update (trainee-safe content).
        const raw = kv ? await kv.get("blueprint:pdf") : null;
        if (!raw) return new Response("The Platform Blueprint hasn't been generated yet — an admin opening the portal builds it automatically within a minute.", { status: 404, headers: { "Content-Type": "text/plain" } });
        const { b64, build } = JSON.parse(raw);
        const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
        return new Response(bin, { headers: { "Content-Type": "application/pdf", "Content-Disposition": `inline; filename="LSH_CM_Platform_Blueprint_${build}.pdf"`, "Cache-Control": "no-cache" } });
      }
      if (path === "/version" || path === "/api/version") {
        // Diagnostic: shows which portal build is actually deployed.
        const page = await env.ASSETS.fetch(new Request(new URL("/", request.url)));
        const html = await page.text();
        const m = html.match(/APP_BUILD = "([^"]+)"/);
        // Changes on every Cloudflare deploy; open pages use it to pick up a new version.
        const deployment = (env.CF_VERSION_METADATA && env.CF_VERSION_METADATA.id) || "unknown";
        return new Response(`Portal build deployed: ${m ? m[1] : "unknown (old index.html — no build tag)"}\nDeployment: ${deployment}\nWorker: secure-mode worker.js\nSecure mode: ${adminPass(env) ? "ON" : "OFF"}\nAdmin password: ${adminPassStatus(env)}\nBackup Drive (Google): ${driveConfigNote(env)}\nAI provider: ${gatewayOn(env) ? "the Main Portal's AI gateway (AI_GATEWAY_SECRET is set: every AI call goes there, Claude first)" : geminiKeyNames(env).length ? "Google Gemini (this Worker's own keys; set AI_GATEWAY_SECRET to use the Portal's gateway)" : "none — add GEMINI_API_KEY or AI_GATEWAY_SECRET"}\n`, { headers: { "Content-Type": "text/plain", "Cache-Control": "no-store" } });
      }
      if (!path.startsWith("/api/")) {
        // (asked without the browser's validators, so a page comes back whole, to be stamped, never as a bare 304)
        const plain = new Headers(request.headers); plain.delete("If-None-Match"); plain.delete("If-Modified-Since");
        const res = (await docFromR2(env, request, path)) || (await env.ASSETS.fetch(new Request(request, { headers: plain })));
        const type = res.headers.get("Content-Type") || "";
        if (!type.includes("text/html")) return res;
        const h = new Headers(res.headers);
        if (path === "/report.html" || path === "/report") { h.set("X-Robots-Tag", "noindex, nofollow"); h.set("Referrer-Policy", "no-referrer"); }   // 🔗 the shared report page (js/cm-rankings.js)
        h.delete("Content-Length"); h.delete("ETag");
        if (res.status !== 200) { h.set("Cache-Control", "no-cache, no-store, must-revalidate"); return new Response(res.body, { status: res.status, headers: h }); }
        // 🔖 every local script and stylesheet gets ?v=<its content fingerprint> (stampAssets): nobody writes a version by hand.
        // The stamped page has its own ETag (the deployment and the page's own fingerprint), so a browser revalidates it
        // every time (no-cache) and an unchanged page is a 304, not 1.4 MB again; with no deployment id (a local run), no-store.
        const deploy = env.CF_VERSION_METADATA && env.CF_VERSION_METADATA.id, pageTag = String(res.headers.get("ETag") || "").replace(/^W\//, "").replace(/[^A-Za-z0-9]/g, "");
        const etag = deploy && pageTag ? `"${String(deploy).replace(/[^A-Za-z0-9-]/g, "")}-${pageTag}"` : "";
        if (etag) {
          h.set("Cache-Control", "no-cache"); h.set("ETag", etag);
          const inm = request.headers.get("If-None-Match") || "";
          if (inm.split(",").map((x) => x.trim().replace(/^W\//, "")).includes(etag)) { h.delete("Content-Type"); return new Response(null, { status: 304, headers: h }); }
        } else h.set("Cache-Control", "no-cache, no-store, must-revalidate");
        return new Response(await stampAssets(env, request, await res.text()), { status: 200, headers: h });
      }
      if (request.method !== "POST") return json({ error: "POST only" }, 405);
      if (!kv && path.startsWith("/api/storage")) return json({ error: "LSH_KV namespace is not bound on this Worker." }, 500);

      /* ---------- auth ---------- */
      if (path === "/api/auth/status") return json({ secure, portalOnly: portalOnly(env), portalSecret: !!portalSecret(env) });
      if (path === "/api/auth/admin") {
        if (!secure) return json({ error: "not-configured" }, 501);
        const { passphrase } = await bodyOf(request);
        await new Promise((r) => setTimeout(r, 400)); // slow down guessing
        // 🔒 and stop it: ADMIN_FAILS wrong passwords from one address refuse it for ADMIN_LOCK_S (adminfail:<ip>, counted
        // only on a failure, so a trainer's sign-in writes nothing unless it clears a count; it expires by itself)
        const failKey = `adminfail:${String(request.headers.get("CF-Connecting-IP") || "unknown").slice(0, 64)}`;
        const fails = kv ? (Number(await kv.get(failKey)) || 0) : 0;
        if (fails >= ADMIN_FAILS) return new Response(JSON.stringify({ error: ADMIN_LOCK_MSG, code: "admin-locked" }), { status: 429, headers: Object.assign({ "Retry-After": String(ADMIN_LOCK_S) }, JSON_HEADERS) });
        const given = normPass(passphrase), want = normPass(adminPass(env));
        if (!given || !want || !safeEqual(given, want)) {
          if (kv) await kv.put(failKey, String(fails + 1), { expirationTtl: ADMIN_LOCK_S });
          return json({ error: "Incorrect password" }, 401);
        }
        if (fails) await kv.delete(failKey);
        return json({ token: await makeToken(env, "a", "admin", SESSION_IDLE_HOURS) });
      }
      // The trainee's session for a name + batch: their record id (new or legacy form) and token.
      // (resolveTrainee: the uid index, the name + batch ids, a merged:<id> redirect; `id` is a session being renewed, which
      // stays on its own record when the name + batch name it, or when it is the record they resolve to or merged into)
      const traineeSession = async (name, batch, id, uid) => {
        const { newId, rawId, altId, legacyId } = candidateIds(name, batch), named = [newId, rawId, altId, legacyId];
        let { chosen, existing, foreign } = await resolveTrainee(kv, name, batch, uid);
        // (the only record this name + batch build carries another Portal account's id: never opened for this one)
        if (foreign && !id) return json({ error: "This name and Batch ID already belong to another LSH Training Portal account here, so we can't open them for yours. Please ask your trainer to check your account (🛠 Account Repair), then open the program again from the LSH Training Portal.", code: "portal-uid-mismatch" }, 409);
        if (id && id !== chosen) {
          if (named.includes(id)) {
            chosen = id; existing = await kv.get(`trainee:${id}`);
            // 👥 a duplicate account a trainer merged (📋 Batch Sheet → 👥 Duplicate accounts): merged:<id> = {into} is left, so
            // the sign-in opens the account it was merged into instead of starting a new, empty one (or a recreated stale one)
            const t = await mergedInto(kv, id); if (t && t.id !== id) { chosen = t.id; existing = t.raw; }
          } else if (((await mergedInto(kv, id)) || {}).id !== chosen) return json({ error: "Name/batch don't match this session" }, 403);
        }
        if ((await blockedIds(env, true))[chosen]) return json({ error: BLOCK_MSG, code: "access-offboarded" }, 403);
        return json({ id: chosen, token: await makeToken(env, "t", chosen, TRAINEE_SESSION_HOURS), existing: existing ? JSON.parse(existing) : null, batch: canonicalBatch(batch) || String(batch || "").trim() });
      };
      if (path === "/api/auth/trainee") {
        if (!secure) return json({ error: "not-configured" }, 501);
        const { name, batch, id } = await bodyOf(request);
        if (!name || !batch) return json({ error: "Name and batch are required" }, 400);
        const { newId, rawId, altId, legacyId } = candidateIds(name, batch);
        let own = null, ownUid = "", redirected = false;
        if (portalOnly(env)) {
          // Trainees come in through the LSH Training Portal (/api/auth/portal). A name + batch typed here is
          // accepted only to renew the session of a trainee who is already signed in on this device: the token's own id,
          // or the id the name + batch resolve to through a merged:<id> or uid:<portalUid> redirect (resolveTrainee), which
          // is what the Portal's sign-in just opened for a merged or redirected trainee.
          own = await readTraineeTokenGrace(env, request);
          if (own && ![newId, rawId, altId, legacyId].includes(own.id)) {
            ownUid = await uidOf(kv, own.id);
            const r = await resolveTrainee(kv, name, batch, ownUid);
            if (own.id !== r.chosen && ((await mergedInto(kv, own.id)) || {}).id !== r.chosen) own = null; else redirected = true;
          }
          if (!own) return json({ error: "portal-required" }, 403);
        }
        // A new registration has to give the Batch ID in its one form: B + the date the batch started (MMDDYY).
        // Someone whose records are already here keeps signing in with the Batch ID they registered under.
        if (!canonicalBatch(batch) && !redirected) {
          const known = (await Promise.all([newId, rawId, legacyId].map(k => kv.get(`trainee:${k}`)))).some(Boolean);
          if (!known) return json({ error: "batch-format" }, 400);
        }
        // Under single sign-on the renewal is for the record the trainee is already signed in to, never a
        // same-named trainee's: the id in the body is ignored.
        return traineeSession(name, batch, portalOnly(env) ? own.id : id, ownUid);
      }
      if (path === "/api/auth/portal") {
        // The Main Portal's sign-in: a signed ticket carries who the trainee is (their name and batch as registered there).
        if (!portalOnly(env)) return json({ error: "not-configured" }, 501);
        // Single sign-on is on, but this Worker has no PORTAL_SSO_SECRET, so no ticket can be checked and nobody
        // can be signed in. Say which setting is missing rather than letting it read as an expired link.
        if (!portalSecret(env)) return json({ error: "This program isn't connected to the LSH Training Portal yet. Please tell your administrator: PORTAL_SSO_SECRET needs to be set on this program's Worker, to the same value as the Portal's.", code: "portal-secret-missing" }, 503);
        const { ticket } = await bodyOf(request);
        const why = {};
        const who = await readPortalTicket(env, ticket, why);
        if (!who) return json({ error: why.r === "signature"
          ? "The LSH Training Portal couldn't be verified (code: bad-signature). Please tell your administrator: the Portal and this program need the same sign-in secret."
          : why.r === "audience" ? "This sign-in link was made for another program or tool. Open this program from the LSH Training Portal's Training Directory."
          : "This sign-in link has expired. Open the program again from the LSH Training Portal.", code: why.r || "format" }, 401);
        // Every Portal ticket works once (a trainee's, a trainer's and the Sign-in check's), so a copy of the link (browser
        // history, a forwarded URL) can't sign anyone in again inside its 5 minutes.
        if (!(await useTicketOnce(env, kv, ticket))) return json({ error: "This sign-in link was already used. Open the program again from the LSH Training Portal.", code: "used" }, 401);
        if (who.system) return json({ admin: true, token: await makeToken(env, "a", "admin", SESSION_IDLE_HOURS) });
        if (who.admin) {
          // Single sign-on for trainers too: an administrator signed in on the Main Portal opens every program as a
          // trainer, with no second password here (the ticket was taken once, above).
          return json({ admin: true, name: who.name, token: await makeToken(env, "a", who.name ? "admin:" + String(who.name).replace(/[.]/g, " ").slice(0, 80) : "admin", SESSION_IDLE_HOURS) });   // (the token names the trainer: kcReset's `by`)
        }
        let res = await traineeSession(who.name, who.batch, "", who.uid);
        if (res.status !== 200) return res;   // 🚫 (blocked: access-offboarded)
        let out = await res.json();
        // 🏷 A Batch ID corrected on the Portal: no record under the new batch yet, but this trainee's record is here under the
        // batch they first had. The sign-in opens that one (leaving merged:<new id> = {into}, as a trainer's merge does) rather
        // than starting a new, empty account. Only a record with this trainee's Portal id (sameTraineeOtherBatch: never by name
        // alone, a namesake in another batch is someone else); two such records are refused, for a trainer to merge.
        if (!out.existing) {
          const found = await sameTraineeOtherBatch(kv, who, out.id);
          if (found.length > 1) return json({ error: "We found more than one account of yours under other Batch IDs, so we can't tell which to open. Please ask your trainer to merge them (📋 Batch Sheet → 👥 Duplicate accounts), then open the program again from the LSH Training Portal.", code: "batch-ambiguous" }, 409);
          if (found.length === 1) {
            await kv.put(`merged:${out.id}`, JSON.stringify({ into: found[0].id, at: new Date().toISOString(), by: "portal-batch" }));
            res = await traineeSession(who.name, who.batch, "", who.uid);
            if (res.status !== 200) return res;
            out = await res.json();
          }
        }
        // The Portal's approval is the only trainee approval: a trainee it signs in is approved here too
        // (unless an admin here rejected them), so this program never shows "Registration Pending Approval".
        const cur = out.existing;
        if (!cur || (cur.approved !== true && !cur.rejected)) {
          const rec = Object.assign({}, cur || { id: out.id, name: who.name, firstName: who.first, lastName: who.last, batch: who.batch, registeredAt: new Date().toISOString() }, { approved: true });
          await ownerPut(kv, `trainee:${out.id}`, JSON.stringify(rec));
          out.existing = rec;
        }
        // 🏷 A Batch ID corrected on the Portal reaches the record the sign-in opened (its id stays; only the batch it shows
        // changes), e.g. an account a trainer merged (👥) into the one kept: the Portal's signed ticket is who the trainee is
        // (and the record keeps the Portal's id for the trainee, set once, so a later correction finds it: portalUid)
        const uidNew = !!(out.existing && who.uid && !out.existing.portalUid);
        const batchNew = !!(out.existing && who.batch && batchKey(out.existing.batch || "") !== batchKey(who.batch));
        if (batchNew || uidNew) {
          const rec = Object.assign({}, out.existing, batchNew ? { batch: canonicalBatch(who.batch) || who.batch } : {}, uidNew ? { portalUid: who.uid } : {});
          await ownerPut(kv, `trainee:${out.id}`, JSON.stringify(rec));
          out.existing = rec;
        }
        // 🪪 the uid index (resolveTrainee looks at it first): this Portal id now opens this record, under whatever name or batch
        if (who.uid && out.existing && (!out.existing.portalUid || out.existing.portalUid === who.uid)) await indexUid(kv, who, out.id);
        // the full name as registered on the Portal (with a middle name or initial), kept beside the record's name
        if (out.existing && who.full && who.full !== who.name && out.existing.fullName !== who.full) {
          out.existing = Object.assign({}, out.existing, { fullName: who.full });
          await ownerPut(kv, `trainee:${out.id}`, JSON.stringify(out.existing));
        } else if (out.existing && who.full && who.full === who.name && "fullName" in out.existing) {
          // (the Portal corrected the registered name to the first + last name alone: the old full name goes)
          out.existing = Object.assign({}, out.existing); delete out.existing.fullName;
          await ownerPut(kv, `trainee:${out.id}`, JSON.stringify(out.existing));
        }
        // 🔗 the Portal files this trainee's simulator results and graded calls under its own id for them (their name + batch:
        // rawId); trainee-alias:<that id> sends them to the record this sign-in opened, when it is another one
        await aliasAtSignIn(kv, candidateIds(who.name, who.batch).rawId, out.id);
        return json(Object.assign(out, { name: who.name, first: who.first, last: who.last, batch: who.batch }, who.full ? { fullName: who.full } : {}));
      }

      if (path === "/api/share/get") return await shareGet(kvOf(env), request);   // 🔗 no sign-in: one shared report link, or 404
      const tok = secure ? await readToken(env, request) : { role: "a", id: "open-mode" };
      if (!tok) return json({ error: "Sign-in required" }, 401);
      // 🚫 a trainee whose access the Portal closed: their own record only, shown not approved, so the page closes; nothing else
      if (tok.role === "t" && (await blockedIds(env))[tok.id]) {
        const b = await bodyOf(request.clone());
        if (path === "/api/storage/get" && b.key === `trainee:${tok.id}`) {
          const rec = JSON.parse((await kvOf(env).get(b.key)) || "null");
          return json({ value: rec ? JSON.stringify(Object.assign({}, rec, { approved: false, rejected: true })) : null });
        }
        return json({ error: BLOCK_MSG, code: "access-offboarded" }, 403);
      }

      /* ---------- a session that is still in use is renewed before it runs out ----------
         The page asks for a fresh token every few minutes while it is open (a trainer's lasts SESSION_IDLE_HOURS, 8 hours,
         from when it was made; a trainee's TRAINEE_SESSION_HOURS, 30 days), so a trainer's tab left open through a long day never drops a live call with "Sign-in
         required", and a closed tab is still signed in when it comes back in that time. An expired token is never
         renewed: that still takes a sign-in. */
      if (path === "/api/auth/refresh") {
        if (!secure) return json({ token: "" });
        return json({ token: await makeToken(env, tok.role, tok.id, tok.role === "t" ? TRAINEE_SESSION_HOURS : SESSION_IDLE_HOURS) });
      }

      /* ---------- training tools open signed in (js/lsh-tool-links.js) ----------
         A fresh Portal-style ticket for the trainee signed in here, so the CMS (which takes the Portal's
         ticket, signed with the same PORTAL_SSO_SECRET) opens without its log-in page: a trainee as themselves, a
         trainer as a trainer. Good for 5 minutes. */
      if (path === "/api/auth/tool-ticket") {
        if (!portalSecret(env)) return json({ error: "not-available" }, 501);
        // (j: a few random characters, as the Portal's makeTicket adds: two tickets made in the same millisecond are two tickets, each taken once)
        const sign = async (t) => { t.j = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(6)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
          const payload = btoa(String.fromCharCode(...enc.encode(JSON.stringify(t)))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
          return `${payload}.${await hmac("portal-sso:" + portalSecret(env), payload)}`; };
        // A trainer signed in here (the admin password, or the Portal's admin sign-in) opens the CMS as a trainer, the
        // same {r: "a"} ticket the Portal gives its administrators: the CMS takes it once (its useTicketOnce), so a
        // fresh one is made for every tool opened. Single sign-on on every platform, for trainers as for trainees.
        // (p "tool": a tool's ticket; no training program takes it, so it can't open one)
        if (tok.role === "a") return json({ ticket: await sign({ r: "a", n: "", p: "tool", exp: Date.now() + 5 * 60 * 1000 }), admin: true });
        if (tok.role !== "t") return json({ error: "not-available" }, 403);
        const rec = JSON.parse((await kv.get(`trainee:${tok.id}`)) || "null");
        if (!rec || rec.approved !== true || rec.archived) return json({ error: "not-approved" }, 403);
        const words = String(rec.name || "").trim().split(/\s+/).filter(Boolean);
        const first = String(rec.firstName || words[0] || "").trim(), last = String(rec.lastName || words.slice(1).join(" ") || "").trim();
        if (!first || !last) return json({ error: "no-name" }, 400);
        // The ticket names only the trainee this session belongs to: the name and batch must lead back to the token's own id.
        const ids = candidateIds(`${first} ${last}`, rec.batch);
        // (or the record they resolve to: the uid index's, after the Portal changed the name or batch, or a merge's)
        if (![ids.newId, ids.rawId, ids.altId, ids.legacyId].includes(tok.id) && (await resolveTrainee(kv, `${first} ${last}`, rec.batch, rec.portalUid || "")).chosen !== tok.id) return json({ error: "identity-mismatch" }, 403);
        // (u: the trainee's Portal account id, the only thing the Portal trusts about who a tool ticket is for: it signs in
        // that exact account, and refuses a trainee ticket without one. Set on the record from the Portal's own ticket only
        // (/api/auth/portal; portalUid is a protected field), so a record from before that has none until the next Portal sign-in)
        const u = typeof rec.portalUid === "string" ? rec.portalUid.trim().slice(0, 80) : "";
        if (!u) return json({ error: "Your training tools can't open signed in yet. Please open Case Management Training again from the LSH Training Portal once (that links this account to your Portal account), then open the tool again.", code: "portal-uid-missing" }, 409);
        return json({ ticket: await sign({ first, last, b: String(rec.batch || ""), u, p: "tool", exp: Date.now() + 5 * 60 * 1000 }) });
      }

      if (path === "/api/cms-file") return await cmsFileApi(env, cmsFileDeps(), tok, await bodyOf(request));   // 🗂 the John Doe file read from the CMS (worker-cms-file.js)

      /* ---------- 🕘 automatic Time In: a trainee's first visit today (see checkIn) ---------- */
      /* ---------- 📂 the trainee's Backup Drive (js/cm-drive.js) ----------
         Their own Google Drive, the firm's folder structure laid out on Day 1 and graded, and a copy of
         every document they file in the CMS. A trainee only ever reaches their own drive; an admin reads
         a trainee's status to grade it, and can read nothing else of their Google account. */
      if (path === "/api/drive") {
        if (!env.LSH_KV) return json({ error: "Storage (LSH_KV) isn't bound to this Worker, so the Backup Drive can't keep its link.", code: "NO_STORAGE" }, 503);
        const b = await bodyOf(request);
        const action = String(b.action || "status");
        const mine = tok.role === "t" ? tok.id : "";
        if (DRIVE_WORK_ACTIONS.includes(action)) return await driveWorkApi(env, driveWorkDeps(), tok, b);   // ✍ written work, AI grades, overrides
        const adminOnly = ["report", "reportAll", "checkFor", "gradeFor"].includes(action);
        if (adminOnly && tok.role !== "a") return json({ error: "Only a trainer can read the Backup Drive report." }, 403);
        if (action === "reportAll") {
          // The audit list: the ids it shows, or every drive record when none are given.
          let ids = Array.isArray(b.traineeIds) ? b.traineeIds.filter((x) => typeof x === "string").map((x) => x.slice(0, 120)).slice(0, 500) : null;
          if (!ids) {
            // this program's drive records, and the old shared ones only for this program's own trainees
            const own = new Set((await listAll(env, "drive:")).map((k) => k.slice(6)));
            const trainees = new Set((await listAll(env, "trainee:")).map((k) => k.slice(8)));
            let cursor;
            do { const r = await env.LSH_KV.list({ prefix: LEGACY_DRIVE_PREFIX, cursor }); r.keys.forEach((k) => { const t = k.name.slice(LEGACY_DRIVE_PREFIX.length); if (trainees.has(t)) own.add(t); }); cursor = r.list_complete ? null : r.cursor; } while (cursor && own.size < 2000);
            ids = [...own].slice(0, 2000);
          }
          const reports = {};
          await Promise.all(ids.map(async (id) => { reports[id] = driveReport(id, await driveRead(env, id), true);
            // ✍ the written work's grades, short (worker-drive-work.js workBrief): the Scorecard and the Batch Sheet read them
            // (always there, empty when there are none: a page never looks for them anywhere else)
            let w = null; try { w = JSON.parse((await kvOf(env).get(`drivework:${id}`)) || "null"); } catch (e) { /* no work grades */ }
            reports[id].work = workBrief(workView(w, { overrides: reports[id].overrides }, {}, DRIVE_HOMES)); }));
          return json({ reports });
        }
        if (action === "standard") {
          // The firm's structure and whether linking is switched on, for Day 1's slide. A presenter is an admin, so
          // this is open to anyone signed in; it reads no one's drive.
          const st = driveStatus(env, null);
          return json({ standard: { configured: st.configured, shareWith: st.shareWith, root: st.root, standard: st.standard, why: st.why, naming: namingRule(null) } });
        }
        const who = mine || (tok.role === "a" && typeof b.traineeId === "string" ? b.traineeId.slice(0, 120) : "");
        // An open-mode Worker (no admin password) has no trainee tokens at all, so everyone reads as an
        // admin here and nobody has a drive. The page reads the code and simply shows nothing.
        if (!who) return json({ error: "Sign in as a trainee to use the Backup Drive.", code: "DRIVE_NOT_A_TRAINEE" }, 403);
        if (action === "report") return json({ report: driveReport(who, await driveRead(env, who)) });
        // A trainer may link (or unlink) a trainee's Drive folder for them from 🛡 Admin Master Control → Trainee Audit
        // (the trainee shares the folder with the platform's service account first); every other change is the trainee's.
        const byTrainer = !mine && tok.role === "a" && !!who && (action === "link" || action === "disconnect");
        if (byTrainer && !(await kvOf(env).get(`trainee:${who}`))) return json({ error: "No trainee with that id." }, 404);
        if (!mine && !byTrainer && action !== "status" && action !== "checkFor" && action !== "gradeFor") return json({ error: "A trainer can read a trainee's Backup Drive, and link or unlink its folder, not change anything else." }, 403);
        if (!driveConfigured(env)) return json({ drive: driveStatus(env, null) });
        let rec = await driveRead(env, who);
        try {
          if (action === "status") {
            return json({ drive: driveStatus(env, rec) });
          }
          if (action === "link") {
            // 🔗 The trainee's own folder, shared with the platform's service account as Editor, by its link (as the
            // Foundations training links a trainee's Drive folders). Opened now as the account, so a link that isn't
            // shared, isn't a folder or is shared as Viewer is told why at once, not on the first copy.
            const fid = folderIdOf(b.url);
            if (!fid) return json({ error: "That isn't a Google Drive folder link. Open the folder in Google Drive and copy its address (…/drive/folders/…).", code: "DRIVE_LINK_BAD" }, 400);
            const r = await fetch(`${DRIVE_API}/files/${encodeURIComponent(fid)}?supportsAllDrives=true&fields=id,name,mimeType,trashed,capabilities(canAddChildren),owners(emailAddress)`, { headers: { Authorization: "Bearer " + await saToken(env, false) } });
            const f = await r.json().catch(() => ({}));
            if (!r.ok) return json({ error: `The platform can't open that folder yet. In Google Drive, share it with ${shareAddr(env)} as Editor (Share → paste the address → Editor → Send), then link it again.`, code: "DRIVE_NOT_SHARED" }, 400);
            if (f.mimeType !== FOLDER_MIME) return json({ error: "That link is a file, not a folder. Link the folder itself (…/drive/folders/…).", code: "DRIVE_LINK_BAD" }, 400);
            if (f.trashed) return json({ error: "That folder is in your Google Drive's trash. Restore it, or make a new one, then link it.", code: "DRIVE_LINK_BAD" }, 400);
            if (!(f.capabilities || {}).canAddChildren) return json({ error: `The folder is shared with the platform as a Viewer. Change ${shareAddr(env)} to Editor on it, then link it again.`, code: "DRIVE_NOT_SHARED" }, 400);
            await addSubject(env, fid);   // so the copies written as GDRIVE_SA_SUBJECT land in it (no email is sent)
            const same = rec && rec.rootId === fid;
            const trainers = await addTrainers(env, fid, same ? rec.trainers : "");   // 📁 and the trainers can open it (GDRIVE_TRAINER_EMAILS; no email is sent)
            rec = Object.assign({}, rec, {
              rootId: fid, rootName: clip(f.name || "", 120), linkedAt: new Date().toISOString(),
              email: clip(((f.owners || [])[0] || {}).emailAddress || "", 120),
              connectedAt: (rec && rec.connectedAt) || new Date().toISOString(),
              linkedBy: byTrainer ? "trainer" : "trainee",
              trainers,
            });
            ["refresh", "access", "exp"].forEach((k) => delete rec[k]);   // the old Google sign-in's tokens, no longer used
            if (!same) { rec.folders = {}; delete rec.builtAt; delete rec.lastMissing; ["foundAt", "found", "foundSetup", "handFiled"].forEach((k) => delete rec[k]); }   // another folder: its structure is made (or found) in it
            await driveWrite(env, who, rec);
            // a structure already passed (Day 1, before this folder was linked) is made in it now, without typing it again
            let built = null;
            if (rec.setup && rec.setup.ok) { try { built = await driveBuild(env, who, rec); } catch (e) { /* the panel offers 🔁 Put the missing folders back */ } }
            return json({ built, drive: driveStatus(env, rec) });
          }
          if (action === "disconnect") {
            // the link goes; the folder and everything in it stay in their Drive, and the grades are kept
            rec = await driveUnlink(env, who, rec);
            return json({ drive: driveStatus(env, rec) });
          }
          if (!driveLinked(rec)) return json({ error: "No Backup Drive folder is linked yet.", code: "DRIVE_NOT_CONNECTED" }, 400);

          if (action === "setup") {
            // Day 1: the structure the trainee laid out, graded against the firm's standard, then made in their Drive.
            const grade = gradeLayout(b.layout);
            const before = (rec.setup && rec.setup.attempts) || 0;
            rec.setup = { attempts: before + 1, at: new Date().toISOString(), score: grade.score, ok: grade.ok, problems: grade.problems };
            // every submission, kept small (when, pass/fail, how many problems) so a trainer sees the path to the pass
            rec.tries = (rec.tries || []).concat([{ at: rec.setup.at, ok: grade.ok, n: grade.problems.length }]).slice(-20);
            await driveWrite(env, who, rec);
            if (!grade.ok) return json({ graded: grade, drive: driveStatus(env, rec) });
            const built = await driveBuild(env, who, rec);
            return json({ graded: grade, built, drive: driveStatus(env, rec) });
          }
          if (action === "checkFor") {
            // A trainer refreshes the last check with the trainee's own (sealed) access: read-only, nothing is made again.
            // A folder linked before the trainer list was set (or changed) is shared with the trainers now, so 📁 Open Drive opens.
            if (trainerEmails(env).join(",") !== (rec.trainers || "")) { rec.trainers = await addTrainers(env, rec.rootId, rec.trainers); await driveWrite(env, who, rec); }
            if (!rec.builtAt && !rec.foundAt) return json({ error: (rec.found && rec.found.why) || "This trainee hasn't built the structure yet: press 🏅 Grade now to look for one made by hand.", report: driveReport(who, rec) }, 400);
            const out = await driveVerify(env, who, rec);
            return json({ verified: out, report: driveReport(who, rec) });
          }
          if (action === "check") {
            // a trainer list changed since the folder was linked: the trainers are added to it now
            if (trainerEmails(env).join(",") !== (rec.trainers || "")) { rec.trainers = await addTrainers(env, rec.rootId, rec.trainers); await driveWrite(env, who, rec); }
            const out = await driveVerify(env, who, rec);
            return json({ verified: out, drive: driveStatus(env, rec) });
          }
          if (action === "drill") {
            // Day 2's drill: a colleague filed Summit Imaging's invoice in 03 Medical Records. Once, and only into a built drive.
            if (Number(b.day) !== 2) return json({ error: "There is no drill for that day." }, 400);
            if (!(rec.builtAt || rec.foundAt) || !rec.folders || !rec.folders[DRIVE_HOMES.medical]) return json({ error: "Build the firm's folders first (Day 1).", code: "DRIVE_NOT_BUILT" }, 400);
            rec.drills = rec.drills || {};
            if (!rec.drills[2]) {
              const pdf = tinyPdf(["Summit Imaging Center - Invoice", "Patient: John Doe", "Cervical MRI, 03/13/2026: $2,395.00",
                "Filed in 03 Medical Records by a colleague covering the desk.", "A bill belongs in 04 Bills & Invoices: move it there and rename it the firm's way."]);
              const res = await driveUpload(env, who, rec, rec.folders[DRIVE_HOMES.medical], DRILL_NAME, "application/pdf", pdf, "Day 2 drill: a misfiled bill. Move it to 04 Bills & Invoices and rename it the firm's way.");
              if (!res.ok || !res.data.id) return json({ error: driveMessage(res) }, 502);
              // `rule`: laid once the rename is part of the drill. A drill laid before carries no stamp, and its name is
              // listed for the trainee but never charged: Day 2 as it was taught then was "move it", and that still passes.
              rec.drills[2] = { id: res.data.id, at: new Date().toISOString(), rule: NAME_RULE };
              await driveWrite(env, who, rec);
            }
            return json({ drill: { day: 2, at: rec.drills[2].at }, drive: driveStatus(env, rec) });
          }
          if (action === "grade" || action === "gradeFor") {
            // The automated rows of each started day's rubric, read from the Drive as it is now.
            // 🔎 a structure made by hand (or in a folder a trainer linked) is found in the drive and graded as it is
            const listed = await driveFind(env, driveWorkDeps(), who, rec);
            if (!rec.builtAt && !rec.foundAt) { await driveWrite(env, who, rec); return json({ error: walkNote(rec.walk) || (rec.found && rec.found.why) || "The firm's folders aren't built yet (Day 1).", code: "DRIVE_NOT_BUILT", drive: driveStatus(env, rec) }, 400); }
            const filed = action === "grade" ? cleanFiled(b.filed).concat(await filedFromProgress(env, who)).filter((x, i, a) => a.indexOf(x) === i) : await filedFromProgress(env, who);
            await driveGrade(env, who, rec, filed, listed);
            // (📂 a trainer's Grade now reaches the Scores sheet at once: onto the trainee's progress, as the hourly run does)
            if (action === "gradeFor") try { await driveToProgress(kvOf(env), who, rec, withDayOverrides, DRIVE_PASS); } catch (e) { /* the next run */ }
            return action === "grade" ? json({ grades: rec.grades, drive: driveStatus(env, rec) }) : json({ grades: rec.grades, report: driveReport(who, rec) });
          }
          if (action === "rebuild") {
            const built = await driveBuild(env, who, rec);
            return json({ built, drive: driveStatus(env, rec) });
          }
          if (action === "put") {
            // A document filed in the CMS, kept in its folder on the backup drive too. The course's own
            // folder id (CM_CF_DOC_FOLDERS) decides where, so the copy follows the file it belongs to.
            const folder = DRIVE_HOMES[String(b.docFolder || "")] || String(b.folder || "");
            if (!FOLDER_STANDARD.includes(folder)) return json({ error: `"${b.docFolder || b.folder}" has no folder in the firm's structure.` }, 400);
            if (!rec.folders || !rec.folders[folder]) return json({ error: "That folder isn't in your Drive yet. Run the Day 1 setup first." }, 400);
            const name = String(b.name || "").slice(0, 200);
            if (!name || /[^A-Za-z0-9._-]/.test(name)) return json({ error: "The file name may hold only letters, digits and - _ ." }, 400);
            let bytes;
            try { bytes = unb64url(b.b64); } catch (e) { return json({ error: "The document didn't arrive. Try again." }, 400); }
            if (!bytes.length || bytes.length > DRIVE_MAX_BYTES) return json({ error: "The document is empty or larger than 4 MB." }, 400);
            if (!(await folderLives(env, who, rec, rec.folders[folder]))) await driveBuild(env, who, rec);
            const res = await driveUpload(env, who, rec, rec.folders[folder], name, String(b.mime || "application/pdf").slice(0, 100), bytes, "Filed from the LSH Case Management training platform.");
            if (!res.ok || !res.data.id) return json({ error: driveMessage(res) }, 502);
            const docId = /^[A-Za-z0-9_-]{1,40}$/.test(String(b.docId || "")) ? String(b.docId) : "";
            // One record per copy. The firm's names repeat by design (two Medical Records filed on one day share a name), so a
            // record gives way only to the same document filed again under the same name, never to another document's.
            // The copy it replaces stays in Drive, so the record keeps that copy's id (`was`): it is still read as filed.
            // `rule`: filed once names are graded (NAME_RULE), so a wrong name on this copy is charged.
            const same = (s) => s.name === name && (s.docId || "") === docId;
            const was = [].concat(...(rec.saved || []).filter(same).map((s) => [s.id].concat(s.was || []))).filter(Boolean).slice(0, 12);
            rec.saved = (rec.saved || []).filter((s) => !same(s)).concat([Object.assign({ name, folder, at: new Date().toISOString(), id: res.data.id, rule: NAME_RULE }, docId ? { docId } : {}, was.length ? { was } : {})]).slice(-200);
            await driveWrite(env, who, rec);
            return json({ saved: { name, folder, url: res.data.webViewLink || "" }, drive: driveStatus(env, rec) });
          }
          return json({ error: "Unknown Backup Drive action." }, 400);
        } catch (e) {
          return json({ error: (e && e.message) || "The Backup Drive request failed.", code: (e && e.code) || "DRIVE_ERROR" }, 502);
        }
      }

      if (path === "/api/checkin") {
        if (env.LSH_STAFF) return json({ ok: false, error: "No attendance on the staff edition" });
        const b = await bodyOf(request);
        const id = tok.role === "t" ? tok.id : (!secure && typeof b.id === "string" ? b.id.slice(0, 100) : "");
        if (!id) return json({ ok: false, error: "Trainees only" }, 403);
        return json(await checkIn(kvOf(env), id, b.training));
      }

      /* ---------- AI proxy (signed-in users only, so strangers can't spend your credits) ---------- */
      // (the path keeps its old name so pages already open in browsers keep working)
      /* ---------- 🤖 the AI check (Admin → ⚙ Settings, js/cm-ai-check.js): the latest result ({latest: true}), or run it now ---------- */
      if (path === "/api/ai-check") {
        if (tok.role !== "a") return json({ error: "Only a trainer can run the AI check." }, 403);
        const b = await bodyOf(request);
        if (b && b.latest) return json(await aiCheckLatest(env));
        const r = await aiCheckSave(env, await aiCheckRun(env), "trainer");
        return json(Object.assign({}, r, await aiCheckLatest(env)));
      }
      if (path === "/api/claude" || path === "/api/ai") {
        if (!geminiKeyNames(env).length && !gatewayOn(env) && !claudeOn(env)) return json({ error: "No AI key is configured on this Worker. Add GEMINI_API_KEY as a Secret in Cloudflare." }, 500);
        return await callGemini(env, await request.text(), tok && tok.id);
      }

      /* ---------- the trainee's own score (no cohort: a trainee sees only their own Score Card) ---------- */
      if (path === "/api/ranking") {
        const me = tok.role === "t" ? JSON.parse((await kv.get(`trainee:${tok.id}`)) || "null") : null;
        const batch = me ? slugPart(me.batch) : "";
        const out = [];
        // A trainee only ever gets their own row, so only their record is read (not one read per trainee).
        for (const k of tok.role === "t" ? [`trainee:${tok.id}`] : await listAll(env, "trainee:")) {
          const r = tok.role === "t" ? me : JSON.parse((await kv.get(k)) || "null");   // a trainee's own record is already read
          if (!r || r.approved !== true || r.archived) continue;
          if (batch && slugPart(r.batch) !== batch) continue;
          if (tok.role === "t" && r.id !== tok.id) continue;   // never another trainee's name or scores
          const parts = String(r.name || "Trainee").trim().split(/\s+/);
          const short = parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0];
          const dp = {}; Object.entries(r.dayProgress || {}).forEach(([d, v]) => { if (v) dp[d] = { done: !!v.done, score: v.score, surpriseTaskScore: v.surpriseTaskScore }; });
          const pp = {}; Object.entries(r.practiceProgress || {}).forEach(([t, v]) => { if (v) pp[t] = { runs: v.runs || 0, bestScore: v.bestScore }; });
          out.push({ me: r.id === tok.id, id: r.id === tok.id ? tok.id : "", name: short, batch: r.batch || "", approved: true, dayProgress: dp, practiceProgress: pp });
        }
        return json({ batch: me ? me.batch : "", trainees: out });
      }

      /* ---------- 🔁 a trainer's Reset Knowledge Check (js/cm-kc-reset.js; kcResetApi) ---------- */
      if (path === "/api/kc-reset") { const r = await kcResetApi(env, tok, await bodyOf(request)); return json(r.body, r.status); }
      /* ---------- 👥 two accounts of one trainee merged: a dry run unless confirmed (worker-account-repair.js) ---------- */
      if (path === "/api/account-merge") { const r = await accountMergeApi(env, accountMergeDeps(), tok, await bodyOf(request)); return json(r.body, r.status); }
      /* ---------- 🛠 one account's missing KC scores restored from its own snapshot and work-log: a dry run unless confirmed ---------- */
      if (path === "/api/kc-restore") { const r = await kcRestoreApi(env, accountMergeDeps(), tok, await bodyOf(request)); return json(r.body, r.status); }

      /* ---------- storage ---------- */
      const body = await bodyOf(request);
      if (path.startsWith("/api/share/")) return await shareAdmin(kvOf(env), tok, path, body, trainerWho(tok), (p) => listAll(env, p));   // 🔗 a trainer's links
      const key = String(body.key || "");
      if (path === "/api/storage/get") {
        if (!key) return json({ error: "Missing key" }, 400);
        if (!canRead(tok, key)) return json({ error: "Not allowed" }, 403);
        return json({ value: forTrainee(tok, key, await kv.get(key)) });
      }
      if (path === "/api/storage/get-many") {
        // Several records in one request (the admin ledger, attendance, a trainee's tasks for every
        // day): every Worker request counts toward Cloudflare's request allowance for the whole
        // account, so lists aren't fetched one request per record. The same rule as /get for each
        // key (and the same "cm:" prefix); a key this user may not read is left out.
        const keys = Array.isArray(body.keys) ? body.keys.map((k) => String(k || "")) : [];
        if (!keys.length || keys.length > 100) return json({ error: "Send 1 to 100 keys" }, 400);
        const values = {};
        await Promise.all(keys.map(async (k) => { if (k && canRead(tok, k)) values[k] = forTrainee(tok, k, await kv.get(k)); }));
        return json({ values });
      }
      if (path === "/api/storage/set") {
        if (!key) return json({ error: "Missing key" }, 400);
        if (shareKey(key)) return json({ error: "Not allowed" }, 403);   // 🔗 a share link is written only by /api/share/save (worker-share.js)
        if (tok.role === "a") {
          if (typeof body.value !== "string") return json({ error: "value must be a string" }, 400);
          if (/^trainee:/.test(key)) body.value = await keepKcResets(kv, key, body.value);
          if (/^trainee:[^:]+$/.test(key)) body.value = await keepAttemptResets(kv, key, body.value, trainerWho(tok));   // ↺ worker-attempt-reset.js
          // ✍️ a copy read earlier keeps the Knowledge Checks stored since (keepKcStored); replaceKc: true is a deliberate replacement
          if (/^trainee:[^:]+$/.test(key) && body.replaceKc !== true) body.value = await keepKcStored(kv, key, body.value);
          if (/^trainee:[^:]+$/.test(key)) body.value = await keepMergeStored(kv, key, body.value);   // 👥 a copy read before a merge keeps its mergedAt and what it joined
          if (/^trainee:[^:]+$/.test(key)) body.value = await trainerWroteCaseFlow(kv, key.slice("trainee:".length), body.value);   // 🏅 its t and c stand
          if (/^feedback:[^:]+$/.test(key)) body.value = stampTrainerScores(body.value, new Date().toISOString() + "~" + crypto.randomUUID().slice(0, 8));   // 🏅 the trainer's 40% reaches the Composite at once, laid over every read
          await ownerPut(kv, key, body.value);
          return json({ ok: true });
        }
        const err = await traineeWrite(env, tok, key, body.value);
        if (err && typeof err === "object") return json(err);   // 👥 saved, folded into a merge the device hasn't restored ({mergePending})
        return err ? json({ error: err }, 403) : json({ ok: true });
      }
      if (path === "/api/storage/list") {
        if (tok.role !== "a") return json({ keys: [] });
        if (shareKey(body.prefix)) return json({ error: "Not allowed" }, 403);   // 🔗 share links are never listed
        return json({ keys: (await listAll(env, body.prefix || "")).filter((k) => !shareKey(k)) });
      }
      if (path === "/api/storage/delete") {
        if (tok.role !== "a") return json({ error: "Not allowed" }, 403);
        await kv.delete(key);
        if (ownedType(key)) await kv.delete(ownerKey(key));
        return json({ ok: true });
      }
      return json({ error: "Unknown endpoint" }, 404);
    } catch (e) {
      console.error(e);   // the stack goes to the Worker's logs, not to the browser
      return json({ error: "Unhandled Worker exception." }, 500);   // the detail is in the Worker's logs
    }
  },
  /* ✍ Every night (wrangler.json "triggers"): every linked Backup Drive graded, its written work by the AI (worker-drive-work.js);
     ⚡ the other hours, only the drives whose trainee did something since they were last looked at (driveWorkActive) */
  async scheduled(event, env, ctx) {
    // 🤖 the AI check, by itself every 2 hours (the hourly cron's even UTC hours), so ⚙ Settings always holds a recent result.
    // Only a real firing of the hourly cron (Cloudflare always sends its scheduledTime), and finished before the Drive work
    // starts: its result reads the AI routes' refusals and failures as they stand (worker-ai-key.js, worker-claude.js), so
    // a Drive grading's AI call made at the same time must not be taken for the check's.
    const t = Number(event && event.scheduledTime);
    if (String(event && event.cron) === "0 * * * *" && isFinite(t) && t > 0 && new Date(t).getUTCHours() % 2 === 0) {
      try { await aiCheckSave(env, await aiCheckRun(env), "auto"); } catch (e) { console.error(e); }
    }
    try { await cmsFileHourly(env, cmsFileDeps(), event); } catch (e) { console.error(e); }   // 🗂 every trainee's John Doe file, read from the CMS (kept in cm:cms-read-run, cm:cmsread:<id>)
    try { await (cronRun(event) === "active" ? driveWorkActive : driveWorkNightly)(env, driveWorkDeps()); } catch (e) { console.error(e); }   // the outcome is kept in cm:drivework-run / cm:drivework-active
    try { const f = await finishPendingMerges(env, accountMergeDeps()); if (f.finished.length || f.skipped.length) console.log("merge finish", JSON.stringify(f)); } catch (e) { console.error(e); }   // 👥 a merge's other account removed once it has settled (the trainer's page usually does it first)
  }
};
