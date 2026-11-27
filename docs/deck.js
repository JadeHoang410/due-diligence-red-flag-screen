// Due-diligence deck generator for the red-flag screen.
// Builds a PowerPoint (.pptx) with native, editable charts and tables.
// No AI and no network call: every number, chart and headline comes from the engine output.
// Works in the browser (global RedFlagDeck, needs PptxGenJS loaded) and in Node (module.exports).

(function (root) {
  var NAVY = "1F2A44", GREY = "5B6475", LIGHT = "D9DDE6", BLUE = "1F4E9A", MID = "8A94A6";
  var HIGH = "B42318", MEDC = "B54708", OKC = "067647", WHITE = "FFFFFF";
  var HIGH_FILL = "F4C7C3", MED_FILL = "FCE8C3", PALE = "F5F7FA";
  var FONT = "Calibri";
  var CAP_NET_DEBT = 20; // chart ceiling for net debt / EBITDA; table shows the true value

  var LABEL = {
    ebitda_margin: "EBITDA margin", cash_conversion: "Cash conversion", interest_cover: "Interest cover",
    dso_change_days: "Receivable days change", receivables_gap: "Receivables growth gap",
    inventory_gap: "Inventory growth gap", net_debt_to_ebitda: "Net debt / EBITDA"
  };
  var UNIT = {
    ebitda_margin: "pct", cash_conversion: "x", interest_cover: "x", dso_change_days: "days",
    receivables_gap: "pts", inventory_gap: "pts", net_debt_to_ebitda: "x"
  };
  var METRICS = ["ebitda_margin", "cash_conversion", "interest_cover", "dso_change_days",
    "receivables_gap", "inventory_gap", "net_debt_to_ebitda"];
  var LOW_IS_BAD = ["ebitda_margin", "cash_conversion", "interest_cover"];
  var QUESTIONS = {
    ebitda_margin: "What drove the margin change, and which one-off items are in EBITDA?",
    cash_conversion: "Why is operating cash flow lagging EBITDA? Check working capital and capex.",
    interest_cover: "How is interest covered, and what happens if EBITDA falls?",
    dso_change_days: "Are customers paying more slowly, or have payment terms changed?",
    receivables_gap: "Is receivables growth matched by real customer demand?",
    inventory_gap: "Is inventory building ahead of demand? Check obsolescence provisions.",
    net_debt_to_ebitda: "What are the debt maturities and covenant headroom?"
  };
  var DATA_REQUEST = {
    ebitda_margin: "EBITDA bridge and list of one-off items, last 3 years",
    cash_conversion: "Cash flow statement and working capital movements, last 3 years",
    interest_cover: "Debt schedule, interest terms and covenant headroom",
    dso_change_days: "Receivables ageing and customer payment terms",
    receivables_gap: "Receivables by customer and any change in terms or factoring",
    inventory_gap: "Inventory ageing and obsolescence provisions",
    net_debt_to_ebitda: "Debt maturities, covenants and cash balances"
  };
  var METHOD = [
    "Peer-relative: each measure is compared with the 44-company panel in the same year. Each measure flags about a quarter of companies every year, so flag counts are not a risk score.",
    "Worst quarter: bottom 25% for margin, cash conversion and interest cover; top 25% for receivable days, growth gaps and leverage. High = worst 10%.",
    "Shortlist: a year with three or more distinct measures in the worst quarter.",
    "Growth gaps are switched off in years when revenue falls, because the gap then reflects the fall in revenue.",
    "Leverage is distorted when EBITDA is close to zero. Chart values for net debt / EBITDA are capped at " + CAP_NET_DEBT + "x; tables show the true value.",
    "EBITDA = operating income + depreciation and amortisation. There is no single standard tag.",
    "Figures as originally reported (earliest annual filing). The screen does not check accounting policies or restatements beyond the figures entered.",
    "Flags are indicators to investigate, not conclusions about the company."
  ];

  function fmt(metric, v) {
    if (v == null) return "n/a";
    var u = UNIT[metric];
    if (u === "pct") return (v * 100).toFixed(1) + "%";
    if (u === "pts") return (v * 100).toFixed(1) + " pts";
    if (u === "days") return v.toFixed(1) + " days";
    return v.toFixed(2) + "x";
  }
  function scale(metric, v) {
    if (v == null) return null;
    return (UNIT[metric] === "pct" || UNIT[metric] === "pts") ? v * 100 : v;
  }
  function median(values) {
    var v = values.filter(function (x) { return x != null; }).sort(function (a, b) { return a - b; });
    if (!v.length) return null;
    var m = Math.floor(v.length / 2);
    return v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  }
  function pct(x) { return x == null ? "n/a" : (x * 100).toFixed(1) + "%"; }
  function money(v) { return v == null ? "n/a" : (v / 1e6).toFixed(1); }

  function build(opts) {
    var Pptx = opts.Pptx;
    var company = opts.company || "Company";
    var years = opts.years;
    var flags = opts.flags || [];
    var shortYears = (opts.shortYears || []).slice().sort();
    var metricsByYear = {};
    (opts.metrics || []).forEach(function (m) { metricsByYear[m.year] = m; });
    var rowsByYear = {};
    (opts.rows || []).forEach(function (r) { rowsByYear[r.year] = r; });
    var th = opts.thresholds || {};
    var panel = opts.panelMetrics || {};

    function panelValue(year, metric) {
      var vals = [];
      Object.keys(panel).forEach(function (cik) {
        var row = panel[cik].filter(function (m) { return m.year === year; })[0];
        if (row && row[metric] != null) vals.push(row[metric]);
      });
      return vals;
    }
    function medianOf(year, metric) { return median(panelValue(year, metric)); }
    function band(year, metric, which) {
      var t = th[year] && th[year][metric];
      return t ? t[which] : null;
    }
    function series(metric) { return years.map(function (y) { return metricsByYear[y] ? metricsByYear[y][metric] : null; }); }
    function growth(key) {
      return years.map(function (y, i) {
        if (i === 0) return null;
        var a = rowsByYear[years[i - 1]], b = rowsByYear[y];
        if (!a || !b || !a[key] || b[key] == null) return null;
        return b[key] / a[key] - 1;
      });
    }
    function lastDefined(arr) {
      for (var i = arr.length - 1; i >= 0; i--) if (arr[i] != null) return { year: years[i], value: arr[i] };
      return null;
    }
    function flagsOf(y) { return flags.filter(function (f) { return f.year === y; }); }
    function countsByMetric() {
      var c = {};
      flags.forEach(function (f) { c[f.metric] = (c[f.metric] || 0) + 1; });
      return c;
    }
    function sevOf(y, metric) {
      var hit = flags.filter(function (f) { return f.year === y && f.metric === metric; });
      if (!hit.length) return null;
      return hit.some(function (f) { return f.severity === "high"; }) ? "high" : "medium";
    }

    var pres = new Pptx();
    pres.layout = "LAYOUT_WIDE";
    pres.title = company + " red-flag screen";
    pres.author = "Red-flag screen";

    var high = flags.filter(function (f) { return f.severity === "high"; }).length;
    var byYearCount = years.map(function (y) { return flagsOf(y).length; });
    var peakIdx = byYearCount.indexOf(Math.max.apply(null, byYearCount));
    var counts = countsByMetric();
    var topMetric = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; })[0];
    var last = years[years.length - 1];
    var mLast = metricsByYear[last] || {};

    function slideWithTitle(title, footer) {
      var s = pres.addSlide();
      s.slideNumber = { x: 12.4, y: 7.0, fontSize: 9, color: GREY };
      s.addShape(pres.shapes.RECTANGLE, { x: 0, y: 0, w: 13.333, h: 0.12, fill: { color: NAVY }, line: { color: NAVY } });
      s.addText(company, { x: 0.5, y: 0.16, w: 8.0, h: 0.3, fontFace: FONT, fontSize: 10, color: GREY });
      s.addText("Draft for discussion", { x: 8.8, y: 0.16, w: 4.0, h: 0.3, fontFace: FONT, fontSize: 10, color: GREY, align: "right", italic: true });
      s.addText(title, { x: 0.5, y: 0.45, w: 12.3, h: 0.85, fontFace: FONT, fontSize: 22, bold: true, color: NAVY, valign: "top" });
      s.addShape(pres.shapes.LINE, { x: 0.5, y: 1.3, w: 12.3, h: 0, line: { color: "B8C0CC", width: 1 } });
      if (footer) s.addText(footer, { x: 0.5, y: 6.95, w: 11.6, h: 0.35, fontFace: FONT, fontSize: 9, color: GREY });
      return s;
    }

    // 1. Title
    var t = pres.addSlide();
    t.background = { color: NAVY };
    t.addShape(pres.shapes.RECTANGLE, { x: 0.8, y: 2.15, w: 1.2, h: 0.06, fill: { color: "C9A227" }, line: { color: "C9A227" } });
    t.addText(company, { x: 0.8, y: 2.3, w: 11.7, h: 1.2, fontFace: FONT, fontSize: 36, bold: true, color: WHITE });
    t.addText("Red-flag screen, " + years[0] + " to " + last, { x: 0.8, y: 3.5, w: 11.7, h: 0.6, fontFace: FONT, fontSize: 20, color: "D9DDE6" });
    t.addText("Indicators for investigation, not conclusions. Peer-relative against 44 US industrial companies.",
      { x: 0.8, y: 4.3, w: 11.7, h: 0.6, fontFace: FONT, fontSize: 14, color: "D9DDE6" });
    t.addText("Draft for discussion", { x: 0.8, y: 6.7, w: 6, h: 0.4, fontFace: FONT, fontSize: 11, color: "C9D1E0", italic: true });

    // 2. Executive summary
    var verdictHead = shortYears.length
      ? company + " meets the shortlist test in " + shortYears.length + " year(s): " + shortYears.join(", ")
      : company + " does not meet the shortlist test in any year";
    var s2 = slideWithTitle(verdictHead, "Source: figures entered for this company; panel of 44 companies, 2019 to 2024.");
    var kpis = [
      [String(flags.length), "flags in total"],
      [String(high), "high flags (worst 10%)"],
      [String(shortYears.length), "shortlist years"],
      [topMetric ? LABEL[topMetric] : "none", "most frequent flag"]
    ];
    kpis.forEach(function (k, i) {
      var x = 0.5 + i * 3.1;
      s2.addShape(pres.shapes.RECTANGLE, { x: x, y: 1.5, w: 2.9, h: 1.4, fill: { color: PALE }, line: { color: LIGHT } });
      s2.addText(k[0], { x: x + 0.15, y: 1.6, w: 2.6, h: 0.7, fontFace: FONT, fontSize: k[0].length > 12 ? 16 : 28, bold: true, color: NAVY, valign: "middle" });
      s2.addText(k[1], { x: x + 0.15, y: 2.3, w: 2.6, h: 0.5, fontFace: FONT, fontSize: 12, color: GREY });
    });
    var bullets = [];
    bullets.push("Shortlist test: three or more distinct measures in the worst quarter in the same year.");
    if (shortYears.length) bullets.push("Shortlist years: " + shortYears.join(", ") + ". Start the questions for management in these years.");
    if (peakIdx >= 0 && byYearCount[peakIdx] > 0) bullets.push("Most flags in " + years[peakIdx] + " (" + byYearCount[peakIdx] + " flags).");
    if (mLast.ebitda_margin != null) bullets.push(last + ": EBITDA margin " + pct(mLast.ebitda_margin) + " vs panel median " + pct(medianOf(last, "ebitda_margin")) + ".");
    if (mLast.cash_conversion != null) bullets.push(last + ": cash conversion " + fmt("cash_conversion", mLast.cash_conversion) + " (operating cash flow / EBITDA).");
    if (mLast.net_debt_to_ebitda != null) bullets.push(last + ": net debt / EBITDA " + fmt("net_debt_to_ebitda", mLast.net_debt_to_ebitda) + ", interest cover " + fmt("interest_cover", mLast.interest_cover) + ".");
    s2.addText(bullets.map(function (b) { return { text: b, options: { bullet: true, breakLine: true } }; }),
      { x: 0.5, y: 3.2, w: 12.3, h: 3.5, fontFace: FONT, fontSize: 15, color: NAVY, valign: "top", paraSpaceAfter: 8 });

    // 3. Flags by year (stacked bar)
    var highByYear = years.map(function (y) { return flagsOf(y).filter(function (f) { return f.severity === "high"; }).length; });
    var medByYear = years.map(function (y) { return flagsOf(y).filter(function (f) { return f.severity === "medium"; }).length; });
    var s3 = slideWithTitle(peakIdx >= 0 && byYearCount[peakIdx] > 0
      ? "Flags peak in " + years[peakIdx] + " with " + byYearCount[peakIdx] + " of " + METRICS.length + " measures"
      : "No measure reaches the worst quarter in any year",
      "Source: flags from the red-flag screen. High = worst 10% of the panel that year; medium = worst 25%.");
    s3.addChart(pres.charts.BAR, [
      { name: "High", labels: years, values: highByYear },
      { name: "Medium", labels: years, values: medByYear }
    ], { x: 0.5, y: 1.4, w: 12.3, h: 5.3, barDir: "col", barGrouping: "stacked", chartColors: [HIGH, MEDC],
      showLegend: true, legendPos: "b", showValue: true, dataLabelFormatCode: "0;;;", dataLabelColor: WHITE, dataLabelFontSize: 11,
      valAxisTitle: "Number of flags", showValAxisTitle: true, catAxisLabelFontSize: 12, valAxisLabelFontSize: 11,
      fontFace: FONT });

    // 4. Heatmap table
    var topTwo = counts[topMetric] ? counts[topMetric] : 0;
    var s4 = slideWithTitle(topMetric
      ? LABEL[topMetric] + " is the most frequent flag: " + topTwo + " of " + years.length + " years"
      : "No flags to show",
      "Shading shows the flag in the worst quarter for that year. Values are the measure as computed from the entered figures.");
    var header = [{ text: "Year", options: { bold: true, color: WHITE, fill: { color: NAVY } } }].concat(
      METRICS.map(function (m) { return { text: LABEL[m], options: { bold: true, color: WHITE, fill: { color: NAVY }, align: "center" } }; }));
    var tableRows = [header];
    years.forEach(function (y) {
      var row = [{ text: y, options: { bold: true, color: NAVY } }];
      METRICS.forEach(function (m) {
        var sev = sevOf(y, m);
        var v = metricsByYear[y] ? metricsByYear[y][m] : null;
        var opt = { align: "center" };
        if (sev === "high") { opt.fill = { color: HIGH_FILL }; opt.bold = true; opt.color = HIGH; }
        else if (sev === "medium") { opt.fill = { color: MED_FILL }; opt.color = MEDC; }
        row.push({ text: fmt(m, v), options: opt });
      });
      tableRows.push(row);
    });
    s4.addTable(tableRows, { x: 0.5, y: 1.5, w: 12.3, colW: [1.0].concat(METRICS.map(function () { return 11.3 / METRICS.length; })),
      fontFace: FONT, fontSize: 11, border: { type: "solid", pt: 0.5, color: LIGHT }, valign: "middle", rowH: 0.5 });

    // 5-7. Trend charts vs panel
    function compareChart(slide, metric, x, y, w, h) {
      var cap = metric === "net_debt_to_ebitda" ? CAP_NET_DEBT : null;
      function sc(v) {
        var s = scale(metric, v);
        if (s != null && cap != null && s > cap) return cap;
        return s;
      }
      var company_s = series(metric).map(sc);
      var med = years.map(function (yr) { return sc(medianOf(yr, metric)); });
      var p25 = years.map(function (yr) { return sc(band(yr, metric, "p25")); });
      var p75 = years.map(function (yr) { return sc(band(yr, metric, "p75")); });
      slide.addChart(pres.charts.LINE, [
        { name: company, labels: years, values: company_s },
        { name: "Panel median", labels: years, values: med },
        { name: "Panel 25th percentile", labels: years, values: p25 },
        { name: "Panel 75th percentile", labels: years, values: p75 }
      ], { x: x, y: y, w: w, h: h, chartColors: [BLUE, NAVY, MID, MID], lineSize: 2, lineDataSymbol: "circle",
        lineDataSymbolSize: 6, showLegend: true, legendPos: "b", fontFace: FONT, catAxisLabelFontSize: 11,
        valAxisLabelFontSize: 10, showValAxisTitle: true,
        valAxisTitle: (UNIT[metric] === "pct" || UNIT[metric] === "pts") ? "%" : "x" });
    }
    var s5 = slideWithTitle(mLast.ebitda_margin != null
      ? "EBITDA margin " + pct(mLast.ebitda_margin) + " in " + last + " against a panel median of " + pct(medianOf(last, "ebitda_margin"))
      : "EBITDA margin: no data",
      "Source: EBITDA margin = (operating income + D&A) / revenue, per year. Band = panel 25th and 75th percentile of the same year.");
    compareChart(s5, "ebitda_margin", 0.5, 1.4, 12.3, 5.4);

    var ocf = years.map(function (yr) { return rowsByYear[yr] && rowsByYear[yr].ebitda != null ? rowsByYear[yr].ebitda / 1e6 : null; });
    var ocfv = years.map(function (yr) { return rowsByYear[yr] && rowsByYear[yr].ocf != null ? rowsByYear[yr].ocf / 1e6 : null; });
    var cc = lastDefined(series("cash_conversion"));
    var s6 = slideWithTitle(cc
      ? "Operating cash flow covered " + (cc.value * 100).toFixed(0) + "% of EBITDA in " + cc.year
      : "Cash conversion: no data",
      "Source: EBITDA and operating cash flow as entered, $m. Cash conversion = operating cash flow / EBITDA.");
    s6.addChart(pres.charts.BAR, [
      { name: "EBITDA ($m)", labels: years, values: ocf },
      { name: "Operating cash flow ($m)", labels: years, values: ocfv }
    ], { x: 0.5, y: 1.4, w: 12.3, h: 5.4, barDir: "col", barGrouping: "clustered", chartColors: [NAVY, BLUE],
      showLegend: true, legendPos: "b", valAxisTitle: "$m", showValAxisTitle: true, fontFace: FONT,
      catAxisLabelFontSize: 11, valAxisLabelFontSize: 10 });

    var revG = growth("revenue"), recG = growth("receivables"), invG = growth("inventory");
    var gLast = lastDefined(revG), rgLast = lastDefined(recG);
    var s7 = slideWithTitle(gLast && rgLast
      ? "Receivables grew " + (rgLast.value * 100).toFixed(1) + "% against revenue growth of " + (gLast.value * 100).toFixed(1) + "% in " + rgLast.year
      : "Working capital growth: not enough years",
      "Source: year-on-year growth of revenue, receivables and inventory as entered. Growth gap = receivables growth minus revenue growth.");
    s7.addChart(pres.charts.LINE, [
      { name: "Revenue growth", labels: years, values: revG.map(function (v) { return v == null ? null : v * 100; }) },
      { name: "Receivables growth", labels: years, values: recG.map(function (v) { return v == null ? null : v * 100; }) },
      { name: "Inventory growth", labels: years, values: invG.map(function (v) { return v == null ? null : v * 100; }) }
    ], { x: 0.5, y: 1.4, w: 12.3, h: 5.4, chartColors: [NAVY, HIGH, MEDC], lineSize: 2, lineDataSymbol: "circle",
      showLegend: true, legendPos: "b", valAxisTitle: "% growth", showValAxisTitle: true, fontFace: FONT,
      catAxisLabelFontSize: 11, valAxisLabelFontSize: 10 });

    // 8. Leverage and cover
    var s8 = slideWithTitle(mLast.net_debt_to_ebitda != null
      ? "Net debt is " + fmt("net_debt_to_ebitda", mLast.net_debt_to_ebitda) + " EBITDA in " + last + "; interest cover " + fmt("interest_cover", mLast.interest_cover)
      : "Leverage: no debt data for " + last,
      "Net debt / EBITDA is capped at " + CAP_NET_DEBT + "x in the chart. Leverage is distorted when EBITDA is close to zero, so read it with EBITDA.");
    s8.addText("Interest cover (x)", { x: 0.5, y: 1.35, w: 6, h: 0.35, fontFace: FONT, fontSize: 13, bold: true, color: NAVY });
    compareChart(s8, "interest_cover", 0.5, 1.7, 6.0, 5.0);
    s8.addText("Net debt / EBITDA (x)", { x: 6.8, y: 1.35, w: 6, h: 0.35, fontFace: FONT, fontSize: 13, bold: true, color: NAVY });
    compareChart(s8, "net_debt_to_ebitda", 6.8, 1.7, 6.0, 5.0);

    // 9+. One slide per flagged year
    years.forEach(function (y) {
      var yf = flagsOf(y);
      if (!yf.length) return;
      var order = { high: 0, medium: 1 };
      yf.sort(function (a, b) { return order[a.severity] - order[b.severity]; });
      var leads = yf.slice(0, 2).map(function (f) { return LABEL[f.metric].toLowerCase(); }).join(" and ");
      var sY = slideWithTitle(y + ": " + yf.length + (yf.length === 1 ? " measure" : " measures") + " in the worst quarter, led by " + leads,
        "Source: the " + y + " row of the measures table. Panel values are the same year across 44 companies.");
      var rows = [[
        { text: "Measure", options: { bold: true, color: WHITE, fill: { color: NAVY } } },
        { text: "Value", options: { bold: true, color: WHITE, fill: { color: NAVY }, align: "center" } },
        { text: "Panel median", options: { bold: true, color: WHITE, fill: { color: NAVY }, align: "center" } },
        { text: "Worst-quarter cut-off", options: { bold: true, color: WHITE, fill: { color: NAVY }, align: "center" } },
        { text: "Severity", options: { bold: true, color: WHITE, fill: { color: NAVY }, align: "center" } }
      ]];
      yf.forEach(function (f) {
        var lowBad = LOW_IS_BAD.indexOf(f.metric) >= 0;
        var cut = lowBad ? (f.severity === "high" ? band(y, f.metric, "p10") : band(y, f.metric, "p25"))
                         : (f.severity === "high" ? band(y, f.metric, "p90") : band(y, f.metric, "p75"));
        var cutText = (lowBad ? "at or below " : "at or above ") + fmt(f.metric, cut) +
          (f.severity === "high" ? " (worst 10%)" : " (worst 25%)");
        var sevColor = f.severity === "high" ? HIGH : MEDC;
        rows.push([
          { text: LABEL[f.metric], options: { bold: true, color: NAVY } },
          { text: fmt(f.metric, f.value), options: { align: "center" } },
          { text: fmt(f.metric, medianOf(y, f.metric)), options: { align: "center" } },
          { text: cutText, options: { align: "center" } },
          { text: f.severity.toUpperCase(), options: { align: "center", bold: true, color: sevColor } }
        ]);
      });
      sY.addTable(rows, { x: 0.5, y: 1.5, w: 12.3, colW: [3.3, 2.0, 2.2, 3.4, 1.4], fontFace: FONT, fontSize: 12,
        border: { type: "solid", pt: 0.5, color: LIGHT }, valign: "middle", rowH: 0.55 });
      sY.addText("Question for management on each flag is on the questions slide.",
        { x: 0.5, y: 1.5 + 0.55 * (rows.length + 1) + 0.3, w: 12.3, h: 0.4, fontFace: FONT, fontSize: 12, color: GREY, italic: true });
    });

    // Questions and data requests
    var qKeys = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
    if (qKeys.length) {
      var sq = slideWithTitle("Ask management about " + qKeys.length + " measure(s), starting with " + LABEL[qKeys[0]].toLowerCase(),
        "Questions are fixed wording for each measure. Data requests are what a deal team would ask for to test each flag.");
      var qRows = [[
        { text: "Measure", options: { bold: true, color: WHITE, fill: { color: NAVY } } },
        { text: "Flags", options: { bold: true, color: WHITE, fill: { color: NAVY }, align: "center" } },
        { text: "Question for management", options: { bold: true, color: WHITE, fill: { color: NAVY } } },
        { text: "Data to request", options: { bold: true, color: WHITE, fill: { color: NAVY } } }
      ]];
      qKeys.forEach(function (k) {
        qRows.push([
          { text: LABEL[k], options: { bold: true, color: NAVY } },
          { text: String(counts[k]), options: { align: "center" } },
          { text: QUESTIONS[k] },
          { text: DATA_REQUEST[k] }
        ]);
      });
      sq.addTable(qRows, { x: 0.5, y: 1.5, w: 12.3, colW: [2.6, 0.9, 4.9, 3.9], fontFace: FONT, fontSize: 11,
        border: { type: "solid", pt: 0.5, color: LIGHT }, valign: "middle" });
    }

    // Appendix: inputs
    var sa = slideWithTitle("Appendix: figures used in the screen ($m, as entered)",
      "Source: figures entered for this company. Revenue, EBITDA, operating cash flow, receivables, inventory, debt, cash and interest expense.");
    var aHead = ["Year", "Revenue", "EBITDA", "Op. cash flow", "Receivables", "Inventory", "Total debt", "Cash", "Interest"];
    var aRows = [aHead.map(function (h) { return { text: h, options: { bold: true, color: WHITE, fill: { color: NAVY }, align: h === "Year" ? "left" : "center" } }; })];
    years.forEach(function (y) {
      var r = rowsByYear[y] || {};
      aRows.push([
        { text: y, options: { bold: true, color: NAVY } },
        { text: money(r.revenue), options: { align: "center" } },
        { text: money(r.ebitda), options: { align: "center" } },
        { text: money(r.ocf), options: { align: "center" } },
        { text: money(r.receivables), options: { align: "center" } },
        { text: money(r.inventory), options: { align: "center" } },
        { text: money(r.total_debt), options: { align: "center" } },
        { text: money(r.cash), options: { align: "center" } },
        { text: money(r.interest), options: { align: "center" } }
      ]);
    });
    sa.addTable(aRows, { x: 0.5, y: 1.5, w: 12.3, fontFace: FONT, fontSize: 12, border: { type: "solid", pt: 0.5, color: LIGHT }, valign: "middle", rowH: 0.45 });

    // Method and limits
    var sm = slideWithTitle("Method, definitions and limits", "Panel: 44 US industrial companies, SEC filings 2019 to 2024, as originally reported.");
    sm.addText(METHOD.map(function (l) { return { text: l, options: { bullet: true, breakLine: true } }; }),
      { x: 0.5, y: 1.4, w: 12.3, h: 5.4, fontFace: FONT, fontSize: 13, color: NAVY, valign: "top", paraSpaceAfter: 6 });

    return pres;
  }

  var api = { build: build, LABEL: LABEL, METHOD: METHOD, CAP_NET_DEBT: CAP_NET_DEBT };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RedFlagDeck = api;
})(typeof window !== "undefined" ? window : this);
