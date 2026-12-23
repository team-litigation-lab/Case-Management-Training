// @check node — 🔒 The admin password can't be guessed at length: 10 wrong passwords from one address (CF-Connecting-IP) refuse that address for 15 minutes with a 429 and a clear message, even the right password; another address still signs in; a right password before the limit clears the count; a right password writes nothing to KV
// worker.js /api/auth/admin (ADMIN_FAILS, ADMIN_LOCK_S, adminfail:<ip> with a 15-minute TTL). Before, only a 400 ms delay
// stood between a script and the password.
// Usage: node .github/scripts/admin-lockout.cjs
const { harness, reporter } = require('./worker-harness.cjs');
const R = reporter();
(async () => {
    const h = await harness();
    const worker = (await import(require('url').pathToFileURL(require('path').join(__dirname, '../../worker.js')).href)).default;
    const ttl = {};
    const put = h.env.LSH_KV.put; h.env.LSH_KV.put = async (k, v, o) => { if (o && o.expirationTtl) ttl[k] = o.expirationTtl; return put(k, v, o); };
    const signIn = async (ip, passphrase) => {
        const res = await worker.fetch(new Request('http://x/api/auth/admin', { method: 'POST', headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': ip }, body: JSON.stringify({ passphrase }) }), h.env, { waitUntil() { } });
        return { status: res.status, body: await res.json().catch(() => null), retry: res.headers.get('Retry-After') };
    };
    // a right password writes nothing
    const before = h.store.size; const ok0 = await signIn('203.0.113.9', 'ci-pass');
    R.check(ok0.status === 200 && ok0.body.token, `the right password signs in: ${ok0.status}`);
    R.check(h.store.size === before, 'a right password with no count writes nothing to KV');
    // a few wrong, then the right one: the count is cleared
    for (let i = 0; i < 4; i++) await signIn('203.0.113.7', 'nope' + i);
    R.check(h.raw('adminfail:203.0.113.7') === 4, `4 wrong passwords are counted: ${h.raw('adminfail:203.0.113.7')}`);
    R.check(ttl['cm:adminfail:203.0.113.7'] === 900, `the count expires by itself in 15 minutes: ${ttl['cm:adminfail:203.0.113.7']}`);
    R.check((await signIn('203.0.113.7', 'ci-pass')).status === 200 && !h.has('adminfail:203.0.113.7'), 'a right password before the limit signs in and clears the count');
    // ten wrong: refused, even the right password, with a 429
    const codes = []; for (let i = 0; i < 10; i++) codes.push((await signIn('198.51.100.4', 'guess' + i)).status);
    R.check(codes.every((c) => c === 401), `the first 10 wrong passwords are 401: ${codes}`);
    const locked = await signIn('198.51.100.4', 'ci-pass');
    R.check(locked.status === 429 && /15 minutes/.test((locked.body || {}).error || '') && locked.body.code === 'admin-locked' && locked.retry === '900', `the 11th try, even right, is a 429 that says why: ${JSON.stringify(locked)}`);
    R.check(h.raw('adminfail:198.51.100.4') === 10, 'a refused try writes nothing more (the 15 minutes run from the 10th failure)');
    R.check((await signIn('198.51.100.5', 'ci-pass')).status === 200, 'another address still signs in');
    // the count lapses (KV's TTL): signing in works again
    h.store.delete('cm:adminfail:198.51.100.4');
    R.check((await signIn('198.51.100.4', 'ci-pass')).status === 200, 'once the count has expired, the right password signs in again');
    R.done('Admin lockout check passed (10 wrong passwords from one address: a 429 for 15 minutes; a right one clears the count and writes nothing otherwise).');
})().catch((e) => { console.error(e); process.exit(1); });
