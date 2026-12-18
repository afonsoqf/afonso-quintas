// Camera maths shared by the WebGL shader, the still-image fallback and the floating buttons,
// so buttons always sit exactly on their object.
//
// A view is { cx, cy, zoom, roll, vis }: (cx, cy) is the image point at the screen centre,
// vis is the fraction of the image a "cover" fit shows at zoom 1.

export const PARALLAX = 0.016; // max parallax, as a fraction of the screen
const MARGIN = 0.02;           // room kept at the edges so parallax never shows an edge

export function coverVis(vw, vh, iw, ih) {
  const va = vw / vh, ia = iw / ih;
  return va > ia ? { x: 1, y: ia / va } : { x: va / ia, y: 1 };
}

// The portfolio close-up: where the slide (16:9) sits on screen, in CSS pixels.
// The laptop frame around it is BEZEL x the slide width on each side; the controls sit on the bottom bezel.
export const BEZEL = { top: 0.045, side: 0.028, chin: 0.05 };
export function isPhoneLayout(vw, vh) { return vw < 700 || vw / vh < 0.9; }
export function slideLayout(vw, vh) {
  const kv = 1 + (BEZEL.top + BEZEL.chin) * 16 / 9; // frame height / slide height
  let w, h;
  if (isPhoneLayout(vw, vh)) {
    w = vw; h = w * 9 / 16;                           // the slide spans the whole width
    const block = h * kv + 34, top = 64, bottom = 24;
    const y0 = top + Math.max(0, (vh - top - bottom - block) * 0.42);
    return { x: 0, y: y0 + BEZEL.top * w, w, h, phone: true };
  }
  const top = 80, bottom = 10, ctrl = 28;           // the bar with Go Back and the menu; half the controls
  h = Math.min(0.8 * vh, 0.8 * vw * 9 / 16, (vh - top - bottom - ctrl) / kv);
  w = h * 16 / 9;
  const block = h * kv + ctrl;
  const y0 = top + (vh - top - bottom - block) / 2;
  return { x: (vw - w) / 2, y: y0 + BEZEL.top * w, w, h, phone: false };
}

export function idleView(scene, vw, vh, pan) {
  const vis = coverVis(vw, vh, scene.img.w, scene.img.h);
  if (scene.screenFit) {
    // Put the slide in the photo exactly where the close-up's slide is drawn, so the two line up.
    const q = scene.screenFit, L = slideLayout(vw, vh);
    const x0 = (q[0][0] + q[3][0]) / 2, x1 = (q[1][0] + q[2][0]) / 2;
    const y0 = (q[0][1] + q[1][1]) / 2, y1 = (q[2][1] + q[3][1]) / 2;
    const zoom = (L.w / vw) * vis.x / (x1 - x0);
    const cx = (x0 + x1) / 2 - ((L.x + L.w / 2) / vw - 0.5) * vis.x / zoom;
    const cy = (y0 + y1) / 2 - ((L.y + L.h / 2) / vh - 0.5) * vis.y / zoom;
    return { cx, cy, zoom, roll: 0, vis, xmin: cx, xmax: cx, ymin: cy, ymax: cy };
  }
  let zoom = scene.zoom || 1.06;
  if (scene.narrowWidth && vis.x / zoom < scene.narrowWidth) zoom = vis.x / scene.narrowWidth;
  if (scene.fit) {
    // close-ups: make an object fill a share of the screen, whatever its shape
    const f = scene.fit;
    zoom = Math.min(f.fill * vis.x / (f.x1 - f.x0), (f.fillY || f.fill) * vis.y / (f.y1 - f.y0));
    zoom = Math.max(zoom, 1.06);
  }
  const hx = vis.x / (2 * zoom), hy = vis.y / (2 * zoom);
  const xmin = hx + MARGIN, xmax = 1 - hx - MARGIN;
  const ymin = hy + MARGIN, ymax = 1 - hy - MARGIN;
  const px = pan ? pan.x : 0, py = pan ? pan.y : 0;
  const cx = xmin < xmax ? clamp(scene.focus.x + px, xmin, xmax) : 0.5;
  // Taller than the image (only scenes with an open sky): keep the bottom edge on screen.
  const cy = ymin < ymax ? clamp(scene.focus.y + py, ymin, ymax) : ymax;
  return { cx, cy, zoom, roll: 0, vis, xmin, xmax, ymin, ymax };
}

// Image point (fractions) -> screen point (fractions), for a given parallax and depth.
export function project(view, px, py, par, depth, focal) {
  const k = (depth - focal);
  const ox = par.x * k * view.vis.x / view.zoom;
  const oy = par.y * k * view.vis.y / view.zoom;
  return {
    x: 0.5 + (px - view.cx - ox) * view.zoom / view.vis.x,
    y: 0.5 + (py - view.cy - oy) * view.zoom / view.vis.y
  };
}

// CSS matrix3d that maps an element of size w x h (transform-origin 0 0) onto a quad [TL, TR, BR, BL].
export function quadMatrix(w, h, q) {
  const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
  const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3;
  const dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
  const den = dx1 * dy2 - dx2 * dy1;
  const g = den ? (dx3 * dy2 - dx2 * dy3) / den : 0;
  const k = den ? (dx1 * dy3 - dx3 * dy1) / den : 0;
  const a = x1 - x0 + g * x1, b = x3 - x0 + k * x3, d = y1 - y0 + g * y1, e = y3 - y0 + k * y3;
  const m = [a / w, d / w, 0, g / w, b / h, e / h, 0, k / h, 0, 0, 1, 0, x0, y0, 0, 1];
  return 'matrix3d(' + m.map((v) => +v.toFixed(8)).join(',') + ')';
}

export const clamp =(v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
