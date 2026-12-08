import * as THREE from 'three';

const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const isTouch = window.matchMedia('(hover: none), (pointer: coarse)').matches;
const gsap = window.gsap;
const ScrollTrigger = window.ScrollTrigger;
gsap.registerPlugin(ScrollTrigger);
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

/* ---------------------------------------------------------- loader */
function loader() {
  const n = $('[data-count]');
  const imgs = $$('img').slice(0, 10);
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
  lenis = new window.Lenis({ lerp: 0.09, smoothWheel: true });
  lenis.on('scroll', ScrollTrigger.update);
  gsap.ticker.add(t => lenis.raf(t * 1000));
  gsap.ticker.lagSmoothing(0);
}
$$('a[href^="#"]').forEach(a => a.addEventListener('click', e => {
  const t = $(a.getAttribute('href'));
  if (!t) return;
  e.preventDefault();
  lenis ? lenis.scrollTo(t, { duration: 1.6 }) : t.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth' });
}));

/* ---------------------------------------------------------- cursor */
if (!isTouch) {
  const c = $('.cursor');
  const pos = { x: innerWidth / 2, y: innerHeight / 2 }, cur = { ...pos };
  addEventListener('pointermove', e => { pos.x = e.clientX; pos.y = e.clientY; });
  gsap.ticker.add(() => { cur.x += (pos.x - cur.x) * 0.2; cur.y += (pos.y - cur.y) * 0.2; c.style.transform = `translate(${cur.x}px,${cur.y}px)`; });
  document.addEventListener('pointerover', e => c.classList.toggle('big', !!e.target.closest('a, button, .tilt, .hrail figure')));
}

/* ---------------------------------------------------------- hero ink shader */
function heroInk() {
  const canvas = $('.hero__ink');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false }); } catch (e) { return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const u = { t: { value: 0 }, res: { value: new THREE.Vector2() }, mouse: { value: new THREE.Vector2(0.7, 0.4) }, spread: { value: 0 } };
  const mat = new THREE.ShaderMaterial({
    uniforms: u,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
    fragmentShader: `
      precision highp float;
      varying vec2 vUv; uniform float t; uniform vec2 res; uniform vec2 mouse; uniform float spread;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
        return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float v = 0., a = .5; for(int i=0;i<6;i++){ v += a*n(p); p = p*2.03 + 17.1; a *= .5; } return v; }
      void main(){
        vec2 uv = vUv; vec2 p = uv; p.x *= res.x/res.y;
        vec2 m = mouse; m.x *= res.x/res.y;
        float d = length(p - m);
        vec2 q = vec2(fbm(p*1.6 + t*.035), fbm(p*1.6 - t*.03 + 5.2));
        vec2 r = vec2(fbm(p*2.2 + 3.*q + t*.02 + 1.7), fbm(p*2.2 + 3.*q - t*.025 + 9.2));
        float f = fbm(p*1.4 + 2.6*r);
        float bias = smoothstep(1.3, -.2, uv.y + (1. - uv.x) * .55) * .38 + spread * .5;
        float pull = .14 * exp(-d*d*8.);
        float ink = smoothstep(.77, .81, f + bias + pull);
        float bleed = smoothstep(.62, .81, f + bias + pull) * (1. - ink);
        vec3 paper = vec3(.937, .914, .875);
        paper -= (h(uv*res + t) - .5) * .035;
        vec3 inkc = vec3(.06, .055, .05);
        vec3 wash = mix(paper, vec3(.34, .07, .1), .16);
        vec3 col = mix(paper, wash, bleed);
        col = mix(col, inkc, ink);
        gl_FragColor = vec4(col, 1.);
      }`
  });
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat));
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); u.res.value.set(w, h); };
  size(); addEventListener('resize', size);
  const target = new THREE.Vector2(0.7, 0.4);
  addEventListener('pointermove', e => target.set(e.clientX / innerWidth, 1 - e.clientY / innerHeight));
  let visible = true;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(canvas);
  ScrollTrigger.create({ trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true, onUpdate: s => { u.spread.value = s.progress; } });
  const t0 = performance.now();
  const loop = () => {
    if (visible) {
      u.t.value = reduce ? 8 : (performance.now() - t0) / 1000;
      u.mouse.value.lerp(target, 0.05);
      renderer.render(scene, cam);
    }
    if (!reduce) requestAnimationFrame(loop);
  };
  loop();
}

/* ---------------------------------------------------------- text splitting */
function splitWords(el) {
  el.innerHTML = el.textContent.trim().split(/\s+/).map(w => `<span class="w">${w}</span>`).join(' ');
  return $$('.w', el);
}
function splitChars(el) {
  const t = el.textContent;
  el.setAttribute('aria-label', t);
  el.innerHTML = t.split(' ').map(w => `<span class="wd" aria-hidden="true">${[...w].map(c => `<span class="ch">${c}</span>`).join('')}</span>`).join(' ');
  return $$('.ch', el);
}

