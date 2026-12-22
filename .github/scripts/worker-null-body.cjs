// @check node — A JSON body that isn't an object (null, a number, a string, a list) is never a 500 on any Worker route, signed in or not, trainee or trainer
// Every route read its body with `await request.json().catch(() => ({}))`, which turns a body that isn't JSON into {} but
// lets JSON `null` through: reading a field off it threw, and the Worker answered 500 "Unhandled Worker exception"
// (the sign-in routes before any check, the storage, Backup Drive, Time In and Reset Knowledge Check routes once signed in).
// worker.js bodyOf now reads such a body as {}, so each route answers as it does for an empty one (a 400, 401, 403 or 404).
// Usage: node .github/scripts/worker-null-body.cjs   (no server, no browser needed)
const path = require('path');
const { pathToFileURL } = require('url');
const { harness } = require('./worker-harness.cjs');

const ROUTES = ['/api/auth/status', '/api/auth/admin', '/api/auth/trainee', '/api/auth/portal', '/api/share/get', '/api/auth/refresh',
    '/api/auth/tool-ticket', '/api/drive', '/api/checkin', '/api/ai-check', '/api/ranking', '/api/kc-reset', '/api/account-merge',
    '/api/kc-restore', '/api/share/save', '/api/share/revoke', '/api/share/list', '/api/storage/get', '/api/storage/get-many',
    '/api/storage/set', '/api/storage/list', '/api/storage/delete', '/api/no-such-route'];
const BODIES = ['null', '0', '"x"', '[]', 'true', '{"key": null, "keys": null}'];

(async () => {
    const failures = [];
    const h = await harness({ portalOnly: true });
    const t = (await h.portal('Null', 'Body', 'B100926', 'uid-null-body')).body;
    if (!t || !t.token) { console.log('a trainee should sign in from the Portal:', JSON.stringify(t)); process.exit(1); }
    const worker = (await import(pathToFileURL(path.join(__dirname, '../../worker.js')).href)).default;
    const raw = (p, body, token) => worker.fetch(new Request('http://x' + p, { method: 'POST', headers: Object.assign({ 'Content-Type': 'application/json' }, token ? { Authorization: 'Bearer ' + token } : {}), body }), h.env, { waitUntil() { } });
    let n = 0;
    for (const [who, token] of [['no sign-in', ''], ['a trainee', t.token], ['a trainer', h.admin]]) {
        for (const p of ROUTES) for (const body of BODIES) {
            const res = await raw(p, body, token); n++;
            if (res.status >= 500) failures.push(`${who}: POST ${p} with the body ${body} answered ${res.status} ${(await res.text()).slice(0, 120)}`);
        }
    }
    if (failures.length) { console.log(`${failures.length} failure(s):`); failures.slice(0, 40).forEach((f, i) => console.log(`${i + 1}. ${f}`)); process.exit(1); }
    console.log(`No 500 from a body that isn't a JSON object: ${n} requests (${ROUTES.length} routes × ${BODIES.length} bodies, signed out, as a trainee and as a trainer).`);
})().catch((e) => { console.error(e); process.exit(1); });
