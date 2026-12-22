// @check node — 🚫 A trainee the Portal blocked (access:blocked) leaves every list here with every key of theirs, the ones with more after the id too (actup:<id>:<file>, orphan:<id>:<ms>, backup:<id>:<ts>[:redirects]); another trainee's keys stay
// worker.js keyTrainee / withoutBlocked: listAll drops each key whose trainee is on access:blocked. The trainee id is a
// key's last part (trainee:<id>, progress:<id>, checkin:<day>:<id>), except where more follows it: an activity upload,
// a device's unsaved work, Account Repair's backups. Those used to stay in the admin's listing (🛡 storage list) of a
// trainee taken off the program.
// Usage: node .github/scripts/blocked-keys.cjs
const { harness, reporter } = require('./worker-harness.cjs');
const R = reporter();
(async () => {
    const h = await harness();
    const gone = 'ann-gone--b1', kept = 'ben-kept--b1';
    const of = (id) => [`trainee:${id}`, `progress:${id}`, `checkin:2026-12-22:${id}`, `actup:${id}:a1b2`, `orphan:${id}:1766400000000`,
        `backup:${id}:20261222120000000`, `backup:${id}:20261222120000000:redirects`, `backup:${id}:20261222120000000:fresh`, `feedback-admin:${id}`];
    for (const k of of(gone).concat(of(kept))) h.rawPut(k, { k });
    h.rawPut('access:blocked', { ids: { [gone]: { why: 'offboarded' } } });
    const keys = ((await h.api('/api/storage/list', { prefix: '' }, h.admin)).body || {}).keys || [];
    const left = keys.filter((k) => k.includes(gone));
    R.check(!left.length, `a blocked trainee's keys should all leave the listing; still there: ${left.join(', ')}`);
    const miss = of(kept).filter((k) => !keys.includes(k));
    R.check(!miss.length, `another trainee's keys should all stay; missing: ${miss.join(', ')}`);
    R.check(keys.includes('access:blocked'), 'access:blocked itself stays listed');
    R.done('Blocked-keys check passed (every key of a blocked trainee leaves the listing, uploads, unsaved work and backups too; another trainee\'s stay).');
})().catch((e) => { console.error(e); process.exit(1); });
