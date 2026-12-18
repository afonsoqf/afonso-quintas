import { SCENES, CONTACT, PRELOAD_ORDER } from './scenes.js';
import { idleView, project, clamp, lerp, sstep, PARALLAX, slideLayout, quadMatrix, BEZEL } from './view.js';
import { cvViewer, portfolioViewer } from './docs.js';
import { emailMenu } from './email.js';

const gsap = window.gsap;
const $ = (s) => document.querySelector(s);
const el = {
  canvas: $('#stage'), hit: $('#hit'), fallback: $('#fallback'), hotspots: $('#hotspots'),
  back: $('#back'), caption: $('#caption'), kicker: $('#caption .kicker'), title: $('#caption .title'),
  loader: $('#loader'), fill: $('#loader .fill'), pct: $('#loader .pct'), msg: $('#loader .msg'),
  placeholder: $('#placeholder'), phTitle: $('#placeholder .ph-title'), live: $('#live'), hint: $('#hint'),
  desc: $('meta[name="description"]')
};
const viewers = {
  cv: cvViewer($('#cvview'), CONTACT.cv),
  portfolio: portfolioViewer($('#pfview'), CONTACT.portfolio)
};

const mq = matchMedia('(prefers-reduced-motion: reduce)');
let reduced = mq.matches;
if (mq.addEventListener) mq.addEventListener('change', (e) => { reduced = e.matches; });
const coarse = matchMedia('(pointer: coarse)').matches;

const S = {
  route: null,   // scene in the address bar
  shown: null,   // built scene currently drawn
  time: 0, last: performance.now(),
  par: { x: 0, y: 0 }, parT: { x: 0, y: 0 },
  pan: {}, intro: null, trans: null, tween: null, dim: { v: 0 },
  keyboard: false, hs: [], layerA: null, mode: 'webgl', hintDone: false
};

let stage = null;

// ---------------------------------------------------------------- camera moves
// p goes 0 -> 1 over the move; "Go Back" plays the same move backwards, faster.
const MOVES = {
  'moon>povoa': { a: 'moon', b: 'povoa', dur: 2.3, back: 1.45, fn: moonToPovoa },
  'povoa>office': { a: 'povoa', b: 'office', dur: 2.4, back: 1.5, fn: povoaToOffice },
  'office>desk': { a: 'office', b: 'desk', dur: 2.0, back: 1.3, fn: officeToDesk },
  'office>space': { a: 'office', b: 'space', dur: 2.5, back: 1.55, fn: officeToSpace },
  'desk>cv': { a: 'desk', b: 'cv', dur: 1.5, back: 1.0, fn: leanIn },
  'desk>portfolio': { a: 'desk', b: 'portfolio', dur: 1.6, back: 1.05, fn: leanIn }
};

const easeIO = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOut = (t) => 1 - Math.pow(1 - t, 3);

// Dive towards the fortress and into its courtyard, then a warm light dissolves into the office.
function povoaToOffice(p, A, B, g) {
  const T = p * 2.4;
  const a = clamp(T / 1.45, 0, 1);
  const e = Math.pow(a, 2.3);
  const toFort = sstep(0, 0.7, a);
  A.view.cx = lerp(A.view.cx, 0.455, toFort);
  A.view.cy = lerp(A.view.cy, 0.635, toFort);
  A.view.zoom *= lerp(1, 7.5, e);
  A.view.roll = 0.05 * sstep(0.2, 1, a);
  A.fx.blur = sstep(0.3, 1, a);
  A.par.x *= 1 - a; A.par.y *= 1 - a;
  const glow = sstep(0.95, 1.4, T) * (1 - sstep(1.55, 2.2, T));
  g.flash = [1.0, 0.86, 0.64, 0.97 * glow];
  g.mix = sstep(1.38, 1.46, T);
  const b = clamp((T - 1.4) / 1.0, 0, 1);
  const eb = easeOut(b);
  B.view.cx = lerp(0.5, B.view.cx, eb);
  B.view.cy = lerp(0.5, B.view.cy, eb);
  B.view.zoom *= lerp(1.32, 1, eb);
  B.fx.blur = 0.6 * (1 - sstep(0, 0.7, b));
  B.par.x *= eb; B.par.y *= eb;
  g.vig = 0.26 + 0.25 * sstep(0.3, 1.2, T) * (1 - sstep(1.6, 2.4, T));
}

