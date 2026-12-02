"""Clean Census counts and scrape the Healthy People age table for the study years."""
from argparse import ArgumentParser
from datetime import datetime, timezone
from hashlib import sha256
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen
import json,re
import pandas as pd

ROOT=Path(__file__).resolve().parents[1]
CONFIG=json.loads((ROOT/'analysis/config.json').read_text())
YEARS=CONFIG['analysis_years']
BANDS=[entry[0] for entry in CONFIG['age_bands']]
OUT=ROOT/'data'
def save(table,path):
    table.to_csv(path,index=False,float_format='%.12g')

class Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables=[]; self.table=None; self.row=None; self.cell=None
        self.selects=[]; self.select=None; self.option=None
    def handle_starttag(self, tag, attrs):
        attrs=dict(attrs)
        if tag=='table': self.table={'attrs':attrs, 'rows':[]}
        elif tag=='tr' and self.table is not None: self.row=[]
        elif tag in ('td','th') and self.row is not None: self.cell=[]
        elif tag=='select': self.select={'attrs':attrs,'options':[]}
        elif tag=='option' and self.select is not None: self.option={'attrs':attrs,'text':''}
    def handle_data(self, data):
        if self.cell is not None: self.cell.append(data)
        if self.option is not None: self.option['text']+=data
    def handle_endtag(self, tag):
        if tag in ('td','th') and self.cell is not None:
            self.row.append(' '.join(' '.join(self.cell).split())); self.cell=None
        elif tag=='tr' and self.row is not None:
            if self.table is not None: self.table['rows'].append(self.row)
            self.row=None
        elif tag=='table' and self.table is not None:
            self.tables.append(self.table); self.table=None
        elif tag=='option' and self.option is not None:
            self.select['options'].append(self.option); self.option=None
        elif tag=='select' and self.select is not None:
            self.selects.append(self.select); self.select=None

MORTALITY_URL='https://odphp.health.gov/healthypeople/objectives-and-data/browse-objectives/injury-prevention/reduce-fatal-traumatic-brain-injuries-ivp-05/data'
CENSUS_URL='https://www2.census.gov/programs-surveys/popest/datasets/2020-2025/national/asrh/nc-est2025-agesex-res.csv'
def source(path,url):
    if path:
        return path.read_bytes()
    with urlopen(Request(url,headers={'User-Agent':'CSCE567 academic project'}),timeout=45) as response:
        return response.read()

args=ArgumentParser(description=__doc__)
args.add_argument('--html',type=Path,help='Optional saved Healthy People HTML')
args.add_argument('--census',type=Path,help='Optional saved Census national age CSV')
args=args.parse_args()
body=source(args.html,MORTALITY_URL)
html=body.decode('utf-8')
retrieved=datetime.now(timezone.utc).isoformat()
if sha256(body).hexdigest()=='47f66f7786c0c22ad01e0a5a39384a694d9615afcadbeac9f7a5a329deb154fd':
    retrieved='2026-11-28T06:49:25.511182+00:00'  # Original snapshot provenance
parser=Tables(); parser.feed(html)
table=next(t for t in parser.tables if t['attrs'].get('class')=='not-disparity table-age_group')
heading=html[html.index('by <strong>Age group</strong>'):][:1100]
assert 'age_adjustment_footnote' not in heading.split('<table')[0]
mapping={f'{a} years':a for a in BANDS[:-1]}; mapping['85 years and over']='85+'
rows=[]
for line in table['rows'][1:]:
    for year,cell in zip(table['rows'][0][1:],line[1:]):
        values=re.fullmatch(r'([\d.]+) CI ([\d.]+) / ([\d.]+) SE ([\d.]+)',cell)
        assert values, cell
        rate,lo,hi,se=map(float,values.groups())
        assert 0<=lo<=rate<=hi and se>0
        rows.append(dict(Year=int(year),source_age_group=line[0],age_group=mapping.get(line[0]),
          mortality_rate=rate,mortality_lower=lo,mortality_upper=hi,mortality_se=se,
          raw_cell=cell,source_url=MORTALITY_URL,retrieved_utc=retrieved,
          rate_basis='Age-specific, per 100,000 residents'))
mortality=pd.DataFrame(rows)
assert not mortality.duplicated(['Year','source_age_group']).any()

m=mortality.loc[mortality.Year.isin(YEARS)&mortality.age_group.notna()].copy()
assert len(m)==30 and not m.duplicated(['Year','age_group']).any()

from io import BytesIO
c=pd.read_csv(BytesIO(source(args.census,CENSUS_URL)))
assert len(c)==306 and not c.duplicated(['SEX','AGE']).any()
assert set(c.SEX)=={0,1,2} and set(c.AGE)==set(range(101))|{999}
population=[]; annual=[]
for year in YEARS:
    col=f'POPESTIMATE{year}'
    sex=c.pivot(index='AGE',columns='SEX',values=col)
    assert sex[0].eq(sex[1]+sex[2]).all()
    ages=c.loc[c.SEX.eq(0)&c.AGE.ne(999)]
    total=int(c.loc[c.SEX.eq(0)&c.AGE.eq(999),col].iloc[0])
    assert int(ages[col].sum())==total
    for label,lo,hi in CONFIG['age_bands']:
        value=int(ages.loc[ages.AGE.ge(lo)&ages.AGE.lt(hi),col].sum())
        assert value>0
        population.append(dict(Year=year,age_group=label,population=value,vintage=2025))
    annual.append(dict(Year=year,age_group='All ages',population=total,vintage=2025))
p=pd.DataFrame(population+annual)
assert not p.duplicated(['Year','age_group']).any()
for year in YEARS: assert p.loc[p.Year.eq(year)&p.age_group.ne('All ages'),'population'].sum()==next(a['population'] for a in annual if a['Year']==year)
save(p,OUT/'population_age_year.csv')
save(m,OUT/'mortality_age_year.csv')
