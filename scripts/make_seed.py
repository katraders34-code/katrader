"""Excel reports (DATA folder) -> src/data/seed.json + PWA icons.
Usage: python scripts/make_seed.py <party.xls> <stock.xls> <out.json> <public_dir>"""
import sys, io, json, re
import xlrd, openpyxl
from PIL import Image, ImageDraw, ImageFont

party_xls, stock_xls, out_json, public_dir = sys.argv[1:5]

AREAS = ["Boltan Market", "Haroon Center", "Korangi", "Baldia", "Tariq Road", "Saima Mall", "Babar Market",
         "Surjani", "Malir", "Liaqatabad", "Water Pump", "Chati Gali", "Shadatpur", "P.I.B", "Dastagir",
         "Lahore", "Hyderabad", "Turbat", "Gawader", "Tando Jam", "Tando Adam", "Daharki", "Nawab Shah",
         "Kashmor", "Online"]
ALIASES = {"boltan": "Boltan Market", "haroon": "Haroon Center", "tariq raod": "Tariq Road", "baber market": "Babar Market",
           "sarjani": "Surjani", "liaqtabad": "Liaqatabad", "pib": "P.I.B", "tando adaam": "Tando Adam",
           "tanduazam": "Tando Adam", "sindh": "Interior Sindh", "khotki": "Interior Sindh"}
ACCOUNTS = {"zakat", "return", "sample entry", "kamran ghr", "bhol gay", "asim purchase", "cash sale",
            "shop sale", "shop sale 3 sister", "shop sale adel", "kamran", "asim"}

def area_of(name):
    low = name.lower()
    for a in AREAS:
        if a.lower() in low: return a
    for k, v in ALIASES.items():
        if k in low: return v
    return ""

s = xlrd.open_workbook(party_xls).sheet_by_index(0)
parties = []
for i in range(1, s.nrows):
    name, rec, pay = s.row_values(i)
    name = re.sub(r"\s+", " ", str(name)).strip()
    if not name: continue
    bal = round(rec) if rec != "" else (round(pay) if pay != "" else 0)
    parties.append({"id": len(parties) + 1, "name": name, "type": "supplier" if pay != "" else "customer",
                    "phone": "", "area": area_of(name), "creditLimit": 0, "balance": bal, "opening": bal,
                    "internal": name.lower() in ACCOUNTS})

BRANDS = [("cera ve", "CeraVe"), ("la roche", "La Roche-Posay"), ("bacno", "Bacno"), ("dermive", "Dermive"),
          ("maxdif", "Maxdif"), ("zenova", "Zenova"), ("mandelac", "Mandelac"), ("ana ", "Ana"), ("anazit", "Ana"),
          ("spectra block", "Spectra Block"), ("sun proof", "Sun Proof"), ("ces-vi", "Ces-vi"), ("sebornil", "Sebornil"),
          ("eventon", "Eventon"), ("dermoteen", "Dermoteen"), ("anua", "Anua"), ("arencia", "Arencia"), ("celimax", "CeliMax")]
def brand_of(name):
    low = name.lower() + " "
    for k, v in BRANDS:
        if k in low: return v
    return "Other"

ws = openpyxl.load_workbook(io.BytesIO(open(stock_xls, "rb").read())).active
items = []
for r in ws.iter_rows(values_only=True):
    if not r[0] or r[1] is None or r[0] in ("Item Name", "Total"): continue
    name = re.sub(r"\s+", " ", str(r[0]).replace(". .", " ")).strip()
    items.append({"id": len(items) + 1, "name": name, "brand": brand_of(name), "salePrice": float(r[1]),
                  "purchasePrice": float(r[2]), "stock": float(r[3]), "minStock": 3, "expiry": ""})

json.dump({"asOf": "2026-12-04", "parties": parties, "items": items}, open(out_json, "w", encoding="utf-8"), indent=1)
print(len(parties), "parties,", len(items), "items")

def icon(size, pad, path):
    img = Image.new("RGB", (size, size), "#0b5cad")
    d = ImageDraw.Draw(img)
    try: font = ImageFont.truetype("arialbd.ttf", int(size * (0.42 - pad)))
    except OSError: font = ImageFont.load_default()
    box = d.textbbox((0, 0), "KA", font=font)
    d.text(((size - box[2] - box[0]) / 2, (size - box[3] - box[1]) / 2), "KA", fill="white", font=font)
    img.save(path)
icon(192, 0, public_dir + "/icon-192.png")
icon(512, 0, public_dir + "/icon-512.png")
icon(512, 0.1, public_dir + "/icon-maskable.png")
