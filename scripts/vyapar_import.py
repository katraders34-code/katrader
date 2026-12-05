"""Vyapar backup (.vyb) -> src/data/seed.json (parties, items, accounts, saari entries).
Usage: python -I scripts/vyapar_import.py <backup.vyb> <out.json>

Vyapar txn_type: 1 sale, 2 purchase, 3 payment in, 4 payment out, 5 opening (lena),
7 expense, 21 sale return, 23 purchase return.
Cash adj: 19 izafa, 20 kami. Bank adj: 14 cash->bank, 15 bank->cash, 17 bank izafa.
Item adj: 10 opening stock, 11 izafa, 12 kami.
Khareed qeemat (cost) moving average se: har purchase par purane stock aur naye maal ka ausat."""
import sys, io, json, re, sqlite3, zipfile, tempfile, os, collections
from datetime import datetime

vyb, out_json = sys.argv[1:3]

AREAS = ["Boltan Market", "Haroon Center", "Korangi", "Baldia", "Tariq Road", "Saima Mall", "Babar Market",
         "Surjani", "Malir", "Liaqatabad", "Water Pump", "Chati Gali", "Shadatpur", "P.I.B", "Dastagir",
         "Lahore", "Hyderabad", "Turbat", "Gawader", "Tando Jam", "Tando Adam", "Daharki", "Nawab Shah",
         "Kashmor", "Online"]
ALIASES = {"boltan": "Boltan Market", "haroon": "Haroon Center", "tariq raod": "Tariq Road", "baber market": "Babar Market",
           "sarjani": "Surjani", "liaqtabad": "Liaqatabad", "pib": "P.I.B", "tando adaam": "Tando Adam",
           "tanduazam": "Tando Adam", "sindh": "Interior Sindh", "khotki": "Interior Sindh"}
INTERNAL = {"zakat", "return", "sample entry", "kamran ghr", "bhol gay", "asim purchase", "cash sale",
            "shop sale", "shop sale 3 sister", "shop sale adel", "kamran", "asim"}
BRANDS = [("cera ve", "CeraVe"), ("cerave", "CeraVe"), ("la roche", "La Roche-Posay"), ("bacno", "Bacno"), ("dermive", "Dermive"),
          ("maxdif", "Maxdif"), ("zenova", "Zenova"), ("mandelac", "Mandelac"), ("ana ", "Ana"), ("anazit", "Ana"),
          ("spectra block", "Spectra Block"), ("sun proof", "Sun Proof"), ("ces-vi", "Ces-vi"), ("sebornil", "Sebornil"),
          ("eventon", "Eventon"), ("dermoteen", "Dermoteen"), ("anua", "Anua"), ("arencia", "Arencia"), ("celimax", "CeliMax")]

def area_of(*texts):
    for text in texts:
        low = (text or "").lower()
        for a in AREAS:
            if a.lower() in low: return a
        for k, v in ALIASES.items():
            if k in low: return v
    return ""

def brand_of(name):
    low = name.lower() + " "
    for k, v in BRANDS:
        if k in low: return v
    return "Other"

clean = lambda s: re.sub(r"\s+", " ", str(s or "")).strip()
day = lambda s: str(s)[:10]
def ms(s):
    try: return int(datetime.fromisoformat(str(s)).timestamp() * 1000)
    except ValueError: return 0
r2 = lambda x: round(float(x or 0), 2)

tmp = tempfile.mkdtemp()
with zipfile.ZipFile(vyb) as z:
    name = next(n for n in z.namelist() if n.endswith(".vyp"))
    z.extract(name, tmp)
c = sqlite3.connect("file:" + os.path.join(tmp, name) + "?mode=ro", uri=True)
q = lambda s, *a: c.execute(s, a).fetchall()

ACC = {1: "cash", 2: "cheque", 3: "faysal"}
accounts = [{"id": "cash", "name": "Cash in Hand", "kind": "cash", "opening": 0}]
for pid, ptype, pname, opening in q("select paymentType_id, paymentType_type, paymentType_name, paymentType_opening_balance from kb_paymentTypes"):
    if pid == 3: accounts.append({"id": "faysal", "name": clean(pname), "kind": "bank", "opening": r2(opening)})

pay_acc = {}
for tid, pid in q("select txn_id, payment_id from txn_payment_mapping"):
    pay_acc[tid] = ACC.get(pid, "cash")
cat_name = {nid: clean(n) for nid, n in q("select name_id, full_name from kb_names where name_type=2")}

