// Deck generator for the red-flag screen.
// Builds one self-contained HTML slide deck from the same results the screen shows.
// No AI and no network call: every number and sentence comes from the engine output.
// Works in the browser (global) and in Node (module.exports), so it can be tested.

(function (root) {
  function esc(s) {
    return String(s).replace(/[&<>"]/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c];
    });
  }

  var METHOD_LIMITS = [
    "Peer-relative by design: each measure flags about a quarter of companies every year, so flag counts are not a risk score. Use the ranking.",
    "Leverage can be distorted when EBITDA is close to zero, so net debt to EBITDA may be very large in those years.",
    "Debt and interest data are limited for the panel, so leverage and interest-cover results rest on a small group.",
    "EBITDA is calculated as operating income plus depreciation and amortisation. There is no single standard tag.",
    "Reported figures only. The screen does not check accounting policies or restatements beyond the figures entered."
  ];

  // Build the deck.
  // opts: { company, metrics, flags, shortYears, labels, fmt, questions, years }
  //   metrics   - output of RedFlagEngine.computeMetrics (one row per year)
  //   flags     - output of RedFlagEngine.flagCompany
  //   shortYears- output of RedFlagEngine.shortlistYears
  //   labels    - measure key -> label
  //   fmt       - measure key -> formatter(value)
  //   questions - measure key -> question for management
  function build(opts) {
    var company = opts.company || "Company";
    var metrics = opts.metrics || [];
    var flags = opts.flags || [];
    var shortYears = (opts.shortYears || []).slice().sort();
    var labels = opts.labels;
    var fmt = opts.fmt;
    var questions = opts.questions;
    var high = flags.filter(function (f) { return f.severity === "high"; }).length;
    var years = metrics.map(function (m) { return m.year; });
    var slides = [];

    // 1. Title
    slides.push(
      '<section class="slide title">' +
      '<h1>' + esc(company) + '</h1>' +
      '<p class="sub">Red-flag screen, ' + esc(years[0]) + ' to ' + esc(years[years.length - 1]) + '</p>' +
      '<p class="small">Flags are indicators to investigate, not conclusions about the company.</p>' +
      '</section>'
    );

    // 2. Verdict
    var verdict = shortYears.length > 0
      ? 'On the shortlist: ' + shortYears.length + ' year(s) with three or more measures in the worst quarter.'
      : 'Not on the shortlist: no year with three or more measures in the worst quarter.';
    slides.push(
      '<section class="slide">' +
      '<h2>Verdict</h2>' +
      '<p class="big">' + esc(verdict) + '</p>' +
      '<div class="stats">' +
      '<div><b>' + flags.length + '</b><span>flags</span></div>' +
      '<div><b>' + high + '</b><span>high flags</span></div>' +
      '<div><b>' + shortYears.length + '</b><span>years on shortlist test</span></div>' +
      '</div>' +
      (shortYears.length ? '<p>Shortlist years: ' + esc(shortYears.join(", ")) + '</p>' : '') +
      '<p class="source">Source: figures entered for this company, tested against the 44-company panel for each year.</p>' +
      '</section>'
    );

    // 3. Measures by year
    var cols = Object.keys(labels);
    var t = '<table><thead><tr><th>Year</th>';
    cols.forEach(function (c) { t += '<th>' + esc(labels[c]) + '</th>'; });
    t += '</tr></thead><tbody>';
    metrics.forEach(function (m) {
      t += '<tr><td>' + esc(m.year) + '</td>';
      cols.forEach(function (c) { t += '<td>' + (m[c] == null ? 'n/a' : esc(fmt[c](m[c]))) + '</td>'; });
      t += '</tr>';
    });
    t += '</tbody></table>';
    slides.push(
      '<section class="slide">' +
      '<h2>Measures by year</h2>' +
      '<div class="scroll">' + t + '</div>' +
      '<p class="source">Source: each row is computed from the entered figures for that year.</p>' +
      '</section>'
    );

    // 4+. One slide per year with flags
    var flagYears = years.filter(function (y) {
      return flags.some(function (f) { return f.year === y; });
    });
    flagYears.forEach(function (y) {
      var yf = flags.filter(function (f) { return f.year === y; });
      var items = yf.map(function (f) {
        return '<li class="' + esc(f.severity) + '"><b>' + esc(labels[f.metric]) + '</b>: ' +
          esc(fmt[f.metric](f.value)) + ' <span class="sev">' + esc(f.severity.toUpperCase()) + '</span></li>';
      }).join("");
      slides.push(
        '<section class="slide">' +
        '<h2>' + esc(y) + ': ' + yf.length + ' flag(s)</h2>' +
        '<ul class="flags">' + items + '</ul>' +
        '<p class="source">Source: the ' + esc(y) + ' row of the measures table. A flag means the measure sits in the worst quarter of the panel that year.</p>' +
        '</section>'
      );
    });

    // Questions for management, ordered by how often each measure was flagged
    var counts = {};
    flags.forEach(function (f) { counts[f.metric] = (counts[f.metric] || 0) + 1; });
    var qKeys = Object.keys(counts).sort(function (a, b) { return counts[b] - counts[a]; });
    if (qKeys.length) {
      slides.push(
        '<section class="slide">' +
        '<h2>Questions for management</h2>' +
        '<ol>' + qKeys.map(function (k) {
          return '<li><b>' + esc(labels[k]) + ' (' + counts[k] + ' flag' + (counts[k] > 1 ? 's' : '') + ')</b><br>' +
            esc(questions[k]) + '</li>';
        }).join("") + '</ol>' +
        '</section>'
      );
    }

    // Method and limits
    slides.push(
      '<section class="slide">' +
      '<h2>Method and limits</h2>' +
      '<ul>' + METHOD_LIMITS.map(function (l) { return '<li>' + esc(l) + '</li>'; }).join("") + '</ul>' +
      '<p class="source">Panel: 44 US industrial companies, SEC filings 2019 to 2024, as originally reported.</p>' +
      '</section>'
    );

    return wrap(company, slides);
  }

  function wrap(company, slides) {
    return '<!doctype html><html lang="en"><head><meta charset="utf-8">' +
      '<meta name="viewport" content="width=device-width, initial-scale=1">' +
      '<title>' + esc(company) + ': red-flag deck</title><style>' + CSS + '</style></head><body>' +
      slides.join("\n") + '</body></html>';
  }

  var CSS = [
    ":root{--ink:#1d2433;--muted:#5b6475;--line:#d9dde6;--bg:#ffffff;--high:#b42318;--medium:#b54708;}",
    "body{margin:0;background:#eef1f5;font:16px/1.5 system-ui,-apple-system,Segoe UI,Roboto,sans-serif;color:var(--ink);}",
    ".slide{background:var(--bg);width:min(960px,94vw);aspect-ratio:16/9;margin:24px auto;padding:48px 56px;box-sizing:border-box;border-radius:8px;box-shadow:0 1px 4px rgba(0,0,0,.12);overflow:hidden;display:flex;flex-direction:column;}",
    "h1{font-size:40px;margin:auto 0 8px;}h2{font-size:28px;margin:0 0 16px;}",
    ".sub{font-size:20px;color:var(--muted);margin:0 0 16px;}",
    ".big{font-size:24px;font-weight:600;}",
    ".small,.source{font-size:13px;color:var(--muted);margin-top:auto;}",
    ".stats{display:flex;gap:24px;margin:20px 0;}.stats div{border:1px solid var(--line);border-radius:8px;padding:12px 16px;}",
    ".stats b{display:block;font-size:28px;}.stats span{color:var(--muted);font-size:13px;}",
    "table{border-collapse:collapse;width:100%;font-size:14px;}th,td{border-bottom:1px solid var(--line);padding:6px 8px;text-align:right;white-space:nowrap;}th:first-child,td:first-child{text-align:left;}",
    ".scroll{overflow-x:auto;}",
    "ul.flags{list-style:none;padding:0;}ul.flags li{border-left:4px solid var(--medium);padding:8px 12px;margin:8px 0;font-size:18px;}",
    "ul.flags li.high{border-left-color:var(--high);}.sev{font-size:12px;color:var(--muted);margin-left:8px;}",
    "ol li{margin:10px 0;}ol li b{font-weight:600;}",
    "@media print{body{background:#fff}.slide{margin:0;box-shadow:none;width:100%;height:100vh;page-break-after:always;border-radius:0;}}",
    "@media (max-width:600px){.slide{padding:24px;}h1{font-size:30px;}h2{font-size:22px;}}"
  ].join("");

  var api = { build: build, METHOD_LIMITS: METHOD_LIMITS };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.RedFlagDeck = api;
})(typeof window !== "undefined" ? window : this);
