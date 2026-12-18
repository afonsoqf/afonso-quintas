// One full-screen shader draws the photographs with depth parallax, their "light life",
// and the clouds / light used by the camera moves. Two layers (A and B) allow cross-scene moves.

export const VERT = /* glsl */`
in vec3 position;
void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

export const FRAG = /* glsl */`
precision highp float;
precision highp int;

uniform vec2 uRes;
uniform float uTime;

uniform sampler2D tColA; uniform sampler2D tDatA;
uniform sampler2D tColB; uniform sampler2D tDatB;
uniform vec2 uImgA; uniform vec2 uImgB;
uniform float uIdA; uniform float uIdB;     // 0 moon, 1 povoa
uniform vec4 uViewA; uniform vec4 uViewB;   // centre x, centre y, zoom, roll
uniform vec4 uParA;  uniform vec4 uParB;    // parallax x, y, focal depth, life
uniform vec4 uFxA;   uniform vec4 uFxB;     // motion blur, ground drop, ground zoom, -

uniform float uMix;
uniform vec4 uCloud;   // amount, travel, warmth, -
uniform vec4 uFlash;   // rgb, amount
uniform float uFade;
uniform float uVig;
uniform vec4 uMoonGeo; // earth centre x, y (image fractions), radius (image px), -
uniform vec3 uMoonQ;   // moon horizon: y = q0 + q1 x + q2 x^2 (image fractions)
uniform sampler2D tShirt;
uniform vec4 uShirt;   // shirt box in the space image: x, y, w, h (fractions)

out vec4 outColor;

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash12(i), hash12(i + vec2(1.0, 0.0)), u.x),
             mix(hash12(i + vec2(0.0, 1.0)), hash12(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float a = 0.5, s = 0.0;
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = p * 2.03 + vec2(1.7, 9.2); a *= 0.5; }
  return s;
}
vec2 coverVis(vec2 img) {
  float va = uRes.x / uRes.y, ia = img.x / img.y;
  return va > ia ? vec2(1.0, ia / va) : vec2(va / ia, 1.0);
}
vec2 rotP(vec2 p, float a) {
  float va = uRes.x / uRes.y;
  vec2 q = vec2(p.x * va, p.y);
  float c = cos(a), s = sin(a);
  q = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
  return vec2(q.x / va, q.y);
}

// ---------------- Scene 1: Earth from the Moon ----------------
float moonHorizon(float x) { return uMoonQ.x + uMoonQ.y * x + uMoonQ.z * x * x; }
float moonGroundDepth(vec2 uv) {
  float h = moonHorizon(uv.x);
  float t = clamp((uv.y - h) / (1.0 - h), 0.0, 1.0);
  return 0.34 + 0.66 * pow(t, 0.85);
}
float stars(vec2 uv, vec2 img, float pxPerImg) {
  vec2 ip = uv * img;
  float total = 0.0;
  for (int l = 0; l < 3; l++) {
    float fl = float(l);
    float cell = l == 0 ? 23.0 : (l == 1 ? 47.0 : 97.0);
    float thr = l == 0 ? 0.90 : (l == 1 ? 0.72 : 0.55);
    vec2 g = ip / cell;
    vec2 id = floor(g);
    vec2 f = fract(g);
    float h = hash12(id + fl * 17.13);
    if (h > thr) {
      vec2 o = vec2(hash12(id + 3.7 + fl), hash12(id + 9.1 + fl)) * 0.8 + 0.1;
      float dpx = length((f - o) * cell) * pxPerImg;
      float b = (h - thr) / (1.0 - thr);
      float size = 0.55 + 0.9 * b * (0.5 + fl * 0.35);
      float tw = 0.62 + 0.38 * sin(uTime * (0.5 + 2.2 * hash12(id + 1.1)) + h * 60.0);
      total += smoothstep(size + 0.9, 0.0, dpx) * (0.18 + 0.7 * b) * tw;
    }
  }
  return total;
}
vec3 shadeMoon(sampler2D col, sampler2D dat, vec2 img, vec4 view, vec4 par, vec4 fx, vec2 p, vec2 vis) {
  float z = view.z;
  // far layer: sky and Earth
  vec2 bgUV = view.xy + p * vis / z + par.xy * (0.07 - par.z) * vis / z;
  vec2 drift = vec2(0.0016 * sin(uTime * 0.041), 0.0024 * (0.5 - 0.5 * cos(uTime * 0.027))) * par.w;
  vec2 eUV = bgUV - drift;
  vec2 ev = (eUV - uMoonGeo.xy) * img / uMoonGeo.z; // Earth-relative, radius 1
  float ed = length(ev);
  float disc = 1.0 - smoothstep(1.0, 1.04, ed);
  vec3 earth = texture(col, clamp(eUV, 0.0, 1.0)).rgb;
  // The part of the Earth hidden behind the Moon in the photo is only seen mid-flight:
  // rebuild it as night side, with the lit crescent and the thin atmosphere continuing round.
  // Behind the Earth the true ground edge sits 8.5 px above the fitted horizon curve (measured).
  float hEdge = moonHorizon(eUV.x) - 8.5 / img.y;
  float below = (eUV.y - hEdge) * img.y; // image px below the edge
  float hidden = smoothstep(-1.5, 0.5, below);
  vec2 nrm = ev / max(ed, 1e-4);
  float lit = smoothstep(0.62, 0.98, ed) * smoothstep(-0.1, 0.8, dot(nrm, normalize(vec2(0.78, -0.35))));
  float cl = fbm(ev * 6.0);
  vec3 dayside = mix(vec3(0.16, 0.30, 0.52), vec3(0.86, 0.90, 0.95), smoothstep(0.45, 0.75, cl));
  vec3 night = vec3(0.008, 0.012, 0.022) + dayside * lit * 0.55;
  // continue the real colours just above the edge, fading into the rebuilt night side
  vec3 edgeCol = texture(col, vec2(eUV.x, hEdge - 3.0 / img.y)).rgb;
  night = mix(night, max(night, edgeCol), exp(-max(below, 0.0) / 14.0) * (1.0 - smoothstep(0.9, 0.99, ed)));
  earth = mix(earth, night, hidden) * disc;
  float pxPerImg = uRes.x / (img.x * vis.x / z);
  vec3 sky = vec3(0.86, 0.91, 1.0) * stars(bgUV, img, pxPerImg) * (1.0 - disc);
  vec3 bg = earth + sky;
  // near layer: the ground, with real depth
  float gz = z * (1.0 + fx.z);
  vec2 gBase = view.xy + (p - vec2(0.0, fx.y)) * vis / gz;
  vec2 gUV = gBase;
  for (int i = 0; i < 3; i++) { float d = moonGroundDepth(gUV); gUV = gBase + par.xy * (d - par.z) * vis / gz; }
  float ga = texture(dat, clamp(gUV, 0.0, 1.0)).b * step(0.0, gUV.y);
  vec3 g = texture(col, clamp(gUV, 0.0, 1.0)).rgb;
  return mix(bg, g, ga);
}

