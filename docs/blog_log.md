# Build log: due diligence red-flag screen

Use this log as the source for the blog. Fill in the blanks marked [ ] as you go. Do not estimate times after the fact if you can record them now.

## Timeline

| Step | Owner | Time taken | AI role | Human decision |
|---|---|---|---|---|
| Define universe (SIC codes, revenue range) | Human + AI | [ ] | Pulled 2023 revenue list; counted candidates | Approved 107 companies, excluded defence |
| Download SEC data | AI (run locally) | [ ] | Wrote download script; fixed a bug that failed all 107 | Ran locally; checked output |
| Map line items | AI | [ ] | Proposed mapping and coverage counts | Approved mapping and 44-company scope |
| Build standard panel | AI | [ ] | Wrote panel builder; fixed full-year and point-in-time filters | Approved basis: as originally reported |
| Restatement check | AI | [ ] | Counted changes between filings | Chose to report 8 amended and 255 reclassifications |
| Spot-check (CECO) | Human | [ ] | Extracted filed values for comparison | Checked against the annual report; accepted CECO plus automated checks |
| Set thresholds | Human + AI | [ ] | Tested default rules, then peer-relative rules | Chose peer-relative; worst 25 percent; ranking as output |
| Suppress gap flags when revenue falls | Human + AI | [ ] | Identified the artefact; proposed the fix | Approved suppression |
| Write deck and README | AI draft, human edit | [ ] | Drafted wording and sections | Edited; checked every figure |
| Upload to GitHub | Human | [ ] | Instructions only | Chose repository name, visibility, and contact handling |

## Errors and corrections (keep all of them)

1. **First run used default thresholds and flagged 41 of 43 companies.** The rules were too sensitive to tell companies apart. Fix: peer-relative thresholds.
2. **Restatement count overstated at 962.** The first count mixed short periods and point-in-time items. Fix: full-year filter, then counted only changes within the same period. Corrected to 263 changed values, with 8 from amended reports.
3. **Revenue-drop artefact.** When revenue fell, receivables and inventory looked worse than they were. Babcock & Wilcox 2024: inventory fell 4 percent while revenue fell 28 percent, creating a 24-point flag. Fix: suppress gap flags when revenue falls.
4. **Leverage distorted by near-zero EBITDA.** Lifetime Brands 2019 shows 150x net debt to EBITDA. Not yet fixed. The ranking holds without that year. Listed as a limit.
5. **Claim not verified.** A draft said Babcock & Wilcox's 8.4x leverage was the highest in the panel. It was not. Caught by checking the data before the deck was written. Wording corrected.
6. **Container reset.** The scripts and data were lost mid-project. Rebuilt from the re-uploaded financials file; the rebuilt output may differ slightly from the earlier run.
7. **Spot-check coverage.** Only one of three planned company checks was completed. Accepted on your decision, and stated in the README.

## Numbers to record

- Companies downloaded: 104 of 107
- Companies in the panel: 44
- Values changed between filings: 263 (8 amended, 255 reclassifications)
- Flags: 365 (175 high)
- Companies with at least one high flag: 41 of 44
- Shortlist (3+ measures in worst quarter in the same year): 28 of 44

## What the AI did and did not do

- Did: wrote the download, mapping, panel, screen and tests; drafted the README and the deck wording; found the errors listed above.
- Did not: decide the thresholds, approve line items, choose the companies or the basis, or write the conclusions.
- Could not: reach some SEC pages reliably (www.sec.gov was often unavailable; data.sec.gov was reliable).
