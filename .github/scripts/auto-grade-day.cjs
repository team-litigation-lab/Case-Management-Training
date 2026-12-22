// @check node — ⚡ The auto-grade's daily limit (js/cm-auto-grade.js: MAX_FAILS_DAY, MAX_CALLS_DAY) turns over at midnight Eastern, the course's day (the Time In's), not at midnight UTC, which is mid-afternoon or evening for the trainees
// The page's cf-ai-regrade {day, fails, calls}: the day it counts is the Eastern date, and a count kept from earlier the
// same Eastern evening stays (it is not cleared because UTC's date has moved on); the next Eastern day clears it.
// Usage: node .github/scripts/auto-grade-day.cjs
const fs = require('fs'), vm = require('vm'), path = require('path');
const src = fs.readFileSync(path.join(__dirname, '../../js/cm-auto-grade.js'), 'utf8');
const fails = [];
async function at(iso, stored){
    const RealDate = Date, now = RealDate.parse(iso);
    class FakeDate extends RealDate { constructor(...a){ super(...(a.length ? a : [now])); } static now(){ return now; } }
    const store = { 'cf-ai-regrade': stored };
    const ctx = { addEventListener(){}, CMAIGrader: { submit(){}, all: () => ({ blocks: {} }) }, Date: FakeDate, Intl, JSON, Math, Object, Number, String, Array, Promise, console, localStorage: { getItem: () => null, setItem(){}, removeItem(){} },
        document: { readyState: 'loading', visibilityState: 'visible', addEventListener(){}, body: { classList: { contains: () => false } } },
        state: { traineeId: 'ann--b1' }, setTimeout: () => 0, setInterval: () => 0, storeGet: async (k) => store[k], storeSet: async (k, v) => { store[k] = v; },
        runRubricEvaluation(){} };
    ctx.window = ctx;   // (the page's window is its global object)
    vm.createContext(ctx); vm.runInContext(src, ctx);
    await ctx.window.cmAutoGrade.run('test');
    return ctx.window.cmAutoGrade.state();
}
(async () => {
    // 9:30 pm Eastern on 22 December is already 23 December in UTC
    const late = await at('2026-12-23T02:30:00Z', { v: 1, who: 'ann--b1', n: 3, last: '', day: '2026-12-22', fails: 6, calls: 9 });
    if (late.day !== '2026-12-22') fails.push(`at 9:30 pm Eastern on 22 Dec the day counted should be 2026-12-22, not ${late.day}`);
    if (late.fails !== 6) fails.push(`the evening's 6 failed retries should still count that evening (UTC's date has moved on, the course's hasn't): fails ${late.fails}`);
    // just after midnight Eastern: a new day, the count cleared
    const next = await at('2026-12-23T05:05:00Z', { v: 1, who: 'ann--b1', n: 3, last: '', day: '2026-12-22', fails: 6, calls: 9 });
    if (next.day !== '2026-12-23' || next.fails !== 0 || next.calls !== 0) fails.push(`just after midnight Eastern a new day starts with a fresh count: ${JSON.stringify(next)}`);
    // summer (EDT, UTC-4): 8:30 pm Eastern on 1 July is 2 July in UTC
    const summer = await at('2026-07-02T00:30:00Z', null);
    if (summer.day !== '2026-07-01') fails.push(`in summer (EDT) 8:30 pm Eastern on 1 July counts as 2026-07-01, not ${summer.day}`);
    if (fails.length){ console.error('Auto-grade day check FAILED:\n- ' + fails.join('\n- ')); process.exit(1); }
    console.log('Auto-grade day check passed (the daily retry limit counts the Eastern day, EST and EDT; an evening\'s count is kept, midnight Eastern clears it).');
})().catch((e) => { console.error(e); process.exit(1); });