// ---------------- Scene 2: Póvoa de Varzim ----------------
vec3 shadePovoa(sampler2D col, sampler2D dat, vec2 img, vec4 view, vec4 par, vec2 p, vec2 vis) {
  float z = view.z;
  vec2 base = view.xy + p * vis / z;
  vec2 uv = base;
  for (int i = 0; i < 3; i++) { float d = texture(dat, uv).r; uv = base + par.xy * (d - par.z) * vis / z; }
  uv = clamp(uv, 0.0, 1.0);
  vec4 D = texture(dat, uv);
  float life = par.w;
  // shimmering water: wide, slow ripples, smaller towards the horizon
  float w = D.g * life;
  float persp = mix(0.28, 1.0, D.r);
  vec2 ip = uv * img;
  vec2 rp = vec2(ip.x / 16.0, ip.y / 5.0) / persp;
  float n1 = vnoise(rp + vec2(uTime * 0.35, uTime * 0.12));
  float n2 = vnoise(rp * 1.9 + vec2(-uTime * 0.22, uTime * 0.41) + 7.3);
  float n = (n1 * 0.65 + n2 * 0.35) * 2.0 - 1.0;   // irregular, -1..1
  vec2 off = vec2(0.35, 1.0) * n * 0.55 * persp / img * w;
  vec3 c = texture(col, uv + off).rgb;
  float sun = 1.0 - smoothstep(0.02, 0.5, uv.y);
  float glint = pow(max(0.0, n), 5.0) * w;
  c += glint * vec3(1.0, 0.88, 0.74) * (0.03 + 0.16 * sun);
  // soft street lights, each breathing at its own pace
  float L = D.b * life;
  float fl = 0.72 + 0.28 * sin(uTime * 1.6 + hash12(floor(ip / 9.0)) * 6.283);
  c += vec3(1.0, 0.73, 0.40) * (L * 0.14 + L * L * 0.20) * fl;
  return c;
}

