/* Two alternate entries into the same reviewed story and public explorer. */
const at=id=>document.getElementById(id);
const allVisits=briefData.data.find(r=>r.Year==='2024'&&r.family==='overall');
const products=briefData.data.filter(r=>r.Year==='2024'&&r.family==='product');
const floors=products.find(r=>r.product_group==='floors_stairs');
const whole=v=>Math.round(Number(v)).toLocaleString('en-US');
if(at('tiles')){
 const items=[
 ['floors_stairs','Stairs & floors','#efbb8e','<path d="M8 77h26V59h23V41h23V23h28M12 57L92 9M22 50v15m23-28v15m23-29v13"/>'],
 ['beds','Beds & bedrails','#a9bea9','<path d="M10 26v55m0-18h99v18M12 51h96v12M57 40h43q9 0 9 11H57z"/><rect x="18" y="35" width="30" height="14" rx="7"/>'],
 ['cycles','Cycles','#e4ce98','<circle cx="25" cy="60" r="18"/><circle cx="93" cy="60" r="18"/><path d="M25 60l17-31 16 31H25l48-25m20 25L71 18h15M34 26h18"/>'],
 ['seating','Chairs & sofas','#c6a29a','<path d="M11 46q0-10 10-10t10 10v8h57v-8q0-10 10-10t10 10v24H11zm12 24v9m72-9v9M25 35V28q0-9 10-9h50q10 0 10 10v7"/>'],
 ['basketball','Basketball','#e1a784','<circle cx="60" cy="45" r="34"/><path d="M26 45h68M60 11v68M35 22q35 23 0 47m50-47q-35 23 0 47"/>'],
 ['tables','Tables','#b2c2ca','<path d="M8 34h104v10H8zm8 10v33m88-33v33M34 44v19m54-19v19"/>']];
 const detail=at('productDetail');
 // All six captions occupy one grid cell. The longest reserves the space at this width.
 for (const [key] of items) {
   const row = products.find(product => product.product_group === key);
   const caption = document.createElement('div');
   caption.dataset.caption = key;
   const count = document.createElement('strong');
   count.textContent = whole(row.estimate);
   caption.append(count, ' estimated visits · ' + row.product_label, document.createElement('br'),
     '95% CI ' + whole(row.ci_lower) + '–' + whole(row.ci_upper));
   detail.append(caption);
 }
 function choose(key) {
   for (const caption of detail.children) caption.setAttribute('aria-hidden', String(caption.dataset.caption !== key));
   for (const button of at('tiles').children) button.setAttribute('aria-pressed', String(button.dataset.key === key));
 }
 items.forEach(([key,label,color,art])=>{const b=document.createElement('button');b.className='tile';b.dataset.key=key;b.style.background=color;b.innerHTML='<svg viewBox="0 0 120 90" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round">'+art+'</svg><span>'+label+'</span>';b.onclick=()=>choose(key);at('tiles').append(b)});
 choose('floors_stairs');
}
if(at('dotMap')){
 const chapters=[
 ['How many visits fit in this circle?','In 2024, U.S. emergency departments saw an estimated 2.90 million product-associated head-injury visits. Each dot represents about 1,000 estimated visits.','95% CI 2.46–3.35 million visits','All product contexts','One dot ≈ 1,000 estimated visits'],
 ['Pull one context out of the circle.','About 944,000 visits involved floors, stairs or ramps. Watch that subset move to the left. It had the largest estimate among twelve named contexts. The broader Other category was larger.','95% CI 751,000–1,136,000 visits','Floors, stairs and ramps','Left · associated visits\nRight · remaining visits'],
 ['What happened after the visit?','Now change the denominator. Among floor-, stair- and ramp-associated visits with a known disposition, 20.3% ended in admission or transfer. Observation is separate.','95% CI 17.3%–23.6% · whole-visit outcome','Known dispositions','● Solid · admitted or transferred\n○ Hollow · other known dispositions\nEach dot ≈ 1 percentage point (rounded).']];
 const svg=at('dotMap'),ns='http://www.w3.org/2000/svg',total=Math.round(allVisits.estimate/1000),subset=Math.round(floors.estimate/1000);
 let step=0,nodes=[],frame=0;
 function disk(i,n,cx,cy,R){const a=i*2.39996323,r=R*Math.sqrt((i+.5)/n);return [cx+r*Math.cos(a),cy+r*Math.sin(a)]}
 function draw(s,instant=false){
 const changing=nodes.length>0 && s!==step;
 if(changing && !instant){for(const id of ['chapterTitle','chapterBody','chapterCI','folio','dotTitle','dotKey']) fadePrevious(at(id));
 if(step===2 || s===2)fadePrevious(svg);}
 cancelAnimationFrame(frame);const count=s===2?100:total;
 if(count!==nodes.length){svg.replaceChildren();nodes=Array.from({length:count},()=>{const dot=document.createElementNS(ns,'circle');svg.append(dot);return {dot,x:null,y:null}});instant=true}
 const moves=nodes.map((node,i)=>{
 const pos=s===0?disk(i,total,360,253,225):s===1?(i<subset?disk(i,subset,149,255,123):disk(i-subset,total-subset,485,255,180)):[172+(i%10)*41,72+Math.floor(i/10)*41];
 node.dot.setAttribute('r',s===2?12:2.7);node.dot.setAttribute('fill',s===0?'var(--accent)':(i<(s===2?Math.round(100*floors.admit_share):subset)?'var(--accent)':'var(--mut)'));node.dot.setAttribute('opacity',s===1&&i>=subset?.47:1);
 if(s===2 && i>=Math.round(100*floors.admit_share)){
   node.dot.setAttribute('fill','none');node.dot.setAttribute('stroke','var(--mut)');node.dot.setAttribute('stroke-width','3');
 }
 return [node,node.x??pos[0],node.y??pos[1],...pos]});
 const start=performance.now();
 function paint(t){const f=instant||matchMedia('(prefers-reduced-motion:reduce)').matches?1:Math.min(1,(t-start)/900),k=f*f*(3-2*f);
 for(const [n,x,y,a,b] of moves){n.x=x+(a-x)*k;n.y=y+(b-y)*k;n.dot.setAttribute('cx',n.x);n.dot.setAttribute('cy',n.y)}
 if(f<1)frame=requestAnimationFrame(paint)}paint(start);
 const [title,body,ci,label,key]=chapters[s];at('chapterTitle').textContent=title;at('chapterBody').textContent=body;at('chapterCI').textContent=ci;at('dotTitle').textContent=label;at('dotKey').textContent=key;at('folio').textContent='Chapter 0'+(s+1)+' / 03';svg.setAttribute('aria-label',label+'. '+key+'. '+body);at('back').disabled=s===0;at('forward').textContent=s===2?'Annual chart ↓':'Next chapter →';step=s
 }
 at('back').onclick=()=>draw(Math.max(0,step-1));at('forward').onclick=()=>step<2?draw(step+1):travelTo('step0');
 // Starting the introduction again is an explicit restart. Scrolling back preserves the chapter.
 document.querySelector('header nav a[href="#intro"]').addEventListener('click',event=>{
   if(step!==0 && !event.defaultPrevented && !event.button && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) draw(0,true);
 });
 at('atlas').addEventListener('keydown',e=>{if(e.key==='ArrowRight'&&step<2){e.preventDefault();draw(step+1)}if(e.key==='ArrowLeft'&&step>0){e.preventDefault();draw(step-1)}});
 at('atlas').tabIndex=0;at('folio').setAttribute('aria-live','polite');draw(0,true);
// Reserve the longest copy at the current width so the forward button stays put.
 function sizeChapterCopy(){
   for(const [id,column] of [['chapterTitle',0],['chapterBody',1],['chapterCI',2],['dotKey',4]]){
     const target=at(id), probe=target.cloneNode(false);
     probe.removeAttribute('id');
     const style=getComputedStyle(target);
     Object.assign(probe.style,{position:'absolute',visibility:'hidden',pointerEvents:'none',display:'block',
       width:target.getBoundingClientRect().width+'px',font:style.font,lineHeight:style.lineHeight,
       letterSpacing:style.letterSpacing,textWrap:style.textWrap,whiteSpace:style.whiteSpace,padding:style.padding,border:style.border,
       minHeight:'0',maxWidth:'none',margin:'0'});
     target.parentElement.append(probe);
     const heights=chapters.map(row=>{probe.textContent=row[column];return probe.getBoundingClientRect().height});
     probe.remove();
     target.style.minHeight=Math.ceil(Math.max(...heights))+'px';
   }
 }
 let lastWidth=0;
 new ResizeObserver(([entry])=>{
   if(entry.contentRect.width!==lastWidth){lastWidth=entry.contentRect.width;sizeChapterCopy()}
 }).observe(at('atlas'));
}