// Walk forward to the chair and settle at the desk, still facing the window.
function officeToDesk(p, A, B, g) {
  const T = p * 2.0;
  const a = clamp(T / 1.3, 0, 1);
  const e = easeIO(a);
  A.view.cx = lerp(A.view.cx, 0.5, e);
  A.view.cy = lerp(A.view.cy, 0.55, e);
  A.view.zoom *= lerp(1, 2.7, Math.pow(a, 1.6));
  A.fx.blur = 0.8 * sstep(0.35, 1, a);
  A.par.x *= 1 - a; A.par.y *= 1 - a;
  g.mix = sstep(1.08, 1.34, T);
  const b = clamp((T - 0.95) / 1.05, 0, 1);
  const eb = easeOut(b);
  B.view.cy = lerp(B.view.cy + 0.05, B.view.cy, eb);
  B.view.zoom *= lerp(1.28, 1, eb);
  B.fx.blur = 0.7 * (1 - sstep(0.1, 0.6, b));
  B.par.x *= eb; B.par.y *= eb;
  g.vig = 0.26 + 0.18 * Math.sin(Math.PI * clamp(T / 2.0, 0, 1));
  g.flash = [1.0, 0.95, 0.86, 0.22 * sstep(0.95, 1.2, T) * (1 - sstep(1.25, 1.55, T))];
}

// Through the window into the sky, which darkens into space.
function officeToSpace(p, A, B, g) {
  const T = p * 2.5;
  const a = clamp(T / 1.35, 0, 1);
  const e = Math.pow(a, 2.1);
  const toSky = sstep(0, 0.6, a);
  A.view.cx = lerp(A.view.cx, 0.60, toSky);
  A.view.cy = lerp(A.view.cy, 0.24, toSky);
  A.view.zoom *= lerp(1, 6.5, e);
  A.fx.blur = sstep(0.3, 1, a);
  A.par.x *= 1 - a; A.par.y *= 1 - a;
  const dark = sstep(1.15, 1.6, T);
  const amount = sstep(0.75, 1.2, T) * (1 - sstep(1.65, 2.4, T));
  g.flash = [lerp(0.80, 0.0, dark), lerp(0.88, 0.0, dark), lerp(1.0, 0.01, dark), amount];
  g.mix = sstep(1.5, 1.6, T);
  const b = clamp((T - 1.55) / 0.95, 0, 1);
  const eb = easeOut(b);
  B.view.cy = lerp(B.view.cy - 0.06, B.view.cy, eb);
  B.view.zoom *= lerp(1.35, 1, eb);
  B.par.x *= eb; B.par.y *= eb;
  g.vig = 0.26 + 0.3 * sstep(0.4, 1.3, T) * (1 - sstep(1.8, 2.5, T));
}

// Lean in to the paper or the laptop: the same photograph, a closer view.
function leanIn(p, A, B, g) {
  const e = easeIO(p);
  A.view.cx = lerp(A.view.cx, B.view.cx, e);
  A.view.cy = lerp(A.view.cy, B.view.cy, e);
  A.view.zoom = Math.exp(lerp(Math.log(A.view.zoom), Math.log(B.view.zoom), e));
  A.par.x = lerp(A.par.x, 0, e); A.par.y = lerp(A.par.y, 0, e);
  A.focal = lerp(A.focal, B.focal, e);
  // a little blur on the way; a close-up that blurs its background does so only once its own content covers the photo
  A.fx.blur = Math.max(0.25 * Math.sin(Math.PI * p), B.fx.blur * sstep(0.8, 1, p));
  g.mix = 0;
  const dim = SCENES[B.key].dim || 0;
  g.fade = dim * sstep(0.55, 1, p);
}