txrows = q("""select txn_id, txn_type, txn_name_id, txn_cash_amount, txn_balance_amount, txn_discount_amount, txn_tax_amount,
  txn_date, txn_date_created, txn_description, txn_ref_number_char, txn_category_id from kb_transactions order by txn_date, txn_date_created, txn_id""")
lines_by = collections.defaultdict(list)
for tid, iid, qty, free, price, tot in q("select lineitem_txn_id, item_id, quantity, lineitem_free_quantity, priceperunit, total_amount from kb_lineitems order by lineitem_id"):
    lines_by[tid].append((iid, float(qty) + float(free or 0), float(price), float(tot)))

# --- parties
kind_count = collections.defaultdict(lambda: [0, 0])  # [customer side, supplier side]
opening = collections.defaultdict(float)
for tid, ty, nid, cash, bal, *_ in txrows:
    if ty in (1, 3, 21): kind_count[nid][0] += 1
    if ty in (2, 4, 23): kind_count[nid][1] += 1
    if ty == 5: opening[nid] += bal
parties = []
for nid, n, phone, addr, amount, climit, cl_on in q("select name_id, full_name, phone_number, address, amount, credit_limit, credit_limit_enabled from kb_names where name_type=1"):
    n = clean(n)
    cs, ss = kind_count[nid]
    parties.append({"id": f"v{nid}", "name": n, "type": "supplier" if ss > cs else "customer",
                    "phone": clean(phone), "area": area_of(n, addr), "creditLimit": r2(climit) if cl_on else 0,
                    "balance": r2(amount), "opening": r2(opening[nid]), "internal": n.lower() in INTERNAL})
pname = {p["id"]: p["name"] for p in parties}

# --- items + moving average cost
items = {}
for iid, n, sp, pp, stock, mn, mrp, active in q("select item_id, item_name, item_sale_unit_price, item_purchase_unit_price, item_stock_quantity, item_min_stock_quantity, item_mrp, item_is_active from kb_items"):
    n = clean(n)
    items[iid] = {"id": f"vi{iid}", "name": n, "brand": brand_of(n), "salePrice": r2(sp), "purchasePrice": r2(pp),
                  "stock": float(stock), "minStock": float(mn or 0) or 3, "expiry": "", "mrp": r2(mrp) or 0}
base_cost = {iid: it["purchasePrice"] for iid, it in items.items()}
avg = {iid: 0.0 for iid in items}
qty = {iid: 0.0 for iid in items}

events = []  # (date, created, order, kind, payload)
for row in txrows:
    events.append((day(row[7]), ms(row[8]), row[0], "txn", row))
for iid, ty, aq, d, created in q("select item_adj_item_id, item_adj_type, item_adj_quantity, item_adj_date, item_adj_date_created from kb_item_adjustments"):
    events.append((day(d), ms(created), 0, "adj", (iid, ty, float(aq))))
events.sort(key=lambda e: (e[0], e[1], e[2]))

def cost_of(iid):
    return avg[iid] if avg[iid] > 0 else base_cost.get(iid, 0)

def add_stock(iid, n, unit):
    old = max(qty[iid], 0)
    avg[iid] = (old * cost_of(iid) + n * unit) / (old + n) if old + n > 0 else unit
    qty[iid] += n

PREFIX = {1: "S", 2: "P", 3: "R", 4: "V", 7: "E", 21: "SR", 23: "PR"}
TYPE = {1: "sale", 2: "purchase", 3: "payment_in", 4: "payment_out", 7: "expense", 21: "sale_return", 23: "purchase_return"}
seq = collections.Counter()
txns = []
for d, created, _, kind, payload in events:
    if kind == "adj":
        iid, ty, aq = payload
        if iid not in items: continue
        if ty in (10, 11): add_stock(iid, aq, cost_of(iid))
        else: qty[iid] -= aq
        continue
    tid, ty, nid, cash, bal, disc, tax, tdate, tcreated, desc, ref, catid = payload
    if ty not in TYPE: continue
    seq[ty] += 1
    total = r2((cash or 0) + (bal or 0))
    t = {"id": f"vt{tid}", "type": TYPE[ty], "no": f"{PREFIX[ty]}-{clean(ref) or seq[ty]}", "date": d,
         "discount": 0, "total": total, "paid": r2(cash), "accountId": pay_acc.get(tid, "cash"),
         "note": clean(desc), "updatedAt": created or ms(tdate)}
    if nid and f"v{nid}" in pname:
        t["partyId"] = f"v{nid}"; t["partyName"] = pname[f"v{nid}"]
    if ty == 7:
        t["category"] = cat_name.get(catid) or cat_name.get(nid) or "other"
        t.pop("partyId", None); t.pop("partyName", None)
    if ty in (1, 2, 21, 23):
        ls = [l for l in lines_by.get(tid, []) if l[0] in items]
        sub = sum(l[3] for l in ls)
        factor = total / sub if ty == 2 and sub > 0 else 1  # purchase: tax bhi cost mein
        out = []
        for iid, n, price, tot in ls:
            unit = tot / n if n else price
            if ty == 2:
                add_stock(iid, n, unit * factor); cost = unit * factor
            elif ty == 21:
                cost = cost_of(iid); add_stock(iid, n, cost)
            else:
                cost = cost_of(iid); qty[iid] -= n
            out.append({"itemId": items[iid]["id"], "name": items[iid]["name"], "qty": n, "rate": r2(unit), "cost": r2(cost)})
        t["lines"] = out
        diff = r2(total - sum(l["qty"] * l["rate"] for l in out))
        if diff > 0.009: t["tax"] = diff
        elif diff < -0.009: t["discount"] = -diff
    txns.append(t)