// ---------------- Scenes 3 and 4: office and desk ----------------
vec2 depthUV(sampler2D dat, vec2 base, vec4 par, vec2 vis, float z) {
  vec2 uv = base;
  for (int i = 0; i < 3; i++) { float d = texture(dat, clamp(uv, 0.0, 1.0)).r; uv = base + par.xy * (d - par.z) * vis / z; }
  return clamp(uv, 0.0, 1.0);
}
// dust floating in the sunlight, drawn on a plane between the camera and the room
float dust(vec2 uv, vec2 img) {
  vec2 ip = uv * img;
  float total = 0.0;
  for (int l = 0; l < 2; l++) {
    float fl = float(l);
    float cell = l == 0 ? 34.0 : 61.0;
    vec2 drift = vec2(sin(uTime * 0.05 + fl) * 30.0 + uTime * (2.0 + fl * 1.5), -uTime * (3.0 + fl * 2.0));
    vec2 g = (ip + drift) / cell;
    vec2 id = floor(g), f = fract(g);
    float h = hash12(id + fl * 31.7);
    if (h > 0.62) {
      vec2 o = vec2(hash12(id + 5.3), hash12(id + 8.9)) * 0.7 + 0.15;
      o += 0.12 * vec2(sin(uTime * (0.3 + h) + h * 40.0), cos(uTime * (0.25 + h * 0.5) + h * 17.0));
      float dpx = length((f - o) * cell);
      float tw = 0.5 + 0.5 * sin(uTime * (0.6 + 1.4 * h) + h * 80.0);
      total += smoothstep(1.6 + fl * 0.8, 0.0, dpx) * tw * (0.5 + fl * 0.3);
    }
  }
  return total;
}
vec3 shadeRoom(sampler2D col, sampler2D dat, vec2 img, vec4 view, vec4 par, vec2 p, vec2 vis) {
  float z = view.z;
  vec2 base = view.xy + p * vis / z;
  vec2 uv = depthUV(dat, base, par, vis, z);
  vec4 D = texture(dat, uv);
  vec3 c = texture(col, uv).rgb;
  float life = par.w;
  // soft clouds drifting across the sky
  vec2 q = uv * vec2(img.x / img.y, 1.0) * 2.2;
  float n = fbm(q * vec2(1.0, 2.4) + vec2(uTime * 0.018, 0.0));
  float wisp = smoothstep(0.52, 0.78, n);
  c = mix(c, vec3(0.97, 0.98, 1.0), wisp * D.g * 0.32 * life);
  // the sun comes and goes a little as the clouds pass: sunlit surfaces breathe
  float lum = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float sunlit = smoothstep(0.42, 0.75, lum) * (1.0 - D.b) * (c.r > c.b ? 1.0 : 0.4);
  float sun = fbm(vec2(uTime * 0.045, 3.7)) - 0.5;
  c *= 1.0 + sunlit * sun * 0.16 * life;
  c += vec3(1.0, 0.9, 0.75) * sunlit * 0.03 * life;
  // dust in the light, on a plane in front of the room
  vec2 dUV = base + par.xy * (0.85 - par.z) * vis / z;
  float dl = dust(dUV, img) * life;
  float lightHere = smoothstep(0.25, 0.75, lum);
  c += vec3(1.0, 0.94, 0.84) * dl * (0.05 + 0.32 * lightHere);
  return c;
}

// ---------------- Scene 5: the shirt in space ----------------
vec3 shadeSpace(sampler2D col, sampler2D dat, vec2 img, vec4 view, vec4 par, vec2 p, vec2 vis) {
  float z = view.z;
  float life = par.w;
  // far layer: sky and Earth
  vec2 bgUV = view.xy + p * vis / z + par.xy * (0.07 - par.z) * vis / z;
  vec3 bg = texture(col, clamp(bgUV, 0.0, 1.0)).rgb;
  float disc = texture(dat, clamp(bgUV, 0.0, 1.0)).g;
  float pxPerImg = uRes.x / (img.x * vis.x / z);
  bg += vec3(0.86, 0.91, 1.0) * stars(bgUV, img, pxPerImg) * (1.0 - disc) * 0.8;
  // near layer: the ground
  vec2 gBase = view.xy + p * vis / z;
  vec2 gUV = gBase;
  for (int i = 0; i < 3; i++) { float d = texture(dat, clamp(gUV, 0.0, 1.0)).r; gUV = gBase + par.xy * (d - par.z) * vis / z; }
  gUV = clamp(gUV, 0.0, 1.0);
  float ga = texture(dat, gUV).b;
  vec3 c = mix(bg, texture(col, gUV).rgb, ga);
  // the shirt floats in front, turning slowly
  vec2 sUV = view.xy + p * vis / z + par.xy * (0.45 - par.z) * vis / z;
  vec2 centre = uShirt.xy + uShirt.zw * 0.5 + vec2(0.0, 5.0 * sin(uTime * 0.41) / img.y) * life;
  vec2 lp = (sUV - centre) * img;                        // image px from the shirt centre
  float ang = 0.035 * sin(uTime * 0.29) * life;
  float turn = 0.30 * sin(uTime * 0.21) * life;            // rotation about the vertical axis
  float ca = cos(ang), sa = sin(ang);
  lp = vec2(ca * lp.x + sa * lp.y, -sa * lp.x + ca * lp.y);
  float sq = cos(turn);
  lp.x /= sq;
  lp.y += lp.x * sin(turn) * 0.06;                         // a hint of perspective as it turns
  vec2 tuv = lp / (uShirt.zw * img) + 0.5;
  if (tuv.x > 0.0 && tuv.x < 1.0 && tuv.y > 0.0 && tuv.y < 1.0) {
    vec4 s = texture(tShirt, tuv);
    float side = (tuv.x - 0.5) * sin(turn);
    s.rgb *= 1.0 + side * 0.9;                              // the side turning away darkens
    c = mix(c, s.rgb, s.a);
  }
  return c;
}

