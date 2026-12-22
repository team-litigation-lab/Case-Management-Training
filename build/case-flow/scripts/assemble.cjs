#!/usr/bin/env node
/* Merges the trainer scripts (build/case-flow/scripts/d1.json … d5.json, written to SCRIPTSPEC.md) into
   js/cm-case-flow-scripts.js (window.CM_CF_SCRIPTS), with the day slides' scripts (days.json: the Training Agenda, the
   Practice Lab, the End-of-Day Discussion) under CM_CF_SCRIPTS._days, and checks them: every slide of every Case Flow block has
   one, nothing else does, and each reads as something said out loud (45–230 words, no lists, labels, arrows or
   stage directions; one question to the room at most; {name} where a trainee is called on).
     node build/case-flow/scripts/assemble.cjs [--check]   (--check: validate only, write nothing) */
const fs = require("fs"), path = require("path");
const ROOT = path.resolve(__dirname, "../../..");
global.window = {};
require(path.join(ROOT, "js/cm-case-flow-data.js"));
require(path.join(ROOT, "js/cm-case-flow-slides.js"));
require(path.join(ROOT, "js/cm-case-flow-exhibits.js"));
const AUDITS = (global.window.CM_CF_EXHIBITS || {}).audits || {};
const CF = window.CM_CASE_FLOW, SLIDES = window.CM_CF_SLIDES;
const out = {}, errors = [];

// a block's slides, in order: the same as viewsOf() in js/cm-case-flow.js
const TH_PER = 4, KC_PER = 4;
function viewsOf(b){
  const t = (SLIDES[b.id] || {}).theory;
  const theory = !t ? [] : (t.concepts.length > TH_PER ? ["theory", "theory2"] : ["theory"]).concat(t.framework ? ["frame"] : []);
  const doc = (SLIDES[b.id] || {}).document ? ["doc"] : [], map = (SLIDES[b.id] || {}).roadmap && !(SLIDES[b.id] || {}).roadmap.merge ? ["map"] : [];
  const why = theory.length && !(SLIDES[b.id] || {}).whySlide ? [] : ["why"];   // Why It Matters opens The Theory; a slide of its own only without one, or where the copy keeps it ("whySlide")
  if(b.kind === "lesson" && b.brief) return ["why"].concat(doc, ["rules"]);
  if(b.kind === "lesson" && b.compact) return map.concat(theory.slice(0, 1), why, doc, ["rules"]);
  if(b.kind === "lesson") return map.concat(theory, why, doc, ["rules"], b.show ? ["model"] : [], (b.best || []).length && !b.noGame ? ["dodont"] : []);
  if(b.kind === "activity") return ["task", "case"].concat((SLIDES[b.id] || {}).grade ? ["grade"] : [], AUDITS[b.id] ? ["audit"] : [], b.show && !b.compact ? ["model"] : [], ["check"]);
  const qs = (SLIDES[b.id] || {}).questions || b.check.questions;
  return (qs.length > KC_PER ? ["questions", "questions2"] : ["questions"]).concat(["summary", "scale"]);
}

