// @check node — 🗂 John Doe's file read from the CMS (worker-cms-file.js): the system ticket and the batched read, the grader against a correct file (dates and claim numbers per trainee), and the hourly run's budget
// 1. the protocol: the Bearer ticket is base64url(JSON {r:"s", p:"course-cases", exp ≈ now+5 min, j}) "." base64url(HMAC-SHA256
//    keyed "portal-sso:" + PORTAL_SSO_SECRET over the payload text), checked here with node:crypto; the trainees go at most
//    200 to a call, as {key, first, last, batch, u}; no secret, a 404, a 401 and a network failure each give a reason and no results;
// 2. the grader: a perfect Day 1 file → 100; the SOL missing, a wrong BI limit, a wrong Date of Loss → lower, each item named
//    with what it reads; an item in the file but off its screen → 50; the open day leaves what's missing "still to do", a
//    closed day counts it 0; a trainee on case year 2029 with a CMS DOL offset is graded on their own dates and claim
//    numbers (and not on the course's 2026 ones); no John Doe case → "no-case"; no CMS account → "not-found";
// 3. the run: approved, started trainees only; writes a trainee's result only when it changed; keeps within its KV budget;
//    a CMS that isn't deployed leaves the reason in the run and no result; a closed day's item once in the file stays credited.
// Usage: node .github/scripts/cms-read.mjs
import path from 'node:path'; import { pathToFileURL } from 'node:url'; import { createHmac } from 'node:crypto';
const M = await import(pathToFileURL(path.resolve('worker-cms-file.js')).href);
const failures = []; const fail = (m) => failures.push(m);
const SECRET = 'test-secret-123';
const env = { PORTAL_SSO_SECRET: SECRET, LSH_KV: {} };

// ---------- 1. the protocol ----------
const calls = [];
const okFetch = async (url, init) => {
  calls.push({ url, init });
  const body = JSON.parse(init.body);
  return new Response(JSON.stringify({ success: true, at: Date.now(), results: body.trainees.map((t) => ({ key: t.key, found: true, username: t.first.toLowerCase(), cases: [] })) }), { status: 200 });
};
const many = Array.from({ length: 450 }, (_, i) => ({ key: `t${i}`, first: `F${i}`, last: `L${i}`, batch: 'B1', u: i % 2 ? `uid${i}` : '' }));
const r1 = await M.readCms(env, many, { fetch: okFetch });
if (!r1.ok || Object.keys(r1.results).length !== 450) fail(`450 trainees weren't all read: ${JSON.stringify({ ok: r1.ok, n: Object.keys(r1.results).length, why: r1.why })}`);
if (calls.length !== 9 || calls.some((c) => JSON.parse(c.init.body).trainees.length > 50)) fail(`not batched 50 to a call: ${calls.map((c) => JSON.parse(c.init.body).trainees.length)}`);
const c0 = calls[0];
if (c0.url !== 'https://lshcasemanagementtraining-trainingcrm.pages.dev/api/course-cases' || c0.init.method !== 'POST') fail(`wrong endpoint: ${c0.init.method} ${c0.url}`);
const t0 = JSON.parse(c0.init.body).trainees[1];
if (JSON.stringify(Object.keys(t0)) !== JSON.stringify(['key', 'first', 'last', 'batch', 'u', 'caseId']) || t0.u !== 'uid1') fail(`a trainee isn't sent as {key, first, last, batch, u, caseId}: ${JSON.stringify(t0)}`);
const auth = c0.init.headers.Authorization || '';
const m = /^Bearer ([A-Za-z0-9_-]+)\.([A-Za-z0-9_-]+)$/.exec(auth);
if (!m) fail(`the Authorization header isn't "Bearer <payload>.<sig>" in base64url: ${auth}`);
else {
  const want = createHmac('sha256', 'portal-sso:' + SECRET).update(m[1]).digest('base64url');
  if (want !== m[2]) fail('the ticket\'s signature isn\'t HMAC-SHA256 keyed "portal-sso:" + PORTAL_SSO_SECRET over the payload');
  const p = JSON.parse(Buffer.from(m[1], 'base64url').toString('utf8'));
  if (p.r !== 's' || p.p !== 'course-cases' || typeof p.j !== 'string' || !p.j || Math.abs(p.exp - (Date.now() + 5 * 60 * 1000)) > 60000) fail(`the ticket's payload isn't {r:"s", p:"course-cases", exp: now+5min, j}: ${JSON.stringify(p)}`);
  if (Object.keys(p).join() !== 'r,p,exp,j') fail(`the payload holds more than r, p, exp, j: ${Object.keys(p)}`);
}
const one = [{ key: 'a', first: 'A', last: 'B', batch: 'X', u: '' }];
const nos = await M.readCms({}, one, { fetch: okFetch });
if (nos.ok || nos.code !== 'no-secret' || !/PORTAL_SSO_SECRET/.test(nos.why)) fail(`no secret isn't said: ${JSON.stringify(nos)}`);
for (const [status, code, re] of [[404, 'not-deployed', /deployed/], [401, 'refused', /secret/i], [403, 'refused', /secret/i], [500, 'bad-answer', /500/]]) {
  const r = await M.readCms(env, one, { fetch: async () => new Response('{"error":"x"}', { status }) });
  if (r.ok || r.code !== code || !re.test(r.why) || Object.keys(r.results).length) fail(`a ${status} isn't handled as ${code}: ${JSON.stringify(r)}`);
}
const net = await M.readCms(env, one, { fetch: async () => { throw new Error('getaddrinfo ENOTFOUND'); } });
if (net.ok || net.code !== 'unreachable' || !/ENOTFOUND/.test(net.why)) fail(`a network failure isn't handled: ${JSON.stringify(net)}`);
const capped = await M.readCms(env, many, { fetch: okFetch, maxCalls: 2 });
if (capped.calls !== 2 || capped.asked !== 100 || capped.code !== 'partial') fail(`the run's call cap isn't kept: ${JSON.stringify({ calls: capped.calls, asked: capped.asked, code: capped.code })}`);

