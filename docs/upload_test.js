// Tests for the file upload parser. Run: node docs/upload_test.js
// Checks CSV and Excel give the same result, a panel company survives a round trip, and bad files are rejected.
const fs = require("fs");
const path = require("path");
const XLSX = require("xlsx");
const Upload = require("./upload.js");

const panel = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "data", "panel_for_web.json"), "utf8"));
const YEARS = panel.years;

let failures = 0;
function check(cond, msg) {
  if (!cond) { failures++; console.log("FAIL: " + msg); }
}
function close(a, b, tol) { return Math.abs(a - b) <= tol; }

function fromCsv(text, opts) {
  return Upload.parseWorkbook(XLSX, XLSX.read(text, { type: "string" }), opts || { years: YEARS });
}
function fromXlsx(table, opts) {
  const ws = XLSX.utils.aoa_to_sheet(table);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Figures");
  const buf = XLSX.write(wb, { type: "buffer", bookType: "xlsx" });
  return Upload.parseWorkbook(XLSX, XLSX.read(buf, { type: "buffer" }), opts || { years: YEARS });
}

const HEADER = ["year", "company", "revenue", "cogs", "ebitda", "operating_income", "depreciation_amortisation",
  "operating_cash_flow", "receivables", "inventory", "total_debt", "cash", "interest_expense"];

// 1. Round trip: write a panel company to CSV in millions, parse it, and compare every value.
const ceco = panel.companies.find((c) => c.name.startsWith("CECO"));
const lines = [HEADER.join(",")];
YEARS.forEach((y) => {
  const v = ceco.years[y];
  const m = (x) => (x == null ? "" : (x / 1e6).toFixed(6));
  lines.push([y, "CECO Environmental", m(v.revenue), m(v.cogs), m(v.ebitda), "", "", m(v.ocf),
    m(v.receivables), m(v.inventory), m(v.total_debt), m(v.cash), m(v.interest)].join(","));
});
const csvRes = fromCsv(lines.join("\n") + "\n");
check(csvRes.errors.length === 0, "round trip: unexpected errors " + JSON.stringify(csvRes.errors));
check(csvRes.company === "CECO Environmental", "round trip: company name not read");
check(csvRes.rows.length === YEARS.length, "round trip: expected " + YEARS.length + " rows, got " + csvRes.rows.length);
csvRes.rows.forEach((r) => {
  const v = ceco.years[r.year];
  ["revenue", "cogs", "ebitda", "ocf", "receivables", "inventory", "total_debt", "cash", "interest"].forEach((f) => {
    if (v[f] == null) { check(r[f] == null, "round trip " + r.year + " " + f + " should be null"); return; }
    check(close(r[f] * 1e6, v[f], 1), "round trip " + r.year + " " + f + ": " + r[f] + " vs " + v[f] / 1e6);
  });
});

// 2. Excel gives the same result as CSV for the same table.
const table = lines.map((l) => l.split(","));
const xlsxRes = fromXlsx(table);
check(JSON.stringify(xlsxRes.rows) === JSON.stringify(csvRes.rows), "xlsx and csv rows differ");
check(xlsxRes.company === csvRes.company, "xlsx and csv company differ");

// 3. Number formats: commas, currency, brackets for negatives, dashes for blanks.
const fmt = fromCsv([
  "year,revenue,cogs,ebitda,operating_cash_flow,receivables,inventory,total_debt,cash,interest_expense",
  '2019,"1,234.5",$100,(12.5),-,50,,"£2,000",10,n/a',
  "2020,1300,1000,100,90,60,30,1900,20,11",
].join("\n") + "\n");
check(fmt.errors.length === 0, "formats: unexpected errors " + JSON.stringify(fmt.errors));
const r19 = fmt.rows.filter((r) => r.year === "2019")[0];
check(r19.revenue === 1234.5, "formats: '1,234.5' should read as 1234.5");
check(r19.cogs === 100, "formats: '$100' should read as 100");
check(r19.ebitda === -12.5, "formats: '(12.5)' should read as -12.5");
check(r19.ocf === null, "formats: '-' should read as blank");
check(r19.inventory === null, "formats: empty cell should read as blank");
check(r19.total_debt === 2000, "formats: '£2,000' should read as 2000");
check(r19.interest === null, "formats: 'n/a' should read as blank");

// 4. EBITDA calculated from operating income + D&A when blank.
const derived = fromCsv([
  "year,revenue,operating_income,depreciation_amortisation",
  "2019,100,10,5",
  "2020,110,12,6",
].join("\n") + "\n");
check(derived.errors.length === 0, "derived: unexpected errors");
check(derived.rows[0].ebitda === 15 && derived.rows[1].ebitda === 18, "derived: EBITDA should be operating income + D&A");
check(derived.warnings.some((w) => /calculated/.test(w)), "derived: a warning should say EBITDA was calculated");

// 5. Errors: each must be reported, and nothing should load.
const noYear = fromCsv("revenue,cogs\n100,50\n");
check(noYear.errors.some((e) => /year/.test(e)), "error: missing year column not reported");

const noRev = fromCsv("year,cogs\n2019,50\n2020,60\n");
check(noRev.errors.some((e) => /revenue/.test(e)), "error: missing revenue column not reported");

const badNum = fromCsv("year,revenue\n2019,abc\n2020,110\n");
check(badNum.errors.some((e) => /not a number/.test(e)), "error: non-numeric revenue not reported");

const outside = fromCsv("year,revenue\n2018,90\n2019,100\n2020,110\n");
check(outside.errors.some((e) => /outside the panel years/.test(e)), "error: year outside panel not reported");

const dup = fromCsv("year,revenue\n2019,100\n2019,101\n2020,110\n");
check(dup.errors.some((e) => /more than once/.test(e)), "error: duplicate year not reported");

const oneYear = fromCsv("year,revenue\n2019,100\n");
check(oneYear.errors.some((e) => /two years/.test(e)), "error: a single year should be refused");

const wholeYear = fromCsv("year,revenue\n2019.5,100\n2020,110\n");
check(wholeYear.errors.some((e) => /whole year/.test(e)), "error: fractional year not reported");

// 6. Warnings: missing years and missing columns are reported, but the file still loads.
const partial = fromCsv("year,revenue,cogs\n2019,100,50\n2020,110,55\n2022,130,65\n");
check(partial.errors.length === 0, "partial: should load with warnings only");
check(partial.warnings.some((w) => /2021: no row/.test(w)), "partial: missing 2021 not reported");
check(partial.warnings.some((w) => /'ebitda'/.test(w)), "partial: missing EBITDA column not reported");

// 7. The template loads as an empty file, with a clear message, not a crash.
const tmpl = fromCsv(Upload.templateCsv(YEARS));
check(tmpl.errors.some((e) => /two years/.test(e)), "template: blank template should ask for revenue");

console.log(failures === 0
  ? "upload tests passed"
  : failures + " upload test failure(s)");
process.exit(failures === 0 ? 0 : 1);