function textFx() {
  $$('[data-words]').forEach(el => {
    const ws = splitWords(el);
    if (reduce) return;
    ScrollTrigger.create({
      trigger: el, start: 'top 80%', end: 'bottom 45%', scrub: true,
      onUpdate: s => { const k = Math.floor(s.progress * ws.length * 1.02); ws.forEach((w, i) => w.classList.toggle('lit', i < k)); }
    });
  });
  $$('[data-split]').forEach(el => {
    const cs = splitChars(el);
    if (reduce) return;
    gsap.from(cs, { yPercent: 110, rotate: 6, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.035,
      scrollTrigger: { trigger: el, start: 'top 85%' } });
  });
  if (!reduce) {
    $$('.st-line, .st-num').forEach(el => gsap.from(el, { y: 30, opacity: 0, duration: 1, ease: 'power3.out', scrollTrigger: { trigger: el, start: 'top 90%' } }));
    gsap.from('.outro__title span', { yPercent: 100, opacity: 0, stagger: .12, duration: 1.2, ease: 'expo.out', scrollTrigger: { trigger: '.outro', start: 'top 60%' } });
  }
}

/* ---------------------------------------------------------- parallax + reveals + video */
function parallax() {
  if (reduce) return;
  $$('.par').forEach(el => {
    const sp = parseFloat(el.dataset.speed || 0);
    gsap.fromTo(el, { yPercent: sp * -100 }, { yPercent: sp * 100, ease: 'none', scrollTrigger: { trigger: el, start: 'top bottom', end: 'bottom top', scrub: true } });
  });
}
function reveals() {
  const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { threshold: 0.2 });
  $$('.reveal-clip').forEach(el => io.observe(el));
  const vio = new IntersectionObserver(es => es.forEach(e => {
    const v = e.target;
    if (e.isIntersecting && !reduce) v.play().catch(() => {}); else v.pause();
  }), { threshold: 0.25 });
  $$('video[data-autoplay]').forEach(v => vio.observe(v));
}

/* ---------------------------------------------------------- Sequoia: 3D box from the dieline */
function sequoiaBox() {
  const canvas = $('.seq-canvas');
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { return; }
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 100);
  cam.position.set(0, 0, 9.5);
  const loader = new THREE.TextureLoader();
  const tex = f => { const t = loader.load('assets/' + f, () => (dirty = true)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; };
  const L = 3.6, s = L / 1139;
  const W = 658 * s, D = 282 * s;
  const cream = new THREE.MeshStandardMaterial({ color: 0xf7f1e3, roughness: 0.72 });
  const m = f => new THREE.MeshStandardMaterial({ map: tex(f), roughness: 0.62 });
  const front = m('box_front.jpg'), side = m('box_side.jpg'), top = m('box_top.jpg'), back = m('box_back.jpg');
  // faces: +x, -x, +y, -y, +z, -z. The strip wraps around the long (x) axis: side above the front, list below it.
  const mats = [cream, cream, side, top, front, back];
  // orient the strip textures so the wrap is continuous
  side.map.center.set(0.5, 0.5); side.map.rotation = Math.PI;
  const box = new THREE.Mesh(new THREE.BoxGeometry(L, W, D), mats);
  const pivot = new THREE.Group(); pivot.add(box); scene.add(pivot);
  scene.add(new THREE.HemisphereLight(0xffffff, 0xd9cfbd, 1.9));
  const key = new THREE.DirectionalLight(0xffffff, 1.5); key.position.set(-3, 4, 6); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffe7d6, 1.1); rim.position.set(5, -2, -4); scene.add(rim);

  let dirty = true;
  const size = () => { const w = canvas.clientWidth, h = canvas.clientHeight; renderer.setSize(w, h, false); cam.aspect = w / h; cam.fov = w / h < 1 ? 44 : 30; cam.updateProjectionMatrix(); dirty = true; };
  size(); addEventListener('resize', size);

  const state = { p: 0, rx: 0, ry: -0.55, tx: 0, ty: 0 };
  const mouse = { x: 0, y: 0 };
  canvas.addEventListener('pointermove', e => { const r = canvas.getBoundingClientRect(); mouse.x = (e.clientX - r.left) / r.width - .5; mouse.y = (e.clientY - r.top) / r.height - .5; });
  canvas.addEventListener('pointerleave', () => { mouse.x = mouse.y = 0; });
  const steps = $$('.seq-steps li');
  const setP = p => {
    state.p = p;
    // four resting faces: front, list (-y), back, side (+y); ease between them with a held plateau at each
    const seg = p * 3, k = Math.floor(seg), f = seg - k;
    const eased = k + gsap.parseEase('power2.inOut')(clamp((f - 0.25) / 0.5, 0, 1));
    state.tx = -eased * Math.PI / 2;
    state.ty = -0.55 + Math.sin(p * Math.PI) * 0.35;
    const idx = clamp(Math.round(seg), 0, 3);
    steps.forEach((li, i) => li.classList.toggle('on', i === idx));
    dirty = true;
  };
  window.__seq = setP;
  if (!reduce) {
    ScrollTrigger.create({ trigger: '.seq-pin', start: 'top top', end: '+=300%', pin: true, scrub: true, onUpdate: s => setP(s.progress) });
    gsap.from(state, { ry: -2.6, duration: 2, ease: 'expo.out', scrollTrigger: { trigger: '.seq-pin', start: 'top 70%' }, onUpdate: () => (dirty = true) });
  } else { setP(0); }
  let visible = false;
  new IntersectionObserver(([en]) => { visible = en.isIntersecting; }).observe(canvas);
  const loop = () => {
    requestAnimationFrame(loop);
    if (!visible) return;
    const t = performance.now() / 1000;
    state.rx += (state.tx - state.rx) * 0.12;
    const ry = state.ry + (state.ty + 0.55) + mouse.x * 0.5;
    pivot.rotation.x = state.rx + mouse.y * 0.3;
    pivot.rotation.y = ry;
    pivot.rotation.z = -0.08;
    pivot.position.y = reduce ? 0 : Math.sin(t * 1.1) * 0.06;
    renderer.render(scene, cam);
  };
  loop();
}

