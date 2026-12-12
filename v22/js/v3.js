import * as THREE from 'three';

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isTouch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
const gsap = window.gsap;
const ScrollTrigger = window.ScrollTrigger;
gsap.registerPlugin(ScrollTrigger);
gsap.defaults({ overwrite: 'auto' });
// on phones the address bar hides and shows while scrolling, which changes the window height;
// recalculating every pinned section at that moment makes content jump and overlap, so skip it
ScrollTrigger.config({ ignoreMobileResize: true, autoRefreshEvents: 'visibilitychange,DOMContentLoaded' });
/* Re-measuring the page while a finger or a flick is still moving it (phones keep scrolling
   after the finger lifts) leaves pinned blocks stuck in the wrong place, on top of other
   projects. So every re-measure waits until the page has been still for a moment. */
let refreshPending = false, refreshT = 0, touching = false, lastW = innerWidth;
const armRefresh = () => {
  clearTimeout(refreshT);
  refreshT = setTimeout(() => {
    if (touching || window.__held) return armRefresh();
    refreshPending = false;
    ScrollTrigger.refresh();
  }, 450);
};
const requestRefresh = () => { refreshPending = true; armRefresh(); };
addEventListener('touchstart', () => { touching = true; }, { passive: true });
addEventListener('touchend', () => { touching = false; if (refreshPending) armRefresh(); }, { passive: true });
addEventListener('touchcancel', () => { touching = false; }, { passive: true });
addEventListener('scroll', () => { if (refreshPending) armRefresh(); }, { passive: true });
addEventListener('load', requestRefresh);
addEventListener('resize', () => { if (innerWidth !== lastW || !isTouch) { lastW = innerWidth; requestRefresh(); } });
// a refresh always starts at the top, not where the visitor left off
if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
ScrollTrigger.clearScrollMemory('manual');
window.scrollTo(0, 0);
addEventListener('pageshow', e => { if (e.persisted) window.scrollTo(0, 0); });
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------------------------------------------------------- no lone last words */
function noOrphans() {
  $$('p, h3, h4, figcaption, .steps-text li, .years__text li').forEach(el => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let last = null, n;
    while ((n = walker.nextNode())) if (n.nodeValue.trim()) last = n;
    if (!last) return;
    last.nodeValue = last.nodeValue.replace(/\s+(\S+)(\s*)$/, ' $1$2');
  });
}

/* ---------------------------------------------------------- loader */
function loader() {
  const n = $('[data-count]');
  const imgs = $$('img').slice(0, 8);
  let done = 0;
  const total = imgs.length + 1;
  const bump = () => { done++; };
  imgs.forEach(im => (im.complete ? bump() : (im.addEventListener('load', bump, { once: true }), im.addEventListener('error', bump, { once: true }))));
  (document.fonts ? document.fonts.ready : Promise.resolve()).then(bump);
  const t0 = performance.now();
  return new Promise(res => {
    let shown = 0;
    const tick = () => {
      const target = Math.min(100, (done / total) * 100, (performance.now() - t0) / 12);
      shown += (target - shown) * 0.18;
      n.textContent = Math.round(shown);
      if (shown > 99.4 || performance.now() - t0 > 6000) { n.textContent = '100'; res(); return; }
      requestAnimationFrame(tick);
    };
    reduce ? res() : tick();
  });
}

