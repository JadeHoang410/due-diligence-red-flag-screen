# Due Diligence Red-Flag Screen

A rule-based screen of 44 US industrial companies (SEC filings, 2019 to 2024). It flags warning signs a deal team would investigate, ranks companies by how often they show them, and lists the questions to put to management.

Flags are indicators for investigation, not conclusions about any company.

## What it answers

Which companies in a peer group show warning signs on several measures in the same year, and which should be looked at first?

## Data

- **Source:** SEC XBRL company facts (data.sec.gov), filed annual reports (10-K and 10-K/A).
- **Universe:** 107 US-listed companies in SIC codes 34, 35 and 37, with 2023 revenue between $200m and $3bn. Defence and ordnance codes excluded.
- **Panel:** 44 companies with complete core data for every year from 2019 to 2024.
- **Excluded:** Stratasys, Mynd.ai and Arxis could not be downloaded. Not included in the results.
- **Basis:** figures as originally reported (the earliest annual filing for each period).

## Who it covers

- **In scope:** US-listed industrial companies in SIC codes 34, 35 and 37, with revenue between $200m and $3bn, reporting 2019 to 2024. The peer thresholds are set from the 44 companies in this group.
- **Not covered:** banks and other financial companies. A Capital IQ bank export is refused on upload. A bank entered by hand through the template is not detected, so check the company fits before you read the results.
- **Outside the group:** the peer comparison is not like-for-like. The screen does not check size or sector for you. Read results as a rough guide only.
- **Missing lines:** measures that need a line the company does not report (for example receivables or inventory, which many service and software companies lack) are skipped, so such companies get fewer flags. A missing measure is not a clean result.

## Case study: CECO

See [CECO quality of earnings](analysis/ceco_quality_of_earnings.md): EBITDA against cash conversion and receivables for one company in the panel, using SEC figures only.

## Measures and rules

| Measure | Definition | Flagged when |
|---|---|---|
| EBITDA margin | (operating income + D&A) / revenue | Bottom quarter of the panel that year |
| Cash conversion | Operating cash flow / EBITDA | Bottom quarter |
| Interest cover | EBITDA / interest expense | Bottom quarter |
| Receivable days | Receivables / revenue × 365, change year on year | Top quarter |
| Receivables growth gap | Receivables growth minus revenue growth | Top quarter (only when revenue grew) |
| Inventory growth gap | Inventory growth minus revenue growth | Top quarter (only when revenue grew) |
| Net debt to EBITDA | (total debt - cash) / EBITDA | Top quarter |

Worst 10 percent (bottom or top, depending on the measure) is marked **high**. Worst 25 percent is marked **medium**.

Growth gaps are suppressed in years when revenue falls. In those years the gap reflects the revenue fall, not a change in receivables or inventory.

## Ranking

Each company is ranked by the number of years in which it falls in the worst quarter on three or more measures in the same year. Companies with at least one such year form the shortlist (28 of 44).

## Limits

- **Peer-relative by design.** Each measure flags about a quarter of companies in every year, so the flag count is not a measure of risk. Use the ranking.
- **Most companies carry a high flag.** 41 of 44 companies have at least one high flag, so flags alone do not separate companies. The ranking does.
- **Leverage can be distorted.** When EBITDA is close to zero, net debt to EBITDA becomes very large (150x for one company in 2019). This affects that company's leverage flags, but its ranking holds without that year.
- **Debt and interest data are limited.** Only 6 to 7 companies report full debt and interest data, so leverage and interest-cover results rest on a small group.
- **EBITDA is calculated.** There is no single standard tag, so EBITDA = operating income + depreciation and amortisation.
- **Reported figures only.** The screen does not check accounting policies or restatements beyond the filings it reads.
- **Verification.** One company (CECO Environmental, 2022) was checked against its annual report. The rest were checked automatically against the filing data, not line by line against the reports.

## Restatements and reclassifications

Across the panel, 263 values changed between filings. Only 8 changes came from an amended annual report (10-K/A), which is the clear sign of a restatement. The other 255 changed between original annual reports and are mostly reclassifications, such as discontinued operations.

## Worked example

Babcock & Wilcox Enterprises: operating cash flow was negative in every flagged year while EBITDA was positive. In 2024, EBITDA was $41.8m and operating cash flow was –$118.7m. Interest cover was 0.82x in 2023 and 0.91x in 2024. The questions for management are in the output file.

## Web tool

Open the live page at https://jadehoang410.github.io/due-diligence-red-flag-screen/ . Pick a company, see the verdict, KPIs, six charts against the panel, the flag heatmap and the questions for management on one dashboard. Run the screen on any figures you enter, or upload a file. To run it offline, download the repository and open `docs/index.html` in a browser.

To screen your own company, either download the template (CSV), enter one row per year in millions, and upload the file (CSV or Excel), or upload a Capital IQ export of the Income Statement, Balance Sheet and Cash Flow sheets in millions. The page reads the export, matches the lines it needs, and says which lines it could not find. Bank exports are refused, because the screen covers non-financial companies. Capital IQ figures can differ from the peer panel, which uses SEC filing figures. For a company in the panel, the page lists every line that differs by more than 5%. The page checks the file and lists any errors before anything is loaded. Missing fields are allowed; measures that need them are skipped. Nothing is uploaded to a server.


Join the waitlist for the paid version: https://form.typeform.com/to/hSjUpTxt . The screen and the deck generator stay free.

After a screen runs, **Download deck (PPTX)** builds a PowerPoint file from the same results. It has an executive summary, flags by year, a flag heatmap, EBITDA margin, cash conversion, working capital, and leverage and cover against the panel, one slide per flagged year, questions and data requests, the figures used, and the method and limits. Charts and tables are native and editable. It uses no AI, and every number is the screen's own output.

Tests: `node docs/parity_test.js` checks the browser engine against the Python rules (365 flags in each). `node docs/deck_test.js` builds a PPTX for every company and checks it against the engine (run `npm install` first). `node docs/upload_test.js` checks the file upload, CSV and Excel (`npm install` first). `python3 docs/browser_test.py` runs the page in a headless browser.

## How to run

Requires Python 3 (standard library only).

```
python3 scripts/rebuild_screen.py
```

Input: `data/financials_raw.csv`, produced by `scripts/run_local.py`. Outputs: `data/ranking.csv` and `data/peer_flags.json`.

To download the data, supply an SEC contact address (SEC requirement) through the environment variable `SEC_CONTACT`. The address is not stored in this repository.

## How AI was used

AI (Claude) drafted the data scripts, the tests, the summaries and this README. Every figure in the write-up was checked against the filing data, and one company was checked against its annual report. The method, the thresholds and the conclusions were decided by the author. Errors found during the build were corrected in the code and tests, and the commit history records each change.

## Next steps

1. Run the plan credibility check on companies with published guidance.
2. Add an AI step to the deck: draft the slide wording with a model, and check that every number in the wording matches the screen output. Needs a key; the template deck above works without one.
3. Resolve the three failed downloads to extend the panel.
4. Replace the leverage measure with a version that handles near-zero EBITDA.