function moonToPovoa(p, A, B, g) {
  const T = p * 2.3;
  // 1. Lift off the Moon and fly towards the Earth.
  const a1 = clamp(T / 1.08, 0, 1);
  const e1 = Math.pow(a1, 2.2);
  const geo = SCENES.moon.geo;
  const toEarth = sstep(0, 0.75, a1);
  A.view.cx = lerp(A.view.cx, geo.earthX, toEarth);
  A.view.cy = lerp(A.view.cy, geo.earthY - 0.03, toEarth);
  A.view.zoom *= lerp(1, 3.6, e1);
  A.fx.drop = 0.16 * a1 * a1 * a1;
  A.fx.gzoom = 0.3 * e1;
  A.fx.blur = sstep(0.25, 1, a1);
  A.par.x *= 1 - a1; A.par.y *= 1 - a1;
  // 2. Atmosphere glow, then through the clouds.
  g.flash = [0.70, 0.84, 1.0, 0.78 * sstep(0.5, 0.98, T) * (1 - sstep(1.0, 1.35, T))];
  g.cloud = sstep(0.62, 0.98, T) * (1 - sstep(1.4, 2.05, T));
  g.cloudT = T * 0.42 + T * T * 0.1;
  g.warm = sstep(1.05, 1.7, T);
  g.mix = sstep(1.0, 1.14, T);
  // 3. Come out above Póvoa, banking gently down onto the city.
  const b = clamp((T - 1.0) / 1.3, 0, 1);
  const eb = 1 - Math.pow(1 - b, 3);
  B.view.cx = lerp(0.47, B.view.cx, eb);
  B.view.cy = lerp(0.64, B.view.cy, eb);
  B.view.zoom *= lerp(1.8, 1, eb);
  B.view.roll = lerp(-0.09, 0, eb);
  B.fx.blur = 0.8 * (1 - sstep(0, 0.6, b));
  B.par.x *= eb; B.par.y *= eb;
  g.vig = 0.26 + 0.3 * sstep(0.3, 1.0, T) * (1 - sstep(1.5, 2.3, T));
}

// ---------------------------------------------------------------- assets
const assets = {};
const loading = {};

function pickVersion(sc) {
  const v = idleView(sc, innerWidth, innerHeight);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const needW = innerWidth * dpr * v.zoom / v.vis.x; // image pixels across the screen
  return needW <= sc.img.smallW * 1.05 ? sc.img.small : sc.img.full;
}

function loadImage(url, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('GET', url);
    xhr.responseType = 'blob';
    xhr.onprogress = (e) => { if (e.lengthComputable && onProgress) onProgress(e.loaded, e.total); };
    xhr.onload = () => {
      if (xhr.status >= 400) { reject(new Error(url + ' ' + xhr.status)); return; }
      const img = new Image();
      img.alt = '';
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('decode ' + url));
      img.src = URL.createObjectURL(xhr.response);
    };
    xhr.onerror = () => reject(new Error('network ' + url));
    xhr.send();
  });
}

function depthReader(img) {
  const c = document.createElement('canvas');
  c.width = img.naturalWidth; c.height = img.naturalHeight;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(img, 0, 0);
  return (x, y) => ctx.getImageData(Math.round(x * (c.width - 1)), Math.round(y * (c.height - 1)), 1, 1).data[0] / 255;
}

function loadScene(key, onProgress) {
  if (loading[key]) return loading[key];
  const sc = SCENES[key];
  if (sc.base) {
    // close-ups reuse the photograph of their base scene
    loading[key] = loadScene(sc.base, onProgress).then((base) => {
      assets[key] = base;
      if (stage) stage.alias(key, sc.base);
      else addFallbackImage(key, base.color.cloneNode());
      return base;
    });
    loading[key].catch(() => { delete loading[key]; });
    return loading[key];
  }
  let a = 0, b = 0, c = 0, ta = 500e3, tb = 250e3, tc = sc.img.sprite ? 40e3 : 0;
  const report = () => onProgress && onProgress((a + b + c) / (ta + tb + tc));
  loading[key] = Promise.all([
    loadImage(pickVersion(sc), (l, t) => { a = l; ta = t; report(); }),
    loadImage(sc.img.data, (l, t) => { b = l; tb = t; report(); }),
    sc.img.sprite ? loadImage(sc.img.sprite, (l, t) => { c = l; tc = t; report(); }) : null
  ]).then(([color, data, sprite]) => {
    assets[key] = { color, data, sprite, depth: depthReader(data) };
    if (stage) {
      stage.addScene(sc, color, data);
      if (sprite) stage.addSprite(sc, sprite);
    } else addFallbackImage(key, color, sprite);
    return assets[key];
  });
  loading[key].catch(() => { delete loading[key]; });
  return loading[key];
}

