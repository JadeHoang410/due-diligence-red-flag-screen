"""Export the approved 44-company panel (as originally reported) to JSON for the web tool.

Same rules as rebuild_screen.py: 12-month periods, earliest filing per period,
core fields present for every year 2019 to 2024.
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

seen = collections.defaultdict(list)
names = {}
for r in csv.DictReader(open("data/financials_raw.csv")):
    if not full_period(r):
        continue
    y = r["period_end"][:4]
    if y in YEARS:
        seen[(int(r["cik"]), y, r["concept"])].append((r["filed"], float(r["value"])))
        names[int(r["cik"])] = r["company"]

def val(cik, y, field):
    for c in CONCEPTS[field]:
        v = seen.get((cik, y, c))
        if v:
            return min(v)[1]
    return None

ciks = sorted({c for c, _, _ in seen})
panel = [c for c in ciks if all(val(c, y, f) is not None for y in YEARS for f in CORE)]

out = []
for c in panel:
    years = {}
    for y in YEARS:
        oi, da = val(c, y, "operating_income"), val(c, y, "da")
        debts = [val(c, y, k) for k in ("lt_debt", "cur_debt", "st_debt")]
        debts = [d for d in debts if d is not None]
        years[y] = {
            "revenue": val(c, y, "revenue"),
            "cogs": val(c, y, "cogs"),
            "ebitda": (oi + da) if oi is not None and da is not None else None,
            "ocf": val(c, y, "ocf"),
            "receivables": val(c, y, "receivables"),
            "inventory": val(c, y, "inventory"),
            "total_debt": sum(debts) if debts else None,
            "cash": val(c, y, "cash"),
            "interest": val(c, y, "interest"),
        }
    out.append({"cik": c, "name": names[c], "years": years})

json.dump({"years": YEARS, "companies": out}, open("data/panel_for_web.json", "w"))
print("exported companies:", len(out))
