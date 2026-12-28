// @check node — every ⚡ fallout names the checkpoint that really triggers it: the trainee engine and the trainer's Presenter note read the same 0-based slide checks, each Day 1 fallout points at the matching one, the read-aloud scripts keep a date whole, and no change note ("moved here from Day 1") reaches a trainee
// A crawl found the Day 1 fallouts one checkpoint off after the Conflict Check became Open the Matter's first check, the
// Presenter note reading a different list (act.checkpoints, 1-based) than the engine (the slide's checks, 0-based), and
// Day 2's scripts reading "/17/2026, 3:00 p.m." aloud (the date's month taken for a list number).
import fs from "node:fs";
import vm from "node:vm";

const fail = m => { console.error("✗ " + m); process.exitCode = 1; };
const read = f => fs.readFileSync(f, "utf8");
const ctx = {window: {}, document: {}}; ctx.window = ctx; vm.createContext(ctx);
vm.runInContext(read("js/cm-case-flow-data.js"), ctx);
vm.runInContext(read("js/cm-case-flow-slides.js"), ctx);
const S = ctx.CM_CF_SLIDES || {};
const sim = ["days12", "days345"].flatMap(f => JSON.parse(read(`build/case-flow/sim/${f}.json`)).fallout || []);
if(sim.length < 10) fail(`expected the fallouts in build/case-flow/sim/*.json, found ${sim.length}`);

// 1. every fallout's check is a real slide check
for(const f of sim){
  const ch = (S[f.if.activity] || {}).checks || [];
  if(!Number.isInteger(f.if.check) || f.if.check < 0 || f.if.check >= ch.length)
    fail(`fallout "${f.then.event.subject}" points at check ${f.if.check} of ${f.if.activity}, which has ${ch.length} slide checks (0-based)`);
}
// 2. the ones on Open the Matter point at the right checkpoint (the subject names what was skipped)
const want = [[/client role reads .Driver/i, /position/i], [/no statute of limitations/i, /SOL/]];
for(const [subj, check] of want){
  const f = sim.find(x => x.if.activity === "d1m1-open" && subj.test(x.then.event.subject));
  if(!f){ fail(`no d1m1-open fallout matching ${subj}`); continue; }
  const txt = S["d1m1-open"].checks[f.if.check];
  if(!check.test(txt)) fail(`fallout "${f.then.event.subject}" is set off by check ${f.if.check} ("${txt}"), not the one it is about (${check})`);
}
// 3. the engine and the Presenter note read the same list, the same way
const flow = read("js/cm-case-flow.js");
if(!/\(\(SLIDES\[f\.if\.activity\] \|\| \{\}\)\.checks \|\| \[\]\)\[f\.if\.check\]/.test(flow)) fail("js/cm-case-flow.js: the engine should tick SLIDES[activity].checks[f.if.check]");
if(/checkpoints \|\| \[\]\)\[f\.if\.check - 1\]/.test(flow)) fail("js/cm-case-flow.js: the Presenter's fallout note still reads act.checkpoints[check - 1], not the slide check the engine ticks");
// 4. the scripts' speakable() keeps a leading date whole, and still drops a list marker
const html = read("index.html"), src = (html.match(/function speakable\(t, max\)\{[\s\S]*?\n\}/) || [])[0];
if(!src) fail("index.html: speakable() not found");
else {
  const speakable = vm.runInNewContext(`(${src.replace(/^function speakable/, "function")})`);
  const a = speakable("07/17/2026, 3:00 p.m. The audit is due.");
  if(!a.startsWith("07/17/2026")) fail(`speakable() cut the date: "${a}"`);
  const b = speakable("2. Pull the bills.");
  if(b !== "Pull the bills.") fail(`speakable() should drop a list marker: "${b}"`);
}
// 5. no change note reaches a trainee
if(/moved here from Day \d/i.test(read("js/cm-case-flow-data.js"))) fail("js/cm-case-flow-data.js: a change note (\"moved here from Day …\") reaches the trainee and the script");

if(!process.exitCode) console.log(`✓ ${sim.length} fallouts each point at a real slide check (the engine and the Presenter read the same one); Day 1's two name the checkpoint they are about; dates read aloud whole; no change notes`);
