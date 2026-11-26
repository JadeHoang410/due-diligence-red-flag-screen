// Tests for the deck generator. Run: node web/deck_test.js
// Checks that every company's deck matches the engine: verdict, flag values, slide count,
// and that no slide shows undefined or NaN.
const fs = require("fs");
const path = require("path");
const Engine = require("./engine.js");
const Deck = require("./deck.js");

const src = fs.readFileSync(path.join(__dirname, "..", "data", "panel_for_web.json"), "utf8");
const panel = JSON.parse(src);
const YEARS = panel.years;

function toRows(c) {
  return YEARS.map((y) => {
    const v = c.years[y];
    return { year: y, revenue: v.revenue, cogs: v.cogs, ebitda: v.ebitda, ocf: v.ocf,
      receivables: v.receivables, inventory: v.inventory, total_debt: v.total_debt,
      cash: v.cash, interest: v.interest };
  });
}

// Same thresholds as the page: built from the full panel.
const panelRows = {};
panel.companies.forEach((c) => { panelRows[c.cik] = Engine.computeMetrics(toRows(c)); });
const THRESH = Engine.buildThresholds(panelRows, YEARS);

const LABELS = {
  ebitda_margin: "EBITDA margin", cash_conversion: "Cash conversion", interest_cover: "Interest cover",
  dso_change_days: "Receivable days change", receivables_gap: "Receivables growth gap",
  inventory_gap: "Inventory growth gap", net_debt_to_ebitda: "Net debt / EBITDA",
};
const FMT = {
  ebitda_margin: (v) => (v * 100).toFixed(1) + "%",
  cash_conversion: (v) => v.toFixed(2) + "x",
  interest_cover: (v) => v.toFixed(2) + "x",
  dso_change_days: (v) => v.toFixed(1) + " days",
  receivables_gap: (v) => (v * 100).toFixed(1) + " pts",
  inventory_gap: (v) => (v * 100).toFixed(1) + " pts",
  net_debt_to_ebitda: (v) => v.toFixed(2) + "x",
};

let failures = 0;
function check(cond, msg) {
  if (!cond) { failures++; console.log("FAIL: " + msg); }
}

let total = 0;
panel.companies.forEach((c) => {
  const rows = toRows(c);
  const metrics = Engine.computeMetrics(rows);
  const flags = Engine.flagCompany(metrics, THRESH);
  const shortYears = Engine.shortlistYears(flags);
  const html = Deck.build({
    company: c.name, metrics, flags, shortYears, labels: LABELS, fmt: FMT,
    questions: Engine.QUESTIONS, years: YEARS,
  });
  total++;

  const slides = (html.match(/<section class="slide/g) || []).length;
  const flaggedYears = new Set(flags.map((f) => f.year)).size;
  const questionSlide = flags.length > 0 ? 1 : 0;
  const expected = 1 + 1 + 1 + flaggedYears + questionSlide + 1;
  check(slides === expected, c.name + ": slide count " + slides + " expected " + expected);

  const verdictText = shortYears.length > 0 ? "On the shortlist" : "Not on the shortlist";
  check(html.includes(verdictText), c.name + ": verdict text '" + verdictText + "' missing");

  flags.forEach((f) => {
    const s = FMT[f.metric](f.value);
    check(html.includes(s), c.name + ": flag value " + s + " missing for " + f.year + " " + f.metric);
  });

  check(!/undefined|NaN|null/.test(html), c.name + ": deck contains undefined, NaN or null");
});

// Empty-flag case: deck has title, verdict, measures table and method slides only (4 slides).
const quiet = Deck.build({
  company: "Quiet <Co> & Sons", metrics: [], flags: [], shortYears: [],
  labels: LABELS, fmt: FMT, questions: Engine.QUESTIONS, years: YEARS,
});
check((quiet.match(/<section class="slide/g) || []).length === 4, "empty-flag deck should have 4 slides");
check(quiet.includes("Quiet &lt;Co&gt; &amp; Sons"), "company name must be escaped");

console.log(failures === 0
  ? "deck tests passed: " + total + " companies checked"
  : failures + " deck test failure(s)");
process.exit(failures === 0 ? 0 : 1);
