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
     '95% CI ' + whole(row.ci_lower) + '-' + whole(row.ci_upper));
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
 ['How many visits fit in this circle?','In 2024, U.S. emergency departments saw an estimated 2.90 million product-associated head-injury visits.','95% CI 2.46-3.35 million visits','All product contexts','One dot ≈ 1,000 estimated visits'],
 ['Pull one context out of the circle.','The dots on the right represent an estimated 944,000 visits involving floors, stairs or ramps. This was the largest estimate among the twelve named product contexts.','95% CI 751,000-1,136,000 visits','Floors, stairs and ramps','Left · remaining visits\nRight · floors, stairs or ramps'],
 ['What happened after the visit?','Of the visits in this group with a recorded care outcome, 20.3% ended in admission or transfer. Observation is counted separately.','95% CI 17.3%-23.6% · whole-visit outcome','Floors, stairs and ramps','● Solid · admitted or transferred\n○ Hollow · other recorded outcomes\nEach dot ≈ 1 percentage point (rounded)']];
 const svg=at('dotMap'),ns='http://www.w3.org/2000/svg',total=Math.round(allVisits.estimate/1000),subset=Math.round(floors.estimate/1000);
 const remaining = total - subset;
 const admitted = Math.round(100 * floors.admit_share);
 const nodes = [];
 let step = 0, frame = 0;
 function ease(value) {
   const t = Math.min(1, Math.max(0, value));
   return t * t * (3 - 2 * t);
 }
 // Keep each dot's angle so the muted center drifts and the outer band separates.
 for (let i = 0; i < total; i++) {
   const associated = i >= remaining;
   const angle = i * 2.39996323, dx = Math.cos(angle), dy = Math.sin(angle);
   const r = 225 * Math.sqrt((i + .5) / total);
   const splitR = associated ? 123 * Math.sqrt((i-remaining+.5)/subset) : 180 * Math.sqrt((i+.5)/remaining);
   const start = [360 + dx*r, 253 + dy*r];
   const split = [(associated ? 571 : 235) + dx*splitR, 255 + dy*splitR];
   const dot = document.createElementNS(ns, 'circle');
   svg.append(dot);
   nodes.push({dot, associated, dx, dy, start, split, gridIndex:-1, x:start[0], y:start[1], radius:2.7, opacity:1});
 }
 // Distribute the percentage grid's 100 visual anchors across the associated disk.
 const anchors = Array.from({length:100}, (_, i) => nodes[remaining + Math.floor((i+.5)*subset/100)]);
 anchors.sort((a,b) => a.split[1] - b.split[1]);
 for (let row = 0; row < 10; row++) {
   const rowNodes = anchors.slice(row*10, row*10+10).sort((a,b) => a.split[0] - b.split[0]);
   rowNodes.forEach((node,col) => {
     node.gridIndex = row*10 + col;
     node.grid = [172 + col*41, 72 + row*41];
   });
 }
 // Use the vector artwork at rest and a single high-DPI drawing surface in motion.
 const canvas = at('dotMotion');
 const ctx = canvas.getContext('2d');
 function prepareCanvas() {
   const rect = svg.getBoundingClientRect();
   const width = Math.max(1, Math.round(rect.width * devicePixelRatio));
   const height = Math.max(1, Math.round(rect.height * devicePixelRatio));
   if (canvas.width !== width) canvas.width = width;
   if (canvas.height !== height) canvas.height = height;
   ctx.setTransform(width / 720, 0, 0, height / 510, 0, 0);
   ctx.clearRect(0, 0, 720, 510);
 }
 function draw(s, instant=false) {
   const previous = step;
   if (s !== previous && !instant) {
     for (const id of ['chapterTitle','chapterBody','chapterCI','folio','dotKey']) fadePrevious(at(id));
     if (chapters[previous][3] !== chapters[s][3]) fadePrevious(at('dotTitle'));
   }
   cancelAnimationFrame(frame);
   const moves = nodes.map(n => {
     const inGrid = s === 2 && n.gridIndex >= 0;
     const hollow = inGrid && n.gridIndex >= admitted;
     const hidden = s === 2 && !inGrid;

     const dest = s === 0 ? n.start : inGrid ? n.grid : hidden ? [n.x,n.y] : n.split;
     const muted = s !== 0 && !n.associated;
     return {n, hollow, muted, x:n.x, y:n.y, radius:n.radius, opacity:n.opacity, dest,
       endRadius:inGrid ? 12 : 2.7, endOpacity:hidden ? 0 : muted ? .47 : 1, hidden};
   });
   // Dots in each batch share the same fade, including when a transition is reversed.
   const batches = new Map();
   for (const move of moves) {
     const key = [move.muted, move.hidden, move.hollow, move.opacity, move.endOpacity].join('/');
     if (!batches.has(key)) batches.set(key, []);
     batches.get(key).push(move);
   }
   function settle() {
     const added = document.createDocumentFragment();
     for (const m of moves) {
       const n = m.n;
       [n.x, n.y] = m.dest;
       n.radius = m.endRadius;
       n.opacity = m.endOpacity;
       if (m.hidden) {
         n.dot.remove();
         continue;
       }
       const dot = n.dot;
       dot.setAttribute('cx', n.x);
       dot.setAttribute('cy', n.y);
       dot.setAttribute('r', n.radius);
       dot.setAttribute('opacity', n.opacity);
       dot.setAttribute('fill', m.hollow ? 'none' : m.muted ? 'var(--mut)' : 'var(--accent)');
       if (m.hollow) {
         dot.setAttribute('stroke', 'var(--mut)');
         dot.setAttribute('stroke-width', '3');
       } else dot.removeAttribute('stroke');
       if (!dot.isConnected) added.append(dot);
     }
     svg.append(added);
     canvas.hidden = true;
   }
   const startTime = performance.now();
   const formingGrid = previous === 1 && s === 2;
   function paint(time) {
     const t = Math.min(1, Math.max(0, (time - startTime) / 900));
     if (instant || motionPreference.matches || !ctx || t === 1) {
       settle();
       return;
     }
     const k = formingGrid ? ease((t - .22) / .78) : ease(t);
     const ringLift = previous === 0 && s === 1 && t < .72 ? 33 * Math.sin(Math.PI * t / .72) : 0;
     canvas.hidden = false;
     prepareCanvas();
     const palette = getComputedStyle(svg);
     const accent = palette.getPropertyValue('--accent');
     const muted = palette.getPropertyValue('--mut');
     for (const batch of batches.values()) {
       const first = batch[0];
       const fade = first.hidden ? ease(t / (formingGrid && first.muted ? .22 : .55)) : k;
       const opacity = first.opacity + (first.endOpacity - first.opacity) * fade;
       ctx.globalAlpha = opacity;
       ctx.beginPath();
       for (const m of batch) {
         const n = m.n;
         n.opacity = opacity;
         const lift = n.associated ? ringLift : 0;
         n.x = m.x + (m.dest[0] - m.x) * k + n.dx * lift;
         n.y = m.y + (m.dest[1] - m.y) * k + n.dy * lift;
         n.radius = m.radius + (m.endRadius - m.radius) * k;
         if (opacity > 0) {
           ctx.moveTo(n.x + n.radius, n.y);
           ctx.arc(n.x, n.y, n.radius, 0, Math.PI * 2);
         }
       }
       if (first.hollow) {
         ctx.strokeStyle = muted;
         ctx.lineWidth = 3;
         ctx.stroke();
       } else {
         ctx.fillStyle = first.muted ? muted : accent;
         ctx.fill();
       }
     }
     frame = requestAnimationFrame(paint);
   }
   paint(startTime);
 const [title,body,ci,label,key]=chapters[s];at('chapterTitle').textContent=title;at('chapterBody').textContent=body;at('chapterCI').textContent=ci;if (at('dotTitle').textContent !== label) at('dotTitle').textContent=label;at('dotKey').textContent=key;at('folio').textContent='0'+(s+1)+' / 03';svg.setAttribute('aria-label',label+'. '+key+'. '+body);at('back').disabled=s===0;at('forward').textContent=s===2?'Annual chart ↓':'Next →';step=s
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

