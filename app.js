'use strict';
const {data,mort,steps}=briefData;
const el=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ages=['0-4','5-11','12-17','18-24','25-44','45-54','55-64','65-74','75-84','85+'];
const dark=matchMedia('(prefers-color-scheme:dark)'), reduced=matchMedia('(prefers-reduced-motion:reduce)');
try{el('theme').value=localStorage.getItem('briefTheme')||'auto'}catch{}
function theme(){document.body.classList.toggle('dark',el('theme').value==='dark'||(el('theme').value==='auto'&&dark.matches))}
theme();dark.onchange=theme;el('theme').onchange=()=>{theme();try{localStorage.setItem('briefTheme',el('theme').value)}catch{}};
const overall=data.filter(r=>r.family==='overall').sort((a,b)=>a.Year-b.Year);
const measures={estimate:['Estimated visits','ci_lower','ci_upper'],visit_rate:['Visits per 100,000','visit_rate_lower','visit_rate_upper'],admit_share:['Admission or transfer (%)','admit_share_ci_lower','admit_share_ci_upper'],mortality_rate:['TBI deaths per 100,000','mortality_lower','mortality_upper']};
function fmt(v,k){if(v===''||v==null)return 'Withheld for reliability';return (Number(v)*(k==='admit_share'?100:1)).toLocaleString('en-US',{maximumFractionDigits:['mortality_rate','admit_share'].includes(k)?1:0})}
function table(headers,rows){return '<div class="scrollbox" tabindex="0" aria-label="Scrollable data table"><table><thead><tr>'+headers.map(h=>'<th scope="col">'+esc(h)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function stats(r,k){const [,lo,hi]=measures[k];return [fmt(r[k],k),r[k]===''?'-':fmt(r[lo],k)+' - '+fmt(r[hi],k)]}
function figTable(i){
 const rows=data.filter(r=>r.Year==='2024');
 if(i===0)return table(['Year','Estimated visits','95% CI'],overall.map(r=>[r.Year,...stats(r,'estimate')]));
 if(i===1)return table(['Context','Age','Visits per 100,000','95% CI'],rows.filter(r=>r.family==='age_product'&&r.product_group!=='other'&&ages.includes(r.age_group)).map(r=>[r.product_label,r.age_group,...stats(r,'visit_rate')]));
 if(i===2)return table(['Context','Visits','95% CI','Admit/transfer (%)','95% CI'],rows.filter(r=>r.family==='product'&&r.product_group!=='other'&&r.admit_share!==''&&r.estimate!=='').map(r=>[r.product_label,...stats(r,'estimate'),...stats(r,'admit_share')]));
 if(i===3)return table(['Diagnosis','Estimated visits','95% CI'],rows.filter(r=>r.family==='diagnosis'&&r.age_group==='All ages'&&r.product_group==='all').map(r=>[r.level,...stats(r,'estimate')]));
 return table(['Age','ED rate','95% CI','Mortality rate','Published interval'],ages.map(a=>mort.find(r=>r.Year==='2024'&&r.age_group===a)).map(r=>[r.age_group,...stats(r,'visit_rate'),...stats(r,'mortality_rate')]))
}
function figure(i){
 const s=steps[i], darkImage=s.image.replace('.png','-dark.png');
 const pdf=s.image.replace('.png','.pdf');
 const height=[476,602,579,504,557][i];
 function artwork(src,edition){
   return '<a class="art '+edition+'" href="'+src+'" aria-label="Open full-size chart: '+esc(s.title)+'"><img width="720" height="'+height+'" src="'+src+'" alt="'+esc(s.alt)+'"></a>';
 }
 return '<figure>'+artwork(s.image,'day')+artwork(darkImage,'night')+
   '<figcaption><a class="day" href="'+s.image+'">Full size</a><a class="night" href="'+darkImage+'">Full size</a><a href="'+pdf+'">Figure PDF</a></figcaption></figure>'+
   '<button class="table-trigger" type="button" data-figure-table="'+i+'" aria-haspopup="dialog">View data table</button>';
}

el('steps').innerHTML=steps.map((s,i)=>'<article id="step'+i+'"><p class="kicker">Figure 0'+(i+1)+' / 05 · '+s.name+'</p><h2>'+s.title+'</h2><p>'+esc(s.body)+'</p><div class="mobileFig">'+figure(i)+'</div><div class="stepLinks">'+(i>0?'<a href="#step'+(i-1)+'">Previous figure</a>':'')+(i<4?'<a href="#step'+(i+1)+'">Next figure</a>':'<a href="#explore">Explore the data</a>')+'</div></article>').join('');
const tableDialog = el('figureTable');
let tableOpener;
document.addEventListener('click', event => {
  const button = event.target.closest('[data-figure-table]');
  if (!button) return;
  const index = Number(button.dataset.figureTable);
  tableOpener = button;
  el('tableHeading').textContent = 'Figure ' + (index + 1) + ' - ' + steps[index].name;
  el('tableContents').innerHTML = figTable(index);
  tableDialog.showModal();
});
el('closeTable').addEventListener('click', () => tableDialog.close());
tableDialog.addEventListener('close', () => {
  if (tableOpener && tableOpener.isConnected) tableOpener.focus({preventScroll:true});
});
let active=-1;const articles=[...document.querySelectorAll('article')];
function story(){const i=articles.reduce((k,a,j)=>a.getBoundingClientRect().top<=innerHeight*.45?j:k,0);
 const inside=el('story').getBoundingClientRect();
 const inStory=inside.top<innerHeight*.45 && inside.bottom>el('mast').offsetHeight;
 document.querySelectorAll('.figureNav a').forEach((link,j)=>{
 if(inStory && i===j)link.setAttribute('aria-current','location');else link.removeAttribute('aria-current');
 });
 articles.forEach((a,j)=>a.classList.toggle('current',j===i));
 if(i!==active){const stage=el('stage');const old=stage.querySelector('figure');active=i;stage.innerHTML=figure(i);
 if(!reduced.matches && !document.body.classList.contains('direct-arrival') && stage.offsetWidth){const next=stage.firstElementChild;if(old){old.inert=true;old.setAttribute('aria-hidden','true');Object.assign(old.style,{position:'absolute',inset:'0 0 auto',pointerEvents:'none'});stage.append(old);old.animate([{opacity:1},{opacity:0}],{duration:351,fill:'forwards'}).finished.then(()=>old.remove())}next.animate([{opacity:0},{opacity:0,offset:.22},{opacity:1}],{duration:738,easing:'ease-in-out'})}}}
let queued=false;addEventListener('scroll',()=>{if(!queued){queued=true;requestAnimationFrame(()=>{story();queued=false})}},{passive:true});story();
function opts(id,pairs){el(id).replaceChildren(...pairs.map(([v,t])=>new Option(t,v)))}
opts('year',[2024,2023,2022].map(v=>[v,v]));opts('age',[['all','All age groups'],...ages.map(a=>[a,a])]);
opts('product',[['all','All products'],...data.filter(r=>r.Year==='2024'&&r.family==='product').map(r=>[r.product_group,r.product_label])]);el('product').value='floors_stairs';
let mode='chart';
function explore(){
 if(!reduced.matches)el('result').animate([{opacity:.55},{opacity:1}],{duration:162});
 const yr=el('year').value,ag=el('age').value,k=el('measure').value,isMort=k==='mortality_rate',prod=isMort?'all':el('product').value;
 el('product').disabled=isMort;if(isMort)el('product').value='all';
 const pool=isMort?mort:data.filter(r=>r.family===(prod==='all'?'age':'age_product')&&r.product_group===prod);
 const rows=(ag==='all'?ages:[ag]).map(a=>pool.find(r=>r.Year===yr&&r.age_group===a)).filter(Boolean);
 el('selection').textContent=yr+' · '+(isMort?'TBI mortality':el('product').selectedOptions[0].text);
 el('explNote').textContent=measures[k][0]+' by age group. '+(isMort?'Independent mortality series with published intervals. Product selection is unavailable.':k==='admit_share'?'Among known dispositions. Intervals show survey uncertainty (95% CI).':'Intervals show survey uncertainty (95% CI).');
 const entries=rows.map(r=>[r.age_group,...stats(r,k)]);el('chartBtn').setAttribute('aria-pressed',mode==='chart');el('tableBtn').setAttribute('aria-pressed',mode==='table');
 el('readout').textContent='';
 const values = rows.map(row => {
   const value = row[k];
   return value === '' || value == null ? NaN : Number(value);
 });
 const published = values.filter(Number.isFinite);
 const maximum = Math.max(...published);
 const highest = values.map(value => published.length > 1 && value === maximum);
 const peakLabel = highest.filter(Boolean).length > 1 ? 'Joint highest' : 'Highest';
 if (mode === 'table') {
   const result = el('result');
   result.innerHTML = table(['Age', measures[k][0], isMort ? 'Published interval' : '95% CI'], entries);
   result.querySelectorAll('tbody tr').forEach((row, index) => {
     if (highest[index]) {
       row.classList.add('highest');
       row.cells[0].append(' ', peakMarker());
     }
   });
   return;
 }
 function peakMarker() {
   const label = document.createElement('small');
   label.className = 'peakLabel';
   label.textContent = peakLabel;
   return label;
 }
 el('result').replaceChildren(...rows.map((r,i)=>{
 const btn=document.createElement('button');
 btn.className='resultRow';
 const info=r.age_group+' years · '+measures[k][0]+': '+entries[i][1]+(r[k]!==''?' ('+(isMort?'published interval ':'95% CI ')+entries[i][2]+')':'')+(highest[i]?' · '+peakLabel+' displayed estimate':'');
 const width = Number.isFinite(values[i]) && maximum > 0 ? 100 * values[i] / maximum : 0;
 btn.title=info;btn.setAttribute('aria-label',info);btn.innerHTML='<span>'+esc(r.age_group)+'</span><span class="bar" style="width:'+width+'%"></span><span class="resultVal">'+esc(entries[i][1])+'</span>';
 if (highest[i]) {
   btn.classList.add('highest');
   btn.firstElementChild.append(peakMarker());
 }
 const show=()=>el('readout').textContent=info;btn.onmouseenter=btn.onfocus=btn.onclick=show;return btn}));
}
for(const id of ['year','age','product','measure'])el(id).onchange=explore;
el('chartBtn').onclick=()=>{mode='chart';explore()};el('tableBtn').onclick=()=>{mode='table';explore()};explore();

const mast=el('mast');
const measureHeader=()=>document.documentElement.style.setProperty('--mast-height',mast.offsetHeight+'px');
measureHeader();new ResizeObserver(measureHeader).observe(mast);
