// Red-flag engine. Same rules as scripts/rebuild_screen.py.
// Works in the browser (global) and in Node (module.exports), so it can be tested.

(function (root) {
  var METRICS_LOW_IS_BAD = ["ebitda_margin", "cash_conversion", "interest_cover"];
  var METRICS_HIGH_IS_BAD = ["dso_change_days", "receivables_gap", "inventory_gap", "net_debt_to_ebitda"];

  var QUESTIONS = {
    ebitda_margin: "What drove the margin change, and which one-off items are in EBITDA?",
    cash_conversion: "Why is operating cash flow lagging EBITDA? Check working capital and capex.",
    interest_cover: "How is interest covered, and what happens if EBITDA falls?",
    dso_change_days: "Are customers paying more slowly, or have payment terms changed?",
    receivables_gap: "Is receivables growth matched by real customer demand?",
    inventory_gap: "Is inventory building ahead of demand? Check obsolescence provisions.",
    net_debt_to_ebitda: "What are the debt maturities and covenant headroom?"
  };

  // Compute metrics for one company's yearly rows (years in ascending order).
  // Each row: {year, revenue, cogs, ebitda, ocf, receivables, inventory, total_debt, cash, interest}
  function computeMetrics(rows) {
    var out = [];
    var prev = null;
    rows.forEach(function (r) {
      var m = {
        year: r.year,
        ebitda_margin: (r.revenue && r.ebitda != null) ? r.ebitda / r.revenue : null,
        cash_conversion: (r.ebitda > 0 && r.ocf != null) ? r.ocf / r.ebitda : null,
        interest_cover: (r.interest > 0 && r.ebitda != null) ? r.ebitda / r.interest : null,
        net_debt_to_ebitda: (r.ebitda > 0 && r.total_debt != null && r.cash != null)
          ? (r.total_debt - r.cash) / r.ebitda : null,
        dso_change_days: null,
        receivables_gap: null,
        inventory_gap: null,
        _rev: r.revenue, _recv: r.receivables, _inv: r.inventory
      };
      if (prev && r.revenue && prev._rev) {
        var revG = r.revenue / prev._rev - 1;
        if (r.receivables != null && prev._recv) {
          m.dso_change_days = (r.receivables / r.revenue * 365) - (prev._recv / prev._rev * 365);
          var recvG = r.receivables / prev._recv - 1;
          if (revG >= 0) m.receivables_gap = recvG - revG;   // suppressed when revenue falls
        }
        if (r.inventory != null && prev._inv && revG >= 0) {
          m.inventory_gap = r.inventory / prev._inv - 1 - revG; // suppressed when revenue falls
        }
      }
      out.push(m);
      prev = m;
    });
    return out;
  }

  function percentiles(values) {
    var v = values.slice().sort(function (a, b) { return a - b; });
    var n = v.length;
    return {
      p10: v[Math.floor(0.10 * (n - 1))],
      p25: v[Math.floor(0.25 * (n - 1))],
      p75: v[Math.floor(0.75 * (n - 1))],
      p90: v[Math.floor(0.90 * (n - 1))]
    };
  }

  // panelMetrics: {cik: [metricRows]} for the reference panel.
  // Returns the threshold table per year and metric.
  function buildThresholds(panelMetrics, years) {
    var th = {};
    years.forEach(function (y) {
      th[y] = {};
      var all = METRICS_LOW_IS_BAD.concat(METRICS_HIGH_IS_BAD);
      all.forEach(function (metric) {
        var vals = [];
        Object.keys(panelMetrics).forEach(function (cik) {
          var row = panelMetrics[cik].find(function (m) { return m.year === y; });
          if (row && row[metric] != null) vals.push(row[metric]);
        });
        if (vals.length >= 8) th[y][metric] = percentiles(vals);
      });
    });
    return th;
  }

  // Flags for one company's metric rows against the panel thresholds.
  function flagCompany(metricRows, thresholds) {
    var flags = [];
    metricRows.forEach(function (m) {
      var y = m.year;
      METRICS_LOW_IS_BAD.forEach(function (metric) {
        var x = m[metric], t = thresholds[y] && thresholds[y][metric];
        if (x == null || !t) return;
        if (x <= t.p10) flags.push({ year: y, metric: metric, severity: "high", value: x });
        else if (x <= t.p25) flags.push({ year: y, metric: metric, severity: "medium", value: x });
      });
      METRICS_HIGH_IS_BAD.forEach(function (metric) {
        var x = m[metric], t = thresholds[y] && thresholds[y][metric];
        if (x == null || !t) return;
        if (x >= t.p90) flags.push({ year: y, metric: metric, severity: "high", value: x });
        else if (x >= t.p75) flags.push({ year: y, metric: metric, severity: "medium", value: x });
      });
    });
    return flags;
  }

  // Shortlist: years in which 3 or more distinct measures are flagged.
  function shortlistYears(flags) {
    var byYear = {};
    flags.forEach(function (f) {
      byYear[f.year] = byYear[f.year] || {};
      byYear[f.year][f.metric] = true;
    });
    return Object.keys(byYear).filter(function (y) {
      return Object.keys(byYear[y]).length >= 3;
    });
  }

  var api = {
    computeMetrics: computeMetrics,
    buildThresholds: buildThresholds,
    flagCompany: flagCompany,
    shortlistYears: shortlistYears,
    QUESTIONS: QUESTIONS
  };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RedFlagEngine = api;
})(typeof window !== "undefined" ? window : this);