const wc = s => String(s).trim().split(/\s+/).filter(w => /[\p{L}\p{N}]/u.test(w)).length;
const BANNED = [/\{(?!name\})[^}]*\}|\{name(?!\})/, /➔|→|←/, /\*\*/, /\b(Tool|Output|Walk|Talk|Ask|Why):/, /Watch for this/i, /\bOpen with\b/i, /\bPoint (at|to) the\b/i, /\bWalk the (room|lifecycle|track|trainees)\b/i, /\bLet the room\b/i, /\bLand it\b/i, /^\s*[-•·]\s/m, /\bblueprint\b/i, /\bApex\b|Jordan Davies/];
// 🗒 TALKING POINTS (SCRIPTSPEC.md: Talking points): a slide's notes as 2–6 bullet lines ("• …", one per line), each at
// most 25 words and 110 in all, the trainer saying them in their own words. Days rewritten this way use it; the rest
// keep the read-aloud script below.
const isPoints = s => typeof s === "string" && s.trim().split(/\n/).every(l => /^• \S/.test(l.trim()));
const POINTS_BANNED = [/\{[^}]*\}/, /➔|→|←/, /\*\*/, /\bblueprint\b/i, /\bApex\b|Jordan Davies/];
const points = (id, f, s) => {
  const ls = s.trim().split(/\n/).map(l => l.trim());
  if(ls.length < 2 || ls.length > 6) errors.push(`${id}.${f}: ${ls.length} talking points (want 2–6)`);
  const long = ls.find(l => wc(l) > 25); if(long) errors.push(`${id}.${f}: a point of ${wc(long)} words (max 25)`);
  if(wc(s) > 110) errors.push(`${id}.${f}: ${wc(s)} words of talking points (max 110)`);
  const hit = POINTS_BANNED.find(r => r.test(s)); if(hit) errors.push(`${id}.${f}: ${String(s.match(hit)[0]).trim()}`);
};
const say = (id, f, s) => {
  if(typeof s !== "string" || !s.trim()) return errors.push(`${id}.${f}: missing`);
  if(isPoints(s)) return points(id, f, s);
  const n = wc(s); if(n < 45 || n > 230) errors.push(`${id}.${f}: ${n} words (want 45–230)`);
  const hit = BANNED.find(r => r.test(s)); if(hit) errors.push(`${id}.${f}: reads like notes, not speech (${String(s.match(hit)[0]).trim()})`);
  // short paragraphs, one beat each, a blank line between them (SCRIPTSPEC.md: Short paragraphs)
  if(/\n(?!\n)|\n\n\n|[ \t]\n|\n[ \t]/.test(s.trim().replace(/\n\n(?=\S)/g, "\u0000"))) errors.push(`${id}.${f}: paragraphs want exactly one blank line between them`);
  const paras = s.trim().split(/\n\n/), long = paras.find(p => wc(p) > 60);
  if(long) errors.push(`${id}.${f}: a paragraph of ${wc(long)} words (max 60): break it up`);
  else if(n > 60 && paras.length < 2) errors.push(`${id}.${f}: one block of ${n} words: break it into short paragraphs`);
};
const ask = (id, f, s) => {
  if(s === undefined || s === "") return;
  if(typeof s !== "string" || !/\?\s*$/.test(s)) return errors.push(`${id}.${f}: want one question ending in "?"`);
  if(wc(s) > 35) errors.push(`${id}.${f}: ${wc(s)} words (max 35)`);
  const hit = BANNED.find(r => r.test(s)); if(hit) errors.push(`${id}.${f}: ${String(s.match(hit)[0]).trim()}`);
};

