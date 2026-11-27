// Reads a company's figures from a CSV or Excel file and checks them before the screen runs.
// Accepts the screen's own template, or a Capital IQ export (Income Statement, Balance Sheet and Cash Flow sheets).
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

  // Capital IQ: the three statement sheets, and the line each template field is read from.
  // field = template header name. negate: Capital IQ shows interest expense as a negative number.
  var CAPIQ_SHEETS = ["Income Statement", "Balance Sheet", "Cash Flow"];
  var CAPIQ_LINES = [
    { field: "revenue", sheet: "Income Statement", label: "Total Revenue" },
    { field: "cogs", sheet: "Income Statement", label: "Cost Of Goods Sold" },
    { field: "operating_income", sheet: "Income Statement", label: "Operating Income" },
    { field: "interest_expense", sheet: "Income Statement", label: "Interest Expense", negate: true },
    { field: "depreciation_amortisation", sheet: "Cash Flow", label: "Depreciation & Amort., Total" },
    { field: "operating_cash_flow", sheet: "Cash Flow", label: "Cash from Ops." },
    { field: "receivables", sheet: "Balance Sheet", label: "Total Receivables" },
    { field: "inventory", sheet: "Balance Sheet", label: "Inventory" },
    { field: "total_debt", sheet: "Balance Sheet", label: "Total Debt" },
    { field: "cash", sheet: "Balance Sheet", label: "Cash And Equivalents" }
  ];
  // Bank statements carry these lines. The screen does not cover banks.
  var BANK_LABELS = ["Net Interest Income", "Provision For Loan Losses", "Total Interest Expense"];
  // Used when comparing an uploaded company with the panel.
  var COMPARED = { revenue: "Revenue", cogs: "COGS", ebitda: "EBITDA", ocf: "Operating cash flow",
    receivables: "Receivables", inventory: "Inventory", total_debt: "Total debt", cash: "Cash", interest: "Interest expense" };
  var BASIS_THRESHOLD = 0.05;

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

  // ---- Capital IQ export ----

  function isCapIq(workbook) {
    return !!workbook && !!workbook.Sheets && CAPIQ_SHEETS.every(function (n) { return !!workbook.Sheets[n]; });
  }

  function sheetRows(XLSX, workbook, name) {
    return XLSX.utils.sheet_to_json(workbook.Sheets[name], { header: 1, defval: null, raw: true, blankrows: true, range: 0 });
  }

  function labelOf(cell) { return cell == null ? "" : String(cell).trim(); }

  // Year of a header cell that is a 31 December period end: "...Dec-31-2021" text or an Excel date serial.
  function periodYear(cell) {
    if (typeof cell === "number") {
      if (cell < 40000 || cell > 60000) return null;
      var d = new Date(Math.round((cell - 25569) * 86400000));
      return d.getUTCMonth() === 11 && d.getUTCDate() === 31 ? String(d.getUTCFullYear()) : null;
    }
    var m = /Dec-31-(\d{4})/.exec(String(cell == null ? "" : cell));
    return m ? m[1] : null;
  }

  // Finds the period header row of a statement sheet. Returns {year: column index}.
  function findPeriods(rows) {
    for (var r = 0; r < Math.min(rows.length, 30); r++) {
      var cols = {}, n = 0;
      (rows[r] || []).forEach(function (cell, c) {
        var y = periodYear(cell);
        if (y && !(y in cols)) { cols[y] = c; n++; }
      });
      if (n >= 2) return cols;
    }
    return {};
  }

  // Label -> first row index, reading the label in column A.
  function labelIndex(rows) {
    var idx = {};
    rows.forEach(function (row, r) {
      var lab = labelOf(row && row[0]);
      if (lab && !(lab in idx)) idx[lab] = r;
    });
    return idx;
  }

  // Reads a Capital IQ workbook into the grid structure.
  function parseCapIq(XLSX, workbook, opts) {
    var years = (opts && opts.years) || [];
    var out = { company: "", rows: [], errors: [], warnings: [], source: "Capital IQ export", mapping: [], basis: [], panelMatch: "" };
    var sheets = {}, periods = {}, index = {};
    CAPIQ_SHEETS.forEach(function (n) {
      sheets[n] = sheetRows(XLSX, workbook, n);
      periods[n] = findPeriods(sheets[n]);
      index[n] = labelIndex(sheets[n]);
    });

    var is = sheets["Income Statement"];
    var title = labelOf(is[4] && is[4][0]);
    var m = /^(.*?)\s*\(/.exec(title);
    out.company = m ? m[1].trim() : title.split(" > ")[0].trim();
    var units = labelOf(is[6] && is[6][0]);
    if (/thousand/i.test(units)) out.errors.push("This export is in thousands. Re-export in millions, because the screen takes millions.");

    // Bank statements have net interest income and loan provisions, not the corporate lines the screen needs.
    var bank = BANK_LABELS.filter(function (l) { return l in index["Income Statement"]; });
    if (bank.length) {
      out.errors.push("This is a bank export (it has " + bank.join(", ") + "). The screen covers non-financial companies, so bank figures are not loaded.");
      return out;
    }

    // Years found on any statement, limited to the panel years.
    var found = {};
    CAPIQ_SHEETS.forEach(function (n) { Object.keys(periods[n]).forEach(function (y) { found[y] = true; }); });
    var allYears = Object.keys(found).sort();
    var inScope = allYears.filter(function (y) { return !years.length || years.indexOf(y) >= 0; });
    var outside = allYears.filter(function (y) { return years.length && years.indexOf(y) < 0; });
    if (outside.length) out.warnings.push("Skipped " + outside.join(", ") + " (outside the panel years, or not a 31 December year-end).");

    CAPIQ_LINES.forEach(function (spec) {
      var found = index[spec.sheet][spec.label] !== undefined;
      out.mapping.push({ field: spec.field, label: spec.label, sheet: spec.sheet, found: found });
      if (!found) out.warnings.push("Capital IQ line '" + spec.label + "' not found on " + spec.sheet + "; left blank.");
    });

    var table = [TEMPLATE_HEADER.slice()];
    inScope.forEach(function (y) {
      var obj = { year: y, company: out.company };
      CAPIQ_LINES.forEach(function (spec) {
        var r = index[spec.sheet][spec.label];
        var col = periods[spec.sheet][y];
        var v = null;
        if (r !== undefined && col !== undefined) {
          var n = toNumber(sheets[spec.sheet][r][col]);
          if (n.error) out.warnings.push(y + ", " + spec.label + ": " + n.error + "; left blank.");
          else if (n.value != null) v = spec.negate ? -n.value : n.value;
        }
        obj[spec.field] = v;
      });
      table.push(TEMPLATE_HEADER.map(function (h) { return obj[h] == null ? "" : obj[h]; }));
    });

    var parsed = parseRows(table, { years: years });
    out.rows = parsed.rows;
    out.company = parsed.company || out.company;
    out.errors = out.errors.concat(parsed.errors);
    out.warnings = out.warnings.concat(parsed.warnings);
    return out;
  }

  // Compares converted figures with the panel's figures for the same company (panel values are in dollars).
  function compareWithPanel(rows, panelCompany) {
    var diffs = [];
    rows.forEach(function (r) {
      var p = panelCompany.years && panelCompany.years[r.year];
      if (!p) return;
      Object.keys(COMPARED).forEach(function (f) {
        if (r[f] == null || p[f] == null || p[f] === 0) return;
        var panel = p[f] / 1e6;
        var pct = r[f] / panel - 1;
        if (Math.abs(pct) > BASIS_THRESHOLD) {
          diffs.push({ year: r.year, field: f, label: COMPARED[f], upload: r[f], panel: panel, pct: pct });
        }
      });
    });
    return diffs;
  }

  function findPanelCompany(companies, name) {
    var key = norm(name);
    if (!key || !companies) return null;
    for (var i = 0; i < companies.length; i++) {
      if (norm(companies[i].name) === key) return companies[i];
    }
    return null;
  }

  // Parses a SheetJS workbook. A Capital IQ export is detected by its statement sheets; otherwise the first sheet is used.
  function parseWorkbook(XLSX, workbook, opts) {
    opts = opts || {};
    if (isCapIq(workbook)) {
      var res = parseCapIq(XLSX, workbook, opts);
      var panelCo = findPanelCompany(opts.panelCompanies, res.company);
      if (panelCo && res.rows.length) {
        res.panelMatch = panelCo.name;
        res.basis = compareWithPanel(res.rows, panelCo);
      }
      return res;
    }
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
    TEMPLATE_HEADER: TEMPLATE_HEADER, toNumber: toNumber,
    isCapIq: isCapIq, parseCapIq: parseCapIq, compareWithPanel: compareWithPanel, findPanelCompany: findPanelCompany };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RedFlagUpload = api;
})(typeof window !== "undefined" ? window : this);
