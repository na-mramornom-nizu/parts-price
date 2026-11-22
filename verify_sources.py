from pathlib import Path
import csv,json,decimal,re,unicodedata
r=Path(__file__).resolve().parent
data=json.loads((r/'output/data.json').read_text('utf-8'))
expected={};counts=[]
def norm(s):return re.sub(r'[\s\u200B-\u200D\uFEFF\-‐‑‒–—−]','',unicodedata.normalize('NFKC',s).upper())
files=[('РРЦ ФГР Audi-VW-Skoda HEP 15-07-24.csv','PartNo','UPE_VAT'),('РРЦ VW-Audi-Skoda UPE с НДС 15-07-24.csv','AX_TNR','RETAILPRICEWITHVATRUB')]
for i,(name,key,price) in enumerate(files):
 with (Path('D:/')/name).open('r',encoding='cp1251',newline='') as f:rows=list(csv.DictReader(f,delimiter=';'))
 counts.append(len(rows))
 for row in rows:
  assert None not in row, 'Unexpected columns'
  k=norm(row[key]);n=None if not row[price] else int(decimal.Decimal(row[price].replace(',','.'))*100)
  rec=expected.setdefault(k,[None,None]);rec[i]=rec[i] if rec[i] is not None else []
  if n not in rec[i]:rec[i].append(n)
actual={v[0]:v[2:] for v in data['records']}
assert actual==expected,'Price mapping mismatch'
report={'sourceRows':counts,'verifiedRows':sum(counts),'uniqueNumbers':len(actual),'mismatches':0,'method':'Independent Python csv + Decimal versus JavaScript generated index'}
(r/'output/independent-verification.json').write_text(json.dumps(report,ensure_ascii=False,indent=2),'utf-8')
print(json.dumps(report))
