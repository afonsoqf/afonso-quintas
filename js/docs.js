// The CV (4A) and portfolio (4B) viewers. PDF.js is loaded only when one of them is opened.
// Pages are drawn sharp for the screen's pixel density, and every link in the PDFs stays clickable.

let pdfjsP = null;
function pdfjs() {
  if (!pdfjsP) {
    pdfjsP = import('../vendor/pdfjs/pdf.min.mjs').then((m) => {
      m.GlobalWorkerOptions.workerSrc = new URL('../vendor/pdfjs/pdf.worker.min.mjs', import.meta.url).href;
      return m;
    });
  }
  return pdfjsP;
}
const docs = {};
function loadDoc(url) {
  if (!docs[url]) {
    docs[url] = pdfjs().then((m) => m.getDocument({ url, isEvalSupported: false }).promise);
    docs[url].catch(() => { delete docs[url]; });
  }
  return docs[url];
}

const dprCap = () => Math.min(window.devicePixelRatio || 1, 2.5);

// Draws one page at a given CSS width; returns the canvas and its links (in % of the page).
async function drawPage(doc, n, cssW) {
  const page = await doc.getPage(n);
  const v1 = page.getViewport({ scale: 1 });
  const scale = (cssW * dprCap()) / v1.width;
  const vp = page.getViewport({ scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(vp.width); canvas.height = Math.round(vp.height);
  canvas.setAttribute('aria-hidden', 'true');
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, canvas.width, canvas.height);
  await page.render({ canvasContext: ctx, viewport: vp }).promise;
  const annots = await page.getAnnotations();
  const raw = [];
  for (const a of annots) {
    if (a.subtype !== 'Link' || !a.rect) continue;
    const m = v1.transform; // PDF units -> page pixels at scale 1
    const tp = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
    const r = [...tp(a.rect[0], a.rect[1]), ...tp(a.rect[2], a.rect[3])];
    const box = { x0: Math.min(r[0], r[2]), x1: Math.max(r[0], r[2]), y0: Math.min(r[1], r[3]), y1: Math.max(r[1], r[3]) };
    if (a.url || a.unsafeUrl) raw.push({ ...box, href: a.url || a.unsafeUrl });
    else if (a.dest) {
      try {
        const dest = typeof a.dest === 'string' ? await doc.getDestination(a.dest) : a.dest;
        const idx = await doc.getPageIndex(dest[0]);
        raw.push({ ...box, page: idx + 1 });
      } catch (_) { /* ignore broken internal links */ }
    }
  }
  // The PDFs mark a label and its arrow (e.g. "WATCH NOW" and "▶") as two separate areas with the same address:
  // join pieces on the same line, so the gap between them is clickable too.
  const same = (a, b) => (a.href || a.page) === (b.href || b.page);
  const merged = [];
  for (const r of raw) {
    const m = merged.find((o) => same(o, r) &&
      Math.min(o.y1, r.y1) - Math.max(o.y0, r.y0) > -2 &&                  // on the same line
      Math.max(o.x0, r.x0) - Math.min(o.x1, r.x1) < 16);                    // and close together
    if (m) { m.x0 = Math.min(m.x0, r.x0); m.x1 = Math.max(m.x1, r.x1); m.y0 = Math.min(m.y0, r.y0); m.y1 = Math.max(m.y1, r.y1); }
    else merged.push({ ...r });
  }
  // Many slides draw an outlined button around the linked text. Find that outline in the rendered slide and make
  // the whole button clickable; where there is none, add a small margin (about 4 PDF units) around the text.
  const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data, k = canvas.width / v1.width;
  const rgb = (x, y) => {
    const X = Math.round(x * k), Y = Math.round(y * k);
    if (X < 0 || Y < 0 || X >= canvas.width || Y >= canvas.height) return null;
    const p = (Y * canvas.width + X) * 4; return [px[p], px[p + 1], px[p + 2]];
  };
  const dist = (a, b) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]);
  // first pixel, going outwards, that stands out from the background next to the text (the outline), else null
  const seek = (fx, fy, from, to) => {
    const step = from < to ? 0.5 : -0.5, bg = rgb(fx(from), fy(from));
    if (!bg) return null;
    for (let t = from + step; step > 0 ? t <= to : t >= to; t += step) {
      const c = rgb(fx(t), fy(t)); if (!c) return null;
      if (dist(c, bg) > 90) return t;
    }
    return null;
  };
  const frameOf = (o) => {
    const cy = (o.y0 + o.y1) / 2, cx = (o.x0 + o.x1) / 2;
    const L = seek((t) => t, () => cy, o.x0 - 1.5, o.x0 - 70), R = seek((t) => t, () => cy, o.x1 + 1.5, o.x1 + 70);
    const T = seek(() => cx, (t) => t, o.y0 - 1.5, o.y0 - 28), B = seek(() => cx, (t) => t, o.y1 + 1.5, o.y1 + 28);
    if (L == null || R == null || T == null || B == null) return null;
    // it must really be a frame: the left and right edges continue near the top and bottom corners too
    const bgL = rgb(o.x0 - 1.5, cy), bgR = rgb(o.x1 + 1.5, cy);
    for (const y of [T + 2, B - 2]) {
      const a = rgb(L, y), b = rgb(R, y);
      if (!a || !b || dist(a, bgL) < 60 || dist(b, bgR) < 60) return null;
    }
    return { x0: L, x1: R + 1, y0: T, y1: B + 1 };
  };
  const P = 4;
  const links = merged.map((o) => {
    const f = frameOf(o);
    const x0 = Math.max(0, f ? f.x0 : o.x0 - P), x1 = Math.min(v1.width, f ? f.x1 : o.x1 + P);
    const y0 = Math.max(0, f ? f.y0 : o.y0 - P), y1 = Math.min(v1.height, f ? f.y1 : o.y1 + P);
    const box = { l: x0 / v1.width * 100, t: y0 / v1.height * 100, w: (x1 - x0) / v1.width * 100, h: (y1 - y0) / v1.height * 100 };
    return o.href ? { ...box, href: o.href } : { ...box, page: o.page };
  });
  return { canvas, links, aspect: v1.width / v1.height };
}

