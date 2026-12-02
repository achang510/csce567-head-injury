"""Clean an annual NEISS file, preserving the full hospital sample for inference.

Run one year at a time. The raw workbook is never modified. Original columns
remain in the workbook; the analysis CSV selects fields needed for this project.
Narratives are intentionally excluded from chart-facing data.
"""
from pathlib import Path
import argparse, hashlib, json
import numpy as np
import pandas as pd
import openpyxl

WORK=Path(__file__).resolve().parents[1]
CONFIG=json.loads((Path(__file__).parent/'config.json').read_text())

def age_band(value):
    if pd.isna(value): return 'Unknown'
    for name,lo,hi in CONFIG['age_bands']:
        if lo<=value<hi: return name
    raise ValueError(f'Age outside configured bands: {value}')

def prepare(year, raw):
    assert year in CONFIG['analysis_years']
    assert hashlib.sha256(raw.read_bytes()).hexdigest()==CONFIG['workbook_sha256'][str(year)], "Unexpected workbook version"
    book=openpyxl.load_workbook(raw,read_only=True,data_only=True)
    ws=book[f'NEISS_{year}']; ws.reset_dimensions()
    rows=ws.iter_rows(values_only=True); headers=next(rows)
    data=pd.DataFrame((r for r in rows if r[0] is not None),columns=headers)
    formats=book['NEISS_FMT']
    formats.reset_dimensions()
    records=(row for row in formats.values if any(v is not None for v in row))
    fmt=pd.DataFrame(records, columns=next(records)).fillna('').astype(str)
    book.close()
    assert not data.CPSC_Case_Number.duplicated().any()
    dates=pd.to_datetime(data.Treatment_Date,errors='raise')
    assert dates.dt.year.eq(year).all()
    assert np.isfinite(data.Weight).all() and data.Weight.gt(0).all()
    assert data[['PSU','Stratum','Weight']].notna().all().all()
    assert data.groupby('PSU').Stratum.nunique().max()==1
    assert set(data.Stratum)=={'S','M','L','V','C'}
    fmt=fmt.map(lambda x:x.strip())
    valid={}
    for name in ('BDYPT','DIAG','DISP','LOC','SEX','RACE','PROD'):
        vals=fmt.loc[fmt['Format name'].eq(name),'Starting value for format']
        valid[name]={int(x) for x in vals if x.isdigit()}
    invalid_codes={}
    for field,format_name in [('Body_Part','BDYPT'),('Body_Part_2','BDYPT'),('Diagnosis','DIAG'),('Diagnosis_2','DIAG'),('Disposition','DISP'),('Sex','SEX'),('Product_1','PROD'),('Product_2','PROD'),('Product_3','PROD')]:
        observed=set(data[field].dropna().astype(int))
        # Empty secondary-product slots can be encoded as zero.
        allowed=valid[format_name] | ({0} if format_name=='PROD' else set())
        invalid_codes[field]=sorted(observed-allowed)
    # The 2024 gender code 3 can precede the embedded format's label update.
    if year>=2024: invalid_codes['Sex']=[x for x in invalid_codes['Sex'] if x!=3]
    if any(invalid_codes.values()): raise ValueError(f'Unrecognized codes: {invalid_codes}')
    raw_age=data.Age.astype(int)
    valid_age=raw_age.eq(0)|raw_age.between(2,115)|raw_age.between(201,223)
    if not valid_age.all(): raise ValueError(f'Unexpected age codes: {raw_age[~valid_age].value_counts().to_dict()}')
    age=raw_age.astype(float).mask(raw_age.eq(0))
    infant=raw_age.between(201,223); age.loc[infant]=(raw_age.loc[infant]-200)/12
    first=data.Body_Part.eq(75); second=data.Body_Part_2.eq(75)
    head=first|second
    paired=data.Diagnosis.where(first,data.Diagnosis_2.where(second))
    # First matching head diagnosis respects the source's ordering. Preserve both
    # raw pairs and flags; do not substitute a non-head primary diagnosis.
    diag_map={52:'Concussion',62:'Internal head injury',53:'Contusion/abrasion',
              59:'Laceration',57:'Fracture',58:'Hematoma'}
    diag=paired.map(diag_map).fillna('Other head diagnosis').where(head,'Not a head case')
    products=data[['Product_1','Product_2','Product_3']].fillna(0).astype(int)
    mask=np.zeros(len(data),dtype=np.int64)
    for i,group in enumerate(CONFIG['product_groups']):
        match=products.isin(group['codes']).any(axis=1)
        mask[match]|=1<<i
    known=data.Disposition.isin([1,2,4,5,6,8])
    admitted=data.Disposition.isin([2,4])
    selected=['CPSC_Case_Number','Age','Sex','Race','Hispanic','Body_Part','Diagnosis',
              'Body_Part_2','Diagnosis_2','Disposition','Location','Product_1','Product_2',
              'Product_3','Stratum','PSU','Weight']
    clean=data[selected].copy()
    clean.insert(0,'Year',year); clean.insert(2,'Treatment_Date',dates.dt.strftime('%Y-%m-%d'))
    for field in selected:
        if field not in ('Stratum','Weight'): clean[field]=pd.to_numeric(clean[field],errors='raise').astype('Int64')
    clean['Age_Years']=age; clean['Age_Group']=age.map(age_band)
    clean['Head']=head.astype(int); clean['Head_First']=first.astype(int)
    clean['Head_Second_Only']=(second&~first).astype(int)
    clean['Head_Both_Pairs']=(first&second).astype(int)
    clean['Head_Diagnosis']=paired.astype('Int64'); clean['Head_Diagnosis_Group']=diag
    clean['Disposition_Known']=known.astype(int); clean['Admit_Transfer']=admitted.astype(int)
    clean['Product_Group_Mask']=mask
    # Explicit checks protect clinical pairing and overlapping product handling.
    assert clean.loc[second&~first,'Head_Diagnosis'].equals(clean.loc[second&~first,'Diagnosis_2'])
    assert clean.loc[~head,'Head_Diagnosis'].isna().all()
    assert clean.Age_Group.ne('Unknown').sum()+clean.Age_Group.eq('Unknown').sum()==len(clean)
    clean.to_csv(WORK/f'data/neiss{year}_analysis.csv',index=False,float_format='%.10g')
    print(f"{year}: {len(clean):,} visits cleaned, {head.sum():,} head-coded.")

if __name__ == '__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('year',type=int)
    parser.add_argument('workbook',type=Path)
    args=parser.parse_args()
    prepare(args.year,args.workbook)
