// Parity test: JS engine vs Python screen output (data/peer_flags.json) for the 44-company panel.
const fs = require("fs");
const path = require("path");
const engine = require("./engine.js");

const panel = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "panel_for_web.json")));
const py = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "peer_flags.json")));

const rowsFor = (c) => panel.years.map((y) => {
  const v = c.years[y];
  return { year: y, revenue: v.revenue, cogs: v.cogs, ebitda: v.ebitda, ocf: v.ocf,
           receivables: v.receivables, inventory: v.inventory, total_debt: v.total_debt,
           cash: v.cash, interest: v.interest };
});

const panelMetrics = {};
panel.companies.forEach((c) => { panelMetrics[c.cik] = engine.computeMetrics(rowsFor(c)); });
const th = engine.buildThresholds(panelMetrics, panel.years);

const jsFlags = new Set();
panel.companies.forEach((c) => {
  engine.flagCompany(panelMetrics[c.cik], th).forEach((f) => {
    jsFlags.add(`${c.name}|${f.year}|${f.metric}|${f.severity}`);
  });
});
const pyFlags = new Set(py.map((f) => `${f.company}|${f.year}|${f.metric}|${f.severity}`));

const onlyJs = [...jsFlags].filter((x) => !pyFlags.has(x));
const onlyPy = [...pyFlags].filter((x) => !jsFlags.has(x));
console.log("JS flags:", jsFlags.size, " Python flags:", pyFlags.size);
console.log("only in JS:", onlyJs.length, " only in Python:", onlyPy.length);
onlyJs.slice(0, 5).forEach((x) => console.log("  JS only:", x));
onlyPy.slice(0, 5).forEach((x) => console.log("  Python only:", x));
process.exitCode = (onlyJs.length || onlyPy.length) ? 1 : 0;
