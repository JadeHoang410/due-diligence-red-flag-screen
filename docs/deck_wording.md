# Deck wording: red-flag screen (6 slides, takeaway titles)

Build in a blank PowerPoint presentation, 16:9. Each title states the finding and what to do with it, so a reader who only reads the titles gets the argument. Each slide's content is the evidence for its title. Source line at the bottom of every slide.

Main question: **Which companies show warning signs on several measures in the same year, and which should we investigate first?**

---

## Slide 1: Title

**Title:** Red-flag screen: 44 US industrial companies, 2019 to 2024
**Subtitle:** Which companies to investigate first, and why
**Footer:** Source: SEC XBRL filings (data.sec.gov). Draft for discussion.

---

## Slide 2

**Title:** Each company is ranked against the other 43 in the same year, so a bad year for the whole market does not flag everyone

**Evidence**
- 44 companies with complete data for every year from 2019 to 2024
- Seven measures: EBITDA margin, cash conversion, interest cover, receivable days, receivables growth gap, inventory growth gap, net debt to EBITDA
- Worst 25 percent of the panel in a year is flagged as medium; worst 10 percent is flagged as high
- Growth gaps are switched off in years when revenue falls

**Source:** SEC XBRL filings, 2019 to 2024; screen rules as approved.

---

## Slide 3

**Title:** Investigate ACM Research and Lifetime Brands first: each is in the worst quarter on three or more measures in four separate years

**Evidence: top 8 by years with three or more measures in the worst quarter**

| Rank | Company | Flags | High flags | Years with 3+ measures in worst quarter |
|---|---|---|---|---|
| 1 | ACM Research | 16 | 11 | 4 |
| 2 | Lifetime Brands | 14 | 4 | 4 |
| 3 | Cantaloupe | 19 | 15 | 3 |
| 4 | Babcock & Wilcox | 15 | 10 | 3 |
| 5 | CECO Environmental | 14 | 5 | 3 |
| 6 | Ducommun | 14 | 4 | 3 |
| 7 | TriMas | 12 | 4 | 3 |
| 8 | Stoneridge | 14 | 8 | 2 |

**Callout:** 28 of 44 companies have at least one year with three or more measures in the worst quarter. The list above is where to start.

**Source:** data/ranking.csv; data/peer_flags.json.

---

## Slide 4

**Title:** Babcock & Wilcox earned $41.8m EBITDA in 2024 but burned $118.7m in operating cash, so its profits are not turning into cash

**Evidence**
- 2024 EBITDA: $41.8m
- 2024 operating cash flow: –$118.7m
- 2024 cash conversion: about –2.8x
- Interest cover: 0.82x in 2023 and 0.91x in 2024, so EBITDA did not cover interest
- Net debt to EBITDA: 8.4x in 2020

**Callout:** Ask management which working capital or project cash items absorb the profit before forming a view.

**Source:** 10-K filed 31 March 2025 (accession 0001630805-25-000007); 10-K filed 15 March 2024 (accession 0001630805-24-000014).

---

## Slide 5

**Title:** Use the ranking as a shortlist, not a verdict: 41 of 44 companies carry at least one high flag

**Evidence**
- Flag counts do not separate companies, so rank by years with three or more measures in the worst quarter
- Net debt to EBITDA breaks when EBITDA is close to zero: Lifetime Brands shows 150x in 2019; its ranking holds without that year
- Only 6 to 7 companies have full debt and interest data, so leverage and interest-cover results rest on a small group
- Verification: CECO Environmental (2022) checked against its annual report; the rest checked automatically against filing data

**Source:** Screen output; README limits section.

---

## Slide 6

**Title:** Before any investment view, ask Babcock & Wilcox why operating cash flow is negative when EBITDA is positive, and when its debt matures

**Questions for management**
1. Which working capital items drive the gap between EBITDA and operating cash flow?
2. How is interest covered in 2023 and 2024, and what is the maturity profile?
3. What drove the 2020 leverage peak, and was it refinanced?

**Next steps**
- Run the plan credibility check on companies with published guidance
- Build a web tool where a user enters a company's figures and sees its flags
- Resolve the three failed downloads to extend the panel beyond 44 companies

**Source:** Screen output; questions follow the screen's own rules.
