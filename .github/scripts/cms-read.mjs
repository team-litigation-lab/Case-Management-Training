// @check node — 🗂 John Doe's file read from the CMS (worker-cms-file.js): the system ticket and the batched read, the grader against a correct file (dates and claim numbers per trainee), and the hourly run's budget
// 1. the protocol: the Bearer ticket is base64url(JSON {r:"s", p:"course-cases", exp ≈ now+5 min, j}) "." base64url(HMAC-SHA256
//    keyed "portal-sso:" + PORTAL_SSO_SECRET over the payload text), checked here with node:crypto; the trainees go at most
//    200 to a call, as {key, first, last, batch, u}; no secret, a 404, a 401 and a network failure each give a reason and no results;
// 2. the grader: a correct file (the CMS's named fields) at the end of each Case Flow day → 100 on every day (closed days
//    carried with keepBest); every tab is checked (TABS), every item names its source and is worth 5 or 10; each wrong entry
//    is ✗ 0 with what it reads and what it should be for the trainer, never the answer for the trainee: a provider's charge
//    (the duplicate in, PIP's payment), the chronology out of order, a date of service missing or under another provider,
//    a wrong UM limit, a PD note without Margaret Doe's ownership (and one making it John's), a transposed claim or report
//    number, the planted DOB, the client as driver, the Civic as his, the interim lien, the draft wages, the miscounted
//    demand deadline, the Saturday brief (a wrong core item lowers its day; a wrong 5-point item is an optional tip and
//    leaves the day at 100); PD ownership written several ways is credited; an incomplete file is never 100;
//    the open day leaves what's missing "still to do", a closed day counts it 0; a trainee on case year 2029 with a CMS DOL
//    offset is graded on their own dates, claim numbers and vehicle years; the older positional file is still read;
//    no John Doe case → "no-case"; no CMS account → "not-found";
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
// a correct John Doe CMS file (named fields) as it stands at the end of Case Flow day `n` (Track A's Day 3 figures replaced by Track B's on Day 5)
function perfectFields(n) {
  const at = (d, v, e) => (n >= d ? v : e);
  const prov = (facility, specialty, dates, charges, status) => ({ facility, specialty, phone: '(555) 010-1000', datesOfTreatment: dates, status: n >= 2 ? status : 'Active', charges: n >= 2 ? charges : '' });
  const F = {
    clientName: 'John Doe', phone: '(555) 010-2288', dateOfLoss: '02/06/2026', sol: '02/06/2028', caseType: 'MVA', phase: at(4, 'Litigation', 'Pre-Litigation'), attorney: 'Atty. Elijah Thorne',
    profile: { dob: '08/14/1991', email: 'john.doe@example.com', address: '2214 Maple Hollow Rd, Riverton', emergencyContact: { name: 'Margaret Doe', phone: '(555) 010-2291', relationship: 'Mother' },
      employer: 'Northgate Distribution', jobTitle: 'Warehouse shift lead', narrative: 'Front-seat passenger in Kevin Alvarez\'s 2020 Ford Escape; T-boned at the all-way stop.' },
    police: { reportKind: 'Crash report', agency: 'Riverton Police Department', reportNumber: 'RPD-26-018842', officer: 'Ofc. Thomas Garner #2217', narrative: '02/06/2026: Robert Smith cited for failure to stop at the stop sign.' },
    healthInsurance: { carrier: 'Peach State Health Plan', memberId: 'PSH-55017742', groupNumber: 'GRP-41208' },
    biClaims: [{ 'Policy Holder': 'Robert Smith', Carrier: 'Keystone Mutual Insurance', 'Policy #': 'KMI-PA-7731045', 'Claim #': 'KM-26-440871', 'Adjuster Name': 'Dana Whitfield', 'Liability Accepted?': 'Yes', 'Policy Limits': '$10,000' }],
    pipUmClaims: [
      { 'Coverage Type': 'Host UM', 'Policy Holder': 'Kevin Alvarez', 'Insurance Carrier': 'Harbor Point Insurance', 'Policy #': 'HPA-4402917', 'Claim Number': 'HP-26-7741', 'Adjuster Name': 'Marcus Bell', 'Policy Limits': '$20,000' },
      { 'Coverage Type': 'Relative UM', 'Policy Holder': 'Margaret Doe', 'Insurance Carrier': 'Cardinal State Mutual', 'Policy #': 'CSM-AU-5580213', 'Claim Number': 'CS-26-20355', 'Adjuster Name': 'Teresa Okafor', 'Policy Limits': '$10,000' },
      { 'Coverage Type': 'PIP', 'Policy Holder': 'Kevin Alvarez', 'Insurance Carrier': 'Harbor Point Insurance', 'Claim Number': 'HP-26-7741', 'Policy Limits': '$10,000' },
      { 'Coverage Type': 'MedPay', 'Policy Holder': 'Kevin Alvarez', 'Insurance Carrier': 'Harbor Point Insurance', 'Claim Number': 'HP-26-7741', 'Policy Limits': '$5,000' }],
    subrogation: at(2, { agency: 'Peach State Health Plan', lienHolder: 'Peach State Health Plan', claimNumber: 'SRU-26-03318', lienAmount: '$1,860.00' }, { agency: 'Peach State Health Plan', lienHolder: 'Peach State Health Plan', claimNumber: '', lienAmount: '' }),
    liens: [
      { 'Type of Lien': 'LOP', 'Lienholder Entity': 'Riverton Spine & Rehab', 'Claim / File #': '', 'Lien Amount': at(2, '$6,105.00', ''), 'Lien Status': 'Open', 'Date Notified / Letter Date': '02/23/2026',
        'Final Payoff': at(5, '$4,275.00', at(3, '$4,580.00', '')), 'Lien Notes': at(5, 'Payoff Letter 07/16/2027', at(3, 'Payoff Letter 10/12/2026', 'LOP signed 02/23/2026')) },
      { 'Type of Lien': 'Health plan reimbursement', 'Lienholder Entity': 'Peach State Health Plan', 'Claim / File #': at(2, 'SRU-26-03318', ''), 'Lien Amount': at(2, '$1,860.00', ''), 'Date Notified / Letter Date': '02/27/2026',
        'Final Payoff': at(5, '$1,116.00', at(3, '$1,240.00', '')), 'Lien Notes': at(5, 'Accepted 07/14/2027', at(3, 'Accepted 10/09/2026', 'Notice of reimbursement rights 02/27/2026')) }],
    providers: [
      prov('Riverton Urgent Care', 'Urgent care', '02/20/2026', '$685.00', 'Discharged'),
      prov('Riverton Fire EMS', 'EMS / ambulance transport', '02/20/2026', '$2,182.60', 'Completed'),
      prov('Riverton General Hospital', 'Emergency department', '02/20/2026 – 02/21/2026', '$24,400.00', 'Discharged'),
      prov('Riverton Spine & Rehab', 'Chiropractic + PT', '02/24/2026 – 06/05/2026', '$6,105.00', 'Discharged at MMI'),
      ...(n >= 2 ? [prov('Lakeside Orthopedics', 'Orthopedics', '03/05/2026, 03/27/2026, 04/20/2026, 06/12/2026', '$1,920.00', 'Released at MMI 06/12/2026'),
        prov('Summit Imaging Center', 'Imaging (MRI)', '03/13/2026', '$2,395.00', 'Completed'), prov('Crescent Pain & Spine', 'Pain management', '05/15/2026', '$3,400.00', 'Completed'),
        prov('Riverton Drug', 'Pharmacy', '02/20/2026 – 06/12/2026', '$312.40', 'Closed')] : [])],
    chronology: [
      { datesOfService: ['02/20/2026'], facility: 'Riverton Urgent Care', notes: 'Neck and back pain' },
      { datesOfService: ['02/20/2026', '02/21/2026'], facility: 'Riverton General Hospital', notes: 'ED; overnight' },
      { datesOfService: ['02/24/2026', '04/02/2026'], facility: 'Riverton Spine & Rehab', notes: 'Chiro + PT' },
      ...(n >= 2 ? [{ datesOfService: ['03/05/2026', '03/27/2026'], facility: 'Lakeside Orthopedics' }, { datesOfService: ['03/13/2026'], facility: 'Summit Imaging Center' },
        { datesOfService: ['04/20/2026'], facility: 'Lakeside Orthopedics' }, { datesOfService: ['04/21/2026', '06/05/2026'], facility: 'Riverton Spine & Rehab' },
        { datesOfService: ['05/15/2026'], facility: 'Crescent Pain & Spine' }, { datesOfService: ['06/12/2026'], facility: 'Lakeside Orthopedics', notes: 'MMI' }] : [])],
    otherTreatmentNotes: 'Treatment gap: 14 days, 02/06 → 02/20/2026. Care disrupted 04/02/2026 → 04/21/2026 (19 days; missed 04/03, 04/07, 04/09, 04/14).',
    clientVehicle: { year: '2020', make: 'Ford', model: 'Escape', plate: '', owner: 'Kevin Alvarez', driver: 'Kevin Alvarez' },
    thirdPartyVehicle: { year: '2017', make: 'Chevrolet', model: 'Silverado', owner: 'Robert Smith', driver: 'Robert Smith', carrierPolicy: 'Keystone Mutual KMI-PA-7731045' },
    caseCosts: [
      ...(n >= 3 ? [{ date: '02/10/2026', description: 'Police Report', amount: '$25.00' }, { date: '03/01/2026', description: 'Medical records & billing', amount: '$214.75' },
        { date: '02/17/2026', description: 'Certified mail', amount: '$72.00' }, { date: '03/20/2026', description: 'MRI images on disc', amount: '$25.00' }, { date: '08/31/2026', description: 'Postage & copies', amount: '$150.00' },
        { date: '', description: 'Total (pre-suit)', amount: n >= 5 ? '' : '$486.75' }] : []),
      ...(n >= 5 ? [{ date: '09/24/2026', description: 'Filing fee & summons', amount: '$218.00' }, { date: '10/14/2026', description: 'Allied Process Services', amount: '$285.00' },
        { date: '03/18/2027', description: 'Mediation (Benton)', amount: '$1,200.00' }, { date: '06/22/2027', description: 'Arbitration (Whitcomb)', amount: '$900.00' },
        { date: '02/18/2027', description: 'Riverton Court Reporting: deposition transcript', amount: '$645.50' }, { date: '05/01/2027', description: 'Certified records', amount: '$160.00' },
        { date: '', description: 'Total costs', amount: '$3,895.25' }] : [])],
    notes: [
      { date: '02/09/2026', staff: 'JD', text: 'Conflict Check run on Robert Smith, Kevin Alvarez, Margaret Doe, Ruth Calloway: clear.' },
      { date: '02/09/2026', staff: 'JD', text: 'Corrected: John was the passenger (not the driver); DOB 08/14/1991; report RPD-26-018842. Summary sent to Atty. Thorne.' },
      { date: '02/09/2026', staff: 'JD', text: 'Retainer and HIPAA authorization signed 02/09/2026.' },
      { date: '02/12/2026', staff: 'JD', text: 'Dana Whitfield (Keystone) called John: told in writing we represent him, no direct contact. Atty. Thorne told the same day.' },
      { date: '02/17/2026', staff: 'JD', text: 'LORs sent 02/17/2026. Verified: Harbor Point 03/02/2026, Cardinal State 03/09/2026, Keystone Dec Page 03/20/2026.' },
      { date: '02/18/2026', staff: 'JD', text: 'PD: the 2019 Honda Civic is Margaret Doe\'s; she owns it. The PD claim and the rental are hers. PD touches John\'s case only as evidence of the impact and through his rides to treatment, never as a claim of his.' },
      { date: '04/10/2026', staff: 'JD', text: 'Final Warning Letter sent 04/10/2026 (Drop Warning). John called back 04/17/2026; file restored 04/20/2026.' },
      { date: '04/02/2026', staff: 'JD', text: 'Flagged the 14-day treatment gap (02/06 → 02/20/2026) to Atty. Thorne.' },
      ...(n >= 2 ? [{ date: '03/04/2026', staff: 'JD', text: 'GIRP note of the recorded gap call, 03/04/2026. Privileged.' },
        { date: '07/16/2026', staff: 'JD', text: 'Atty. Thorne decided: a time-limited demand for the BI limits, served 07/20/2026.' },
        { date: '08/05/2026', staff: 'JD', text: 'Keystone offered $3,500 on 08/05/2026.' },
        { date: '08/17/2026', staff: 'JD', text: 'Release review sent to Atty. Thorne 08/14/2026; approved a Limited Release 08/17/2026.' }] : []),
      ...(n >= 3 ? [{ date: '10/14/2026', staff: 'JD', text: 'Vance & Kettering charging lien: $6,666.67 held on Atty. Thorne\'s instruction; withdrawn 10/19/2026.' },
        { date: '10/22/2026', staff: 'JD', text: n >= 5 ? 'Keystone check 0048213 received.' : 'Keystone check 0048213 received. Disbursement 10/22/2026: net to client $20,359.92.' }] : []),
      ...(n >= 4 ? [{ date: '04/12/2027', staff: 'JD', text: 'UM impasse: Harbor Point offers $8,000 against $20,000, Cardinal State $6,000 against $10,000; routed to arbitration for Atty. Thorne.' }] : []),
      ...(n >= 5 ? [{ date: '02/03/2027', staff: 'JD', text: 'Margaret Doe reached John 02/03/2027; told only that the firm needs him to call.' },
        { date: '07/30/2027', staff: 'JD', text: 'Disbursement 07/30/2027: net to client $14,713.75.' }] : [])],
    tasks: [
      { date: '02/06/2028', staff: 'JD', text: 'SOL 02/06/2028' }, { date: '02/20/2026', staff: 'JD', text: 'LOR acknowledgement follow-up' },
      { date: '03/19/2026', staff: 'JD', text: 'Rental ends: treatment rides' }, { date: '04/20/2026', staff: 'JD', text: 'Final Warning response due' },
      ...(n >= 2 ? [{ date: '08/21/2026', staff: 'JD', text: 'BI time-limited demand deadline' }] : []),
      ...(n >= 4 ? [{ date: '01/22/2027', text: 'Service deadline' }, { date: '01/04/2027', text: 'Discovery responses and RFAs due' }, { date: '12/10/2026', text: 'CMC' }, { date: '03/15/2027', text: 'Plaintiff experts' },
        { date: '04/15/2027', text: 'Defense experts' }, { date: '08/12/2027', text: 'Pretrial' }, { date: '02/04/2028', text: 'Internal SOL hard date; filing cutoff 11/05/2027' },
        { date: '03/11/2027', text: 'Mediation statement due' }, { date: '06/02/2027', text: 'Arbitration exhibit exchange' }] : []),
      ...(n >= 5 ? [{ date: '01/13/2027', text: 'Smith\'s discovery responses due' }, { date: '02/18/2027', text: 'Deposition 10:00' }, { date: '02/16/2027', text: 'Deposition test call' }] : [])],
    litigation: n >= 4 ? { sol: '02/06/2028', complaintFiled: '09/24/2026', discoveryCutoff: '05/28/2027', trialDate: '09/13/2027', court: 'State Court of Riverton County, No. 26-CV-04417',
      tracker: n >= 5 ? [{ taskType: 'Service', party: 'Robert Smith', dueDate: '10/14/2026', status: 'Served; affidavit filed 10/16/2026' }, { taskType: 'Answer', party: 'Robert Smith', dueDate: '11/13/2026', status: 'Filed 11/12/2026' }] : [] } : {},
    keyed: {
      'kx-pd-claim': { against: 'Robert Smith', carrier: 'Keystone Mutual', claim: at(2, 'KM-26-440871-PD', ''), liability: 'Accepted 02/17/2026', adjuster: 'Leah Moran', limit: '$25,000', rental: '$42.00/day',
        estimate: at(5, '$9,255.00 ($6,940 + $2,315)', ''), shop: at(5, 'Riverton Collision Center', ''), outcome: at(5, 'Rental $1,260 paid; Loss of Use $2,016 and DV $3,600 vs $792 disputed', ''),
        notes: 'Margaret Doe owns the 2019 Honda Civic LX; the PD claim and rental are hers.' },
      ...(n >= 2 ? { 'kx-wages': { employer: 'Northgate Distribution', 'rate-of-pay': '$22.00/hour', 'hours-per-week': '40 (8-hour shifts)', 'work-days-missed': '9 shifts', 'lost-wages-claimed': '$1,584.00', 'wage-verification': 'Verified 06/30/2026 (Angela Ruiz)' } } : {}),
      ...(n >= 3 ? { 'kx-settlement': { 'settled-with-carrier-party': 'Keystone Mutual', 'date-settled': '08/28/2026', 'gross-settlement': '$10,000.00', 'release-signed': 'Limited Release 08/28/2026', 'check-received-disbursed': 'Check 0048213 received 09/04/2026',
          'offer-and-counter-history': '$3,500 on 08/05/2026', notes: n >= 5 ? 'Gross $40,000 · Fee 40% $16,000.00 · Costs $3,895.25 · Net $14,713.75' : 'Total specials $42,984.00 (Medical Specials $41,400) · Gross $40,000 · Fee $13,333.33 · Costs $486.75 · Net $20,359.92' },
        'kx-settlement-um': { 'settled-with-carrier-party': 'Harbor Point and Cardinal State', 'gross-settlement': '$20,000 + $10,000 = $30,000.00', 'date-settled': '09/29/2026' } } :
        n >= 2 ? { 'kx-settlement': { 'offer-and-counter-history': '$3,500 on 08/05/2026', notes: 'Medical Specials $41,400.00 · Total specials $42,984.00' } } : {}) },
    keyedRows: {
      'kx-parties': [
        { Role: 'At-Fault Driver', 'Full Name': 'Robert Smith', 'Insurance Carrier / Claim #': 'Keystone Mutual · KM-26-440871', 'Vehicle Year / Make / Model': '2017 Chevrolet Silverado', 'Street Address': n >= 5 ? '4410 Quarry Ridge Ct, Millbrook' : '118 Larkspur Ln' },
        { Role: 'Host Driver', 'Full Name': 'Kevin Alvarez', 'Insurance Carrier / Claim #': 'Harbor Point · HP-26-7741', 'Vehicle Year / Make / Model': '2020 Ford Escape', 'Vehicle Owner': 'Kevin Alvarez' },
        { Role: 'Resident Relative (mother)', 'Full Name': 'Margaret Doe', Phone: '(555) 010-2291', 'Insurance Carrier / Claim #': 'Cardinal State · CS-26-20355', 'Vehicle Year / Make / Model': '2019 Honda Civic LX', 'Vehicle Owner': 'Margaret Doe' },
        { Role: 'Witness', 'Full Name': 'Ruth Calloway', 'Street Address': '2209 Maple Hollow Rd' },
        { Role: 'Client (passenger)', 'Full Name': 'John Doe', 'Vehicle / Location': 'Front-seat passenger, 2020 Ford Escape' }],
      'kx-authorized': [{ 'Full Name': 'Margaret Doe', Phone: '(555) 010-2291', Relationship: 'Mother', 'May Discuss': 'A message only: no case details' }],
      'kx-insurance-extra': [{ Carrier: 'Bluewater Auto', 'Policy Holder': 'Margaret Doe', 'Policy #': 'BWA-209-66184', Notes: 'UM/UIM rejected in writing 03/14/2024; collision $500 deductible' }],
      'kx-demand': [
        ...(n >= 2 ? [{ 'Demand Type': 'BI Time-Limited', 'Sent To (Carrier)': 'Keystone Mutual', Adjuster: 'Dana Whitfield', 'Claim Number': 'KM-26-440871', 'Date Sent': '07/20/2026', 'Amount Demanded': '$10,000', 'Response Due': '08/21/2026', 'Offer / Response': '$3,500 on 08/05/2026' }] : []),
        ...(n >= 3 ? [{ 'Demand Type': 'Host UM', 'Sent To (Carrier)': 'Harbor Point', Adjuster: 'Marcus Bell', 'Claim Number': 'HP-26-7741', 'Date Sent': '08/31/2026', 'Amount Demanded': '$20,000' },
          { 'Demand Type': 'Relative UM', 'Sent To (Carrier)': 'Cardinal State', Adjuster: 'Teresa Okafor', 'Claim Number': 'CS-26-20355', 'Date Sent': '08/31/2026', 'Amount Demanded': '$10,000' }] : [])],
      'kx-counsel': n >= 4 ? [{ Attorney: 'Grant Mercer', 'Law Firm': 'Mercer & Hale LLP', Represents: 'Robert Smith (defendant)', 'Address & Notes': '10 Court Sq' }] : [],
      'kx-adr': n >= 4 ? [
        { 'ADR Type': 'Mediation', 'How It Was Set': 'Court-ordered', 'Client Must Attend': 'Yes', 'Mediator / Arbitrator': 'Hon. Carla Benton (Ret.)', Date: '03/18/2027', Time: '9:30 a.m.', 'Brief / Summary Due': '03/11/2027', 'Settlement / Award': n >= 5 ? 'Keystone tendered $10,000' : '' },
        { 'ADR Type': 'Arbitration (UM)', 'How It Was Set': 'Required by the policy', 'Mediator / Arbitrator': 'Laura Whitcomb, Esq.', Date: '06/22/2027', Time: '9:00 a.m.', 'Brief / Summary Due': '06/11/2027', 'Settlement / Award': n >= 5 ? 'Award 07/06/2027: $20,000 + $10,000' : '' }] : [] } };
  return F;
}
const who1 = { key: 'jd', cf: { caseYear: 2026 }, closed: [], open: 1 };
const item = (res, id) => [].concat(...res.days.map((d) => d.items)).find((i) => i.id === id) || {};
const fcase = (F, o = {}) => Object.assign({ id: 'c9', caseId: 'LSH-2026-MVA-000900', clientName: 'John Doe', phase: F.phase, updatedAt: '2026-11-03T10:00:00Z', content: { inputs: [], sels: [] }, fields: F }, o);
const gradeF = (F, who = who1) => M.gradeCase({ key: 'jd', found: true, status: 'Approved', cases: [fcase(F)] }, who);
const whoOpen = (n) => ({ key: 'jd', cf: { caseYear: 2026 }, closed: Array.from({ length: n - 1 }, (_, i) => i + 1), open: n });
const offList = (d) => d.items.filter((i) => i.pct !== 100).map((i) => `${i.id} ${i.pct} ${i.note}`).join(' | ');
// a perfect file, day by day: Day n open, Days 1..n-1 closed, each day's earlier result carried (keepBest: Track A's Day 3
// figures stay credited once Track B's replace them on Day 5)
{ let prev = null;
  for (let n = 1; n <= 5; n++) {
    const g = M.keepBest(gradeF(perfectFields(n), whoOpen(n)), prev); prev = g;
    for (const d of g.days) if (d.pct !== 100) fail(`a perfect file at the end of Day ${n} isn't 100 on Day ${d.n}: ${d.pct} · ${offList(d)}`);
    if (g.pct !== 100) fail(`a perfect file at the end of Day ${n} reads ${g.pct}% overall`);
  }
  const counts = {}; M.RUBRIC.forEach((x) => { counts[x.day] = (counts[x.day] || 0) + 1; });
  if (!(counts[1] >= 40 && counts[2] >= 20 && counts[3] >= 10 && counts[4] >= 12 && counts[5] >= 12)) fail(`the rubric isn't thorough: ${JSON.stringify(counts)} items by day`);
  const tabs = new Set(M.RUBRIC.map((x) => x.tab));
  for (const t of M.TABS.map((x) => x[0])) if (!tabs.has(t)) fail(`no item checks the ${t} tab`);
  for (const x of M.RUBRIC) { if (!x.src) fail(`${x.id} names no source`); if (x.pts !== 5 && x.pts !== 10) fail(`${x.id} is worth ${x.pts}`); if (!['open', 'parties', 'ins', 'cal', 'notes', 'liens', 'lit', 'docs'].includes(x.area)) fail(`${x.id}'s area ${x.area} isn't a 🗂 CMS Case File area`); }
  if (new Set(M.RUBRIC.map((x) => x.id)).size !== M.RUBRIC.length) fail('two rubric items share an id');
}
const g = gradeF(perfectFields(1)), d1 = g.days.find((d) => d.n === 1);
if (g.status !== 'graded' || g.caseId !== 'LSH-2026-MVA-000900' || g.cmsStatus !== 'Approved') fail(`the case read isn't named: ${g.status} ${g.caseId} ${g.cmsStatus}`);
if (!d1.items.every((i) => i.tab && i.tabLabel && i.src)) fail('an item is carried without its tab or source');
// each wrong entry: ✗ (0, wrong) with what it reads and what it should be for the trainer, and without the answer for the trainee
const wrongCase = (what, n, mut, id, reads, should, alsoNot) => {
  const F = perfectFields(n); mut(F); const r = gradeF(F, whoOpen(n)), i = item(r, id), d = r.days.find((x) => x.n === n);
  if (i.pct !== 0 || !i.wrong) fail(`${what}: ${id} isn't ✗ 0: ${JSON.stringify(i)}`);
  if (reads && !reads.test(i.note || '')) fail(`${what}: the trainer's note doesn't say what it reads: ${i.note}`);
  if (should && !should.test(i.note || '')) fail(`${what}: the trainer's note doesn't say what it should be: ${i.note}`);
  if (should && should.test(i.noteMe || '')) fail(`${what}: the trainee's note gives the answer away: ${i.noteMe}`);
  // (core items only: a wrong 10-point item lowers the day; a wrong 5-point item is an optional tip, the day stays 100%)
  if (M.CRITICAL.has(id) && !(d.pct < 100)) fail(`${what}: Day ${n} still reads 100%`);
  if (!M.CRITICAL.has(id) && (i.optional !== true || d.pct !== 100)) fail(`${what}: an optional item (5 points) wrong ${i.optional !== true ? "isn't marked optional" : `lowers Day ${n} to ${d.pct}%`}`);
  if (alsoNot && alsoNot.test(i.noteMe || '')) fail(`${what}: the trainee's note gives the answer away: ${i.noteMe}`);
  return i;
};
wrongCase('a provider charge with the duplicate in', 2, (F) => { F.providers.find((p) => /Spine/.test(p.facility)).charges = '$6,290.00'; }, 'd2-bill-rsr', /\$6,290\.00/, /\$6,105\.00/);
wrongCase('the hospital charge entered as PIP\'s payment', 2, (F) => { F.providers.find((p) => /General/.test(p.facility)).charges = '$8,850.00'; }, 'd2-bill-hospital', /\$8,850\.00/, /\$24,400\.00/);
wrongCase('the chronology out of date order', 2, (F) => { const c = F.chronology; [c[1], c[5]] = [c[5], c[1]]; }, 'd2-order', /order/);
{ const F = perfectFields(2); F.chronology.splice(4, 1); const r = gradeF(F, whoOpen(2)), i = item(r, 'd2-chrono');
  if (!(i.pct > 0 && i.pct < 100) || !/03\/13\/2026 Summit/.test(i.note) || !(r.days[1].pct < 100)) fail(`a date of service missing from the chronology isn't named (or the day still reads 100%): ${JSON.stringify(i)} ${r.days[1].pct}`); }
{ const F = perfectFields(2); F.chronology[4].facility = 'Riverton Urgent Care'; const i = item(gradeF(F, whoOpen(2)), 'd2-chrono');
  if (!i.wrong || !/03\/13\/2026 is under Riverton Urgent Care/.test(i.note)) fail(`a date of service under the wrong provider isn't named: ${JSON.stringify(i)}`); }