function preloadRest() {
  // the scenes next to the current one first, then the rest in story order
  const near = S.route ? [SCENES[S.route].parent, ...Object.keys(SCENES).filter((k) => SCENES[k].parent === S.route)] : [];
  const order = [...near, ...PRELOAD_ORDER].filter((k, i, arr) => k && SCENES[k].built && !SCENES[k].base && arr.indexOf(k) === i && !loading[k]);
  order.reduce((pr, k) => pr.then(() => loadScene(k)).catch(() => {}), Promise.resolve());
}

// ---------------------------------------------------------------- layers
function idleLayer(key) {
  const sc = SCENES[key];
  const view = idleView(sc, innerWidth, innerHeight, S.pan[key]);
  let px = S.par.x, py = S.par.y;
  if (coarse) { px += Math.sin(S.time * 0.21) * PARALLAX * 0.35; py += Math.sin(S.time * 0.17 + 1.3) * PARALLAX * 0.22; }
  if (reduced || S.mode !== 'webgl') { px = 0; py = 0; }
  return { key, view, par: { x: px, y: py }, focal: sc.focal, life: reduced ? 0 : 1, fx: { blur: sc.blur || 0, drop: 0, gzoom: 0 } };
}

function renderWebGL() {
  const g = { mix: 0, cloud: 0, cloudT: 0, warm: 0, flash: [0.66, 0.84, 1, 0], fade: 0, vig: 0.26 };
  const T = S.trans;
  let A, B = null;
  if (T && T.mv) {
    A = idleLayer(T.mv.a); B = idleLayer(T.mv.b);
    T.mv.fn(T.p, A, B, g);
  } else if (T && T.fade) {
    A = idleLayer(T.from); B = idleLayer(T.to);
    g.mix = sstep(0, 1, T.p);
  } else if (S.shown) {
    A = idleLayer(S.shown);
  } else return;
  if (S.intro) {
    const e = 1 - Math.pow(1 - S.intro.p, 3);
    if (!reduced) A.view.zoom *= lerp(1.16, 1, e);
    g.fade = 1 - sstep(0, 0.55, S.intro.p);
  }
  g.fade = Math.max(g.fade, S.dim.v);
  stage.setLayer('A', A);
  if (B) stage.setLayer('B', B);
  const u = stage.u;
  u.uTime.value = S.time;
  u.uMix.value = g.mix;
  u.uCloud.value.set(g.cloud, g.cloudT, g.warm, 0);
  u.uFlash.value.set(g.flash[0], g.flash[1], g.flash[2], g.flash[3]);
  u.uFade.value = g.fade;
  u.uVig.value = g.vig;
  stage.render();
  S.layerA = T ? null : A;
  S.moveLayer = T && T.mv ? A : null;
}

// Still-image fallback when 3D is not available.
function addFallbackImage(key, img, sprite) {
  img.className = 'fb-img';
  img.dataset.key = key;
  el.fallback.appendChild(img);
  // the space scene's photo has the shirt removed: put the shirt back on top as a still image
  if (sprite) {
    sprite.className = 'fb-img fb-sprite';
    sprite.dataset.key = key;
    sprite.dataset.sprite = '1';
    el.fallback.appendChild(sprite);
  }
}
function renderStatic() {
  const keys = S.trans ? [S.trans.from, S.trans.to] : [S.shown];
  for (const img of el.fallback.children) {
    const key = img.dataset.key;
    const on = keys.includes(key);
    img.classList.toggle('on', on);
    img.style.zIndex = S.trans && key === S.trans.to ? 2 : 1;
    if (!on) continue;
    const sc = SCENES[key];
    const v = idleView(sc, innerWidth, innerHeight, S.pan[key]);
    const w = innerWidth * v.zoom / v.vis.x, h = innerHeight * v.zoom / v.vis.y;
    let x = innerWidth / 2 - v.cx * w, y = innerHeight / 2 - v.cy * h, iw = w, ih = h;
    if (img.dataset.sprite) { const b = sc.sprite; x += b.x * w; y += b.y * h; iw = b.w * w; ih = b.h * h; }
    img.style.width = iw + 'px'; img.style.height = ih + 'px';
    img.style.transform = `translate3d(${x}px, ${y}px, 0)`;
  }
  el.fallback.style.opacity = String(1 - S.dim.v);
  const blurPx = !S.trans && SCENES[S.shown].blur ? 7 : 0;
  el.fallback.style.filter = blurPx ? `blur(${blurPx}px)` : '';
  S.layerA = S.trans ? null : idleLayer(S.shown);
}

