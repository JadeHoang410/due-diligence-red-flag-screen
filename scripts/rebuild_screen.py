"""Rebuild the approved screen from financials_raw.csv.

Approved rules:
- 12-month periods only (balance sheet items kept as at period end).
- Basis: earliest filing for each period (as originally reported).
- Panel: companies with core fields for every year 2019-2024 (expected 44).
- Peer-relative: worst 25% in each year flags (medium); worst 10% = high.
- Gate 5: receivables and inventory gap flags suppressed in years when revenue falls.
- Output: ranking, and shortlist of companies with 3+ metrics in the worst quarter in the same year.
"""
import csv, json, collections
from datetime import date

YEARS = [str(y) for y in range(2019, 2025)]
CONCEPTS = {
    "revenue": ["RevenueFromContractWithCustomerExcludingAssessedTax", "Revenues"],
    "cogs": ["CostOfGoodsAndServicesSold", "CostOfRevenue"],
    "operating_income": ["OperatingIncomeLoss"],
    "da": ["DepreciationDepletionAndAmortization", "DepreciationAndAmortization"],
    "ocf": ["NetCashProvidedByUsedInOperatingActivities"],
    "receivables": ["AccountsReceivableNetCurrent"],
    "inventory": ["InventoryNet"],
    "lt_debt": ["LongTermDebt"], "cur_debt": ["LongTermDebtCurrent"], "st_debt": ["ShortTermBorrowings"],
    "cash": ["CashAndCashEquivalentsAtCarryingValue"],
    "interest": ["InterestExpense", "InterestExpenseDebt"],
}
CORE = ["revenue", "operating_income", "da", "ocf", "receivables", "inventory", "cash"]

def full_period(r):
    if not r["period_start"]:
        return bool(r["period_end"])
    try:
        d = (date.fromisoformat(r["period_end"]) - date.fromisoformat(r["period_start"])).days
    except ValueError:
        return False
    return 350 <= d <= 380

rows = [r for r in csv.DictReader(open("data/financials_raw.csv")) if full_period(r)]
seen = collections.defaultdict(list)
names = {}
for r in rows:
    y = r["period_end"][:4]
    if y in YEARS:
        seen[(int(r["cik"]), y, r["concept"])].append((r["filed"], float(r["value"])))
        names[int(r["cik"])] = r["company"]

def val(cik, y, field):
    for c in CONCEPTS[field]:
        v = seen.get((cik, y, c))
        if v:
            return min(v)[1]  # earliest filing = as originally reported
    return None

ciks = sorted({c for c, _, _ in seen})
panel = [c for c in ciks if all(val(c, y, f) is not None for y in YEARS for f in CORE)]
print("panel companies:", len(panel))

# metrics per company-year
metrics = {}
for c in panel:
    prev = None
    for y in YEARS:
        rev = val(c, y, "revenue"); oi = val(c, y, "operating_income"); da = val(c, y, "da")
        ebitda = oi + da if oi is not None and da is not None else None
        ocf = val(c, y, "ocf"); recv = val(c, y, "receivables"); inv = val(c, y, "inventory")
        cash = val(c, y, "cash"); cogs = val(c, y, "cogs"); intr = val(c, y, "interest")
        debts = [val(c, y, k) for k in ("lt_debt", "cur_debt", "st_debt")]
        debt = sum(d for d in debts if d is not None) if any(d is not None for d in debts) else None
        m = {
            "ebitda_margin": ebitda / rev if rev and ebitda is not None else None,
            "cash_conversion": ocf / ebitda if ebitda and ebitda > 0 and ocf is not None else None,
            "interest_cover": ebitda / intr if intr and intr > 0 and ebitda is not None else None,
            "net_debt_to_ebitda": (debt - cash) / ebitda if ebitda and ebitda > 0 and debt is not None and cash is not None else None,
            "dso_change_days": None, "receivables_gap": None, "inventory_gap": None,
            "_rev": rev, "_ebitda": ebitda, "_cogs": cogs, "_ocf": ocf, "_recv": recv, "_inv": inv,
        }
        if prev is not None and rev and prev["_rev"]:
            rev_g = rev / prev["_rev"] - 1
            if recv and prev["_recv"]:
                m["dso_change_days"] = (recv / rev * 365) - (prev["_recv"] / prev["_rev"] * 365)
                recv_g = recv / prev["_recv"] - 1
                if rev_g >= 0:  # Gate 5: suppress gap flags when revenue falls
                    m["receivables_gap"] = recv_g - rev_g
            if inv and prev["_inv"] and rev_g >= 0:  # Gate 5
                m["inventory_gap"] = inv / prev["_inv"] - 1 - rev_g
        metrics[(c, y)] = m
        prev = m

DIR = {"ebitda_margin": "low", "cash_conversion": "low", "interest_cover": "low",
       "dso_change_days": "high", "receivables_gap": "high", "inventory_gap": "high",
       "net_debt_to_ebitda": "high"}
flags = []
for y in YEARS:
    for metric, d in DIR.items():
        pool = [(c, metrics[(c, y)][metric]) for c in panel if metrics[(c, y)][metric] is not None]
        if len(pool) < 8:
            continue
        v = sorted(x for _, x in pool); n = len(v)
        p10, p25 = v[int(0.10 * (n - 1))], v[int(0.25 * (n - 1))]
        p75, p90 = v[int(0.75 * (n - 1))], v[int(0.90 * (n - 1))]
        for c, x in pool:
            if d == "low":
                if x <= p10: flags.append((c, y, metric, "high", x))
                elif x <= p25: flags.append((c, y, metric, "medium", x))
            else:
                if x >= p90: flags.append((c, y, metric, "high", x))
                elif x >= p75: flags.append((c, y, metric, "medium", x))

cy = collections.defaultdict(set)
for c, y, m, s, x in flags:
    cy[(c, y)].add(m)
comp = collections.defaultdict(lambda: {"flags": 0, "high": 0, "shortlist_years": 0})
for c, y, m, s, x in flags:
    comp[c]["flags"] += 1
    comp[c]["high"] += s == "high"
for (c, y), ms in cy.items():
    if len(ms) >= 3:
        comp[c]["shortlist_years"] += 1
rank = sorted(comp.items(), key=lambda kv: (-kv[1]["shortlist_years"], -kv[1]["flags"]))
with open("data/ranking.csv", "w", newline="") as f:
    w = csv.writer(f)
    w.writerow(["rank", "company", "total_flags", "high_flags", "years_3_plus_metrics"])
    for i, (c, v) in enumerate(rank, 1):
        w.writerow([i, names[c], v["flags"], v["high"], v["shortlist_years"]])
json.dump([{"company": names[c], "year": y, "metric": m, "severity": s, "value": round(x, 3)}
           for c, y, m, s, x in flags], open("data/peer_flags.json", "w"), indent=1)
print("flags:", len(flags), "high:", sum(f[3] == "high" for f in flags))
print("companies with 3+ metrics in some year:", sum(1 for _, v in comp.items() if v["shortlist_years"] > 0))
print("top 8:")
for c, v in rank[:8]:
    print(" ", names[c], v)