function linkLayer(links, onPage) {
  const layer = document.createElement('div');
  layer.className = 'doc-links';
  for (const L of links) {
    const a = document.createElement('a');
    a.draggable = false; // so a swipe that starts on a link turns the slide instead of dragging the link
    a.style.left = L.l + '%'; a.style.top = L.t + '%'; a.style.width = L.w + '%'; a.style.height = L.h + '%';
    if (L.href) {
      a.href = L.href;
      // web links open in a new tab, so the site stays where it is; mailto: opens the email app and the page stays
      if (!/^mailto:/i.test(L.href)) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
      a.setAttribute('aria-label', 'Link: ' + L.href.replace(/^mailto:/i, '').replace(/^https?:\/\/(www\.)?/i, '').slice(0, 60));
    } else {
      a.href = '#';
      a.setAttribute('aria-label', 'Go to page ' + L.page);
      a.addEventListener('click', (e) => { e.preventDefault(); onPage && onPage(L.page); });
    }
    layer.appendChild(a);
  }
  return layer;
}

// ---------------------------------------------------------------- 4A: the CV
export function cvViewer(root, url) {
  const pagesEl = root.querySelector('.doc-pages');
  const scroller = root.querySelector('.doc-scroll');
  let builtW = 0, busy = null;

  async function build() {
    const w = Math.round(pagesEl.clientWidth);
    if (!w || Math.abs(w - builtW) < 2) return;
    builtW = w;
    const doc = await loadDoc(url);
    const frag = [];
    for (let n = 1; n <= doc.numPages; n++) {
      const { canvas, links, aspect } = await drawPage(doc, n, w);
      const pg = document.createElement('div');
      pg.className = 'doc-page';
      pg.style.aspectRatio = String(aspect);
      pg.setAttribute('role', 'img');
      pg.setAttribute('aria-label', 'CV, page ' + n + ' of ' + doc.numPages);
      pg.append(canvas, linkLayer(links, (p) => {
        const t = pagesEl.children[p - 1]; if (t) t.scrollIntoView({ behavior: 'smooth' });
      }));
      frag.push(pg);
    }
    if (builtW === w) pagesEl.replaceChildren(...frag);
  }
  let rt = 0;
  addEventListener('resize', () => {
    if (root.hidden) return;
    clearTimeout(rt); rt = setTimeout(() => { busy = build(); }, 250);
  });
  return {
    show() {
      root.hidden = false;
      requestAnimationFrame(() => root.classList.add('on'));
      busy = build().catch((e) => { console.error(e); pagesEl.textContent = 'The CV could not be shown here. Use the download button.'; });
      setTimeout(() => scroller.focus({ preventScroll: true }), 80);
      return busy;
    },
    hide() { root.classList.remove('on'); setTimeout(() => { if (!root.classList.contains('on')) root.hidden = true; }, 400); },
    preload() { loadDoc(url); }
  };
}