// ---------- 2. the grader ----------
const card = (rows) => `<div class="pdf-card border-l-4 relative"><button onclick="this.parentElement.remove()">×</button><div class="grid">${rows.map(([l, v]) => `<div><label>${l}</label><div contenteditable="true">${v}</div></div>`).join('')}<div><label>Liability Accepted?</label><select class="prof-input"><option>Pending</option><option>Yes</option></select></div></div></div>`;
const row = (cells) => `<tr>${cells.map((c) => `<td><div contenteditable="true">${c}</div></td>`).join('')}<td><button>×</button></td></tr>`;
function day1Case(o = {}) {
  const lim = o.biLimit || '$10,000.00', dates = o.dates || {}, D = (s) => dates[s] || s, C = (s) => (o.claims || {})[s] || s;
  return {
    id: 'c1', caseId: 'LSH-2026-MVA-000123', clientName: o.client || 'Doe, John', phase: 'Intake', isDraft: false, updatedAt: '2026-11-02T10:00:00Z',
    content: {
      caseType: 'MVA', dateOfLoss: o.dol != null ? o.dol : D('02/06/2026'), solBar: o.sol != null ? o.sol : D('02/06/2028'), solLitigation: '',
      intake: { narrative: 'Front-seat passenger, all-way stop at Maple Hollow &amp; Birch.' },
      html: {
        bi: card([['Policy Holder', 'Robert Smith'], ['Carrier', 'Keystone Mutual Insurance'], ['Policy #', 'KMI-PA-7731045'], ['Claim #', C('KM-26-440871')], ['Adjuster Name', 'Dana Whitfield'], ['Policy Limits', lim]]),
        pipum: card([['Policy Holder', 'Kevin Alvarez'], ['Insurance Carrier', 'Harbor Point Insurance'], ['Claim Number', C('HP-26-7741')], ['Policy Limits', '20k']]) + card([['Policy Holder', 'Margaret Doe'], ['Insurance Carrier', 'Cardinal State Mutual'], ['Claim Number', C('CS-26-20355')], ['Policy Limits', '10000']]),
        facs: row(['Riverton Urgent Care', '(555) 010-1450', '', '02/20/2026']) + row(['Riverton General Hospital', '', '', '']) + row(['Riverton Spine &amp; Rehab', '', '', '']),
        notes: row(['11/02/2026', 'Flagged the 14-day treatment GAP to Atty. Thorne']) + (o.extraNote ? row(['11/02/2026', o.extraNote]) : ''),
        tasks: '', liens: '', lit: '', docs: '', chrono: '', fin: '', pass: '', police: ''
      },
      keyed: { 'kx-parties': { html: `<div class="kx-row"><div contenteditable="true">${o.noSmith ? '' : 'Smith, Robert'}</div><div contenteditable="true">Kevin Alvarez</div><div contenteditable="true">Margaret Doe</div><div contenteditable="true">Ruth Calloway</div></div>`, sels: ['At-Fault Driver'] } },
      inputs: [], sels: []
    }
  };
}
const who1 = { key: 'jd', cf: { caseYear: 2026 }, closed: [], open: 1 };
const g = M.gradeCase({ key: 'jd', found: true, username: 'jdoe', cases: [day1Case()] }, who1);
const d1 = g.days.find((d) => d.n === 1);
const bad = d1 ? d1.items.filter((i) => i.pct !== 100) : [];
if (g.status !== 'graded' || !d1 || d1.pct !== 100 || g.pct !== 100) fail(`a perfect Day 1 file isn't 100: ${g.status} ${d1 && d1.pct} · ${bad.map((i) => `${i.id} ${i.pct} ${i.note}`).join(' | ')}`);
if (d1 && d1.items.length < 15) fail(`Day 1's rubric has only ${d1.items.length} items`);
if (g.caseId !== 'LSH-2026-MVA-000123' || g.username !== 'jdoe') fail(`the case read isn't named: ${g.caseId} ${g.username}`);
const item = (res, id) => [].concat(...res.days.map((d) => d.items)).find((i) => i.id === id) || {};
// missing SOL (open day: still to do; closed: 0)
const noSol = M.gradeCase({ key: 'jd', cases: [day1Case({ sol: '' })] }, who1);
if (item(noSol, 'd1-sol').pct !== null || !item(noSol, 'd1-sol').pending) fail(`the open day's missing SOL isn't "still to do": ${JSON.stringify(item(noSol, 'd1-sol'))}`);
if (!(noSol.days[0].pct < 100)) fail(`an open day with its SOL still to do reads ${noSol.days[0].pct}%: an unfinished file is never 100%`);
// a file barely started (only the client's name) on the open day: far from 100% (the owner: "it should not show 100% if the work is incomplete")
const bare = M.gradeCase({ key: 'jd', cases: [{ id: 9, caseId: 'LSH-1', clientName: 'John Doe', updatedAt: '2026-12-20 10:00:00', content: {}, fields: { clientName: 'John Doe' } }] }, who1);
if (!bare.days[0] || !(bare.days[0].pct <= 10) || !(bare.pct <= 10)) fail(`a file with only the client's name reads ${bare.days[0] && bare.days[0].pct}% (overall ${bare.pct}%): it should be about 4%`);
const noSolShut = M.gradeCase({ key: 'jd', cases: [day1Case({ sol: '' })] }, Object.assign({}, who1, { closed: [1], open: 2 }));
if (item(noSolShut, 'd1-sol').pct !== 0 || !(noSolShut.days[0].pct < 100) || !/Missing/.test(item(noSolShut, 'd1-sol').note)) fail(`a closed day's missing SOL doesn't count 0: ${JSON.stringify(item(noSolShut, 'd1-sol'))} ${noSolShut.days[0].pct}`);
if (!noSolShut.days.some((d) => d.n === 2 && !d.closed)) fail("Day 2 (the open day) isn't graded after Day 1 is passed");
// a wrong BI limit
const lim = M.gradeCase({ key: 'jd', cases: [day1Case({ biLimit: '$25,000' })] }, who1), bi = item(lim, 'd1-bi');
if (bi.pct !== 0 || !/\$25,000\.00/.test(bi.note) || !/\$10,000\.00/.test(bi.note) || !(lim.days[0].pct < 100)) fail(`a wrong BI limit isn't named with what it reads: ${JSON.stringify(bi)} ${lim.days[0].pct}`);
if (/\$10,000/.test(bi.noteMe || '')) fail(`the trainee's note gives the answer away: ${bi.noteMe}`);
// the points: each item carries its own, a wrong limit costs its 10; the day is earned of due
{ const d = lim.days[0], b = item(lim, 'd1-bi');
  if (b.pts !== 10 || b.earned !== 0 || item(lim, 'd1-smith').pts !== 5) fail(`the rubric's points aren't carried on the items: ${JSON.stringify([b.pts, b.earned, item(lim, 'd1-smith').pts])}`);
  if (d.due !== d.total || d.earned !== d.due - 10 || d.pct !== Math.round(100 * d.earned / d.due)) fail(`Day 1's points don't add up: ${JSON.stringify({ due: d.due, earned: d.earned, total: d.total, pct: d.pct })}`); }