// ---------------------------------------------------------------- buttons
function buildHotspots(key) {
  el.hotspots.textContent = '';
  S.hs = [];
  const sc = SCENES[key];
  if (!sc.built || !sc.buttons) return;
  sc.buttons.forEach((b, i) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hs';
    btn.style.setProperty('--i', i);
    btn.innerHTML = '<span class="hs-marker" aria-hidden="true"><span class="hs-orbit"></span><span class="hs-ring"></span><span class="hs-core"></span></span>' +
      '<span class="hs-label"><span class="hs-text"></span><svg class="hs-arrow" viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8h9M8.5 4.5 12 8l-3.5 3.5" fill="none" stroke="currentColor" stroke-width="1.8"/></svg></span>';
    btn.querySelector('.hs-text').textContent = b.label;
    btn.addEventListener('click', () => onHotspot(b, btn));
    el.hotspots.appendChild(btn);
    const depth = b.depth != null ? b.depth : (assets[key] ? assets[key].depth(b.x, b.y) : sc.focal);
    S.hs.push({ b, el: btn, depth });
  });
  updateHotspots();
  requestAnimationFrame(() => requestAnimationFrame(() => S.hs.forEach((h) => h.el.classList.add('on'))));
}

function updateHotspots() {
  const L = S.layerA;
  if (!L || !S.hs.length) return;
  const vw = innerWidth, vh = innerHeight;
  for (const h of S.hs) {
    const p = project(L.view, h.b.x, h.b.y, L.par, h.depth, L.focal);
    const x = p.x * vw, y = p.y * vh;
    h.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    h.el.classList.toggle('flip', x > vw - Math.min(240, vw * 0.45));
  }
}