// ---------------------------------------------------------------- 4B: the portfolio on the laptop
export function portfolioViewer(root, url) {
  const device = root.querySelector('.pf-device');
  const screen = root.querySelector('.pf-screen');
  const slideEl = root.querySelector('.pf-slide');
  const count = root.querySelector('.pf-count');
  const prev = root.querySelector('.pf-prev'), next = root.querySelector('.pf-next'), full = root.querySelector('.pf-full');
  let doc = null, n = 1, total = 0, shownKey = '', token = 0;
  const cache = new Map();

  async function get(k, w) {
    const key = k + '@' + w;
    if (!cache.has(key)) {
      const pr = drawPage(doc, k, w);
      pr.catch(() => cache.delete(key));
      cache.set(key, pr);
    }
    if (cache.size > 12) cache.delete(cache.keys().next().value);
    return cache.get(key);
  }

  async function draw(force) {
    if (!doc) return;
    const w = Math.round(slideEl.clientWidth / 40) * 40 || 640;
    const key = n + '@' + w;
    if (!force && key === shownKey) return;
    const my = ++token;
    const { canvas, links } = await get(n, w);
    if (my !== token) return;
    shownKey = key;
    const layer = document.createElement('div');
    layer.className = 'pf-page';
    const c = canvas.cloneNode(false); c.getContext('2d').drawImage(canvas, 0, 0);
    layer.append(c, linkLayer(links, go));
    layer.setAttribute('role', 'img');
    layer.setAttribute('aria-label', 'Portfolio, slide ' + n + ' of ' + total);
    slideEl.appendChild(layer);
    requestAnimationFrame(() => layer.classList.add('on'));
    const old = [...slideEl.children].filter((x) => x !== layer);
    setTimeout(() => old.forEach((o) => o.remove()), 320);
    count.textContent = n + ' / ' + total;
    prev.disabled = n <= 1; next.disabled = n >= total;
    // draw the neighbours ahead of time
    if (n < total) get(n + 1, w).catch(() => {});
    if (n > 1) get(n - 1, w).catch(() => {});
  }

  function go(k) {
    if (!total) return;
    const t = Math.min(total, Math.max(1, k));
    if (t === n) return;
    n = t; draw();
  }

  prev.addEventListener('click', () => go(n - 1));
  next.addEventListener('click', () => go(n + 1));

  // swipe
  // A finger or mouse that moved more than a few pixels was a swipe or a drag, not a click: the click that
  // follows it is swallowed, so a swipe that starts or ends on a link never opens that link.
  let sw = null, moved = false;
  screen.addEventListener('pointerdown', (e) => { sw = { x: e.clientX, y: e.clientY, t: performance.now() }; moved = false; });
  screen.addEventListener('pointermove', (e) => {
    if (sw && Math.hypot(e.clientX - sw.x, e.clientY - sw.y) > 10) moved = true;
  });
  screen.addEventListener('pointerup', (e) => {
    if (!sw) return;
    const dx = e.clientX - sw.x, dy = e.clientY - sw.y;
    if (Math.hypot(dx, dy) > 10) moved = true;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.3 && performance.now() - sw.t < 800) go(n + (dx < 0 ? 1 : -1));
    sw = null;
  });
  screen.addEventListener('pointercancel', () => { sw = null; moved = true; });
  screen.addEventListener('click', (e) => {
    if (moved) { e.preventDefault(); e.stopPropagation(); moved = false; }
  }, true);
  // links on a slide never change the slide or reach the page behind
  slideEl.addEventListener('click', (e) => { if (e.target.closest('a')) e.stopPropagation(); });

  // full screen: the real Fullscreen API where it exists, otherwise a full-window view
  function setFull(on) {
    root.classList.toggle('full', on);
    full.setAttribute('aria-pressed', String(on));
    full.setAttribute('aria-label', on ? 'Exit full screen' : 'Full screen');
    if (on && root.requestFullscreen && !document.fullscreenElement) {
      root.requestFullscreen().then(() => {
        // phones: turn the slide sideways where the browser allows it
        if (root.classList.contains('phone') && window.screen.orientation && window.screen.orientation.lock) window.screen.orientation.lock('landscape').catch(() => {});
      }).catch(() => {});
    }
    if (!on && document.fullscreenElement) {
      if (window.screen.orientation && window.screen.orientation.unlock) { try { window.screen.orientation.unlock(); } catch (_) { /* not supported */ } }
      document.exitFullscreen().catch(() => {});
    }
    setTimeout(() => draw(), 60);
  }
  full.addEventListener('click', () => setFull(!root.classList.contains('full')));
  document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement && root.classList.contains('full')) { root.classList.remove('full'); full.setAttribute('aria-pressed', 'false'); setTimeout(() => draw(), 60); } });

  let rt = 0;
  addEventListener('resize', () => { if (!root.hidden) { clearTimeout(rt); rt = setTimeout(() => draw(), 200); } });

  async function load() {
    try {
      if (!doc) { doc = await loadDoc(url); total = doc.numPages; }
      await draw(true);
    } catch (e) { console.error(e); count.textContent = 'The portfolio could not be shown here.'; }
  }

  return {
    async show() {
      root.hidden = false;
      const wasMoving = root.classList.contains('moving');
      root.classList.add('on');
      root.classList.remove('moving');
      root.style.opacity = '';
      if (!wasMoving) { root.style.opacity = '0'; requestAnimationFrame(() => { root.style.opacity = ''; }); }
      await load();
      setTimeout(() => next.focus({ preventScroll: true }), 60);
    },
    hide() {
      if (root.classList.contains('full')) setFull(false);
      root.classList.remove('on', 'moving');
      root.style.opacity = '';
      setTimeout(() => { if (!root.classList.contains('on') && !root.classList.contains('moving')) { root.hidden = true; n = 1; shownKey = ''; slideEl.replaceChildren(); } }, 400);
    },
    // During the camera move the page drives the opacity frame by frame.
    moving(opacity) {
      if (!root.classList.contains('moving')) {
        if (root.classList.contains('full')) setFull(false);
        root.classList.add('moving');
        root.classList.remove('on');
        root.hidden = false;
        load();
      }
      root.style.opacity = opacity.toFixed(3);
    },
    stopMoving() {
      if (!root.classList.contains('moving')) return;
      root.classList.remove('moving');
      root.style.opacity = '';
      root.hidden = true;
      this.reset();
    },
    // back on the desk the laptop shows slide 1, as in the photo, so the next visit starts there
    reset() { n = 1; shownKey = ''; slideEl.replaceChildren(); },
    // r: where the slide sits (CSS pixels); quad (optional): the four corners to warp it onto
    place(r, quad, phone, bezel) {
      root.classList.toggle('phone', !!phone);
      if (root.classList.contains('full')) return;
      device.style.width = r.w.toFixed(2) + 'px';
      device.style.height = r.h.toFixed(2) + 'px';
      device.style.transform = quad || `translate3d(${r.x.toFixed(2)}px, ${r.y.toFixed(2)}px, 0)`;
      root.style.setProperty('--bz-top', (bezel.top * r.w).toFixed(2) + 'px');
      root.style.setProperty('--bz-side', (bezel.side * r.w).toFixed(2) + 'px');
      root.style.setProperty('--bz-chin', (bezel.chin * r.w).toFixed(2) + 'px');
      root.style.setProperty('--pf-cx', (r.x + r.w / 2).toFixed(1) + 'px');
      root.style.setProperty('--pf-ctrl', (r.y + r.h + bezel.chin * r.w + (phone ? 14 : 0)).toFixed(1) + 'px');
    },
    key(e) {
      if (e.key === 'ArrowRight' || e.key === 'PageDown') { go(n + 1); return true; }
      if (e.key === 'ArrowLeft' || e.key === 'PageUp') { go(n - 1); return true; }
      if (e.key === 'Home') { go(1); return true; }
      if (e.key === 'End') { go(total); return true; }
      if (e.key === 'Escape' && root.classList.contains('full')) { setFull(false); return true; }
      return false;
    },
    preload() { loadDoc(url); }
  };
}