// a wrong DOL
const dol = M.gradeCase({ key: 'jd', cases: [day1Case({ dol: '02/16/2026' })] }, who1), di = item(dol, 'd1-dol');
if (di.pct !== 0 || !/02\/16\/2026/.test(di.note) || !/02\/06\/2026/.test(di.note)) fail(`a wrong Date of Loss isn't named: ${JSON.stringify(di)}`);
// the CMS's named fields (cases[].fields): graded from them, not the positional content
const fieldsCase = (o = {}) => ({ id: 'c9', caseId: 'LSH-2026-MVA-000900', clientName: 'John Doe', phase: 'Intake', updatedAt: '2026-11-03T10:00:00Z', content: { inputs: [], sels: [] },
  fields: { clientName: 'John Doe', dateOfLoss: '02/06/2026', sol: o.sol != null ? o.sol : '02/06/2028', caseType: 'MVA', phase: 'Intake',
    profile: { narrative: 'Front-seat passenger at the all-way stop.' },
    biClaims: [{ 'Policy Holder': 'Robert Smith', Carrier: 'Keystone Mutual Insurance', 'Claim #': 'KM-26-440871', 'Policy Limits': o.biLimit || '$10,000' }],
    pipUmClaims: [{ 'Policy Holder': 'Kevin Alvarez', 'Insurance Carrier': 'Harbor Point Insurance', 'Claim Number': 'HP-26-7741', 'Policy Limits': '$20,000' }, { 'Policy Holder': 'Margaret Doe', 'Insurance Carrier': 'Cardinal State Mutual', 'Claim Number': 'CS-26-20355', 'Policy Limits': '$10,000' }],
    providers: [{ facility: 'Riverton Urgent Care' }, { facility: 'Riverton General Hospital' }, { facility: 'Riverton Spine & Rehab' }],
    notes: [{ date: '11/02/2026', staff: 'JD', text: 'Flagged the 14-day treatment GAP to Atty. Thorne' }],
    keyedRows: { 'kx-parties': [{ Role: 'At-Fault Driver', 'Full Name': 'Robert Smith' }, { 'Full Name': 'Kevin Alvarez' }, { 'Full Name': 'Margaret Doe' }, { Role: 'Witness', 'Full Name': 'Ruth Calloway' }] } } });