vec3 shadeLayer(float id, sampler2D col, sampler2D dat, vec2 img, vec4 view, vec4 par, vec4 fx, vec2 p) {
  vec2 vis = coverVis(img);
  if (id < 0.5) return shadeMoon(col, dat, img, view, par, fx, p, vis);
  if (id < 1.5) return shadePovoa(col, dat, img, view, par, p, vis);
  if (id < 3.5) return shadeRoom(col, dat, img, view, par, p, vis);
  return shadeSpace(col, dat, img, view, par, p, vis);
}

vec3 layerColor(float id, sampler2D col, sampler2D dat, vec2 img, vec4 view, vec4 par, vec4 fx, vec2 s) {
  vec2 p = rotP(s - 0.5, view.w);
  if (fx.x < 0.002) return shadeLayer(id, col, dat, img, view, par, fx, p);
  // radial motion blur towards the centre of travel
  vec3 acc = vec3(0.0);
  for (int k = 0; k < 7; k++) {
    float f = float(k) / 6.0;
    acc += shadeLayer(id, col, dat, img, view, par, fx, p * (1.0 - fx.x * 0.085 * f));
  }
  return acc / 7.0;
}

vec4 clouds(vec2 s) {
  vec2 q = (s - 0.5) * vec2(uRes.x / uRes.y, 1.0);
  vec3 col = vec3(0.0);
  float acc = 0.0;
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float zz = fract(uCloud.y + fi * 0.25);
    float sc = mix(2.4, 0.2, zz * zz);
    vec2 cq = q * sc + vec2(fi * 7.31, fi * 3.17);
    float n = fbm(cq * 1.6);
    float dens = smoothstep(0.40, 0.62, n);
    float fade = smoothstep(0.0, 0.3, zz) * (1.0 - smoothstep(0.72, 1.0, zz));
    float a = dens * fade;
    float shade = fbm(cq * 1.6 + vec2(0.12, 0.22));
    vec3 lit = mix(vec3(0.74, 0.80, 0.90), vec3(1.0, 1.0, 1.0), smoothstep(0.35, 0.75, n + (n - shade) * 2.5));
    lit = mix(lit, lit * vec3(1.10, 0.94, 0.82), uCloud.z);
    col += lit * a * (1.0 - acc);
    acc += a * (1.0 - acc);
  }
  vec3 base = mix(vec3(0.88, 0.92, 0.98), vec3(0.98, 0.90, 0.82), uCloud.z);
  return vec4(acc > 0.001 ? col / acc : base, acc);
}

void main() {
  vec2 s = vec2(gl_FragCoord.x / uRes.x, 1.0 - gl_FragCoord.y / uRes.y);
  vec3 c = vec3(0.0);
  if (uMix < 0.999) c = layerColor(uIdA, tColA, tDatA, uImgA, uViewA, uParA, uFxA, s);
  if (uMix > 0.001) c = mix(c, layerColor(uIdB, tColB, tDatB, uImgB, uViewB, uParB, uFxB, s), uMix);
  if (uCloud.x > 0.001) {
    vec4 cl = clouds(s);
    float a = clamp(cl.a * 1.3 * uCloud.x + smoothstep(0.78, 1.0, uCloud.x), 0.0, 1.0);
    c = mix(c, cl.a > 0.001 ? cl.rgb : mix(vec3(0.88, 0.92, 0.98), vec3(0.98, 0.90, 0.82), uCloud.z), a);
  }
  c = mix(c, uFlash.rgb, uFlash.a);
  vec2 v = s - 0.5; v.x *= uRes.x / uRes.y;
  c *= 1.0 - uVig * smoothstep(0.35, 1.25, length(v));
  c += (hash12(gl_FragCoord.xy + fract(uTime * 7.0) * 91.0) - 0.5) * 0.016;
  c *= 1.0 - uFade;
  outColor = vec4(c, 1.0);
}
`;