// 🎬 NARRATION: a drawn lesson's one slide (The Rules: no Canva page stands in for it) is in its day's narrated video
// (build/videoslide/dayN.json video.drawn, make_video.py): `narration` is what the voice says there, and Presenter view
// shows it as the slide's script, as a deck page shows its notes. Spoken prose, by the read-aloud rules above.
const narration = (b, v, s) => {
  if(s === undefined) return;
  if(b.kind !== "lesson" || v !== "rules") return errors.push(`${b.id}.${v}.narration: only a drawn lesson's The Rules slide is narrated in the day's video`);
  if(isPoints(s)) return errors.push(`${b.id}.${v}.narration: spoken prose, not talking points`);
  say(b.id, `${v}.narration`, s);
};
// one file per Case Flow day as taught (a block sits in the day its Case Phase is taught on), merged
const J = {};
for (const day of CF.days) {
  const f = path.join(__dirname, `d${day.n}.json`);
  if(!fs.existsSync(f)){ errors.push(`scripts d${day.n}.json missing`); continue; }
  for (const [id, c] of Object.entries(JSON.parse(fs.readFileSync(f, "utf8")))) { if(J[id]) errors.push(`${id}: in two files`); J[id] = c; }
}
const seen = new Set();
for (const day of CF.days) for (const m of day.modules) for (const b of m.blocks) {
  seen.add(b.id);
  const c = J[b.id]; if(!c){ errors.push(`${b.id}: no script`); continue; }
  const vs = viewsOf(b);
  for (const v of vs) { const x = c[v]; if(!x){ errors.push(`${b.id}.${v}: no script for this slide`); continue; } say(b.id, `${v}.say`, x.say); ask(b.id, `${v}.ask`, x.ask); narration(b, v, x.narration); }
  if(c.job) errors.push(`${b.id}.job: no lesson has an On the Job slide any more; take its script out`);
  if(c.steps) errors.push(`${b.id}.steps: no lesson has a Milestone Steps slide any more; fold its points into the rules (or theory) script and take "steps" out`);
  // a CM Red Flag no slide of the lesson has room for is spoken, not drawn (the copy's redFlag.spoken): its point is in the talking points for The Rules
  const copy = SLIDES[b.id] || {}, plain = t => String(t || "").replace(/\*\*/g, "").replace(/\s+/g, " ").trim();
  if(copy.redFlag && copy.redFlag.spoken && !(c.rules && /^• Red flag\b/m.test(String(c.rules.say)))) errors.push(`${b.id}.rules: the lesson's CM Red Flag is spoken, not drawn; its talking points for The Rules need a point that starts "Red flag"`);
  // a short 💡 Why it matters line on a drawn lesson's one slide (the copy's whyLine): the full hook is then said, word for word, in
  // its talking points (the slide carries the talking points of the lesson's slides left off it: js/cm-case-flow.js lean)
  if(copy.whyLine && b.kind === "lesson" && !Object.values(c).some(x => x && plain(x.say).toLowerCase().includes(plain(copy.hook).replace(/\.$/, "").toLowerCase()))) errors.push(`${b.id}: its slide opens with a shorter line than the lesson's hook (whyLine); put the full hook in its talking points, word for word: ${plain(copy.hook)}`);
  // a brief or compact (condensed) block keeps its full scripts, unused, so it can be taught in full again
  // Why It Matters opens The Theory where a lesson has one: no slide, so no script of its own (its points lead the theory's)
  if(c.why && !vs.includes("why")) errors.push(`${b.id}.why: Why It Matters opens The Theory in this lesson, it is no slide of its own; put its points first in the theory script and take "why" out`);
  for (const v of Object.keys(c)) if(!vs.includes(v) && !b.brief && !b.compact && v !== "why") errors.push(`${b.id}.${v}: the block has no such slide`);
  out[b.id] = Object.fromEntries(vs.filter(v => c[v]).map(v => [v, Object.assign({say: c[v].say.trim()}, c[v].ask ? {ask: c[v].ask.trim()} : {}, c[v].narration ? {narration: c[v].narration.trim()} : {})]));
}
for (const id of Object.keys(J)) if(!seen.has(id)) errors.push(`${id}: no such block`);
const n = Object.values(out).reduce((a, x) => a + Object.keys(x).length, 0), nBlocks = Object.keys(out).length;
// the day's own slides, outside any block (days.json): the opening Training Agenda, the Practice Lab, and the
// End-of-Day Discussion before the Knowledge Check. Under "_days", by Case Flow day, so the case dates roll in them too.
const DAYF = path.join(__dirname, "days.json"), SLOTS = ["agenda", "profile", "lab", "plan", "wrap", "build", "build2", "extra", "lifemap", "coverage"];   // profile, plan: the daily loop's Case Profile check-in and Update Your Action Plan (js/cm-day-loop.js)   // lifemap, coverage: Day 1's introduction graphics   // build, extra: a build day's 🏗 Build Your Companion Case and ➕ Extra Practice
if(fs.existsSync(DAYF)){
  const days = JSON.parse(fs.readFileSync(DAYF, "utf8")); out._days = {};
  for (const [k, c] of Object.entries(days)) {
    if(!CF.days.some(d => String(d.n) === k)){ errors.push(`days.json ${k}: no such Case Flow day`); continue; }
    for (const v of Object.keys(c)) if(!SLOTS.includes(v)) errors.push(`days.json ${k}.${v}: want one of ${SLOTS.join(", ")}`);
    out._days[k] = Object.fromEntries(SLOTS.filter(v => c[v]).map(v => { say(`day ${k}`, `${v}.say`, c[v].say); ask(`day ${k}`, `${v}.ask`, c[v].ask);
      return [v, c[v].ask ? {say: c[v].say.trim(), ask: c[v].ask.trim()} : {say: c[v].say.trim()}]; }));
  }
}
if(errors.length){ console.log(`${errors.length} problem(s):`); errors.slice(0, process.env.ALL ? Infinity : 60).forEach((e, i) => console.log(`${i + 1}. ${e}`)); }
const OUT = path.join(ROOT, "js/cm-case-flow-scripts.js"), text = `/* The trainer's scripts: what the trainer says on each Case Flow slide (Presenter view's "Script — read aloud",
   and the day's Trainer Speaker Notes), assembled from build/case-flow/scripts/dN.json by
   build/case-flow/scripts/assemble.cjs. Written to build/case-flow/scripts/SCRIPTSPEC.md.
   Do not edit here: edit the JSON and assemble again. */
window.CM_CF_SCRIPTS = ${JSON.stringify(out, null, 1)};
`;
if(process.argv.includes("--check")){
  if(!fs.existsSync(OUT) || fs.readFileSync(OUT, "utf8") !== text){ errors.push("js/cm-case-flow-scripts.js is out of date: run node build/case-flow/scripts/assemble.cjs"); console.log(errors[errors.length - 1]); }
  else if(!errors.length) console.log(`Trainer scripts: ${n} slides across ${nBlocks} blocks${out._days ? ` and the day slides of Day ${Object.keys(out._days).join(", ")}` : ""}, every one spoken, js/cm-case-flow-scripts.js in step`);
} else if(n){
  fs.writeFileSync(OUT, text);
  console.log(`wrote js/cm-case-flow-scripts.js: ${n} slides, ${nBlocks} blocks`);
}
process.exit(errors.length ? 1 : 0);
