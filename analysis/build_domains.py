"""Build complete hospital contributions and independent variance checks.

Every domain includes every sampled hospital, with zero contributions where
needed. Summing released record weights within hospitals preserves the linear
total and ratio variance under the annual stratified ultimate-cluster design.
"""
from pathlib import Path
import argparse, json
import numpy as np
import pandas as pd

WORK=Path(__file__).resolve().parents[1]
CONFIG=json.loads((Path(__file__).parent/'config.json').read_text())

def cluster_variance(values, strata):
    variance=0.0
    for label in np.unique(strata):
        v=values[strata==label]; n=len(v)
        assert n>1, 'Singleton stratum: stop rather than silently adjust.'
        variance+=n/(n-1)*np.square(v-v.mean()).sum()
    return float(variance)

def build(year):
    d=pd.read_csv(WORK/f'data/neiss{year}_analysis.csv')
    frame=d[['Stratum','PSU']].drop_duplicates().sort_values(['Stratum','PSU']).reset_index(drop=True)
    keys=list(zip(frame.Stratum,frame.PSU)); index={k:i for i,k in enumerate(keys)}
    cluster=np.array([index[k] for k in zip(d.Stratum,d.PSU)])
    strata=frame.Stratum.to_numpy(); k=len(frame)
    weight=d.Weight.to_numpy(); head=d.Head.to_numpy()==1
    known=d.Disposition_Known.to_numpy()==1; admit=d.Admit_Transfer.to_numpy()==1
    age=d.Age_Group.to_numpy(); mask=d.Product_Group_Mask.to_numpy(dtype=np.int64)
    age_names=[a[0] for a in CONFIG['age_bands']]+['Unknown']
    product_groups=[('all','All products',np.ones(len(d),dtype=bool))]
    product_groups += [(g['id'],g['label'],(mask&(1<<i))!=0) for i,g in enumerate(CONFIG['product_groups'])]
    product_groups += [('other','Other product contexts',mask==0)]
    domains=[]
    def add(family,age_name,product,level,domain):
        domains.append((f'{family}|{age_name}|{product}|{level}',family,age_name,product,level,domain))
    add('overall','All ages','all','Head injuries',head)
    for a in age_names: add('age',a,'all','Head injuries',head&(age==a))
    for g,label,match in product_groups[1:]:
        add('product','All ages',g,'Head injuries',head&match)
        for a in age_names: add('age_product',a,g,'Head injuries',head&match&(age==a))
    diagnosis=['Concussion','Internal head injury','Contusion/abrasion','Laceration','Fracture','Hematoma','Other head diagnosis']
    # Composition charts support year + one age OR one product selection.
    # They intentionally do not promise arbitrary simultaneous age/product filters.
    scopes=[('All ages','all',head)]
    scopes += [(a,'all',head&(age==a)) for a in age_names]
    scopes += [('All ages',g,head&match) for g,_,match in product_groups[1:]]
    for a,g,scope in scopes:
        for label in diagnosis:
            add('diagnosis',a,g,label,scope&(d.Head_Diagnosis_Group.to_numpy()==label))
    for code,label in [(1,'Released'),(2,'Transferred'),(4,'Admitted'),(5,'Observation'),(6,'Left without completion'),(8,'Fatality'),(9,'Unknown')]:
        add('disposition','All ages','all',label,head&d.Disposition.eq(code).to_numpy())
    for b in CONFIG['benchmarks_2024']:
        domain=d[['Product_1','Product_2','Product_3']].isin(b['codes']).any(axis=1).to_numpy()
        add('benchmark','All ages',b['id'],'All injuries',domain)
    tables=[]; checks=[]
    for domain_id,family,a,g,level,domain in domains:
        denominator=domain&known; numerator=denominator&admit
        total=np.bincount(cluster,weights=weight*domain,minlength=k)
        den=np.bincount(cluster,weights=weight*denominator,minlength=k)
        num=np.bincount(cluster,weights=weight*numerator,minlength=k)
        out=frame.copy(); out['domain_id']=domain_id
        out['weighted_total']=total; out['weighted_known']=den; out['weighted_admit']=num
        out['sample_n']=np.bincount(cluster,weights=domain.astype(int),minlength=k).astype(int)
        out['known_n']=np.bincount(cluster,weights=denominator.astype(int),minlength=k).astype(int)
        out['admit_n']=np.bincount(cluster,weights=numerator.astype(int),minlength=k).astype(int)
        out['Year']=year; out['family']=family; out['age_group']=a; out['product_group']=g; out['level']=level
        tables.append(out)
        est=total.sum(); se=cluster_variance(total,strata)**.5
        ratio=num.sum()/den.sum() if den.sum()>0 else np.nan
        residual=(num-ratio*den)/den.sum() if den.sum()>0 else np.full(k,np.nan)
        ratio_se=cluster_variance(residual,strata)**.5 if den.sum()>0 else np.nan
        checks.append({'domain_id':domain_id,'estimate':est,'se':se,'known_estimate':den.sum(),
                       'known_se':cluster_variance(den,strata)**.5,'admit_estimate':num.sum(),
                       'ratio':ratio,'ratio_se':ratio_se,'sample_n':int(domain.sum())})
    pd.concat(tables,ignore_index=True).to_csv(WORK/f'build/neiss{year}_psu_domains.csv',index=False,float_format='%.12g')
    pd.DataFrame(checks).to_csv(WORK/f'build/neiss{year}_independent_estimates.csv',index=False,float_format='%.12g')
    print(f'{year}: {len(domains)} domains; {k} hospitals retained in every domain.',flush=True)

if __name__=='__main__':
    parser=argparse.ArgumentParser(); parser.add_argument('year',type=int); args=parser.parse_args(); build(args.year)
