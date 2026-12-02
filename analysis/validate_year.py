"""Require numerical agreement, conservation and benchmark checks before expansion."""
from pathlib import Path
import argparse, json
import numpy as np
import pandas as pd
from build_domains import cluster_variance
from prepare_neiss import age_band

WORK=Path(__file__).resolve().parents[1]
CONFIG=json.loads((Path(__file__).parent/'config.json').read_text())

def validate(year):
    r=pd.read_csv(WORK/f'build/neiss{year}_estimates.csv')
    py=pd.read_csv(WORK/f'build/neiss{year}_independent_estimates.csv')
    joined=r.merge(py,on='domain_id',validate='one_to_one',suffixes=('_r','_py'))
    assert len(joined)==len(r)==len(py)
    comparisons=[('estimate_r','estimate_py'),('se_r','se_py'),('known_estimate_r','known_estimate_py'),
                 ('known_se_r','known_se_py'),('admit_estimate_r','admit_estimate_py'),
                 ('admit_share','ratio'),('admit_share_se','ratio_se')]
    errors={}
    for a,b in comparisons:
        np.testing.assert_allclose(joined[a],joined[b],rtol=1e-8,atol=1e-8,equal_nan=True)
        errors[a]=float((joined[a]-joined[b]).abs().max())
    overall=r.loc[r.family.eq('overall')].iloc[0]
    ages=r.loc[r.family.eq('age')]
    np.testing.assert_allclose(ages.estimate.sum(),overall.estimate,rtol=1e-9)
    assert ages.sample_n.sum()==overall.sample_n
    for family in ('diagnosis','disposition'):
        part=r.loc[r.family.eq(family)&r.age_group.eq('All ages')&r.product_group.eq('all')]
        np.testing.assert_allclose(part.estimate.sum(),overall.estimate,rtol=1e-9)
        assert part.sample_n.sum()==overall.sample_n
    assert (r.admit_n<=r.known_n).all() and (r.known_n<=r.sample_n).all()
    assert r.loc[~r.count_reliable,'display_estimate'].isna().all()
    assert r.loc[~r.ratio_reliable,'display_admit_share'].isna().all()
    assert r.loc[r.count_reliable,'display_estimate'].notna().all()
    assert r.loc[r.ratio_reliable,'display_admit_share'].notna().all()
    assert (r.ci_lower<=r.estimate).all() and (r.estimate<=r.ci_upper).all()
    good=r.admit_share_ci_lower.notna()
    assert (r.loc[good,'admit_share_ci_lower']>=0).all() and (r.loc[good,'admit_share_ci_upper']<=1).all()
    direct=pd.read_csv(WORK/f'build/neiss{year}_r_direct_checks.csv')
    assert direct.passed.all() and direct.xlogit_interval_passed.all() and len(direct)==3
    hospital=pd.read_csv(WORK/f'data/neiss{year}_analysis.csv', usecols=['Stratum','PSU']).drop_duplicates()
    psu=pd.read_csv(WORK/f'build/neiss{year}_psu_domains.csv')
    assert psu.groupby('domain_id').size().eq(len(hospital)).all()
    assert not psu.duplicated(['domain_id','Stratum','PSU']).any()
    # Analytical toy test protects retention of hospitals with zero cases.
    assert cluster_variance(np.array([10.,0.,20.,30.]),np.array(['A','A','B','B']))==200
    for a,expected in [(0,'0-4'),(4.99,'0-4'),(5,'5-11'),(12,'12-17'),(18,'18-24'),(25,'25-44'),(85,'85+'),(115,'85+'),(np.nan,'Unknown')]:
        assert age_band(a)==expected
    benchmarks=[]
    if year==2024:
        for b in CONFIG['benchmarks_2024']:
            row=r.loc[r.family.eq('benchmark')&r.product_group.eq(b['id'])].iloc[0]
            ok_n=row.sample_n==b['sample_n']; ok_total=abs(row.estimate-b['estimate'])<=.5
            ok_cv=abs(row.cv-b['cv'])<=.005
            assert ok_n and ok_total and ok_cv, f'Published benchmark mismatch: {b["id"]}'
            benchmarks.append({'group':b['id'],'published_n':b['sample_n'],'calculated_n':int(row.sample_n),
                               'published_estimate':b['estimate'],'calculated_estimate':float(row.estimate),
                               'published_cv':b['cv'],'calculated_cv':float(row.cv),'passed':True})
    report={'year':year,'passed':True,'domains_checked':len(r),'hospital_count':len(hospital),
            'independent_comparison_max_absolute_errors':errors,'direct_case_level_checks':3,
            'builtin_proportion_ci_checks':3,
            'published_2024_benchmarks':benchmarks,'age_and_composition_conservation':True,
            'zero_psu_toy_test':True,'suppression_fields_verified':True,
            'unreliable_count_domains':int((~r.count_reliable).sum()),
            'unreliable_ratio_domains':int((~r.ratio_reliable).sum()),
            'note':'Published benchmark CVs checked at their two-decimal precision; benchmarks are all-injury product totals, not head-injury estimates.'}
    (WORK/f'build/neiss{year}_validation.json').write_text(json.dumps(report,indent=2),encoding='utf-8')
    print(json.dumps(report,indent=2))

if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('year',type=int); validate(parser.parse_args().year)