// A button that leads off the site opens a new tab, through a real link (target="_blank",
// rel="noopener noreferrer"), clicked inside the visitor's own click, so browsers don't treat it as a pop-up.
function openNewTab(url) {
  const a = document.createElement('a');
  a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function onHotspot(b, btn) {
  if (S.trans) return;
  if (b.href) { openNewTab(b.href); return; }
  const target = SCENES[b.to];
  if (target.built && !assets[b.to]) { btn.classList.add('busy'); btn.setAttribute('aria-busy', 'true'); }
  navigate(b.to);
}

// ---------------------------------------------------------------- scene UI
function hideSceneUI(keep) {
  S.hs.forEach((h) => { h.el.classList.remove('on'); h.el.tabIndex = -1; });
  el.caption.classList.remove('on');
  el.placeholder.classList.remove('on');
  hideHint();
  // the portfolio stays on the laptop while the camera pulls back, fading as the move goes
  for (const k in viewers) if (S.viewer === k) { if (keep === k) viewers[k].moving(1); else viewers[k].hide(); }
  S.viewer = null;
}

function setMeta(sc) {
  document.title = sc.title;
  if (el.desc && sc.description) el.desc.setAttribute('content', sc.description);
}

function showSceneUI(key) {
  const sc = SCENES[key];
  setMeta(sc);
  el.back.hidden = !sc.parent;
  setMenu(key === 'moon');
  if (sc.caption) {
    el.kicker.textContent = sc.caption.kicker;
    el.title.textContent = sc.caption.title;
    requestAnimationFrame(() => el.caption.classList.add('on'));
  }
  if (viewers[key]) {
    S.viewer = key;
    if (sc.dim && S.dim.v < sc.dim - 0.01) gsap.to(S.dim, { v: sc.dim, duration: reduced ? 0.2 : 0.45, ease: 'power2.out' });
    viewers[key].show();
  }
  if (sc.built) {
    el.placeholder.hidden = true;
    buildHotspots(key);
  } else {
    el.hotspots.textContent = ''; S.hs = [];
    el.phTitle.textContent = sc.caption.title;
    el.placeholder.hidden = false;
    requestAnimationFrame(() => el.placeholder.classList.add('on'));
  }
  el.live.textContent = (sc.caption ? sc.caption.title : sc.title.split(' · ')[0]) + '. ' + (sc.sr || '');
  if (S.keyboard && !viewers[key]) {
    const first = S.hs[0] ? S.hs[0].el : (sc.parent ? el.back : null);
    if (first) setTimeout(() => first.focus({ preventScroll: true }), 60);
  }
  maybeHint(key);
}

function maybeHint(key) {
  if (S.hintDone || !coarse || !SCENES[key].built) return;
  const v = idleView(SCENES[key], innerWidth, innerHeight);
  if (v.xmax - v.xmin < 0.03) return;
  S.hintDone = true;
  el.hint.hidden = false;
  requestAnimationFrame(() => el.hint.classList.add('on'));
  setTimeout(hideHint, 4200);
}
function hideHint() { el.hint.classList.remove('on'); }

// ---------------------------------------------------------------- navigation
function routeKey() {
  const h = decodeURIComponent(location.hash.slice(1)).toLowerCase();
  return SCENES[h] ? h : 'moon';
}
function urlFor(key) { return key === 'moon' ? location.pathname + location.search : '#' + key; }

function navigate(to, how = 'push') {
  if (to === S.route) return;
  if (how === 'push') history.pushState({ scene: to, from: S.route }, '', urlFor(to));
  else history.replaceState({ scene: to }, '', urlFor(to));
  goTo(to);
}

// Where Go Back leads: the scene's parent, except for the CV and portfolio when they were opened from the
// landing page's menu: then back to the landing page.
function backTarget() {
  if (!S.route) return null;
  const st = history.state;
  if (st && st.scene === S.route && st.from === 'moon' && (S.route === 'cv' || S.route === 'portfolio')) return 'moon';
  return SCENES[S.route].parent;
}

// The top-right menu belongs to the landing page only. Hidden, it can't be clicked or reached with Tab.
const menuEl = $('.menu');
let mailMenu = null;
function setMenu(on) {
  if (!menuEl) return;
  if (!on && mailMenu) mailMenu.close();
  menuEl.classList.toggle('off', !on);
  if (on) menuEl.removeAttribute('inert'); else menuEl.setAttribute('inert', '');
  menuEl.setAttribute('aria-hidden', on ? 'false' : 'true');
  if (!on && menuEl.contains(document.activeElement)) document.activeElement.blur();
}

function goBack() {
  const parent = backTarget();
  if (!parent) return;
  if (history.state && history.state.from === parent) history.back();
  else navigate(parent, 'replace');
}

function finishNow() {
  if (S.intro) { if (S.introTween) S.introTween.kill(); S.intro = null; }
  if (!S.trans) return;
  const to = S.trans.to;
  if (S.tween) { S.tween.kill(); S.tween = null; }
  endMove(to);
}

async function goTo(to) {
  finishNow();
  S.route = to;
  const sc = SCENES[to];
  const from = S.shown;
  const moving = from && from !== to && (MOVES[from + '>' + to] || MOVES[to + '>' + from]) && S.mode === 'webgl' && !reduced;
  hideSceneUI(moving && from === 'portfolio' ? 'portfolio' : null);
  if (to !== 'moon') setMenu(false); // fades out as the camera starts to move
  setMeta(sc);
  if (!sc.built) {
    gsap.to(S.dim, { v: 0.78, duration: reduced ? 0.2 : 0.6, ease: 'power2.out' });
    setTimeout(() => { if (S.route === to) showSceneUI(to); }, reduced ? 100 : 350);
    return;
  }
  gsap.killTweensOf(S.dim);
  if (moving) S.dim.v = 0; // the move draws its own light; a close-up dims itself as it arrives
  else if (S.dim.v > 0 && !sc.dim) gsap.to(S.dim, { v: 0, duration: reduced ? 0.2 : 0.5, ease: 'power2.out' });
  if (viewers[to]) viewers[to].preload();
  try { await loadScene(to); } catch (e) { console.error(e); }
  if (S.route !== to) return;
  if (S.shown === to) { showSceneUI(to); return; }
  startMove(S.shown, to);
}

function startMove(from, to) {
  const fwd = MOVES[from + '>' + to], rev = MOVES[to + '>' + from];
  const mv = fwd || rev;
  if (S.mode === 'webgl' && mv && !reduced) {
    const reverse = !fwd;
    stage.setSlot('A', mv.a); stage.setSlot('B', mv.b);
    S.trans = { mv, p: reverse ? 1 : 0, from, to };
    S.tween = gsap.to(S.trans, { p: reverse ? 0 : 1, duration: reverse ? mv.back : mv.dur, ease: 'none', onComplete: () => endMove(to) });
  } else if (S.mode === 'webgl') {
    stage.setSlot('A', from); stage.setSlot('B', to);
    S.trans = { fade: true, p: 0, from, to };
    S.tween = gsap.to(S.trans, { p: 1, duration: 0.7, ease: 'none', onComplete: () => endMove(to) });
  } else {
    S.trans = { static: true, p: 0, from, to };
    S.tween = gsap.to(S.trans, { p: 1, duration: 0.7, ease: 'none', onComplete: () => endMove(to) });
  }
}

function endMove(to) {
  if (S.trans && S.trans.mv && SCENES[to].dim) S.dim.v = SCENES[to].dim; // continue the move's dimming
  S.trans = null; S.tween = null;
  S.shown = to;
  S.moveLayer = null;
  if (to !== 'portfolio') viewers.portfolio.stopMoving();
  if (stage) stage.setSlot('A', to);
  if (S.route === to) showSceneUI(to);
}

// ---------------------------------------------------------------- input
addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  S.parT.x = (e.clientX / innerWidth - 0.5) * 2 * PARALLAX;
  S.parT.y = (e.clientY / innerHeight - 0.5) * 2 * PARALLAX;
}, { passive: true });
document.documentElement.addEventListener('mouseleave', () => { S.parT.x = 0; S.parT.y = 0; });

