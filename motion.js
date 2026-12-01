'use strict';
const motionPreference = matchMedia('(prefers-reduced-motion: reduce)');
const scenes = [...document.querySelectorAll('main > section')];
const motionMast = document.getElementById('mast');
const ghosts = new WeakMap();
let travelling = 0;
let sceneFrame = 0;

function fadePrevious(node) {
  if (!node || motionPreference.matches) return;
  const parent = node.parentElement;
  if (getComputedStyle(parent).position === 'static') parent.style.position = 'relative';
  const box = node.getBoundingClientRect();
  const frame = parent.getBoundingClientRect();
  const old = node.cloneNode(true);
  old.removeAttribute('id');
  old.querySelectorAll('[id]').forEach(el => el.removeAttribute('id'));
  old.setAttribute('aria-hidden', 'true');
  old.setAttribute('inert', '');
  // The old and new content share a footprint, including ID-based typography.
  const style = getComputedStyle(node);
  for (const name of ['font','letter-spacing','line-height','color','text-wrap','white-space','border','padding','text-transform']) {
    old.style.setProperty(name, style.getPropertyValue(name));
  }
  Object.assign(old.style, {position:'absolute', top:(box.top-frame.top-parent.clientTop)+'px',
    left:(box.left-frame.left-parent.clientLeft)+'px', width:box.width+'px', height:box.height+'px',
    margin:'0', pointerEvents:'none', overflow:'hidden'});
  ghosts.get(node)?.remove();
  ghosts.set(node, old);
  parent.append(old);
  old.animate([{opacity: Number(style.opacity)}, {opacity:0}], {duration:297,fill:'forwards',easing:'ease-in-out'}).finished.then(() => old.remove());
  node.getAnimations().forEach(a => a.cancel());
  node.animate([{opacity:0},{opacity:0,offset:.23},{opacity:1}], {duration:684,easing:'ease-in-out'});
}

function markScene(scene) {
  scenes.forEach(item => item.classList.toggle('in-view', item === scene));
  const headerId = scene.id;
  for (const link of motionMast.querySelectorAll('header nav a')) {
    if (link.hash === '#' + headerId) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  }
  document.body.classList.add('scene-ready');
}
function visibleScene() {
  const threshold = motionMast.offsetHeight + (innerHeight-motionMast.offsetHeight)*.27;
  const selected = scenes.filter(section => section.getBoundingClientRect().top <= threshold).pop();
  markScene(selected || scenes[0]);
}
function queueScene() {
  if (!sceneFrame) sceneFrame = requestAnimationFrame(() => { sceneFrame = 0; visibleScene(); });
}
let curtainAnimation;
const curtain = document.createElement('div');
curtain.className = 'jump-curtain';
curtain.setAttribute('aria-hidden','true');
document.body.append(curtain);

function cancelTravel() {
  curtainAnimation?.cancel();
  curtainAnimation = undefined;
  document.body.classList.remove('direct-arrival');
  cancelAnimationFrame(travelling);
  travelling = 0;
}
async function fadeTo(target) {
  const animate = (from,to,duration) => curtain.animate([{opacity:from},{opacity:to}],
    {duration,easing:'ease-in-out',fill:'forwards'});
  try {
    if (!motionPreference.matches) {
      curtainAnimation = animate(0,1,225);
      await curtainAnimation.finished;
    }
    document.body.classList.add('direct-arrival');
    if (location.hash !== '#'+target.id) history.pushState(null,'','#'+target.id);
    window.scrollTo({top:target.getBoundingClientRect().top+scrollY-motionMast.offsetHeight-10,behavior:'instant'});
    story();
    target.tabIndex = -1;
    target.focus({preventScroll:true});
    markScene(target.closest('main > section') || scenes[0]);
    if (!motionPreference.matches) {
      const cover = curtainAnimation;
      curtainAnimation = animate(1,0,405);
      cover?.cancel();
      await curtainAnimation.finished;
    }
    cancelTravel();
  } catch (err) {
    if (err.name !== 'AbortError') throw err;
  }
}

function travelTo(id, record = true, direct = false) {
  const target = document.getElementById(id);
  if (!target) return;
  cancelTravel();
  if (direct) return fadeTo(target);
  if (record && location.hash !== '#'+id) history.pushState(null,'','#'+id);
  const start = scrollY;
  const max = document.documentElement.scrollHeight-innerHeight;
  const end = Math.max(0, Math.min(max, target.getBoundingClientRect().top+start-motionMast.offsetHeight-10));
  const duration = 0.9 * Math.min(1550, 850 + Math.abs(end-start)*.20);
  const began = performance.now();
  function tick(now) {
    const t = motionPreference.matches || Math.abs(end-start)<1 ? 1 : Math.min(1,(now-began)/duration);
    const eased = t*t*(3-2*t);
    window.scrollTo({top:start+(end-start)*eased,behavior:'instant'});
    if (t<1) travelling = requestAnimationFrame(tick);
    else {
      travelling = 0;
      target.tabIndex = -1;
      target.focus({preventScroll:true});
      markScene(target.closest('main > section') || scenes[0]);
    }
  }
  tick(began);
}
document.addEventListener('click', event => {
  const link = event.target.closest('a[href^="#"]');
  if (!link || event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
  const id = link.hash.slice(1);
  if (!document.getElementById(id)) return;
  event.preventDefault();
  travelTo(id,true,Boolean(link.closest('#mast')));
});
document.addEventListener('focusin', event => {
  const scene = event.target.closest('main > section');
  if (scene) markScene(scene);
});
for (const type of ['wheel','touchstart','pointerdown']) addEventListener(type,cancelTravel,{passive:true});
addEventListener('keydown', event => {
  if (['Escape','ArrowUp','ArrowDown','PageUp','PageDown','Home','End',' '].includes(event.key)) cancelTravel();
});
// History restores the reading position. Reconcile the active scene after the
// browser restores scroll and after the scripted figure articles have been laid out.
function restoreReadingPosition() {
  cancelTravel();
  function refresh() {
    story();
    visibleScene();
  }
  refresh();
  requestAnimationFrame(() => { refresh(); requestAnimationFrame(refresh); });
}
addEventListener('pagehide', cancelTravel);
addEventListener('pageshow', restoreReadingPosition);
addEventListener('popstate', restoreReadingPosition);
addEventListener('resize',queueScene);
addEventListener('scroll',queueScene,{passive:true});
visibleScene();

// Keep pointer focus on the reading position while the pinned navigation starts its trip.
motionMast.addEventListener('mousedown', event => {
  if (event.button === 0 && event.target.closest('a[href^="#"]')) event.preventDefault();
});