for tid, ty, amt, d, desc in q("select cash_adj_id, cash_adj_type, cash_adj_amount, cash_adj_date, cash_adj_description from kb_cash_adjustments order by cash_adj_date"):
    seq["ca"] += 1
    txns.append({"id": f"vc{tid}", "type": "cash_add" if ty == 19 else "cash_reduce", "no": f"ADJ-{seq['ca']}", "date": day(d),
                 "discount": 0, "total": r2(amt), "paid": r2(amt), "accountId": "cash", "note": clean(desc), "updatedAt": ms(d)})
for tid, bank, ty, amt, d, desc, to in q("select bank_adj_id, bank_adj_bank_id, bank_adj_type, bank_adj_amount, bank_adj_date, bank_adj_description, bank_adj_to_bank_id from kb_bank_adjustments order by bank_adj_date"):
    b = ACC.get(bank, "faysal")
    base = {"id": f"vb{tid}", "date": day(d), "discount": 0, "total": r2(amt), "paid": r2(amt), "note": clean(desc), "updatedAt": ms(d)}
    if ty in (14, 15):
        seq["T"] += 1
        txns.append({**base, "type": "transfer", "no": f"T-{seq['T']}", "accountId": "cash" if ty == 14 else b, "toAccountId": b if ty == 14 else "cash"})
    else:
        seq["ca"] += 1
        txns.append({**base, "type": "cash_add" if ty in (16, 17) else "cash_reduce", "no": f"ADJ-{seq['ca']}", "accountId": b})

# --- jaanch: stock aur balance Vyapar jaise
for iid, it in items.items():
    assert abs(qty[iid] - it["stock"]) < 1e-6, (it["name"], qty[iid], it["stock"])
    it["purchasePrice"] = r2(cost_of(iid))
bal = collections.defaultdict(float)
for t in txns:
    p = t.get("partyId")
    if not p: continue
    due = t["total"] - t["paid"]
    bal[p] += {"sale": due, "purchase_return": due, "purchase": -due, "sale_return": -due,
               "payment_in": -t["total"], "payment_out": t["total"]}.get(t["type"], 0)
for p in parties:
    assert abs(p["opening"] + bal[p["id"]] - p["balance"]) < 1, (p["name"], p["opening"] + bal[p["id"]], p["balance"])

cash = collections.defaultdict(float)
DIR = {"sale": 1, "payment_in": 1, "purchase_return": 1, "cash_add": 1}
for t in txns:
    if t["type"] == "transfer":
        cash[t["accountId"]] -= t["paid"]; cash[t["toAccountId"]] += t["paid"]
    else:
        cash[t["accountId"]] += DIR.get(t["type"], -1) * t["paid"]

asof = max(t["date"] for t in txns)
json.dump({"source": "vyapar", "asOf": asof, "parties": parties, "items": list(items.values()), "accounts": accounts, "txns": txns},
          open(out_json, "w", encoding="utf-8"), separators=(",", ":"))
print(len(parties), "parties,", len(items), "items,", len(txns), "entries, asOf", asof)
print("receivable", round(sum(p["balance"] for p in parties if p["balance"] > 0)), "payable", round(-sum(p["balance"] for p in parties if p["balance"] < 0)))
print("stock value", round(sum(max(i["stock"], 0) * i["purchasePrice"] for i in items.values())))
print("cash/bank", {k: round(v) for k, v in cash.items()})
print("by type", collections.Counter(t["type"] for t in txns))