let drag = null;
el.hit.addEventListener('pointerdown', (e) => {
  S.keyboard = false;
  if (S.trans || S.intro) { finishNow(); return; }
  drag = { x: e.clientX, moved: false };
  try { el.hit.setPointerCapture(e.pointerId); } catch (_) {}
});
el.hit.addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x;
  if (!drag.moved && Math.abs(dx) < 4) return;
  drag.moved = true;
  panBy(-dx / innerWidth);
  drag.x = e.clientX;
});
const endDrag = () => { drag = null; };
el.hit.addEventListener('pointerup', endDrag);
el.hit.addEventListener('pointercancel', endDrag);

function panBy(f) {
  const key = S.shown;
  if (!key || S.trans) return;
  const sc = SCENES[key];
  const v = idleView(sc, innerWidth, innerHeight, S.pan[key]);
  if (v.xmax - v.xmin < 0.002) return;
  const p = S.pan[key] || (S.pan[key] = { x: 0, y: 0 });
  p.x = clamp(v.cx + f * v.vis.x / v.zoom, v.xmin, v.xmax) - sc.focus.x;
  hideHint();
}

addEventListener('keydown', (e) => {
  if (e.key === 'Tab') S.keyboard = true;
  if ((S.trans || S.intro) && (e.key === 'Enter' || e.key === ' ' || e.key === 'Escape')) {
    e.preventDefault(); finishNow(); return;
  }
  if (S.viewer === 'portfolio' && !e.altKey && !e.ctrlKey && !e.metaKey && viewers.portfolio.key(e)) { e.preventDefault(); return; }
  if (e.key === 'Escape') { goBack(); return; }
  if (S.viewer) return; // in the CV the arrow keys scroll the pages
  if (e.key === 'ArrowLeft') panBy(-0.06);
  if (e.key === 'ArrowRight') panBy(0.06);
});
addEventListener('pointerdown', () => { S.keyboard = false; }, true);

el.back.addEventListener('click', goBack);
addEventListener('popstate', () => { if (routeKey() !== S.route) goTo(routeKey()); });
addEventListener('hashchange', () => { if (routeKey() !== S.route) goTo(routeKey()); });
addEventListener('resize', () => { if (stage) stage.resize(innerWidth, innerHeight); });

// ---------------------------------------------------------------- loop
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - S.last) / 1000);
  S.last = now;
  if (!reduced) S.time += dt;
  const k = Math.min(1, dt * 3.2);
  S.par.x += (S.parT.x - S.par.x) * k;
  S.par.y += (S.parT.y - S.par.y) * k;
  if (!S.shown) return;
  if (S.mode === 'webgl') renderWebGL(); else renderStatic();
  updateHotspots();
  placeLaptopScreen();
}

