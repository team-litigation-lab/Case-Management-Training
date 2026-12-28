/* ============================================================
   ↺ A trainer's "Reset attempts" on one graded activity (js/cm-attempt-reset.js), as the Worker keeps it
   trainee:<id>.aigReset = {<blockId>: {at, by, reason, keyed, tries, best, log: [{at, by, reason, keyed, tries, best}, …]}}
   is the trainer's part of the record: worker.js PROTECTED_TRAINEE_FIELDS keeps a trainee's own write from adding,
   changing or dropping it (so a trainee can't reset their own attempts), and the owner overlay lays it back over every
   read. On a trainer's write of the record (worker.js /api/storage/set, an admin) this is run first:
     · a reset the stored record doesn't hold yet (a log entry with an `at` it hasn't got) is this trainer's, now: the
       Worker stamps it, `at` its own clock and `by` the trainer signed in (worker.js trainerWho), so the name in the log
       is the token's, never what the page wrote; one new reset per activity per write;
     · the log is never shortened: a trainer's page writing back a copy loaded before a reset keeps it.
   The trainee's page reads it with the record (index.html applyAdminUnlocks) and gives the attempts back
   (js/cm-ai-grader.js applyReset: attempts used to 0, 🔑 I'm done cleared, the best grade kept).
   ============================================================ */
const obj = (v) => v && typeof v === "object" && !Array.isArray(v) ? v : null;
const logOf = (r) => !obj(r) ? [] : Array.isArray(r.log) ? r.log.filter(obj) : r.at ? [r] : [];
const int = (v) => Number.isFinite(Number(v)) ? Math.max(0, Math.round(Number(v))) : 0;
function entry(x, at, by) {
  const out = { at, by, reason: String(x.reason == null ? "" : x.reason).replace(/\s+/g, " ").trim().slice(0, 300), keyed: !!x.keyed, tries: int(x.tries) };
  if (Number.isFinite(Number(x.best)) && x.best !== null && x.best !== "") out.best = Math.round(Number(x.best));
  return out;
}
export async function keepAttemptResets(kv, key, value, by) {
  let inc, ex;
  try { inc = JSON.parse(value); ex = JSON.parse((await kv.get(key)) || "null"); } catch (e) { return value; }
  if (!obj(inc)) return value;
  const had = obj(ex && ex.aigReset) || {}, sent = obj(inc.aigReset) || {};
  if (!Object.keys(had).length && !Object.keys(sent).length) return value;
  const out = {}, now = Date.now();
  let k = 0;
  new Set(Object.keys(had).concat(Object.keys(sent))).forEach((id) => {
    const kept = logOf(had[id]), known = new Set(kept.map((x) => x.at));
    const added = logOf(sent[id]).filter((x) => !known.has(x.at)).slice(-1)
      .map((x) => entry(x, new Date(now + k++).toISOString(), String(by || "Trainer").slice(0, 80)));
    const log = kept.concat(added).slice(-50);
    if (log.length) out[String(id).slice(0, 80)] = Object.assign({}, log[log.length - 1], { log });
  });
  if (Object.keys(out).length) inc.aigReset = out; else delete inc.aigReset;
  return JSON.stringify(inc);
}
