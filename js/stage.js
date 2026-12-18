import * as THREE from 'three';
import { VERT, FRAG } from './shader.js';

// Thin wrapper around Three.js: one full-screen quad and the scene shader.
export class Stage {
  constructor(canvas, { maxDpr = 2 } = {}) {
    const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!renderer.capabilities.isWebGL2) throw new Error('WebGL2 not available');
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    renderer.setClearColor(0x000000, 1);
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1);
    blank.needsUpdate = true;
    const v2 = () => ({ value: new THREE.Vector2(1, 1) });
    const v4 = () => ({ value: new THREE.Vector4() });
    this.u = {
      uRes: v2(), uTime: { value: 0 },
      tColA: { value: blank }, tDatA: { value: blank }, tColB: { value: blank }, tDatB: { value: blank },
      uImgA: v2(), uImgB: v2(), uIdA: { value: 0 }, uIdB: { value: 0 },
      uViewA: v4(), uViewB: v4(), uParA: v4(), uParB: v4(), uFxA: v4(), uFxB: v4(),
      uMix: { value: 0 }, uCloud: v4(), uFlash: v4(), uFade: { value: 0 }, uVig: { value: 0.35 },
      uMoonGeo: v4(), uMoonQ: { value: new THREE.Vector3() },
      tShirt: { value: blank }, uShirt: v4()
    };
    this.material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG,
      uniforms: this.u, depthTest: false, depthWrite: false
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    mesh.frustumCulled = false;
    this.scene.add(mesh);
    this.textures = {};
    this.slots = { A: null, B: null };
  }

  // A scene that shows another scene's photograph (the CV and laptop close-ups use the desk).
  alias(key, baseKey) {
    const t = this.textures[baseKey];
    if (t) this.textures[key] = t;
  }

  addSprite(scene, img) {
    const t = new THREE.Texture(img);
    t.flipY = false;
    t.generateMipmaps = true;
    t.minFilter = THREE.LinearMipmapLinearFilter;
    t.magFilter = THREE.LinearFilter;
    t.needsUpdate = true;
    this.renderer.initTexture(t);
    this.u.tShirt.value = t;
    const b = scene.sprite;
    this.u.uShirt.value.set(b.x, b.y, b.w, b.h);
  }

  addScene(scene, colorImg, dataImg) {
    const col = new THREE.Texture(colorImg);
    col.flipY = false;
    col.generateMipmaps = true;
    col.minFilter = THREE.LinearMipmapLinearFilter;
    col.magFilter = THREE.LinearFilter;
    col.needsUpdate = true;
    const dat = new THREE.Texture(dataImg);
    dat.flipY = false;
    dat.generateMipmaps = false;
    dat.minFilter = THREE.LinearFilter;
    dat.magFilter = THREE.LinearFilter;
    dat.needsUpdate = true;
    this.renderer.initTexture(col);
    this.renderer.initTexture(dat);
    this.textures[scene.key] = { col, dat, scene };
    if (scene.geo) {
      this.u.uMoonGeo.value.set(scene.geo.earthX, scene.geo.earthY, scene.geo.earthR, 0);
      this.u.uMoonQ.value.set(...scene.geo.q);
    }
  }

  has(key) { return !!this.textures[key]; }

  setSlot(slot, key) {
    if (this.slots[slot] === key) return;
    const t = this.textures[key];
    if (!t) return;
    this.slots[slot] = key;
    this.u['tCol' + slot].value = t.col;
    this.u['tDat' + slot].value = t.dat;
    this.u['uImg' + slot].value.set(t.scene.img.w, t.scene.img.h);
    this.u['uId' + slot].value = t.scene.shader;
  }

  setLayer(slot, L) {
    this.u['uView' + slot].value.set(L.view.cx, L.view.cy, L.view.zoom, L.view.roll || 0);
    this.u['uPar' + slot].value.set(L.par.x, L.par.y, L.focal, L.life);
    this.u['uFx' + slot].value.set(L.fx.blur, L.fx.drop, L.fx.gzoom, 0);
  }

  resize(w, h) {
    this.renderer.setSize(w, h, false);
    this.renderer.getDrawingBufferSize(this.u.uRes.value);
  }

  render() { this.renderer.render(this.scene, this.camera); }
}