const gf = M.gradeCase({ key: 'jd', found: true, status: 'Approved', cases: [fieldsCase()] }, who1), f1 = gf.days.find((d) => d.n === 1);
if (gf.status !== 'graded' || !f1 || f1.pct !== 100) fail(`a perfect Day 1 file read from the named fields isn't 100: ${f1 && f1.pct} · ${(f1 ? f1.items.filter((i) => i.pct !== 100) : []).map((i) => `${i.id} ${i.pct} ${i.note}`).join(' | ')}`);
if (gf.cmsStatus !== 'Approved') fail('the CMS account status isn\'t kept (shown only)');
const ff = M.gradeCase({ key: 'jd', cases: [fieldsCase({ biLimit: '$25,000', sol: '' })] }, who1);
if (item(ff, 'd1-bi').pct !== 0 || !item(ff, 'd1-sol').pending) fail(`the named fields' wrong BI limit or missing SOL isn't caught: ${JSON.stringify([item(ff, 'd1-bi'), item(ff, 'd1-sol')])}`);
// only a John Doe case counts (newest first), and never a Training Library file
const other = Object.assign(fieldsCase(), { caseId: 'X-1', clientName: 'Jane Roe', fields: Object.assign(fieldsCase().fields, { clientName: 'Jane Roe' }) });
const lib = Object.assign(day1Case(), { caseId: 'MC-53', content: Object.assign(day1Case().content, { trainingLibraryId: 'MC-53' }) });
const pick = M.gradeCase({ key: 'jd', cases: [other, lib, fieldsCase()] }, who1);
if (pick.caseId !== 'LSH-2026-MVA-000900') fail(`the John Doe case read isn't the trainee's own John Doe file: ${pick.caseId}`);
if (M.gradeCase({ key: 'jd', cases: [other, lib] }, who1).status !== 'no-case') fail('a non-John Doe case or a Training Library file was graded as John Doe');
// tolerant: a date written another way, a name in either order (the client "Doe, John" above), money as 20k / 10000
const iso = M.gradeCase({ key: 'jd', cases: [day1Case({ dol: 'Feb 6, 2026', sol: '2028-02-06' })] }, who1);
if (item(iso, 'd1-dol').pct !== 100 || item(iso, 'd1-sol').pct !== 100) fail(`dates written another way aren't read: ${JSON.stringify([item(iso, 'd1-dol'), item(iso, 'd1-sol')])}`);
// off its screen: Robert Smith only in a note
const off = M.gradeCase({ key: 'jd', cases: [day1Case({ noSmith: true, extraNote: 'Robert Smith ran the stop sign' })] }, who1), sm = item(off, 'd1-smith');
if (sm.pct !== 50 || !/Parties Involved/.test(sm.note)) fail(`a party only in the notes isn't half credit with where it goes: ${JSON.stringify(sm)}`);
// per-trainee dates: case year 2029 (+1092 days) and a CMS DOL offset of +3 days
const T = M.datesOf({ caseYear: 2029, dolOffset: 3, dolYear: 2029 });
const shiftD = (s) => { const n = M.expectDay(s, T), x = new Date(n * 864e5); return `${String(x.getUTCMonth() + 1).padStart(2, '0')}/${String(x.getUTCDate()).padStart(2, '0')}/${x.getUTCFullYear()}`; };
if (shiftD('02/06/2026') !== '02/05/2029') fail(`case year 2029 with a +3 offset doesn't put the DOL on 02/05/2029: ${shiftD('02/06/2026')}`);
const dates = { '02/06/2026': shiftD('02/06/2026'), '02/06/2028': '02/05/2031' };
const claims = { 'KM-26-440871': 'KM-29-440871', 'HP-26-7741': 'HP-29-7741', 'CS-26-20355': 'CS-29-20355' };
const whoY = { key: 'y', cf: { caseYear: 2029, dolOffset: 3, dolYear: 2029 }, closed: [], open: 1 };
const gy = M.gradeCase({ key: 'y', cases: [day1Case({ dates, claims })] }, whoY);
if (gy.days[0].pct !== 100) fail(`a 2029 trainee's own dates and claims aren't 100: ${gy.days[0].items.filter((i) => i.pct !== 100).map((i) => `${i.id} ${i.note}`).join(' | ')}`);
if (!/02\/05\/2029/.test(item(gy, 'd1-dol').name)) fail(`the trainer's label isn't in the trainee's own dates: ${item(gy, 'd1-dol').name}`);
const gy26 = M.gradeCase({ key: 'y', cases: [day1Case()] }, whoY);
if (item(gy26, 'd1-dol').pct !== 0) fail(`a 2029 trainee's file with the course's 2026 DOL isn't wrong: ${JSON.stringify(item(gy26, 'd1-dol'))}`);
// no case, no account
const nc = M.gradeCase({ key: 'jd', found: true, username: 'jdoe', cases: [] }, who1);
if (nc.status !== 'no-case' || !/No John Doe case/.test(nc.why) || nc.pct !== null) fail(`no John Doe case isn't "no-case": ${JSON.stringify(nc)}`);
const nf = M.gradeCase({ key: 'jd', found: false, why: 'No CMS user matches' }, who1);
if (nf.status !== 'not-found' || !/No CMS user/.test(nf.why)) fail(`no CMS account isn't "not-found": ${JSON.stringify(nf)}`);
// matching helpers
if (!M.hasName('Doe, John', 'John Doe') || M.hasName('John Smith and Jane Doe went far away from all of this to somewhere quite distant indeed, Doe', 'Jon Doe')) fail('names in either order (and not a different first name)');
const mi = M.moneyIn('Limits $10,000/$20,000 · 10k · 1,584.00 · claim KM-26-440871 · 02/06/2026');
for (const c of [1000000, 2000000, 158400]) if (!mi.has(c)) fail(`money ${c / 100} not read from "${[...mi]}"`);
if (mi.has(44087100) || mi.has(202600)) fail(`a claim number or a date read as money: ${[...mi]}`);

