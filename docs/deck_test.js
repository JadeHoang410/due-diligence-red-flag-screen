// Tests for the deck generator. Run: node docs/deck_test.js
// For every company in the panel: build the PowerPoint, check it writes a non-empty file,
// check the slide count matches the flagged years, and check no slide holds NaN or undefined.
const fs = require("fs");
const path = require("path");
const Engine = require("./engine.js");
const Deck = require("./deck.js");
const Pptx = require("pptxgenjs");

const panel = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "panel_for_web.json"), "utf8"));
const YEARS = panel.years;

function toRows(c) {
  return YEARS.map((y) => {
    const v = c.years[y];
    return { year: y, revenue: v.revenue, cogs: v.cogs, ebitda: v.ebitda, ocf: v.ocf,
      receivables: v.receivables, inventory: v.inventory, total_debt: v.total_debt,
      cash: v.cash, interest: v.interest };
  });
}

const panelMetrics = {};
panel.companies.forEach((c) => { panelMetrics[c.cik] = Engine.computeMetrics(toRows(c)); });
const THRESH = Engine.buildThresholds(panelMetrics, YEARS);

function hasBadValue(obj) {
  const s = JSON.stringify(obj, (k, v) => (typeof v === "number" && !Number.isFinite(v) ? "BAD" : v));
  return /"BAD"|NaN|undefined/.test(s);
}

let failures = 0;
function check(cond, msg) {
  if (!cond) { failures++; console.log("FAIL: " + msg); }
}

async function run() {
  let total = 0;
  for (const c of panel.companies) {
    const rows = toRows(c);
    const metrics = Engine.computeMetrics(rows);
    const flags = Engine.flagCompany(metrics, THRESH);
    const shortYears = Engine.shortlistYears(flags);
    const pres = Deck.build({
      Pptx, company: c.name, years: YEARS, metrics, flags, shortYears,
      rows, thresholds: THRESH, panelMetrics,
    });
    total++;

    const slides = pres._slides;
    const flaggedYears = new Set(flags.map((f) => f.year)).size;
    // title + exec summary + flags chart + heatmap + 3 trend charts (EBITDA, cash, growth)
    // + leverage slide + one per flagged year + questions (if any flags) + appendix + method
    const fixed = 1 + 1 + 1 + 1 + 3 + 1 + 1 + 1;
    const expected = fixed + flaggedYears + (flags.length ? 1 : 0);
    check(slides.length === expected, c.name + ": slide count " + slides.length + " expected " + expected);

    check(!hasBadValue(slides), c.name + ": a slide holds NaN or undefined");

    const buf = await pres.write({ outputType: "nodebuffer" });
    check(buf && buf.length > 10000, c.name + ": pptx file is empty or too small");
  }
  return total;
}

run().then((total) => {
  console.log(failures === 0
    ? "deck tests passed: " + total + " companies checked"
    : failures + " deck test failure(s)");
  process.exit(failures === 0 ? 0 : 1);
}).catch((e) => { console.log("FAIL: " + e.stack); process.exit(1); });
