// @check node — 💬 A trainer's feedback on a graded piece (feedback:<id>.pieces) is the trainer's: the trainee reads it, and their own save of feedback:<id> never changes it
// The trainee card's "what makes up this score" (js/cm-batch-sheet.js dayWhyHtml) has a 💬 feedback box under each graded
// piece for a trainer, saved to feedback:<id>.pieces["<day>|<piece>"] = {text, at}. The Worker (traineeWrite) takes only a
// trainee's days from their own save of feedback:<id>, so:
//   1. a trainer's save of the pieces is kept, and the trainee reads it back;
//   2. a trainee's own save (their auto-review, with a pieces field changed, or with none) keeps the trainer's words;
//   3. another trainee can't read it.
// Usage: node .github/scripts/feedback-pieces-guard.cjs   (no server, no browser needed)
const path = require('path');
const { pathToFileURL } = require('url');

const failures = [];
const fail = (m) => failures.push(m);
const SECRET = 'portal-secret-shared-with-the-portal';
const b64url = (s) => Buffer.from(s, 'utf8').toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
// A Portal ticket names the program it is for (p, its topic key: the Portal's makeTicket); p: undefined leaves it out.
// j: a few random characters, as makeTicket adds, so two tickets made in the same millisecond are two tickets (each works once).
const PORTAL_TOPIC = 'CM TRAINING';
async function ticketFor(payloadObj, secret) {
    const payload = b64url(JSON.stringify(Object.assign({ p: PORTAL_TOPIC, j: crypto.randomUUID().slice(0, 8) }, payloadObj)));
    const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('portal-sso:' + secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
    return payload + '.' + btoa(String.fromCharCode(...new Uint8Array(sig))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

(async () => {
    const worker = (await import(pathToFileURL(path.join(process.cwd(), 'worker.js')).href)).default;
    const store = new Map();
    const env = {
        MASTER_ADMIN_PASSWORD: 'ci-pass', SESSION_SECRET: 'ci-secret', PORTAL_SSO_SECRET: SECRET,
        LSH_KV: { get: async (k) => store.has(k) ? store.get(k) : null, put: async (k, v) => store.set(k, v), delete: async (k) => store.delete(k), list: async ({ prefix = '' } = {}) => ({ keys: [...store.keys()].filter(k => k.startsWith(prefix)).map(name => ({ name })), list_complete: true }) },
    };
    const call = async (p, body, token) => { const res = await worker.fetch(new Request('http://x' + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body: JSON.stringify(body || {}) }), env, { waitUntil() { } }); return { status: res.status, body: await res.json().catch(() => null) }; };
    const admin = (await call('/api/auth/admin', { passphrase: 'ci-pass' })).body.token;
    const asAdmin = async (key, rec) => { const r = await call('/api/storage/set', { key, value: JSON.stringify(rec) }, admin); if (r.status !== 200) fail(`an admin's save of ${key} failed: ${JSON.stringify(r)}`); };
    const sign = async (first, b) => (await call('/api/auth/portal', { ticket: await ticketFor({ first, last: 'Pieces', b, exp: Date.now() + 60000 }, SECRET) })).body;
    const a = await sign('Ana', 'B100926'), o = await sign('Otto', 'B100926');
    if (!a || !a.token || !o || !o.token) { console.error('could not sign the trainees in'); process.exit(1); }
    const read = async (key, tok) => { const r = (await call('/api/storage/get', { key }, tok)).body; return r && r.value ? JSON.parse(r.value) : null; };
    const write = (key, val, tok) => call('/api/storage/set', { key, value: JSON.stringify(val) }, tok);
    const K = '1|✍️ Knowledge Check', WORDS = 'Strong Day 1: re-read the intake checklist.';
    // 1. the trainer's words, saved and read back by the trainee
    await asAdmin(`feedback:${a.id}`, { days: {}, pieces: { [K]: { text: WORDS, at: new Date().toISOString() } } });
    const mine = await read(`feedback:${a.id}`, a.token);
    if (!mine || !mine.pieces || !mine.pieces[K] || mine.pieces[K].text !== WORDS) fail(`the trainee should read the trainer's feedback: ${JSON.stringify(mine)}`);
    // 2. the trainee's own saves never change it
    const w1 = await write(`feedback:${a.id}`, { days: { 1: { status: 'draft', summary: 'my review' } }, pieces: { [K]: { text: 'changed by the trainee' }, '2|x': { text: 'added' } } }, a.token);
    if (w1.status !== 200) fail(`the trainee's own save of their review should go through: ${JSON.stringify(w1)}`);
    await write(`feedback:${a.id}`, { days: { 2: { status: 'draft', summary: 'day 2' } } }, a.token);
    const kept = await read(`feedback:${a.id}`, admin);
    if (!kept || !kept.pieces || !kept.pieces[K] || kept.pieces[K].text !== WORDS || kept.pieces['2|x']) fail(`a trainee's save should leave the trainer's feedback as it was: ${JSON.stringify(kept && kept.pieces)}`);
    if (!kept || !kept.days || !kept.days[1] || !kept.days[2]) fail(`the trainee's own days should still be saved: ${JSON.stringify(kept && kept.days)}`);
    // 3. another trainee can't read it
    const other = await call('/api/storage/get', { key: `feedback:${a.id}` }, o.token);
    if (other.status === 200 && other.body && other.body.value) fail('another trainee should not read the feedback');

    if (failures.length) { console.log(failures.length + ' problem(s):'); failures.forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log("💬 A trainer's feedback on a piece is the trainer's: the trainee reads it, their own saves keep it, another trainee can't read it.");
})().catch(e => { console.error(e); process.exit(1); });
