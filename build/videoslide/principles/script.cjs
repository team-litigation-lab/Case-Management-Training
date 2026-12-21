#!/usr/bin/env node
// Prints a day's draft narration (build/videoslide/principles/dayN.json) as a script to read and record:
//   node build/videoslide/principles/script.cjs 1 > "Day 1 script.md"
// The drafts teach the principle, the why and the best practices of each slide; the live notes (build/videoslide/dayN.json)
// stay as they are until the day is recorded again (README.md, "Principles scripts").
const fs = require("fs"), path = require("path");
const n = process.argv[2];
if (!/^[1-5]$/.test(n || "")) { console.error("usage: script.cjs <day 1-5>"); process.exit(1); }
const d = JSON.parse(fs.readFileSync(path.join(__dirname, `day${n}.json`), "utf8"));
const words = s => (s.match(/\S+/g) || []).length;
const total = d.slides.reduce((a, s) => a + words(s.notes || ""), 0);
const out = [`# ${d.title}: narration script`, "", `${d.slides.length} slides · ${total} words · about ${Math.round(total / 150)} minutes at 150 words a minute`, ""];
for (const s of d.slides) out.push(`## Slide ${s.page}: ${s.title || ""}`.trimEnd(), "", s.notes || "", "");
process.stdout.write(out.join("\n"));