/* ---------------------------------------------------------- smooth scroll */
let lenis = null;
if (!reduce && window.Lenis) {
  lenis = new window.Lenis({ lerp: 0.1, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
const scrollToY = (y, d = 0.7, done) => {
  if (lenis) lenis.scrollTo(y, { duration: d, onComplete: done });
  else { window.scrollTo({ top: y, behavior: reduce ? 'auto' : 'smooth' }); if (done) setTimeout(done, d * 1000 + 100); }
};
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const t = $(a.getAttribute('href'));
  if (!t) return;
  e.preventDefault();
  window.__jumping = true;
  const end = () => { window.__jumping = false; };
  if (lenis) lenis.scrollTo(t, { duration: 1.6, onComplete: end });
  else { t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' }); setTimeout(end, 1800); }
}));

if (isTouch) $$('.reels a').forEach(a => a.removeAttribute('target'));

/* ---------------------------------------------------------- cursor */
if (!isTouch) {
  const c = $('.cursor');
  const pos = { x: innerWidth / 2, y: innerHeight / 2 }, cur = { ...pos };
  addEventListener('pointermove', e => { pos.x = e.clientX; pos.y = e.clientY; });
  gsap.ticker.add(() => { cur.x += (pos.x - cur.x) * 0.2; cur.y += (pos.y - cur.y) * 0.2; c.style.transform = `translate(${cur.x}px,${cur.y}px)`; });
  document.addEventListener('pointerover', e => c.classList.toggle('big', !!e.target.closest('a, button, .tilt, .drift figure')));
}

/* ---------------------------------------------------------- hero ink shader */
function heroInk() {
  /* V22: the liquid ink draws an eye. The pupil looks toward the pointer while it is over
     the hero; clicking the pupil makes it dilate until the whole screen is black, holds for
     five seconds, then shrinks back. */
  const canvas = $('.hero__ink');
  const hero = $('.hero');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false }); } catch (e) { return; }
  renderer.setPixelRatio(isTouch ? 0.75 : Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const u = {
    t: { value: 0 }, res: { value: new THREE.Vector2() }, mouse: { value: new THREE.Vector2(0.7, 0.4) }, spread: { value: 0 },
    eyeC: { value: new THREE.Vector2() }, eyeW: { value: 0.24 }, eyeH: { value: 0.12 },
    look: { value: new THREE.Vector2() }, dil: { value: 0 }
  };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      precision highp float;
      varying vec2 vUv; uniform float t; uniform vec2 res; uniform vec2 mouse; uniform float spread;
      uniform vec2 eyeC; uniform float eyeW; uniform float eyeH; uniform vec2 look; uniform float dil;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0., a = .5; for(int i=0;i<6;i++){ v += a*n(p); p = p*2.03 + 17.1; a *= .5; } return v; }
      void main(){
        vec2 uv = vUv; vec2 p = uv; p.x *= res.x/res.y;
        vec2 m = mouse; m.x *= res.x/res.y;

        // the eye, wobbling like wet ink
        vec2 w = vec2(fbm(p*3.2 + t*.16), fbm(p*3.2 - t*.13 + 4.1)) - .5;
        vec2 e = p - eyeC + w*.03;
        float k = clamp(e.x/eyeW, -1., 1.);
        float ly = eyeH * (1. - k*k);
        float edgeX = abs(e.x) - eyeW;
        float inside = smoothstep(.004, -.004, abs(e.y) - ly) * smoothstep(.004, -.004, edgeX);
        float th = mix(.004, .017, 1. - abs(k));
        float lid = smoothstep(th, th*.35, abs(abs(e.y) - ly)) * smoothstep(.02, -.004, edgeX);

        vec2 ic = eyeC + look;
        vec2 d2 = p - ic + w*.022;
        float di = length(d2);
        float ang = atan(d2.y, d2.x);
        float R = eyeH * .86;
        float ring = smoothstep(.009, .003, abs(di - R));
        float fib = fbm(vec2(ang*5.5, di*26. - t*.08));
        float iris = smoothstep(R, R - .004, di) * smoothstep(.5, .72, fib);
        float g = dil*dil*(3. - 2.*dil);
        float rp = mix(R*.44, 2.6, g);
        float wob = (fbm(vec2(ang*2.2 + t*.2, t*.35)) - .5) * (.025 + g*.25);
        float pupil = smoothstep(.006, -.006, di + wob - rp);
        // a small paper-coloured catchlight that disappears as the pupil opens
        float glint = smoothstep(R*.13, R*.09, length(d2 - vec2(-.32, .3)*R)) * (1. - smoothstep(0., .15, dil));
        float clip = mix(inside, 1., smoothstep(.0, .25, dil));
        float eyeInk = max(lid, max(inside*max(ring, iris), pupil*clip));
        eyeInk *= 1. - glint;

        // the ink field around it, kept back from the eye so the eye reads clearly
        vec2 q = vec2(fbm(p*1.6 + t*.035), fbm(p*1.6 - t*.03 + 5.2));
        vec2 r = vec2(fbm(p*2.2 + 3.*q + t*.02 + 1.7), fbm(p*2.2 + 3.*q - t*.025 + 9.2));
        float f = fbm(p*1.4 + 2.6*r);
        vec2 eh = (p - eyeC) / vec2(eyeW*1.7, eyeW*1.1);
        float halo = exp(-dot(eh, eh)*1.6);
        float bias = smoothstep(1.3, -.2, uv.y + (1. - uv.x) * .55) * .3 + spread * .5 - halo*.55;
        float pull = .12 * exp(-length(p - m)*length(p - m)*8.);
        float ink = smoothstep(.77, .81, f + bias + pull);
        float bleed = smoothstep(.62, .81, f + bias + pull) * (1. - ink);
        bleed = max(bleed, smoothstep(.03, .0, abs(abs(e.y) - ly)) * .5 * smoothstep(.04, 0., edgeX));

        vec3 paper = vec3(.937, .914, .875);
        paper -= (h(uv*res + t) - .5) * .035;
        vec3 inkc = vec3(.06, .055, .05);
        vec3 wash = mix(paper, vec3(.2, .19, .18), .16);
        vec3 col = mix(paper, wash, bleed);
        col = mix(col, inkc, max(ink, eyeInk));
        gl_FragColor = vec4(col, 1.);
      }`
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));

  let aspect = 1;
  const place = () => {
    const w = canvas.clientWidth, h = canvas.clientHeight;
    renderer.setSize(w, h, false); u.res.value.set(w, h); aspect = w / h;
    if (aspect >= 1) { u.eyeW.value = Math.min(0.26, aspect * 0.17); u.eyeC.value.set(aspect * 0.68, 0.64); }
    else { u.eyeW.value = aspect * 0.36; u.eyeC.value.set(aspect * 0.5, 0.7); }
    u.eyeH.value = u.eyeW.value * 0.5;
  };
  place(); addEventListener('resize', place);

  // where the pointer is, in the shader's units (height = 1)
  const target = new THREE.Vector2(0.7, 0.4);
  const lookTo = new THREE.Vector2();
  const toEye = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    return new THREE.Vector2((cx - r.left) / r.height, 1 - (cy - r.top) / r.height);
  };
  const aim = (cx, cy) => {
    const pt = toEye(cx, cy).sub(u.eyeC.value);
    const mx = u.eyeW.value * 0.42, my = u.eyeH.value * 0.22;
    lookTo.set(clamp(pt.x * 0.55, -mx, mx), clamp(pt.y * 0.55, -my, my));
  };
  hero.addEventListener('pointermove', e => {
    target.set(e.clientX / innerWidth, 1 - e.clientY / innerHeight);
    aim(e.clientX, e.clientY);
    const over = onPupil(e.clientX, e.clientY);
    canvas.style.cursor = over ? 'pointer' : '';
    const cur = $('.cursor'); if (cur) cur.classList.toggle('big', over);
  });
  hero.addEventListener('pointerleave', () => { lookTo.set(0, 0); });

  // the pupil as a target on screen
  const pupilPx = () => {
    const r = canvas.getBoundingClientRect();
    const c = u.eyeC.value.clone().add(u.look.value);
    return { x: r.left + c.x * r.height, y: r.top + (1 - c.y) * r.height, rad: Math.max(u.eyeH.value * 0.86 * 0.44 * r.height, 30) };
  };
  const onPupil = (x, y) => { const pp = pupilPx(); return Math.hypot(x - pp.x, y - pp.y) <= pp.rad; };

  // dilate, hold the dark for five seconds, then come back
  const veil = document.createElement('div');
  veil.className = 'eye-veil'; veil.setAttribute('aria-hidden', 'true');
  document.body.appendChild(veil);
  let busy = false;
  const stopScroll = e => e.preventDefault();
  const dark = () => {
    if (busy) return;
    busy = true;
    if (lenis) lenis.stop();
    addEventListener('wheel', stopScroll, { passive: false });
    addEventListener('touchmove', stopScroll, { passive: false });
    hero.classList.add('is-dark');
    gsap.timeline({ onComplete: () => {
        busy = false; hero.classList.remove('is-dark');
        if (lenis) lenis.start();
        removeEventListener('wheel', stopScroll); removeEventListener('touchmove', stopScroll);
      } })
      .to(u.dil, { value: 1, duration: 1.6, ease: 'power2.in' })
      .to(veil, { opacity: 1, duration: 0.5, ease: 'none' }, 1.1)
      .to({}, { duration: 5 })
      .to(veil, { opacity: 0, duration: 0.5, ease: 'none' })
      .to(u.dil, { value: 0, duration: 1.6, ease: 'power2.out' }, '<0.1');
  };
  hero.addEventListener('click', e => { if (onPupil(e.clientX, e.clientY)) dark(); });

  let visible = true;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(canvas);
  ScrollTrigger.create({ trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true, onUpdate: s => { u.spread.value = s.progress; } });
  const t0 = performance.now();
  const loop = () => {
    if (visible) {
      u.t.value = reduce ? 8 : (performance.now() - t0) / 1000;
      u.mouse.value.lerp(target, 0.05);
      u.look.value.lerp(lookTo, reduce ? 1 : 0.09);
      renderer.render(scene, cam);
    }
    requestAnimationFrame(loop);
  };
  loop();
}

/* ---------------------------------------------------------- text */
function splitChars(el) {
  const t = el.textContent;
  el.setAttribute('aria-label', t);
  el.innerHTML = t.split(' ').map(w => `<span class="wd" aria-hidden="true">${[...w].map(c => `<span class="ch">${c}</span>`).join('')}</span>`).join(' ');
  return $$('.ch', el);
}
function textFx() {
  $$('[data-split]').forEach(el => {
    const cs = splitChars(el);
    if (reduce) return;
    gsap.from(cs, { yPercent: 110, rotate: 6, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.035,
      scrollTrigger: { trigger: el, start: 'top 85%' } });
  });
  if (reduce) return;
  $$('.pj-meta, .pj-desc > *, .darb-intro figure, .chapter__head > *, .pj-close > .kicker, .pj-close > h3, .pj-close > p, .next')
    .forEach(el => gsap.from(el, { y: 30, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%' } }));
  gsap.from('.outro__title span', { yPercent: 100, opacity: 0, stagger: .12, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.outro', start: 'top 60%' } });
}
function videos() {
  const vio = new IntersectionObserver(es => es.forEach(e => {
    const v = e.target;
    if (e.isIntersecting && !reduce) v.play().catch(() => {}); else v.pause();
  }), { threshold: 0.25 });
  $$('video[data-autoplay]').forEach(v => vio.observe(v));
}

/* ---------------------------------------------------------- stepper
   Pins a block and moves it one step at a time. A small scroll is enough:
   once you leave a resting point by a little, the next step plays in full,
   and when scrolling stops the page settles on that step. */
function stepper(trigger, count, onStep, per) {
  // each step gets a long stretch of scroll (longer on touch, where flicks carry momentum),
  // a step only changes once you are well into the next stretch, and after a change the rest
  // of that gesture is ignored and the page settles back on the step, so nothing is skipped
  per = per || (isTouch ? 1.1 : 0.8);
  const lockMs = isTouch ? 1000 : 700;
  let cur = -1, timer = 0, unlockT = 0, locked = false;
  const go = (i, dir) => { if (i !== cur) { const prev = cur; cur = i; onStep(i, dir, prev); } };
  go(0, 1);
  if (reduce) return;
  if (isTouch) return touchStepper(trigger, count, go, () => cur);
  ScrollTrigger.create({
    trigger, start: 'top top', end: () => '+=' + Math.round(innerHeight * per * (count - 1)), pin: true, invalidateOnRefresh: true,
    onUpdate: s => {
      if (!locked) {
        const f = s.progress * (count - 1);
        let next = cur;
        if (s.direction > 0 && f > cur + 0.3) next = cur + 1;
        else if (s.direction < 0 && f < cur - 0.3) next = cur - 1;
        next = clamp(next, 0, count - 1);
        if (next !== cur) { go(next, next > cur ? 1 : -1); locked = true; clearTimeout(unlockT); unlockT = setTimeout(() => { locked = false; }, lockMs); }
      }
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!s.isActive) return;
        const y = s.start + (s.end - s.start) * cur / (count - 1);
        if (Math.abs(window.scrollY - y) > 2) scrollToY(y, 0.6);
      }, isTouch ? 220 : 140);
    },
    onLeaveBack: () => { locked = false; go(0, -1); },
    onLeave: () => { locked = false; go(count - 1, 1); }
  });
}
/* On phones a flick keeps scrolling after the finger lifts, so scroll distance can't be trusted.
   Instead, when a stepped block reaches the top it holds the page still: each swipe up or down
   moves one step, and a swipe past the first or last step lets the page carry on. */
function touchStepper(trigger, count, go, getCur) {
  let st, held = false, fresh = false, y0 = 0, raf = 0, last = 0;
  const yAt = i => Math.round(st.start + (st.end - st.start) * i / (count - 1));
  const keep = () => {           // pins the scroll position while held, which also stops any flick
    if (!held) return;
    const y = yAt(getCur());
    if (Math.abs(window.scrollY - y) > 1) window.scrollTo(0, y);
    raf = requestAnimationFrame(keep);
  };
  const engage = i => {
    if (held || window.__jumping) return;
    if (window.scrollY > st.end + 40 || window.scrollY < st.start - 40) return;   // jumped past it
    held = window.__held = true; go(i, i ? -1 : 1);
    window.scrollTo(0, yAt(i));
    cancelAnimationFrame(raf); raf = requestAnimationFrame(keep);
  };
  const release = y => {
    held = window.__held = false; cancelAnimationFrame(raf);
    window.scrollTo(0, y);
  };
  addEventListener('touchstart', e => { y0 = e.touches[0].clientY; fresh = held; }, { passive: true });
  addEventListener('touchmove', e => { if (held && e.cancelable) e.preventDefault(); }, { passive: false });
  addEventListener('touchend', e => {
    if (!held || !fresh) return;   // only swipes that start while the block is held count
    const dy = y0 - e.changedTouches[0].clientY;
    if (Math.abs(dy) < 24 || performance.now() - last < 380) return;
    last = performance.now();
    const dir = dy > 0 ? 1 : -1, next = getCur() + dir;
    if (next < 0) return release(yAt(0) - 4);
    if (next > count - 1) return release(yAt(count - 1) + 4);
    go(next, dir);
  }, { passive: true });
  st = ScrollTrigger.create({
    trigger, start: 'top top', end: () => '+=' + Math.round(innerHeight * 0.4 * (count - 1)), pin: true, invalidateOnRefresh: true,
    onEnter: () => engage(0),
    onEnterBack: () => engage(count - 1),
    onLeave: () => { if (!held) go(count - 1, 1); },
    onLeaveBack: () => { if (!held) go(0, -1); }
  });
}
/* Scroll-linked steps: the block is pinned and everything moves exactly with the scroll,
   fast or slow, instead of waiting for a gesture to trigger the next step.
   f runs from 0 to count - 1; each step rests fully visible around its whole number. */
const ease = x => x * x * (3 - 2 * x);
const rest = f => { const i = Math.floor(f), x = f - i; return i + ease(clamp((x - 0.28) / 0.44, 0, 1)); };
function scrubSteps(trigger, count, onF, per) {
  per = per || (isTouch ? 1.0 : 0.9);
  onF(0);
  if (reduce) return;
  $(trigger).classList.add('scrubbed');
  ScrollTrigger.create({
    trigger, start: 'top top', end: () => '+=' + Math.round(innerHeight * per * (count - 1)), pin: true, invalidateOnRefresh: true,
    onUpdate: s => onF(s.progress * (count - 1))
  });
}
// fades each item in and out around its own step: full between -0.3 and 0.3, gone by 0.5
function scrubShow(items, f, shift = 32) {
  items.forEach((el, i) => {
    const d = f - i, o = clamp((0.5 - Math.abs(d)) / 0.2, 0, 1);
    el.style.opacity = o;
    el.style.transform = o >= 1 ? 'none' : `translateY(${(-d * shift * 2).toFixed(1)}px)`;
    el.classList.toggle('on', o > 0.5);
  });
}
const toggleOn = (list, i) => list.forEach((el, j) => el.classList.toggle('on', j === i));

/* ---------------------------------------------------------- Sequoia: 3D box from the dieline */
function sequoiaBox() {
  const canvas = $('.seq-canvas');
  const steps = $$('.seq-pin .steps-text li');
  const state = { rx: 0, tx: 0, ry: -0.55, ty: -0.55, intro: 0 };
  let dirty = true;
  scrubSteps('.seq-pin', 4, f => {
    scrubShow(steps, f);
    const r = rest(f);
    state.tx = -r * Math.PI / 2;
    state.ty = -0.55 + Math.sin(r / 3 * Math.PI) * 0.35;
    dirty = true;
  });

  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  cam.position.set(0, 0, 9.5);
  const tl = new THREE.TextureLoader();
  const tex = f => { const t = tl.load('assets/' + f, () => (dirty = true)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const L = 3.6, s = L / 1139;
  const W = 658 * s, D = 282 * s;
  const cream = new THREE.MeshStandardMaterial({ color: 0xf7f1e3, roughness: 0.72 });
  const m = f => new THREE.MeshStandardMaterial({ map: tex(f), roughness: 0.62 });
  const front = m('box_front.jpg'), side = m('box_side.jpg'), top = m('box_top.jpg'), back = m('box_back.jpg');
  const mats = [cream, cream, side, top, front, back];
  side.map.center.set(0.5, 0.5); side.map.rotation = Math.PI;
  const box = new THREE.Mesh(new THREE.BoxGeometry(L, W, D), mats);
  const pivot = new THREE.Group(); pivot.add(box); scene.add(pivot);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cfbd, 1.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-3, 4, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe7d6, 1.1); rim.position.set(5, -2, -4); scene.add(rim);
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 1 ? 44 : 30; cam.updateProjectionMatrix(); dirty = true; };
  size(); addEventListener('resize', size);
  const mouse = { x: 0, y: 0 };
  canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / r.width - .5; mouse.y = (e.clientY - r.top) / r.height - .5; });
  canvas.addEventListener('pointerleave', () => { mouse.x = mouse.y = 0; });
  if (!reduce) gsap.from(state, { intro: -2, duration: 2, ease: 'expo.out', scrollTrigger: { trigger: '.seq-pin', start: 'top 70%' } });
  let visible = false;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(canvas);
  const loop = () => {
    requestAnimationFrame(loop);
    if (!visible && !dirty) return;
    dirty = false;
    const t = performance.now() / 1000;
    const k = reduce ? 1 : 0.22;
    state.rx += (state.tx - state.rx) * k;
    state.ry += (state.ty - state.ry) * k;
    pivot.rotation.x = state.rx + mouse.y * 0.3;
    pivot.rotation.y = state.ry + state.intro + mouse.x * 0.5;
    pivot.rotation.z = -0.08;
    pivot.position.y = reduce ? 0 : Math.sin(t * 1.1) * 0.06;
    renderer.render(scene, cam);
  };
  loop();
}

/* ---------------------------------------------------------- drifting rows: always moving slowly, scroll speeds them up */
function drift() {
  $$('[data-drift]').forEach(d => {
    const tr = $('.drift__track', d);
    if (reduce) return;
    const kids = [...tr.children];
    const addSet = () => kids.forEach(k => {
      const c = k.cloneNode(true);
      c.setAttribute('aria-hidden', 'true');
      $$('img', c).forEach(i => i.setAttribute('alt', ''));
      tr.appendChild(c);
    });
    addSet();
    let setW = 0, sets = 2;
    const measure = () => {
      setW = tr.children[kids.length].offsetLeft - tr.children[0].offsetLeft;
      while (setW * (sets - 1) < innerWidth * 1.2 && sets < 6) { addSet(); sets++; }
    };
    measure(); addEventListener('resize', measure);
    $$('img', tr).forEach(im => im.addEventListener('load', measure, { once: true }));
    const dir = +d.dataset.drift || 1;
    const base = parseFloat(d.dataset.speed || 0.5);
    let x = 0, vs = 0, lastY = window.scrollY, hover = 1, visible = false;
    new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(d);
    if (!isTouch && d.closest('.pj-sequoia')) {
      d.addEventListener('pointerenter', () => gsap.to({ v: hover }, { v: 0, duration: .6, onUpdate() { hover = this.targets()[0].v; } }));
      d.addEventListener('pointerleave', () => gsap.to({ v: hover }, { v: 1, duration: .6, onUpdate() { hover = this.targets()[0].v; } }));
    }
    gsap.ticker.add(() => {
      const y = window.scrollY, dy = y - lastY; lastY = y;
      vs += (dy - vs) * 0.25;
      if (!visible || !setW) return;
      const r = gsap.ticker.deltaRatio(60);
      x -= (base * hover * r + vs) * dir;
      x = ((x % setW) - setW) % setW;
      tr.style.transform = `translate3d(${x.toFixed(2)}px,0,0)`;
    });
  });
}

/* ---------------------------------------------------------- Rooz: the mark, then the icons, one by one */
function rooz() {
  if (reduce) return;
  const lis = $$('.icons__row li');
  const mm = gsap.matchMedia();
  mm.add('(min-width: 901px)', () => {
    const tl = gsap.timeline({ scrollTrigger: { trigger: '.icons-pin', start: 'top top', end: '+=170%', pin: true, scrub: 0.6 } });
    tl.from('.icons__core', { scale: 0.6, opacity: 0, duration: 0.15, ease: 'power2.out' }, 0);
    lis.forEach((li, i) => {
      const at = 0.12 + i * 0.075;
      tl.from(li, { y: 36, scale: 0.7, opacity: 0, duration: 0.09, ease: 'back.out(1.6)' }, at)
        .fromTo($('img', li), { filter: 'drop-shadow(0 0 0px rgba(166,206,57,0))' },
          { keyframes: [{ filter: 'drop-shadow(0 0 22px rgba(166,206,57,.75))', duration: 0.05 }, { filter: 'drop-shadow(0 0 0px rgba(166,206,57,0))', duration: 0.12 }] }, at + 0.03);
    });
    tl.from('.icons__a', { y: 30, opacity: 0, duration: 0.08 }, 0.7)
      .from('.icons__b', { y: 30, opacity: 0, duration: 0.08 }, 0.8)
      .to({}, { duration: 0.12 });
  });
  mm.add('(max-width: 900px)', () => {
    gsap.from('.icons__core', { scale: 0.7, opacity: 0, duration: 0.8, scrollTrigger: { trigger: '.icons', start: 'top 80%' } });
    gsap.from(lis, { y: 30, scale: 0.8, opacity: 0, duration: 0.6, stagger: 0.08, ease: 'back.out(1.6)', scrollTrigger: { trigger: '.icons__row', start: 'top 85%' } });
    gsap.from('.icons__text p', { y: 30, opacity: 0, duration: 0.8, stagger: 0.2, scrollTrigger: { trigger: '.icons__text', start: 'top 85%' } });
  });
}

/* ---------------------------------------------------------- Darb: rolling years */
function darb() {
  const steps = ['1938', '1948', null, '2025'];
  const texts = $$('.years__text li');
  const years = steps.filter(Boolean);
  const wrap = $('.odo__digits'), word = $('.odo__word');
  // one column per digit; a column only holds a new cell when its digit changes
  const cols = [0, 1, 2, 3].map(j => {
    const cells = [], map = [];
    years.forEach(y => { if (cells[cells.length - 1] !== y[j]) cells.push(y[j]); map.push(cells.length - 1); });
    const el = document.createElement('div');
    el.className = 'odo__col';
    el.innerHTML = cells.map(c => `<span>${c}</span>`).join('');
    wrap.appendChild(el);
    return { el, map, n: cells.length };
  });
  const setYear = (yi, instant) => cols.forEach(c => gsap.to(c.el, { yPercent: -100 * c.map[yi], duration: instant ? 0 : 0.8, ease: 'power3.inOut' }));
  const yIndex = i => years.indexOf(steps[i]);
  gsap.set(word, { yPercent: 100, opacity: 0 });
  // the year and the word never share the slot: the outgoing one leaves first, then the other comes in
  const out = (el, to) => gsap.to(el, { yPercent: to, opacity: 0, duration: 0.36, ease: 'power2.in' });
  const enter = (el, from) => gsap.fromTo(el, { yPercent: from, opacity: 0 }, { yPercent: 0, opacity: 1, duration: 0.55, delay: 0.38, ease: 'power3.out' });
  stepper('.years-pin', steps.length, (i, dir, prev) => {
    toggleOn(texts, i);
    if (prev < 0) { setYear(yIndex(i), true); return; }
    const up = dir > 0 ? -100 : 100, from = -up;
    const wordIn = gsap.getProperty(word, 'opacity') > 0.01, yearFull = gsap.getProperty(wrap, 'opacity') > 0.99 && Math.abs(gsap.getProperty(wrap, 'yPercent')) < 1;
    gsap.killTweensOf([word, wrap]);
    if (steps[i] === null) {
      out(wrap, up);
      enter(word, from);
    } else if (wordIn || !yearFull) {
      out(word, up);
      setYear(yIndex(i), true);
      enter(wrap, from);
    } else {
      setYear(yIndex(i));
    }
  });
}

/* ---------------------------------------------------------- Al-Alamain: the process board, one step at a time */
function alamain() {
  /* The process reads like a notebook: the text scrolls normally, one step at a time, and on
     wide screens the pictures for the step you are reading sit still beside it and swap with
     a single short fade once that step reaches the middle of the screen. Nothing is pinned
     and the scroll is never held, so there is no half-way state to land in. On phones each
     step simply shows its own pictures above its text. */
  const steps = $$('.al-steps > li');
  const stage = $('.al-stage');
  const shown = steps.map((li, i) => {
    const c = $('.frame', li).cloneNode(true);
    c.querySelectorAll('img').forEach(im => { im.alt = ''; im.removeAttribute('loading'); });
    stage.appendChild(c);
    return c;
  });
  let cur = -1;
  const set = i => { if (i === cur) return; cur = i; toggleOn(shown, i); toggleOn(steps, i); };
  set(0);
  steps.forEach((li, i) => ScrollTrigger.create({
    trigger: li, start: 'top 55%', end: 'bottom 55%',
    onToggle: s => { if (s.isActive) set(i); }
  }));
  if (reduce) return;
  steps.forEach(li => { li.classList.add('rise'); ScrollTrigger.create({ trigger: li, start: 'top 85%', once: true, onEnter: () => li.classList.add('seen') }); });
}

/* ---------------------------------------------------------- Wedding: stitch the tatreez */
async function wedding() {
  const cv = $('.stitch'), ctx = cv.getContext('2d');
  const cnt = $('[data-stitches]');
  let grid;
  try { grid = await (await fetch('assets/stitch.json')).json(); } catch (e) { return; }
  const rows = grid.length, cols = grid[0].length;
  const cells = [];
  grid.forEach((r, y) => [...r].forEach((c, x) => { if (c === '1') cells.push([x, y]); }));
  cells.sort((a, b) => (a[1] + (a[0] * 7 % 5) * 0.6) - (b[1] + (b[0] * 7 % 5) * 0.6));
  let cs = 4, drawn = 0;
  const size = () => {
    const r = cv.getBoundingClientRect(), dpr = Math.min(devicePixelRatio, 2);
    cs = Math.min(r.width / cols, r.height / rows);
    cv.width = Math.round(cols * cs * dpr); cv.height = Math.round(rows * cs * dpr);
    cv.style.width = cols * cs + 'px'; cv.style.height = rows * cs + 'px';
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const n = drawn; drawn = 0; ctx.clearRect(0, 0, cv.width, cv.height); draw(n);
  };
  const cross = (x, y) => {
    const p = cs * 0.1, a = x * cs + p, b = y * cs + p, e = cs - 2 * p;
    ctx.beginPath(); ctx.moveTo(a, b); ctx.lineTo(a + e, b + e); ctx.strokeStyle = '#7d161c'; ctx.stroke();
    ctx.beginPath(); ctx.moveTo(a + e, b); ctx.lineTo(a, b + e); ctx.strokeStyle = '#a3262c'; ctx.stroke();
  };
  const draw = n => {
    n = Math.round(clamp(n, 0, cells.length));
    if (n < drawn) { ctx.clearRect(0, 0, cv.width, cv.height); drawn = 0; }
    ctx.lineWidth = Math.max(1, cs * 0.3); ctx.lineCap = 'round';
    for (let i = drawn; i < n; i++) cross(cells[i][0], cells[i][1]);
    drawn = n; cnt.textContent = n.toLocaleString('en');
  };
  size(); addEventListener('resize', size);
  if (reduce) { draw(cells.length); return; }
  // the copy on the left types itself letter by letter on the same scroll as the stitching
  const typed = $$('.stitch-copy h3, .stitch-copy p:not(.stitch-count)').map(el => {
    const text = el.textContent;
    el.textContent = '';
    const chars = [];
    text.split(' ').forEach((w, i, all) => {
      const word = document.createElement('span'); word.className = 'tw';
      [...w].forEach(c => { const ch = document.createElement('span'); ch.className = 'tc'; ch.textContent = c; word.appendChild(ch); chars.push(ch); });
      el.appendChild(word);
      if (i < all.length - 1) el.appendChild(document.createTextNode(' '));
    });
    return { el, chars };
  });
  let shown = -1;
  const type = f => {
    const list = typed.filter(t => t.el.offsetParent !== null).flatMap(t => t.chars);
    const n = Math.round(clamp(f, 0, 1) * list.length);
    if (n === shown) return;
    list.forEach((c, i) => c.classList.toggle('on', i < n));
    shown = n;
  };
  type(0);
  ScrollTrigger.create({ trigger: '.stitch-pin', start: 'top top', end: '+=200%', pin: true, scrub: true,
    onUpdate: s => { draw(s.progress * 1.08 * cells.length); type(s.progress * 1.12); },
    onRefresh: s => { shown = -1; type(s.progress * 1.12); } });
  $$('.tilt').forEach(el => {
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; el.style.transform = `rotateY(${x * 10}deg) rotateX(${-y * 10}deg) scale(1.02)`; });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

/* themes + project nav: created after the pins so their positions include pin spacing */
function themes() {
  // colour and active number are worked out from where the page is, on every frame it moves,
  // instead of from enter/leave events that can be missed during a fast flick or a resize
  const secs = $$('main > section[data-theme]');
  const ids = ['sequoia', 'rooz', 'darb', 'alamain', 'wedding'];
  const links = $$('.pnav a');
  let lastTheme = '', lastNav = -2, queued = false;
  const update = () => {
    queued = false;
    const line = window.innerHeight * 0.55;
    let theme = 'paper', nav = -1;
    for (const sec of secs) {
      const r = sec.getBoundingClientRect();
      if (r.top <= line && r.bottom > line) { theme = sec.dataset.theme; nav = ids.indexOf(sec.id); break; }
    }
    if (theme !== lastTheme) { document.body.dataset.theme = theme; lastTheme = theme; }
    if (nav !== lastNav) { toggleOn(links, nav); document.body.classList.toggle('show-nav', nav >= 0); lastNav = nav; }
  };
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(update); } };
  addEventListener('scroll', queue, { passive: true });
  addEventListener('resize', queue);
  ScrollTrigger.addEventListener('refresh', queue);
  if (lenis) lenis.on('scroll', queue);
  update();
}

/* ---------------------------------------------------------- boot */
noOrphans();
heroInk();
textFx();
videos();
sequoiaBox();
drift();
rooz();
darb();
alamain();
wedding().then(() => { themes(); requestRefresh(); });

loader().then(() => {
  document.body.classList.add('is-ready');
  document.body.classList.remove('is-loading');
  if (!reduce) {
    gsap.from('.hero__title .ln > span', { yPercent: 110, duration: 1.4, ease: 'expo.out', stagger: 0.09, delay: 0.35 });
    gsap.from('.hero__foot', { opacity: 0, y: 20, duration: 1, delay: 1 });
  }
  ScrollTrigger.refresh();
  window.scrollTo(0, 0);
  if (lenis) lenis.scrollTo(0, { immediate: true, force: true });
});
$$('img').forEach(im => im.addEventListener('load', requestRefresh));
window.__st = ScrollTrigger;