/* ---------------------------------------------------------- Sequoia: range rail */
function rails() {
  $$('[data-hrail]').forEach(r => {
    const tr = $('.hrail__track', r);
    if (reduce) { r.style.overflowX = 'auto'; return; }
    gsap.to(tr, { x: () => -(tr.scrollWidth - innerWidth) * 0.9, ease: 'none',
      scrollTrigger: { trigger: r, start: 'top 85%', end: 'bottom 10%', scrub: true, invalidateOnRefresh: true } });
  });
}

/* ---------------------------------------------------------- Rooz: orbit + marquee */
function rooz() {
  const ring = $('.orbit__ring');
  const figs = $$('figure', ring);
  figs.forEach((f, i) => f.style.setProperty('--a', (i / figs.length) * 360 + 'deg'));
  const ta = $('.orbit-text__a'), tb = $('.orbit-text__b');
  if (reduce) return;
  const tl = gsap.timeline({ scrollTrigger: { trigger: '.orbit-pin', start: 'top top', end: '+=220%', pin: true, scrub: 1 } });
  tl.fromTo(ring, { '--rz': '0deg' }, { '--rz': '300deg', ease: 'none', duration: 1 }, 0)
    .fromTo('.orbit__core', { scale: 0.55, rotate: -30 }, { scale: 1, rotate: 0, ease: 'power2.out', duration: 0.5 }, 0)
    .fromTo(ring, { opacity: 0, scale: 0.6 }, { opacity: 1, scale: 1, duration: 0.35 }, 0.05)
    .fromTo(ta, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.15 }, 0.15)
    .to(ta, { opacity: 0.25, duration: 0.1 }, 0.55)
    .fromTo(tb, { opacity: 0, y: 30 }, { opacity: 1, y: 0, duration: 0.15 }, 0.55);
  $$('.marquee__row').forEach(row => {
    const dir = +row.dataset.dir;
    gsap.fromTo(row, { xPercent: dir > 0 ? 0 : -30 }, { xPercent: dir > 0 ? -30 : 0, ease: 'none',
      scrollTrigger: { trigger: '.marquee', start: 'top bottom', end: 'bottom top', scrub: true } });
  });
  const skew = gsap.quickTo('.marquee', 'skewX', { duration: 0.4, ease: 'power3' });
  ScrollTrigger.create({ trigger: '.marquee', start: 'top bottom', end: 'bottom top', onUpdate: s => skew(clamp(s.getVelocity() / -300, -8, 8)) });
}

/* ---------------------------------------------------------- Darb: horizontal timeline */
function darb() {
  if (reduce) return;
  const track = $('.htrack'), pin = $('.htrack-pin');
  const dist = () => track.scrollWidth - innerWidth;
  const tw = gsap.to(track, { x: () => -dist(), ease: 'none',
    scrollTrigger: { trigger: pin, start: 'top top', end: () => '+=' + dist(), pin: true, scrub: 1, invalidateOnRefresh: true,
      onUpdate: s => $('.htrack-bar').style.setProperty('--p', s.progress.toFixed(4)) } });
  $$('.tl__y').forEach(y => gsap.from(y, { opacity: 0.15, ease: 'none',
    scrollTrigger: { trigger: y, containerAnimation: tw, start: 'left 85%', end: 'left 45%', scrub: true } }));
}

