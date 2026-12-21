// @check node — the draft principle scripts (build/videoslide/principles/dayN.json) cover the same slides as the live notes, each with notes
// They are drafts to record: each must have the same pages and titles, in the same order, as build/videoslide/dayN.json,
// so swapping one in after the day is recorded again changes the narration and nothing else.
const fs = require("fs"), path = require("path");
const root = path.join(__dirname, "..", ".."), dir = path.join(root, "build/videoslide/principles");
const bad = [];
let seen = 0;
for (let n = 1; n <= 5; n++) {
  const f = path.join(dir, `day${n}.json`);
  if (!fs.existsSync(f)) continue;
  seen++;
  const live = JSON.parse(fs.readFileSync(path.join(root, `build/videoslide/day${n}.json`), "utf8"));
  let draft;
  try { draft = JSON.parse(fs.readFileSync(f, "utf8")); } catch (e) { bad.push(`day${n}: not JSON (${e.message})`); continue; }
  const a = live.slides.map(s => `${s.page} ${s.title}`), b = (draft.slides || []).map(s => `${s.page} ${s.title}`);
  if (a.join("|") !== b.join("|")) bad.push(`day${n}: slides differ from the live notes (${a.length} live, ${b.length} draft)`);
  for (const s of draft.slides || []) if (!(s.notes || "").trim()) bad.push(`day${n} page ${s.page}: no notes`);
}
if (bad.length) { console.log(bad.join("\n")); process.exit(1); }
console.log(`The ${seen} draft principle script(s) cover the same slides as the live notes.`);