// ---------- 3. the run ----------
const store = new Map();
const kv = { get: async (k) => (store.has(k) ? store.get(k) : null), put: async (k, v) => { store.set(k, String(v)); } };
let kvOps = 0; const countedKv = { get: async (k) => { kvOps++; return kv.get(k); }, put: async (k, v) => { kvOps++; return kv.put(k, v); } };
const D = { json: (o, s = 200) => new Response(JSON.stringify(o), { status: s }), kvOf: () => countedKv, listAll: async (e, p) => [...store.keys()].filter((k) => k.startsWith(p)) };
const put = (k, v) => store.set(k, JSON.stringify(v));
put('trainee:ann', { approved: true, name: 'Ann Lee', firstName: 'Ann', lastName: 'Lee', batch: 'B1', portalUid: 'u-ann', caseFlow: { days: { 1: { id: 11, passed: false } } } });
put('progress:ann', { data: { 'case-flow': { caseYear: 2026, modules: {} } } });
put('trainee:bob', { approved: true, name: 'Bob Day', batch: 'B1' });   // never started Case Flow
put('trainee:cat', { approved: false, name: 'Cat Ray', batch: 'B1' });   // not approved
put('progress:cat', { data: { 'case-flow': {} } });
let cmsSaw = [];
const cmsFetch = async (url, init) => { const b = JSON.parse(init.body); cmsSaw = b.trainees.map((t) => t.key); return new Response(JSON.stringify({ success: true, at: Date.now(), results: b.trainees.map((t) => ({ key: t.key, found: true, username: 'ann', cases: [day1Case()] })) }), { status: 200 }); };
const run1 = await M.runRead(env, D, { fetch: cmsFetch, kvBudget: 150 });
if (JSON.stringify(cmsSaw) !== '["ann"]') fail(`the run didn't ask for the approved, started trainees only: ${cmsSaw}`);
const ann = JSON.parse(store.get('cmsread:ann') || 'null');
if (!run1.ok || !ann || ann.pct !== 100 || run1.written !== 1) fail(`the run didn't keep Ann's result: ${JSON.stringify(run1)} ${ann && ann.pct}`);
if (run1.kvOps > 150) fail(`the run used ${run1.kvOps} KV operations, over its budget of 150`);
kvOps = 0; const run2 = await M.runRead(env, D, { fetch: cmsFetch, kvBudget: 150 });
if (run2.written !== 0) fail(`an unchanged result was written again (${run2.written})`);
const run2b = await M.runRead(env, D, { fetch: cmsFetch, kvBudget: 150 });
if (run2b.saved !== false || run2b.written !== 0) fail('a quiet hour (nothing changed) wrote the run\'s record again');
// more trainees than the run's calls: each run starts after the last one asked, so everyone's turn comes round
{
  const st = new Map(), kv2 = { get: async (k) => (st.has(k) ? st.get(k) : null), put: async (k, v) => { st.set(k, String(v)); } };
  const D2 = { json: D.json, kvOf: () => kv2, listAll: async (e, p) => [...st.keys()].filter((k) => k.startsWith(p)) };
  for (let i = 0; i < 130; i++) { const id = `r${String(i).padStart(3, '0')}`; st.set(`trainee:${id}`, JSON.stringify({ approved: true, firstName: 'R' + i, lastName: 'Q', batch: 'B3' })); st.set(`progress:${id}`, JSON.stringify({ data: { 'case-flow': { caseYear: 2026 } } })); }
  const seen = new Set(); let asked = [];
  const f2 = async (url, init) => { const b = JSON.parse(init.body); asked.push(...b.trainees.map((t) => t.key)); b.trainees.forEach((t) => seen.add(t.key)); return new Response(JSON.stringify({ success: true, results: b.trainees.map((t) => ({ key: t.key, found: true, cases: [] })) }), { status: 200 }); };
  for (let h = 0; h < 4; h++) { asked = []; await M.runRead({ PORTAL_SSO_SECRET: 'x', CMS_READ_CALLS: '1' }, D2, { fetch: f2, kvBudget: 600 }); }
  if (seen.size !== 130) fail(`with 50 a run, four runs didn't reach all 130 trainees (${seen.size})`);
}
// 🔗 a pasted Case ID: sent in the hourly run's body, and the pasted case graded whatever its client name
{
  const st = new Map(), kv3 = { get: async (k) => (st.has(k) ? st.get(k) : null), put: async (k, v) => { st.set(k, String(v)); } };
  const D3 = { json: D.json, kvOf: () => kv3, listAll: async (e, p) => [...st.keys()].filter((k) => k.startsWith(p)) };
  st.set('trainee:rye', JSON.stringify({ approved: true, firstName: 'Ry', lastName: 'E', batch: 'B4' }));
  st.set('progress:rye', JSON.stringify({ data: { 'case-flow': { caseYear: 2026 }, 'cms-case-id': { id: ' lsh-2026-mva-000555 ', at: '2026-12-01' } } }));
  st.set('trainee:sam', JSON.stringify({ approved: true, firstName: 'Sam', lastName: 'Q', batch: 'B4' }));
  st.set('progress:sam', JSON.stringify({ data: { 'case-flow': { caseYear: 2026 }, 'cms-case-id': { id: 'x<script>' } } }));
  let body = null;
  const f3 = async (url, init) => { body = JSON.parse(init.body); return new Response(JSON.stringify({ success: true, results: body.trainees.map((t) => t.key === 'rye'
    ? { key: 'rye', found: true, pastedCaseId: t.caseId, pastedFound: true, cases: [Object.assign(day1Case({ client: 'Doe Jonathan Test' }), { caseId: 'LSH-2026-MVA-000555', pasted: true }), Object.assign(day1Case(), { caseId: 'LSH-2026-MVA-000999' })] }
    : { key: t.key, found: true, cases: [] }) }), { status: 200 }); };
  await M.runRead({ PORTAL_SSO_SECRET: 'x' }, D3, { fetch: f3, kvBudget: 600 });
  const sent = Object.fromEntries((body ? body.trainees : []).map((t) => [t.key, t.caseId]));
  if (sent.rye !== 'LSH-2026-MVA-000555' || sent.sam !== '') fail(`the run's body doesn't carry each trainee's pasted Case ID (and only a valid one): ${JSON.stringify(sent)}`);
  const rye = JSON.parse(st.get('cmsread:rye') || 'null');
  if (!rye || rye.caseId !== 'LSH-2026-MVA-000555' || !rye.pasted || rye.pastedFound !== true) fail(`the pasted case isn't the one graded: ${JSON.stringify(rye && { caseId: rye.caseId, pasted: rye.pasted, pf: rye.pastedFound })}`);
  const nf = M.gradeCase({ key: 'x', found: true, pastedCaseId: 'LSH-1', pastedFound: false, cases: [day1Case()] }, Object.assign({}, who1, { caseId: 'LSH-1' }));
  if (nf.pastedFound !== false || nf.caseId !== 'LSH-2026-MVA-000123') fail(`a pasted Case ID not found isn't said, or the newest John Doe case isn't graded instead: ${JSON.stringify([nf.pastedFound, nf.caseId])}`);
  if (M.okCaseId('LSH-2026-MVA-123456') !== 'LSH-2026-MVA-123456' || M.okCaseId('ab') || M.okCaseId('a b c d e f') || M.okCaseId('x'.repeat(41))) fail('the Case ID format check is wrong');
}
// a budget too small for every trainee: it stops within it, and the next runs carry on
for (let i = 0; i < 120; i++) { put(`trainee:z${i}`, { approved: true, name: `Zed${i} Q`, batch: 'B2' }); put(`progress:z${i}`, { data: { 'case-flow': {} } }); }
const run3 = await M.runRead(env, D, { fetch: cmsFetch, kvBudget: 60 });
if (run3.kvOps > 61) fail(`a 60-operation budget used ${run3.kvOps}`);
if (!(run3.refreshed > 0 && run3.refreshed < 120)) fail(`the run didn't stop within its budget (${run3.refreshed} refreshed)`);
// the CMS not deployed: the reason is kept, no result is touched
const before = store.get('cmsread:ann');
await M.runRead(env, D, { fetch: async () => new Response('Not found', { status: 404 }), kvBudget: 150 });
const runKept = JSON.parse(store.get('cm-read-run') || store.get('cms-read-run') || 'null');
if (!runKept || runKept.ok || runKept.code !== 'not-deployed' || store.get('cmsread:ann') !== before) fail(`a 404 isn't kept as the run's reason: ${runKept && runKept.code}`);
// the API: a trainee reads only their own; a trainer reads the report with the run's reason
const mine = await (await M.cmsFileApi(env, D, { role: 't', id: 'ann' }, { action: 'mine' })).json();
if (!mine.result || mine.result.key !== 'ann') fail('a trainee doesn\'t read their own result');
const theirs = await M.cmsFileApi(env, D, { role: 't', id: 'ann' }, { action: 'reportAll', traineeIds: ['ann'] });
if (theirs.status !== 403) fail(`a trainee can read the report (${theirs.status})`);
const rep = await (await M.cmsFileApi(env, D, { role: 'a', id: 'x' }, { action: 'reportAll', traineeIds: ['ann', 'bob'] })).json();
if (!rep.results.ann || rep.results.bob || !rep.run || rep.run.code !== 'not-deployed' || rep.run.roster) fail(`the trainer's report is wrong: ${JSON.stringify(Object.keys(rep.results))} ${JSON.stringify(rep.run)}`);
// a closed day's item once in the file stays credited
const prev = { at: '2026-11-01', days: [{ n: 1, closed: true, items: [{ id: 'd1-gap', pct: 100 }] }] };
const now1 = M.gradeCase({ key: 'jd', cases: [day1Case()] }, Object.assign({}, who1, { closed: [1], open: 2 }));
item(now1, 'd1-gap').pct = 0;
const kept = M.keepBest(now1, prev);
if (item(kept, 'd1-gap').pct !== 100) fail('a closed day\'s item once in the file wasn\'t kept');

if (failures.length) { console.error('CMS read check FAILED:\n- ' + failures.join('\n- ')); process.exit(1); }
console.log('CMS read check passed (the system ticket and batches of 50; 404, 401/403, 5xx, no secret and network failures said; a perfect Day 1 file 100, a missing SOL, a wrong limit and a wrong DOL named; each trainee\'s own dates and claims; no case and no account said; the hourly run within its budget, written only when changed).');