// the Insurance tab is set up on Day 2 (d2m4-a2; the owner's Day 1 trim moved it there), so its items are Day 2's
wrongCase('a wrong Host UM limit', 2, (F) => { F.pipUmClaims[0]['Policy Limits'] = '$40,000'; }, 'd2-hum', /\$40,000\.00/, /\$20,000\.00/);
wrongCase('a wrong Relative UM limit', 2, (F) => { F.pipUmClaims[1]['Policy Limits'] = '$20,000'; }, 'd2-rum', /\$20,000\.00/, /\$10,000\.00/);
wrongCase('a PD note without Margaret\'s ownership', 1, (F) => { F.notes = F.notes.filter((n) => !/Civic/.test(n.text)); F.keyed['kx-pd-claim'].notes = ''; F.notes.push({ text: 'PD: the Civic damage claim opened with Keystone (Leah Moran); rental $42/day.' }); }, 'd1-pd-note', /Civic damage claim/, /owns the Civic/);
wrongCase('a PD note that makes it John\'s', 1, (F) => { F.notes = F.notes.filter((n) => !/Civic/.test(n.text)); F.keyed['kx-pd-claim'].notes = 'John\'s car damage claim opened'; }, 'd1-pd-note', /John's car/);
for (const t of ['Civic belongs to Margaret Doe; PD claim is hers.', 'PD: Margaret Doe is the registered owner of the 2019 Honda Civic.', 'Margaret Doe\'s Civic: property damage claim with Keystone.', 'Property damage on the car owned by Margaret Doe (mother).', 'margaret doe owns the honda']) {
  const F = perfectFields(1); F.notes = F.notes.filter((n) => !/Civic/.test(n.text)); F.keyed['kx-pd-claim'].notes = t;
  if (item(gradeF(F), 'd1-pd-note').pct !== 100) fail(`a PD ownership note written another way isn't credited: "${t}"`); }
{ const F = perfectFields(1); F.notes = F.notes.filter((n) => !/Civic/.test(n.text)); F.keyed['kx-pd-claim'].notes = ''; const i = item(gradeF(F), 'd1-pd-note');
  if (!i.pending) fail(`no PD note on the open day isn't "still to do": ${JSON.stringify(i)}`); }
wrongCase('a transposed claim number', 2, (F) => { F.biClaims[0]['Claim #'] = 'KM-26-440817'; }, 'd2-bi-claim', /KM-26-440817/, /KM-26-440871/);
wrongCase('the intake sheet\'s transposed report number', 1, (F) => { F.police.reportNumber = 'RPD-26-018824'; }, 'd1-report', /018824/, /018842/);
wrongCase('the draft record\'s DOB', 1, (F) => { F.profile.dob = '08/14/1990'; }, 'd1-dob', /08\/14\/1990/, /08\/14\/1991/);
wrongCase('the client recorded as the driver', 1, (F) => { F.keyedRows['kx-parties'][4].Role = 'Driver'; F.keyedRows['kx-parties'][4]['Vehicle / Location'] = 'Driver'; }, 'd1-position', /driver/);
wrongCase('the Civic as the client\'s vehicle', 1, (F) => { F.clientVehicle = { year: '2019', make: 'Honda', model: 'Civic', owner: 'John Doe', driver: 'Kevin Alvarez' }; }, 'd1-pd-owner', /Civic/);
wrongCase('the interim lien figure', 2, (F) => { F.liens[1]['Lien Amount'] = '$3,618.00'; }, 'd2-lien-psh', /\$3,618\.00/, /\$1,860\.00/);
wrongCase('the draft wage figure', 2, (F) => { F.keyed['kx-wages']['lost-wages-claimed'] = '$1,760.00'; }, 'd2-wages', /\$1,760\.00/, /\$1,584\.00/);
wrongCase('the demand\'s miscounted deadline', 2, (F) => { F.keyedRows['kx-demand'][0]['Response Due'] = '08/19/2026'; }, 'd2-demand', /08\/19\/2026/, /08\/21\/2026/);
wrongCase('the arbitration brief on a Saturday', 4, (F) => { F.keyedRows['kx-adr'][1]['Brief / Summary Due'] = '06/12/2027'; }, 'd4-arb', /06\/12\/2027/, /06\/11\/2027/);
wrongCase('a wrong BI limit', 2, (F) => { F.biClaims[0]['Policy Limits'] = '$25,000'; }, 'd2-bi', /\$25,000\.00/, /\$10,000\.00/);
{ const F = perfectFields(2); F.pipUmClaims[0]['Policy Limits'] = '$40,000'; const r = gradeF(F, whoOpen(2)), d = r.days.find((x) => x.n === 2), b = item(r, 'd2-hum');
  if (b.pts !== 10 || b.earned !== 0 || item(r, 'd1-smith').pts !== 5 || d.earned !== d.due - 10 || d.pct !== Math.round(100 * d.earned / d.due)) fail(`the points don't add up: ${JSON.stringify({ pts: b.pts, earned: b.earned, due: d.due, dayEarned: d.earned, pct: d.pct })}`); }
// incomplete: never 100 (the owner: "it should not show 100% if the work is incomplete")
{ for (let n = 1; n <= 5; n++) { const F = perfectFields(n); F.tasks = []; F.notes = []; const d = gradeF(F, whoOpen(n)).days.find((x) => x.n === n); if (!(d.pct < 100)) fail(`Day ${n} with its notes and calendar empty reads ${d.pct}%`); }
  const F = perfectFields(2); F.chronology = F.chronology.slice(0, 12); F.chronology[F.chronology.length - 1].datesOfService = ['06/05/2026'];
  const d2 = gradeF(F, whoOpen(2)).days[1]; if (d2.pct === 100) fail('a chronology one date short still reads 100%');
  const F3 = perfectFields(1); F3.sol = ''; const r3 = gradeF(F3), s3 = item(r3, 'd1-sol');
  if (s3.pct !== null || !s3.pending || !(r3.days[0].pct < 100)) fail(`the open day's missing SOL isn't "still to do": ${JSON.stringify(s3)} ${r3.days[0].pct}`);
  const r4 = gradeF(F3, whoOpen(2)), s4 = item(r4, 'd1-sol');
  if (s4.pct !== 0 || !/Missing/.test(s4.note) || !(r4.days[0].pct < 100)) fail(`a closed day's missing SOL doesn't count 0: ${JSON.stringify(s4)}`);
  if (!r4.days.some((d) => d.n === 2 && !d.closed)) fail("Day 2 (the open day) isn't graded after Day 1 is passed"); }
const bare = M.gradeCase({ key: 'jd', cases: [{ id: 9, caseId: 'LSH-1', clientName: 'John Doe', updatedAt: '2026-12-20 10:00:00', content: {}, fields: { clientName: 'John Doe' } }] }, who1);
if (!bare.days[0] || !(bare.days[0].pct <= 5) || !(bare.pct <= 5)) fail(`a file with only the client's name reads ${bare.days[0] && bare.days[0].pct}% (overall ${bare.pct}%)`);
// a wrong DOL
{ const F = perfectFields(1); F.dateOfLoss = '02/16/2026'; const di = item(gradeF(F), 'd1-dol');
  if (di.pct !== 0 || !/02\/16\/2026/.test(di.note) || !/02\/06\/2026/.test(di.note)) fail(`a wrong Date of Loss isn't named: ${JSON.stringify(di)}`); }
// a party only in the notes: a little credit, and where it goes
{ const F = perfectFields(1); F.keyedRows['kx-parties'] = F.keyedRows['kx-parties'].filter((r) => !/Smith/.test(r['Full Name'])); const sm = item(gradeF(F), 'd1-smith');
  if (sm.pct !== 25 || !/Parties Involved/.test(sm.note)) fail(`a party only in the notes isn't a quarter credit with where it goes: ${JSON.stringify(sm)}`); }
// the older positional file (no named fields): still read, from its text, and never called wrong from it alone
{ const old = M.gradeCase({ key: 'jd', found: true, username: 'jdoe', cases: [day1Case()] }, who1), o1 = old.days[0];
  if (old.status !== 'graded' || old.caseId !== 'LSH-2026-MVA-000123' || old.username !== 'jdoe' || !(o1.pct > 20 && o1.pct < 100)) fail(`a positional file isn't read: ${old.status} ${o1 && o1.pct}`);
  const lim = M.gradeCase({ key: 'jd', cases: [day1Case({ biLimit: '$25,000' })] }, whoOpen(2)), bi = item(lim, 'd2-bi');
  if (bi.pct !== 0 || !/\$25,000\.00/.test(bi.note) || !/\$10,000\.00/.test(bi.note) || /\$10,000/.test(bi.noteMe || '')) fail(`a positional file's wrong BI limit isn't named: ${JSON.stringify(bi)}`);
  const iso = M.gradeCase({ key: 'jd', cases: [day1Case({ dol: 'Feb 6, 2026', sol: '2028-02-06' })] }, who1);
  if (item(iso, 'd1-dol').pct !== 100 || item(iso, 'd1-sol').pct !== 100) fail(`dates written another way aren't read: ${JSON.stringify([item(iso, 'd1-dol'), item(iso, 'd1-sol')])}`); }
// only a John Doe case counts (newest first), and never a Training Library file
const other = fcase(Object.assign(perfectFields(1), { clientName: 'Jane Roe' }), { caseId: 'X-1', clientName: 'Jane Roe' });
const lib = Object.assign(day1Case(), { caseId: 'MC-53', content: Object.assign(day1Case().content, { trainingLibraryId: 'MC-53' }) });
const pickd = M.gradeCase({ key: 'jd', cases: [other, lib, fcase(perfectFields(1))] }, who1);
if (pickd.caseId !== 'LSH-2026-MVA-000900') fail(`the John Doe case read isn't the trainee's own John Doe file: ${pickd.caseId}`);
if (M.gradeCase({ key: 'jd', cases: [other, lib] }, who1).status !== 'no-case') fail('a non-John Doe case or a Training Library file was graded as John Doe');
// per-trainee dates: case year 2029 (+1092 days), a CMS DOL offset of +3 days, claim numbers and vehicle years +3
const T = M.datesOf({ caseYear: 2029, dolOffset: 3, dolYear: 2029 });
const shiftD = (s) => { const n = M.expectDay(s, T), x = new Date(n * 864e5); return `${String(x.getUTCMonth() + 1).padStart(2, '0')}/${String(x.getUTCDate()).padStart(2, '0')}/${x.getUTCFullYear()}`; };
if (shiftD('02/06/2026') !== '02/05/2029') fail(`case year 2029 with a +3 offset doesn't put the DOL on 02/05/2029: ${shiftD('02/06/2026')}`);
const shiftAll = (v, k) => typeof v === 'string' ? (k === 'year' && /^20\d\d$/.test(v) ? String(+v + T.K) : v.replace(/\b\d{2}\/\d{2}\/\d{4}\b/g, shiftD).replace(/\b([A-Z]{2,4}-)2([4-9])(-\d{4,6})/g, (a, p, y, s) => `${p}${20 + +y + T.K}${s}`).replace(/\b(20[0-2]\d)(\s+(?:Ford|Honda|Chevrolet))/g, (a, y, r) => `${+y + T.K}${r}`))
  : Array.isArray(v) ? v.map((x) => shiftAll(x)) : v && typeof v === 'object' ? Object.fromEntries(Object.entries(v).map(([kk, x]) => [kk, shiftAll(x, kk)])) : v;
{ const cf = { caseYear: 2029, dolOffset: 3, dolYear: 2029 }; let prev = null;
  for (let n = 1; n <= 5; n++) { const gy = M.keepBest(M.gradeCase({ key: 'y', cases: [fcase(shiftAll(perfectFields(n)))] }, Object.assign(whoOpen(n), { key: 'y', cf })), prev); prev = gy;
    for (const d of gy.days) if (d.pct !== 100) fail(`a 2029 trainee's own perfect file (Day ${n}) isn't 100 on Day ${d.n}: ${offList(d)}`); }
  if (!/02\/05\/2029/.test(item(prev, 'd1-dol').name) || !/KM-29-440871/.test(item(prev, 'd2-bi-claim').name) || !/2023 Ford Escape/.test(item(prev, 'd1-veh-client').name)) fail(`the trainer's labels aren't in the trainee's own dates, claims and years: ${[item(prev, 'd1-dol').name, item(prev, 'd2-bi-claim').name, item(prev, 'd1-veh-client').name].join(' | ')}`);
  const gy26 = M.gradeCase({ key: 'y', cases: [fcase(perfectFields(2))] }, { key: 'y', cf, closed: [1], open: 2 });
  if (item(gy26, 'd1-dol').pct !== 0 || item(gy26, 'd2-bi-claim').pct !== 0) fail(`a 2029 trainee's file with the course's 2026 DOL and claims isn't wrong: ${JSON.stringify([item(gy26, 'd1-dol'), item(gy26, 'd2-bi-claim')])}`); }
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
const cmsFetch = async (url, init) => { const b = JSON.parse(init.body); cmsSaw = b.trainees.map((t) => t.key); return new Response(JSON.stringify({ success: true, at: Date.now(), results: b.trainees.map((t) => ({ key: t.key, found: true, username: 'ann', cases: [fcase(perfectFields(1))] })) }), { status: 200 }); };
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
const prev = { at: '2026-11-01', days: [{ n: 1, closed: true, items: [{ id: 'd1-gap', pct: 100, note: 'In the file' }] }] };
const now1 = M.gradeCase({ key: 'jd', cases: [fcase(perfectFields(1))] }, Object.assign({}, who1, { closed: [1], open: 2 }));
Object.assign(item(now1, 'd1-gap'), { pct: 0, wrong: true });
const kept = M.keepBest(now1, prev);
if (item(kept, 'd1-gap').pct !== 100 || item(kept, 'd1-gap').wrong || kept.days[0].pct !== 100) fail('a closed day\'s item once in the file wasn\'t kept');

if (failures.length) { console.error('CMS read check FAILED:\n- ' + failures.join('\n- ')); process.exit(1); }
console.log('CMS read check passed (the system ticket and batches of 50; 404, 401/403, 5xx, no secret and network failures said; a perfect file 100 on each of the 5 days, every tab checked, each wrong entry ✗ with what it reads, an incomplete file never 100; each trainee\'s own dates and claims; no case and no account said; the hourly run within its budget, written only when changed).');
