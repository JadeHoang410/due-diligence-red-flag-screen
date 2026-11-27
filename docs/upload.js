// Reads a company's figures from a CSV or Excel file and checks them before the screen runs.
// Works in the browser (global RedFlagUpload, with SheetJS loaded) and in Node (module.exports).
// Figures are in millions, as the grid expects. Nothing leaves the browser.

(function (root) {
  // Canonical field -> accepted header names (matched after lower-casing and removing non-letters/digits)
  var ALIASES = {
    year: ["year", "fiscalyear", "fy"],
    company: ["company", "companyname", "name"],
    revenue: ["revenue", "revenues", "sales", "totalrevenue", "totalrevenues", "netsales"],
    cogs: ["cogs", "costofsales", "costofgoodssold", "costofrevenue", "costofsalesrevenue"],
    ebitda: ["ebitda"],
    operating_income: ["operatingincome", "ebit", "operatingprofit"],
    da: ["depreciationandamortisation", "depreciationandamortization", "depreciationamortisation",
         "depreciationamortization", "da", "depreciation"],
    ocf: ["operatingcashflow", "ocf", "cashfromoperations", "netcashfromoperatingactivities", "cashflowfromoperations"],
    receivables: ["receivables", "accountsreceivable", "tradereceivables", "receivable"],
    inventory: ["inventory", "inventories"],
    total_debt: ["totaldebt", "debt", "borrowings"],
    cash: ["cash", "cashandequivalents", "cashandcashequivalents"],
    interest: ["interest", "interestexpense"]
  };
  var FIELDS = ["revenue", "cogs", "ebitda", "ocf", "receivables", "inventory", "total_debt", "cash", "interest"];
  var TEMPLATE_HEADER = ["year", "company", "revenue", "cogs", "ebitda", "operating_income", "depreciation_amortisation",
    "operating_cash_flow", "receivables", "inventory", "total_debt", "cash", "interest_expense"];

  function norm(h) { return String(h == null ? "" : h).toLowerCase().replace(/[^a-z0-9]/g, ""); }

  // Maps each canonical field to a column index, or null if absent.
  function mapHeaders(header) {
    var map = {};
    Object.keys(ALIASES).forEach(function (field) {
      map[field] = null;
      for (var i = 0; i < header.length; i++) {
        if (ALIASES[field].indexOf(norm(header[i])) >= 0) { map[field] = i; break; }
      }
    });
    return map;
  }

  // Accepts 1,234.5 / (123) / 123- / "n/a" / blank. Returns {value} or {error}.
  function toNumber(raw) {
    if (raw == null) return { value: null };
    if (typeof raw === "number") return isFinite(raw) ? { value: raw } : { error: "not a number" };
    var s = String(raw).trim();
    if (s === "" || s === "-" || /^n\/?a$/i.test(s)) return { value: null };
    var neg = /^\(.*\)$/.test(s);
    s = s.replace(/[(),\s$£€]/g, "");
    if (!/^-?\d*\.?\d+(e[-+]?\d+)?$/i.test(s)) return { error: "not a number: '" + raw + "'" };
    var v = Number(s);
    return { value: neg ? -Math.abs(v) : v };
  }

  // Parses a 2-D array of cells (first row = header) into the grid structure.
  // opts.years: the years the grid holds (e.g. ["2019",...,"2024"]).
  function parseRows(table, opts) {
    var years = (opts && opts.years) || [];
    var errors = [], warnings = [];
    var header = table[0] || [];
    var map = mapHeaders(header);
    if (map.year == null) errors.push("No 'year' column found. Use the template's header row.");
    if (map.revenue == null) errors.push("No 'revenue' column found.");
    if (errors.length) return { company: "", rows: [], errors: errors, warnings: warnings };

    var byYear = {};
    var companies = {};
    for (var r = 1; r < table.length; r++) {
      var line = table[r] || [];
      var yearCell = line[map.year];
      if (yearCell == null || String(yearCell).trim() === "") continue; // blank row
      var y = String(Math.round(Number(String(yearCell).trim())));
      if (!/^\d{4}$/.test(y) || Number(y) !== Number(String(yearCell).trim())) {
        errors.push("Row " + (r + 1) + ": year '" + yearCell + "' is not a whole year.");
        continue;
      }
      if (years.length && years.indexOf(y) < 0) {
        errors.push("Row " + (r + 1) + ": year " + y + " is outside the panel years (" + years[0] + " to " + years[years.length - 1] + ").");
        continue;
      }
      if (byYear[y]) { errors.push("Year " + y + " appears more than once (row " + (r + 1) + ")."); continue; }

      var vals = { year: y };
      var rowOk = true;
      ["revenue", "cogs", "ebitda", "operating_income", "da", "ocf", "receivables", "inventory", "total_debt", "cash", "interest"]
        .forEach(function (f) {
          if (map[f] == null) { vals[f] = null; return; }
          var n = toNumber(line[map[f]]);
          if (n.error) { errors.push("Row " + (r + 1) + ", " + f + ": " + n.error + "."); rowOk = false; }
          vals[f] = n.value;
        });
      if (!rowOk) continue;
      if (vals.revenue != null && vals.revenue < 0) warnings.push(y + ": revenue is negative.");
      if (vals.ebitda == null && vals.operating_income != null && vals.da != null) {
        vals.ebitda = vals.operating_income + vals.da;
        warnings.push(y + ": EBITDA calculated as operating income + depreciation and amortisation.");
      }
      if (map.company != null && line[map.company]) companies[String(line[map.company]).trim()] = true;
      byYear[y] = vals;
    }

    var names = Object.keys(companies);
    if (names.length > 1) warnings.push("The file names more than one company (" + names.join(", ") + "). The first is used.");
    var company = names[0] || "";

    var yearList = Object.keys(byYear).sort();
    if (!yearList.length && !errors.length) errors.push("No data rows found under the header.");

    var rows = yearList.map(function (y) {
      var v = byYear[y];
      var out = { year: y };
      FIELDS.forEach(function (f) { out[f] = v[f] == null ? null : v[f]; });
      return out;
    });

    // Years in the panel with no row are left blank in the grid.
    years.forEach(function (y) { if (!byYear[y]) warnings.push(y + ": no row, left blank."); });
    // Fields absent from the whole file
    FIELDS.forEach(function (f) {
      var any = rows.some(function (r) { return r[f] != null; });
      if (!any) warnings.push("No values for '" + f + "'; measures that need it will not be calculated.");
    });
    if (rows.length && rows.filter(function (r) { return r.revenue != null; }).length < 2)
      errors.push("At least two years of revenue are needed to run the screen.");

    return { company: company, rows: rows, errors: errors, warnings: warnings };
  }

  // Parses a SheetJS workbook (from XLSX.read) using its first sheet.
  function parseWorkbook(XLSX, workbook, opts) {
    var sheet = workbook.Sheets[workbook.SheetNames[0]];
    var table = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: true, blankrows: false });
    return parseRows(table, opts);
  }

  // Template as CSV text: header plus one blank row per panel year.
  function templateCsv(years) {
    var lines = [TEMPLATE_HEADER.join(",")];
    years.forEach(function (y) { lines.push(y + ",,,,,,,,,,,,"); });
    return lines.join("\n") + "\n";
  }

  var api = { parseRows: parseRows, parseWorkbook: parseWorkbook, templateCsv: templateCsv,
    TEMPLATE_HEADER: TEMPLATE_HEADER, toNumber: toNumber };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RedFlagUpload = api;
})(typeof window !== "undefined" ? window : this);
