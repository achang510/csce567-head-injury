"""Join the validated survey estimates to the two prepared age/year datasets."""
from pathlib import Path
import json
import pandas as pd

ROOT=Path(__file__).resolve().parents[1]
CONFIG=json.loads((ROOT/'analysis/config.json').read_text())
PUBLIC=ROOT/'data'
p=pd.read_csv(ROOT/'data/population_age_year.csv')
m=pd.read_csv(ROOT/'data/mortality_age_year.csv')
def save(table,path):
    table.to_csv(path,index=False,float_format='%.12g')

annual=[pd.read_csv(ROOT/f'build/neiss{year}_estimates.csv') for year in CONFIG['analysis_years']]
combined=pd.concat(annual,ignore_index=True)
# Benchmark rows validate the estimator and do not belong in a public figure.
d=combined.loc[combined.family.ne('benchmark')].copy()
combined_path=ROOT/'build/neiss_chart_estimates.csv'
d.to_csv(combined_path,index=False)
d=pd.read_csv(combined_path)
assert len(d)==1050 and not d.duplicated(['Year','domain_id']).any()
joined=d.merge(p,on=['Year','age_group'],how='left',validate='many_to_one',indicator=True)
assert joined.loc[joined.age_group.ne('Unknown'),'_merge'].eq('both').all()
assert joined.loc[joined.age_group.eq('Unknown'),'population'].isna().all()
joined=joined.drop(columns='_merge')
for name,field in [('visit_rate','estimate'),('visit_rate_se','se'),('visit_rate_lower','ci_lower'),('visit_rate_upper','ci_upper')]:
    joined[name]=joined[field]/joined.population*100000
age=joined.loc[joined.family.eq('age')&joined.age_group.ne('Unknown')]
context=age.merge(m,on=['Year','age_group'],validate='one_to_one',how='outer',indicator=True)
assert len(context)==30 and context._merge.eq('both').all()
context=context.drop(columns='_merge')
# Whitelist safe public fields: do not leak other weighted values or raw SEs.
keys=['Year','domain_id','family','age_group','product_group','level','count_reliable','ratio_reliable','count_flag','ratio_flag','population','vintage']
safe=joined[keys].copy()
for field in ['estimate','ci_lower','ci_upper','visit_rate','visit_rate_lower','visit_rate_upper']:
    safe[field]=joined[field].where(joined.count_reliable)
for field in ['admit_share','admit_share_ci_lower','admit_share_ci_upper']:
    safe[field]=joined[field].where(joined.ratio_reliable)
labels={g['id']:g['label'] for g in CONFIG['product_groups']}
labels.update(all='All products',other='Other product contexts')
safe['product_label']=safe.product_group.map(labels)
assert safe.product_label.notna().all()
countcols=['estimate','ci_lower','ci_upper','visit_rate','visit_rate_lower','visit_rate_upper']
ratiocols=['admit_share','admit_share_ci_lower','admit_share_ci_upper']
assert safe.loc[~safe.count_reliable,countcols].isna().all().all()
assert safe.loc[~safe.ratio_reliable,ratiocols].isna().all().all()
save(safe,PUBLIC/'neiss_public.csv')
safe_age=safe.loc[safe.family.eq('age')&safe.age_group.ne('Unknown')].merge(m,on=['Year','age_group'],validate='one_to_one')
save(safe_age,PUBLIC/'age_context_public.csv')