/* ---------------------------------------------------------- Al-Alamain */
function alamain() {
  const caps = $$('.bridge-cap li');
  const fs = $$('.fan figure');
  gsap.set(fs, { xPercent: -50, yPercent: -50 });
  if (reduce) { gsap.set('.bridge__c', { opacity: 1, scale: 1 }); gsap.set(fs, { rotate: i => [-10, 0, 10][i], x: i => [-1, 0, 1][i] * Math.min(innerWidth * 0.16, 240) }); return; }
  const tl = gsap.timeline({ scrollTrigger: { trigger: '.bridge-pin', start: 'top top', end: '+=240%', pin: true, scrub: 1,
    onUpdate: s => { const i = s.progress < 0.33 ? 0 : s.progress < 0.62 ? 1 : 2; caps.forEach((c, j) => c.classList.toggle('on', j === i)); } } });
  tl.to('.bridge__a', { scale: 1.06, duration: 1, ease: 'none' }, 0)
    .to('.bridge__b', { clipPath: 'inset(0 0% 0 0)', duration: 0.5, ease: 'power2.inOut' }, 0.2)
    .to('.bridge__c', { opacity: 1, scale: 1, duration: 0.35, ease: 'power2.out' }, 0.62);
  gsap.fromTo(fs, { rotate: 0, x: 0 },
    { rotate: i => [-14, 0, 14][i], x: i => [-1, 0, 1][i] * Math.min(innerWidth * 0.16, 240), ease: 'power2.out',
      scrollTrigger: { trigger: '.fan', start: 'top 80%', end: 'center 45%', scrub: 1 } });
  const img = $('.board img');
  gsap.fromTo(img, { x: () => -(img.offsetWidth - innerWidth) }, { x: 0, ease: 'none',
    scrollTrigger: { trigger: '.board-pin', start: 'top top', end: '+=200%', pin: true, scrub: 1, invalidateOnRefresh: true } });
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
  // stitch from the top down, a few rows at a time, with a little looseness like a hand would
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
  ScrollTrigger.create({ trigger: '.stitch-pin', start: 'top top', end: '+=260%', pin: true, scrub: true, onUpdate: s => draw(s.progress * 1.08 * cells.length) });
  $$('.tilt').forEach(el => {
    el.addEventListener('pointermove', e => { const r = el.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5; el.style.transform = `rotateY(${x * 10}deg) rotateX(${-y * 10}deg) scale(1.02)`; });
    el.addEventListener('pointerleave', () => { el.style.transform = ''; });
  });
}

/* themes + path nav: created after the pins so their positions include pin spacing */
function themes() {
$$('[data-theme]').forEach(sec => {
  ScrollTrigger.create({
    trigger: sec, start: 'top 55%', end: 'bottom 55%',
    onToggle: s => { if (s.isActive) document.body.dataset.theme = sec.dataset.theme; }
  });
});
document.body.dataset.theme = 'paper';
const navLinks = $$('.path a');
const stations = ['#sequoia', '#rooz', '#darb', '#alamain', '#wedding'].map(s => $(s));
ScrollTrigger.create({
  trigger: '#sequoia', endTrigger: '#wedding', start: 'top 60%', end: 'bottom 60%',
  onUpdate: s => $('.path').style.setProperty('--p', s.progress.toFixed(4)),
  onToggle: s => document.body.classList.toggle('show-path', s.isActive)
});
stations.forEach((st, i) => ScrollTrigger.create({
  trigger: st, start: 'top 60%', end: 'bottom 60%',
  onToggle: s => { if (s.isActive) navLinks.forEach((a, j) => a.classList.toggle('on', j === i)); }
}));

}

/* ---------------------------------------------------------- boot */
heroInk();
textFx();
parallax();
reveals();
sequoiaBox();
rails();
rooz();
darb();
alamain();
wedding().then(() => { themes(); ScrollTrigger.refresh(); });

loader().then(() => {
  document.body.classList.add('is-ready');
  document.body.classList.remove('is-loading');
  if (!reduce) {
    gsap.from('.hero__title .ln > span', { yPercent: 110, duration: 1.4, ease: 'expo.out', stagger: 0.09, delay: 0.35 });
    gsap.from('.hero__ar', { opacity: 0, scale: 1.08, duration: 2.4, ease: 'power2.out', delay: 0.2 });
    gsap.from('.hero__foot', { opacity: 0, y: 20, duration: 1, delay: 1 });
  }
  ScrollTrigger.refresh();
});
addEventListener('load', () => ScrollTrigger.refresh());
let rt;
$$('img').forEach(im => im.addEventListener('load', () => { clearTimeout(rt); rt = setTimeout(() => ScrollTrigger.refresh(), 200); }));