// The portfolio close-up. At rest, the laptop frame sits where slideLayout puts it, and the camera has
// already put the photo's own slide exactly there (idleView, screenFit). During the move between the desk
// and the close-up, the frame follows the photo's slide corner by corner and fades in or out, so nothing jumps.
const SLIDE_DEPTH = 0.53;
function placeLaptopScreen() {
  const vw = innerWidth, vh = innerHeight, L = slideLayout(vw, vh);
  const T = S.trans;
  if (T && T.mv && T.mv.b === 'portfolio') {
    const A = S.moveLayer;
    if (!A) return;
    const p = T.p;
    const target = [[L.x, L.y], [L.x + L.w, L.y], [L.x + L.w, L.y + L.h], [L.x, L.y + L.h]];
    const s = sstep(0.86, 1, p);
    const quad = SCENES.desk.slide.map(([ix, iy], i) => {
      const q = project(A.view, ix, iy, A.par, SLIDE_DEPTH, A.focal);
      return [lerp(q.x * vw, target[i][0], s), lerp(q.y * vh, target[i][1], s)];
    });
    viewers.portfolio.moving(sstep(0.6, 0.86, p));
    viewers.portfolio.place(L, quadMatrix(L.w, L.h, quad), L.phone, BEZEL);
    return;
  }
  if (S.viewer === 'portfolio') viewers.portfolio.place(L, null, L.phone, BEZEL);
}

// ---------------------------------------------------------------- start
function setProgress(p) {
  el.fill.style.transform = `scaleX(${p.toFixed(3)})`;
  el.pct.textContent = Math.round(p * 100) + '%';
}

async function start() {
  // With the site running, the menu's CV and Portfolio open their scenes (the PDFs stay one click away there).
  const mail = document.querySelector('.menu a[data-email]');
  if (mail) mailMenu = emailMenu(mail, CONTACT.email);
  // until the first scene shows, the menu is there only if the page opens on the landing page
  setMenu(routeKey() === 'moon');
  document.querySelectorAll('[data-scene]').forEach((a) => {
    const key = a.dataset.scene;
    a.href = '#' + key;
    a.removeAttribute('target'); a.removeAttribute('rel');
    a.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || e.button) return;
      e.preventDefault();
      navigate(key);
    });
  });

  if (location.protocol === 'file:') {
    el.msg.hidden = false;
    el.msg.textContent = 'To preview on your computer, double-click “Preview site.bat”.';
  }
  try {
    if (/[?&]nogl\b/.test(location.search)) throw new Error('3D turned off for testing (?nogl)');
    stage = new (await import('./stage.js')).Stage(el.canvas, { maxDpr: coarse ? 1.75 : 2 });
    stage.resize(innerWidth, innerHeight);
  } catch (e) {
    console.warn('3D not available, showing still images.', e);
    stage = null;
    S.mode = 'static';
    document.documentElement.classList.add('static');
  }

  S.route = routeKey();
  history.replaceState({ scene: S.route }, '', location.href);
  // first built scene on the way to the requested one
  let first = S.route;
  while (!SCENES[first].built) first = SCENES[first].parent;

  try {
    await loadScene(first, setProgress);
  } catch (e) {
    console.error(e);
    el.msg.hidden = false;
    el.msg.textContent = location.protocol === 'file:'
      ? 'To preview on your computer, double-click “Preview site.bat”.'
      : 'The scene could not be loaded. Please refresh the page.';
    return;
  }
  setProgress(1);
  S.shown = first;
  if (stage) stage.setSlot('A', first);
  requestAnimationFrame(frame);

  el.loader.classList.add('done');
  document.documentElement.classList.add('ready');
  S.intro = { p: 0 };
  S.introTween = gsap.to(S.intro, { p: 1, duration: reduced ? 0.6 : 2.6, ease: 'none', onComplete: () => { S.intro = null; } });
  setTimeout(() => {
    if (S.route === first) showSceneUI(first);
    else goTo(S.route);
  }, reduced ? 300 : 1300);
  setTimeout(preloadRest, 400);
}

if (/[?&]debug\b/.test(location.search)) window.__aq = { S, SCENES, navigate, finishNow, get stage() { return stage; } };

start();
