import * as THREE from 'three';
import { ClassId } from './types';

export interface ActiveFx {
  o: THREE.Object3D;
  t: number;
  dur: number;
  u: (k: number, dt: number) => void;
}

export interface ActiveParticle {
  m: THREE.Mesh;
  v: THREE.Vector3;
  l: number;
  L: number;
}

export interface LaterTask {
  d: number;
  f: () => void;
}

const PG = new THREE.SphereGeometry(0.14, 8, 6);
PG.userData.__sharedResource = true;
const PM: Record<number, THREE.MeshBasicMaterial> = {};
const getParticleMat = (c: number) =>
  PM[c] ||
  (PM[c] = Object.assign(
    new THREE.MeshBasicMaterial({
      color: c,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
    { userData: { __sharedResource: true } }
  ));

function disposeFxObj(root: THREE.Object3D) {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh & { geometry?: THREE.BufferGeometry; material?: THREE.Material | THREE.Material[] };
    if (mesh.geometry && !mesh.geometry.userData?.__sharedResource) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      if (Array.isArray(mesh.material)) {
        mesh.material.forEach((m) => {
          if (m && !m.userData?.__sharedResource) m.dispose();
        });
      } else if (!mesh.material.userData?.__sharedResource) {
        mesh.material.dispose();
      }
    }
  });
}

export const addm = (c: number, map?: THREE.Texture, opacity = 1) =>
  new THREE.MeshBasicMaterial({
    color: c,
    map: map || null,
    opacity,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

let _texGlow: THREE.CanvasTexture | null = null;
function getSoftGlowTex(): THREE.CanvasTexture {
  if (_texGlow) return _texGlow;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  const g = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(0.25, 'rgba(255,255,255,0.68)');
  g.addColorStop(0.6, 'rgba(255,255,255,0.18)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.__sharedResource = true;
  _texGlow = tex;
  return tex;
}

let _texSmoke: THREE.CanvasTexture | null = null;
function getSmokeCloudTex(): THREE.CanvasTexture {
  if (_texSmoke) return _texSmoke;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);
  const puffs = [
    [128, 128, 108, 0.36],
    [94, 114, 72, 0.34],
    [160, 118, 70, 0.32],
    [118, 154, 68, 0.32],
    [146, 94, 62, 0.28],
    [82, 148, 54, 0.22],
    [172, 150, 52, 0.22],
    [126, 126, 46, 0.45],
  ];
  puffs.forEach(([x, y, r, a]) => {
    const g = ctx.createRadialGradient(x, y, 2, x, y, r);
    g.addColorStop(0, `rgba(255,255,255,${a})`);
    g.addColorStop(0.55, `rgba(255,255,255,${a * 0.42})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.__sharedResource = true;
  _texSmoke = tex;
  return tex;
}

let _texRibbon: THREE.CanvasTexture | null = null;
function getFlameRibbonTex(): THREE.CanvasTexture {
  if (_texRibbon) return _texRibbon;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);
  for (let i = 0; i < 24; i++) {
    const x = 16 + (i / 23) * 224;
    const edgeFade = Math.sin((i / 23) * Math.PI);
    const y = 64 + Math.sin(i * 0.85) * 18;
    const rx = 28 + (i % 3) * 10;
    const g = ctx.createRadialGradient(x, y, 2, x, y, rx);
    g.addColorStop(0, `rgba(255,255,255,${0.52 * edgeFade})`);
    g.addColorStop(0.5, `rgba(255,255,255,${0.22 * edgeFade})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 256, 128);
  }
  const vMask = ctx.createLinearGradient(0, 0, 0, 128);
  vMask.addColorStop(0, 'rgba(0,0,0,0)');
  vMask.addColorStop(0.3, 'rgba(255,255,255,1)');
  vMask.addColorStop(0.7, 'rgba(255,255,255,1)');
  vMask.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.globalCompositeOperation = 'destination-in';
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, 256, 128);
  ctx.globalCompositeOperation = 'source-over';
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.__sharedResource = true;
  _texRibbon = tex;
  return tex;
}

let _texFlare: THREE.CanvasTexture | null = null;
function getSparkFlareTex(): THREE.CanvasTexture {
  if (_texFlare) return _texFlare;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  const core = ctx.createRadialGradient(64, 64, 1, 64, 64, 38);
  core.addColorStop(0, 'rgba(255,255,255,1)');
  core.addColorStop(0.35, 'rgba(255,255,255,0.65)');
  core.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = core;
  ctx.fillRect(0, 0, 128, 128);
  ctx.save();
  ctx.translate(64, 64);
  for (let a = 0; a < 2; a++) {
    ctx.rotate(Math.PI / 2);
    const ray = ctx.createLinearGradient(-56, 0, 56, 0);
    ray.addColorStop(0, 'rgba(255,255,255,0)');
    ray.addColorStop(0.5, 'rgba(255,255,255,0.85)');
    ray.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = ray;
    ctx.fillRect(-56, -3, 112, 6);
  }
  ctx.restore();
  const tex = new THREE.CanvasTexture(cv);
  tex.userData.__sharedResource = true;
  _texFlare = tex;
  return tex;
}

function createOrganicRibbonGeo(radius: number, height: number, arc = Math.PI * 1.15, segs = 28): THREE.BufferGeometry {
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = (t - 0.5) * arc;
    const wave = Math.sin(t * Math.PI * 2.5) * 0.25;
    const r = radius + Math.sin(t * Math.PI) * 0.35;
    const h = height * (0.25 + 0.75 * Math.sin(t * Math.PI));
    const x = Math.sin(ang) * r;
    const z = Math.cos(ang) * r;
    positions.push(x, -h * 0.5 + wave, z);
    positions.push(x * 1.06, h * 0.5 + wave, z * 1.06);
    uvs.push(t, 0, t, 1);
    if (i < segs) {
      const b = i * 2;
      indices.push(b, b + 1, b + 2, b + 1, b + 3, b + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createCrescentGeometry(radius: number, thickness: number, arc = Math.PI * 1.15, segs = 28): THREE.BufferGeometry {
  const positions: number[] = [];
  const indices: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const ang = (t - 0.5) * arc;
    // Taper sharply at both tips, thickest in the middle
    const profile = Math.sin(t * Math.PI);
    const w = thickness * (0.08 + 0.92 * Math.pow(profile, 0.72));
    const rOuter = radius + w * 0.45;
    const rInner = Math.max(0.15, radius - w * 0.55);
    const sinA = Math.sin(ang);
    const cosA = Math.cos(ang);
    positions.push(sinA * rInner, 0, cosA * rInner);
    positions.push(sinA * rOuter, 0, cosA * rOuter);
    if (i < segs) {
      const base = i * 2;
      indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createPolygonLine(radius: number, sides: number, color: number, opacity = 0.85): THREE.LineLoop {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i < sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    pts.push(new THREE.Vector3(Math.cos(a) * radius, 0, Math.sin(a) * radius));
  }
  return new THREE.LineLoop(
    new THREE.BufferGeometry().setFromPoints(pts),
    new THREE.LineBasicMaterial({ color, transparent: true, opacity, blending: THREE.AdditiveBlending })
  );
}

function createRuneSigilGroup(radius: number, color: number): THREE.Group {
  const grp = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.RingGeometry(radius * 0.92, radius, 48), addm(color));
  outer.rotation.x = -Math.PI / 2;
  const inner = new THREE.Mesh(new THREE.RingGeometry(radius * 0.54, radius * 0.6, 36), addm(0xffffff));
  inner.rotation.x = -Math.PI / 2;
  const tri1 = createPolygonLine(radius * 0.88, 3, color, 0.9);
  const tri2 = createPolygonLine(radius * 0.88, 3, 0xffffff, 0.75);
  tri2.rotation.y = Math.PI / 3;
  const core = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.22, 20), addm(color));
  core.rotation.x = -Math.PI / 2;
  (core.material as THREE.MeshBasicMaterial).opacity = 0.22;
  grp.add(outer, inner, tri1, tri2, core);
  return grp;
}

function createIceStarSealGroup(radius: number, color = 0x38bdf8): THREE.Group {
  const grp = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.RingGeometry(radius * 0.9, radius, 36), addm(color, undefined, 0.9));
  outer.rotation.x = -Math.PI / 2;
  const inner = new THREE.Mesh(new THREE.RingGeometry(radius * 0.56, radius * 0.62, 24), addm(0xe0f2fe, undefined, 0.82));
  inner.rotation.x = -Math.PI / 2;

  // 6-pointed hexagram star lines
  const tri1 = createPolygonLine(radius * 0.88, 3, 0xe0f2fe, 0.95);
  const tri2 = createPolygonLine(radius * 0.88, 3, color, 0.9);
  tri2.rotation.y = Math.PI / 3;

  // 6 crystalline frost spokes radiating to star tips
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    const spoke = new THREE.Mesh(
      new THREE.PlaneGeometry(radius * 0.08, radius * 0.82),
      addm(i % 2 === 0 ? 0xffffff : 0xbae6fd, undefined, 0.78)
    );
    spoke.rotation.x = -Math.PI / 2;
    spoke.rotation.z = -a;
    spoke.position.set(Math.sin(a) * radius * 0.42, 0.015, Math.cos(a) * radius * 0.42);
    grp.add(spoke);
  }

  const core = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.34, 18), addm(0x7dd3fc, getSoftGlowTex(), 0.45));
  core.rotation.x = -Math.PI / 2;
  core.position.y = 0.01;
  grp.add(outer, inner, tri1, tri2, core);
  return grp;
}

function createKnightShieldVfxMesh(mainCol: number, trimCol = 0xffffff, coreCol = 0xbae6fd): THREE.Group {
  const grp = new THREE.Group();

  const outerShape = new THREE.Shape();
  outerShape.moveTo(0, 0.72);
  outerShape.lineTo(0.46, 0.62);
  outerShape.lineTo(0.56, 0.16);
  outerShape.lineTo(0.42, -0.28);
  outerShape.lineTo(0, -0.76);
  outerShape.lineTo(-0.42, -0.28);
  outerShape.lineTo(-0.56, 0.16);
  outerShape.lineTo(-0.46, 0.62);
  outerShape.closePath();

  const innerShape = new THREE.Shape();
  innerShape.moveTo(0, 0.58);
  innerShape.lineTo(0.36, 0.5);
  innerShape.lineTo(0.44, 0.14);
  innerShape.lineTo(0.32, -0.22);
  innerShape.lineTo(0, -0.6);
  innerShape.lineTo(-0.32, -0.22);
  innerShape.lineTo(-0.44, 0.14);
  innerShape.lineTo(-0.36, 0.5);
  innerShape.closePath();

  const rimGeo = new THREE.ExtrudeGeometry(outerShape, {
    depth: 0.08,
    bevelEnabled: true,
    bevelThickness: 0.025,
    bevelSize: 0.025,
    bevelSegments: 2,
  });
  rimGeo.center();
  const rim = new THREE.Mesh(rimGeo, addm(trimCol, undefined, 0.92));

  const fieldGeo = new THREE.ExtrudeGeometry(innerShape, {
    depth: 0.06,
    bevelEnabled: false,
  });
  fieldGeo.center();
  const field = new THREE.Mesh(fieldGeo, addm(mainCol, undefined, 0.56));
  field.position.z = 0.015;

  const vCross = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.96, 0.09), addm(coreCol, undefined, 0.94));
  vCross.position.set(0, 0.02, 0.04);
  const hCross = new THREE.Mesh(new THREE.BoxGeometry(0.66, 0.11, 0.09), addm(coreCol, undefined, 0.94));
  hCross.position.set(0, 0.12, 0.04);
  const boss = new THREE.Mesh(new THREE.OctahedronGeometry(0.14, 0), addm(0xffffff, undefined, 0.98));
  boss.position.set(0, 0.12, 0.08);
  boss.scale.set(0.85, 1.25, 0.65);

  const glow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: getSoftGlowTex(),
      color: mainCol,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  glow.scale.set(2.2, 2.5, 1);

  grp.add(glow, rim, field, vCross, hCross, boss);
  return grp;
}

export class VfxManager {
  scene: THREE.Scene;
  FX: ActiveFx[] = [];
  PT: ActiveParticle[] = [];
  laterTasks: LaterTask[] = [];
  onShake?: (amount: number) => void;
  onFlash?: (color: string) => void;

  constructor(scene: THREE.Scene) {
    this.scene = scene;
  }

  clear() {
    this.FX.forEach((f) => {
      this.scene.remove(f.o);
      disposeFxObj(f.o);
    });
    this.FX = [];
    this.PT.forEach((p) => this.scene.remove(p.m));
    this.PT = [];
    this.laterTasks = [];
  }

  later(d: number, f: () => void) {
    this.laterTasks.push({ d, f });
  }

  fx(o: THREE.Object3D, dur: number, u: (k: number, dt: number) => void) {
    this.scene.add(o);
    this.FX.push({ o, t: 0, dur, u });
  }

  burst(p: THREE.Vector3, c: number, n: number, sp: number, up: number, life: number) {
    for (let i = 0; i < n && this.PT.length < 550; i++) {
      const m = new THREE.Mesh(PG, getParticleMat(c));
      m.position.copy(p);
      const a = Math.random() * 6.283;
      const s = Math.random() * sp;
      this.PT.push({
        m,
        v: new THREE.Vector3(Math.cos(a) * s, Math.random() * up, Math.sin(a) * s),
        l: life * (0.5 + Math.random() * 0.5),
        L: life,
      });
      this.scene.add(m);
    }
  }

  ring(p: THREE.Vector3, c: number, r: number, dur: number, y = 0.15) {
    const grp = new THREE.Group();
    grp.position.set(p.x, y, p.z);
    const outer = new THREE.Mesh(new THREE.RingGeometry(0.84, 1.0, 48), addm(c));
    outer.rotation.x = -Math.PI / 2;
    const innerCore = new THREE.Mesh(new THREE.RingGeometry(0.91, 0.96, 48), addm(0xffffff));
    innerCore.rotation.x = -Math.PI / 2;
    innerCore.position.y = 0.01;
    grp.add(outer, innerCore);
    this.fx(grp, dur, (k) => {
      const ease = 1 - Math.pow(1 - k, 2.2);
      grp.scale.setScalar(0.18 + ease * r);
      const op = Math.pow(1 - k, 1.3);
      (outer.material as THREE.MeshBasicMaterial).opacity = op * 0.9;
      (innerCore.material as THREE.MeshBasicMaterial).opacity = op * 0.75;
    });
  }

  fissures(p: THREE.Vector3, c: number, radius: number, dur = 0.95, count = 7) {
    const grp = new THREE.Group();
    grp.position.set(p.x, p.y + 0.12, p.z);
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
      const pts: THREE.Vector3[] = [];
      const segs = 5;
      for (let s = 0; s <= segs; s++) {
        const d = (s / segs) * radius;
        const jitter = s === 0 ? 0 : (Math.random() - 0.5) * 0.75;
        pts.push(
          new THREE.Vector3(
            Math.cos(ang) * d - Math.sin(ang) * jitter,
            0.02,
            Math.sin(ang) * d + Math.cos(ang) * jitter
          )
        );
      }
      grp.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({ color: i % 2 ? 0xffd27a : c, transparent: true, blending: THREE.AdditiveBlending })
        )
      );
    }
    this.fx(grp, dur, (k) => {
      const op = k < 0.2 ? k / 0.2 : Math.pow(1 - (k - 0.2) / 0.8, 1.4);
      grp.children.forEach((ch) => {
        const mat = (ch as THREE.Line).material as THREE.LineBasicMaterial;
        mat.opacity = op * 0.9;
      });
    });
  }

  pillar(p: THREE.Vector3, c: number, r: number, h: number, dur: number) {
    const grp = new THREE.Group();
    grp.position.set(p.x, p.y + h / 2, p.z);
    const outer = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.82, r * 1.15, h, 24, 1, true), addm(c));
    const core = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.32, r * 0.45, h * 1.02, 16, 1, true), addm(0xffffff));
    grp.add(outer, core);
    this.fx(grp, dur, (k, dt) => {
      outer.rotation.y += 3.5 * dt;
      const wScale = 1.05 - k * 0.65;
      grp.scale.set(wScale, 1 + k * 0.12, wScale);
      const fade = k < 0.12 ? k / 0.12 : 1 - (k - 0.12) / 0.88;
      (outer.material as THREE.MeshBasicMaterial).opacity = fade * 0.68;
      (core.material as THREE.MeshBasicMaterial).opacity = fade * 0.55;
    });
  }

  warpVortex(p: THREE.Vector3, c = 0x5ce1ff, dur = 1.0) {
    const grp = new THREE.Group();
    grp.position.set(p.x, p.y, p.z);
    const sigil = createRuneSigilGroup(2.1, c);
    sigil.position.y = 0.18;

    const helix = new THREE.Mesh(new THREE.TorusGeometry(1.45, 0.06, 8, 44), addm(0xffffff));
    helix.rotation.x = Math.PI / 2;
    helix.position.y = 0.6;

    const helix2 = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.08, 8, 44), addm(c));
    helix2.rotation.x = Math.PI / 2;
    helix2.position.y = 1.1;

    const beam = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.75, 15, 24, 1, true), addm(c));
    beam.position.y = 7.5;

    grp.add(sigil, helix, helix2, beam);
    this.fx(grp, dur, (k, dt) => {
      sigil.rotation.y += 2.6 * dt;
      helix.position.y = 0.4 + k * 5.8;
      helix.rotation.z += 5.5 * dt;
      helix2.position.y = 0.9 + k * 4.6;
      helix2.rotation.z -= 4.2 * dt;
      const sc = 0.78 + Math.sin(k * Math.PI) * 0.45;
      sigil.scale.setScalar(sc);
      beam.scale.set(1.05 - k * 0.55, 1, 1.05 - k * 0.55);
      const fade = k < 0.2 ? k / 0.2 : 1 - (k - 0.2) / 0.8;
      sigil.traverse((ch) => {
        const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
        if (mat && typeof mat.opacity === 'number') mat.opacity = fade * 0.85;
      });
      (helix.material as THREE.MeshBasicMaterial).opacity = fade * 0.85;
      (helix2.material as THREE.MeshBasicMaterial).opacity = fade * 0.7;
      (beam.material as THREE.MeshBasicMaterial).opacity = fade * 0.42;
    });
    this.burst(new THREE.Vector3(p.x, p.y + 0.8, p.z), c, 32, 4.5, 9.5, dur * 0.95);
  }

  slash(pos: THREE.Vector3, ry: number, sc: number, c: number, y = 1.4, tilt = 0) {
    const w = new THREE.Group();
    w.position.copy(pos);
    w.position.y = y;
    w.rotation.set(0, ry, tilt);
    const outer = new THREE.Mesh(createCrescentGeometry(1.65 * sc, 0.78 * sc, Math.PI * 1.18, 28), addm(c));
    const core = new THREE.Mesh(createCrescentGeometry(1.68 * sc, 0.34 * sc, Math.PI * 1.04, 24), addm(0xffffff));
    core.position.y = 0.015;
    w.add(outer, core);
    this.fx(w, 0.32, (k) => {
      const ease = 1 - Math.pow(1 - k, 2.2);
      w.scale.setScalar(0.68 + ease * 0.65);
      w.rotation.y = ry + (ease - 0.5) * 1.35;
      outer.position.z = 0.25 + ease * 1.8 * sc;
      core.position.z = outer.position.z;
      const op = Math.pow(1 - k, 1.35);
      (outer.material as THREE.MeshBasicMaterial).opacity = op * 0.92;
      (core.material as THREE.MeshBasicMaterial).opacity = op * 0.85;
    });
  }

  bolt(a: THREE.Vector3, b: THREE.Vector3, c = 0xffee66) {
    const g = new THREE.Group();
    for (let n = 0; n < 4; n++) {
      const pts: THREE.Vector3[] = [];
      const isFork = n >= 2;
      const startPt = isFork ? a.clone().lerp(b, 0.35 + (n - 2) * 0.2) : a;
      const endPt = isFork
        ? b.clone().add(new THREE.Vector3((Math.random() - 0.5) * 4.5, 0, (Math.random() - 0.5) * 4.5))
        : b;
      const segs = 10;
      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const amp = i && i < segs ? (isFork ? 1.4 : 1.9) : 0;
        pts.push(
          new THREE.Vector3(
            startPt.x + (endPt.x - startPt.x) * t + (Math.random() - 0.5) * amp,
            startPt.y + (endPt.y - startPt.y) * t,
            startPt.z + (endPt.z - startPt.z) * t + (Math.random() - 0.5) * amp
          )
        );
      }
      g.add(
        new THREE.Line(
          new THREE.BufferGeometry().setFromPoints(pts),
          new THREE.LineBasicMaterial({
            color: n === 0 ? 0xffffff : c,
            transparent: true,
            blending: THREE.AdditiveBlending,
          })
        )
      );
    }
    const coreBeam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.14, 0.24, Math.max(1, Math.abs(b.y - a.y)), 8),
      addm(0xdbeafe)
    );
    coreBeam.position.set(b.x, (a.y + b.y) / 2, b.z);
    g.add(coreBeam);
    this.fx(g, 0.38, (k) => {
      const flicker = k < 0.35 ? (Math.sin(k * 90) > 0 ? 1 : 0.65) : 1 - (k - 0.35) / 0.65;
      g.children.forEach((o, idx) => {
        const mat = (o as THREE.Mesh).material as THREE.Material & { opacity: number };
        if (mat) mat.opacity = Math.max(0, flicker * (idx === g.children.length - 1 ? 0.55 : 0.95));
      });
    });
    this.ring(b, c, 3.6, 0.38, b.y + 0.14);
  }

  mageProjectile(from: THREE.Vector3, to: THREE.Vector3, colorHex = 0x38bdf8, onArrive?: () => void) {
    const grp = new THREE.Group();
    const start = from.clone().setY(from.y + 1.5);
    const end = to.clone().setY(to.y + 1.1);
    grp.position.copy(start);

    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 1), addm(colorHex));
    const core = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), addm(0xffffff));
    const halo = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.03, 6, 20), addm(colorHex));
    grp.add(orb, core, halo);

    let arrived = false;
    this.fx(grp, 0.21, (k) => {
      grp.position.lerpVectors(start, end, k);
      grp.position.y += Math.sin(k * Math.PI) * 0.55;
      orb.rotation.y += 0.35;
      orb.rotation.x += 0.25;
      halo.rotation.z += 0.45;
      if (k >= 0.92 && !arrived) {
        arrived = true;
        this.burst(end, colorHex, 14, 5, 4, 0.4);
        this.ring(end, colorHex, 2.2, 0.28, Math.max(0.15, end.y - 0.5));
        onArrive?.();
      }
    });
  }

  teleportVfx(fromPos: THREE.Vector3, toPos: THREE.Vector3, colorHex = 0x38bdf8) {
    const glowTex = getSoftGlowTex();
    const flareTex = getSparkFlareTex();
    const ribTex = getFlameRibbonTex();

    // Departure collapsing arcane sigil & shadow wisps
    const depSigil = createRuneSigilGroup(2.1, colorHex);
    depSigil.position.set(fromPos.x, fromPos.y + 0.16, fromPos.z);
    const depGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: colorHex,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    depGlow.position.set(0, 1.35, 0);
    depGlow.scale.set(3.2, 4.2, 1);
    depSigil.add(depGlow);
    this.fx(depSigil, 0.42, (k, dt) => {
      depSigil.rotation.y += 7 * dt;
      depSigil.scale.setScalar(Math.max(0.12, 1 - k * 0.72));
      const op = (1 - k) * 0.88;
      depSigil.traverse((ch) => {
        const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
        if (mat && typeof mat.opacity === 'number') mat.opacity = op;
      });
    });
    this.burst(fromPos.clone().setY(fromPos.y + 1.1), colorHex, 18, 5, 6, 0.42);

    // Spatial warp streak connecting departure and arrival
    const dist = Math.max(0.5, fromPos.distanceTo(toPos));
    const yaw = Math.atan2(toPos.x - fromPos.x, toPos.z - fromPos.z);
    const mid = fromPos.clone().lerp(toPos, 0.5);
    const streakGrp = new THREE.Group();
    streakGrp.position.set(mid.x, mid.y + 1.25, mid.z);
    streakGrp.rotation.y = yaw;
    const beam = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, dist),
      addm(0xe0f2fe, ribTex, 0.9)
    );
    beam.rotation.x = Math.PI / 2;
    streakGrp.add(beam);
    for (let s = 0; s < 6; s++) {
      const sp = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: flareTex,
          color: s % 2 ? 0xffffff : colorHex,
          transparent: true,
          opacity: 0.92,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        })
      );
      sp.position.set((Math.random() - 0.5) * 0.8, (Math.random() - 0.5) * 0.6, ((s / 5) - 0.5) * dist * 0.85);
      sp.scale.setScalar(0.95);
      streakGrp.add(sp);
    }
    this.fx(streakGrp, 0.34, (k) => {
      (beam.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;
      streakGrp.scale.set(1 - k * 0.65, 1, 1);
      streakGrp.children.forEach((ch) => {
        if (ch instanceof THREE.Sprite) ch.material.opacity = 1 - k;
      });
    });

    // Arrival arcane sigil + shockwave burst
    const arrSigil = createRuneSigilGroup(2.8, 0xffffff);
    arrSigil.position.set(toPos.x, toPos.y + 0.18, toPos.z);
    const arrGlow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    arrGlow.position.y = 1.4;
    arrGlow.scale.set(5.2, 5.2, 1);
    arrSigil.add(arrGlow);
    this.fx(arrSigil, 0.55, (k, dt) => {
      arrSigil.rotation.y -= 5.2 * dt;
      arrSigil.scale.setScalar(0.45 + k * 0.85);
      const op = Math.pow(1 - k, 1.2) * 0.92;
      arrSigil.traverse((ch) => {
        const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
        if (mat && typeof mat.opacity === 'number') mat.opacity = op;
      });
    });
    this.ring(toPos, colorHex, 4.6, 0.44, toPos.y + 0.16);
    this.burst(toPos.clone().setY(toPos.y + 1.0), colorHex, 26, 7, 6, 0.52);
  }

  renderSkillVisual(
    K: string,
    c: number,
    p: THREE.Vector3,
    q: THREE.Vector3,
    ry: number,
    isRemote = false,
    classId: ClassId = 'swordsman',
    classTier: 1 | 2 | 3 = 1
  ) {
    const fwd = new THREE.Vector3(Math.sin(ry), 0, Math.cos(ry));
    const isMage = classId === 'mage';
    const isAssn = classId === 'assassin';
    const tierMult = classTier === 3 ? 1.28 : classTier === 2 ? 1.14 : 1.0;

    // Distinct Class 1 / 2 / 3 signature caster aura on active skills
    if (K !== 'hit' && K !== 'twin_hit') {
      if (isMage) {
        const sigil = createRuneSigilGroup(1.85 * tierMult, c || 0x38bdf8);
        sigil.position.set(p.x, p.y + 0.16, p.z);
        this.fx(sigil, 0.62, (k, dt) => {
          sigil.rotation.y += (classTier === 3 ? 6.2 : 4.2) * dt;
          sigil.scale.setScalar((0.75 + k * 0.55) * tierMult);
          const op = (1 - k) * 0.85;
          sigil.traverse((ch) => {
            const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
            if (mat && typeof mat.opacity === 'number') mat.opacity = op;
          });
        });
        if (classTier >= 2) {
          const haloRibbon = new THREE.Mesh(
            createOrganicRibbonGeo(2.2 * tierMult, 1.35, Math.PI * 1.4, 24),
            addm(classTier === 3 ? 0xfbbf24 : 0xc084fc, getFlameRibbonTex(), 0.72)
          );
          haloRibbon.position.set(p.x, p.y + 1.45, p.z);
          this.fx(haloRibbon, 0.58, (k, dt) => {
            haloRibbon.rotation.y -= 5.2 * dt;
            (haloRibbon.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.72;
          });
        }
      } else if (isAssn) {
        this.slash(p, ry, 1.05 * tierMult, c || 0xf43f5e, p.y + 1.25, 0.55);
        this.slash(p, ry, 1.05 * tierMult, 0x34d399, p.y + 1.25, -0.55);
        if (classTier >= 2) {
          const mist = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: getSmokeCloudTex(),
              color: classTier === 3 ? 0x31102f : 0x1e1b2e,
              transparent: true,
              opacity: 0.65,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          mist.position.set(p.x, p.y + 1.15, p.z);
          mist.scale.setScalar(3.4 * tierMult);
          this.fx(mist, 0.52, (k) => {
            mist.scale.setScalar((3.4 + k * 2.2) * tierMult);
            mist.material.opacity = (1 - k) * 0.62;
          });
        }
      } else if (classTier >= 2) {
        // Swordsman Class 2 / 3 golden blade-aura crest around caster
        const rib = new THREE.Mesh(
          createOrganicRibbonGeo(2.1 * tierMult, 1.5, Math.PI * 1.25, 24),
          addm(classTier === 3 ? 0xfbbf24 : c || 0x38bdf8, getFlameRibbonTex(), 0.8)
        );
        rib.position.set(p.x, p.y + 1.2, p.z);
        rib.rotation.y = ry;
        this.fx(rib, 0.5, (k, dt) => {
          rib.rotation.y += 4.5 * dt;
          rib.scale.setScalar(0.85 + k * 0.55);
          (rib.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.8;
        });
      }
    }

    if (K === 'hit') {
      this.slash(p, ry, 0.92, c || 0xaadfff, p.y + 1.38, (Math.random() - 0.5) * 0.45);
    } else if (K === 'twin_hit') {
      this.slash(p, ry, 0.88, c || 0xf43f5e, p.y + 1.35, -0.48);
      this.slash(p, ry, 0.88, 0x34d399, p.y + 1.35, 0.48);
    } else if (K === 'arc') {
      const g = new THREE.Group();
      g.position.set(p.x, p.y + 1.35, p.z);
      g.rotation.y = ry;
      if (isMage) {
        for (let b = -1; b <= 1; b++) {
          const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 1), addm(c));
          const orbCore = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 6), addm(0xffffff));
          orb.add(orbCore);
          orb.position.set(b * 1.15, 0, Math.abs(b) * -0.45);
          g.add(orb);
        }
        this.fx(g, 0.46, (k, dt) => {
          g.position.addScaledVector(fwd, 26 * dt);
          g.children.forEach((ch, idx) => {
            ch.rotation.y += (8 + idx * 3) * dt;
            ch.rotation.z += 5 * dt;
            const mat = (ch as THREE.Mesh).material as THREE.MeshBasicMaterial;
            if (mat) mat.opacity = 1 - k;
          });
        });
      } else if (isAssn) {
        [-0.42, 0.42].forEach((tilt, idx) => {
          const cres = new THREE.Mesh(
            createCrescentGeometry(1.75, 0.72, Math.PI * 1.05, 24),
            addm(idx === 0 ? c : 0x34d399)
          );
          cres.rotation.z = tilt;
          g.add(cres);
        });
        this.fx(g, 0.36, (k, dt) => {
          g.position.addScaledVector(fwd, 29 * dt);
          g.scale.setScalar(0.75 + k * 1.1);
          g.children.forEach((ch) => {
            ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
          });
        });
      } else {
        const cresOuter = new THREE.Mesh(createCrescentGeometry(2.25, 0.98, Math.PI * 1.25, 32), addm(c));
        const cresCore = new THREE.Mesh(createCrescentGeometry(2.3, 0.42, Math.PI * 1.1, 28), addm(0xffffff));
        cresCore.position.y = 0.02;
        g.add(cresOuter, cresCore);
        this.fx(g, 0.42, (k, dt) => {
          g.position.addScaledVector(fwd, 23 * dt);
          g.scale.setScalar(0.7 + k * 1.25);
          (cresOuter.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.92;
          (cresCore.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;
        });
      }
      if (!isRemote) this.burst(p.clone().add(fwd.clone().multiplyScalar(3)).setY(p.y + 1.3), c, 24, 6, 3, 0.55);
    } else if (K === 'nova') {
      const origin = isMage ? q : p;
      if (isMage) {
        this.ring(origin, c, 9.2, 0.72, origin.y + 0.15);
        this.ring(origin, 0xffffff, 5.5, 0.55, origin.y + 0.22);
        this.pillar(origin, c, 2.1, 16, 0.8);
      } else if (isAssn) {
        this.ring(origin, c, 8.2, 0.55, origin.y + 0.15);
        for (let b = 0; b < 6; b++) {
          this.slash(origin, ry + (b / 6) * Math.PI * 2, 1.3, b % 2 ? c : 0x34d399, origin.y + 1.1, (b % 2 ? 1 : -1) * 0.35);
        }
      } else {
        this.ring(origin, c, 8.5, 0.68, origin.y + 0.15);
        this.fissures(origin, c, 7.2, 0.7, 6);
        this.pillar(origin, c, 1.6, 13, 0.75);
      }
      if (!isRemote) {
        this.onShake?.(0.55);
      }
      this.burst(origin.clone().setY(origin.y + 0.6), c, isRemote ? 32 : 55, 9, 11, 0.85);
    } else if (K === 'gale') {
      const g = new THREE.Group();
      g.position.set(p.x, p.y + 1.25, p.z);
      for (let b = 0; b < 3; b++) {
        const bl = isMage
          ? new THREE.Mesh(new THREE.OctahedronGeometry(0.48, 0), addm(c))
          : new THREE.Mesh(createCrescentGeometry(1.55, 0.55, Math.PI * 0.95, 20), addm(b === 1 ? 0xffffff : c));
        if (isMage) {
          const ang = (b / 3) * Math.PI * 2;
          bl.position.set(Math.cos(ang) * 1.4, b * 0.35, Math.sin(ang) * 1.4);
        } else {
          bl.position.y = (b - 1) * 0.38;
          bl.rotation.y = b * 2.1;
          bl.rotation.z = (b - 1) * 0.25;
        }
        g.add(bl);
      }
      this.fx(g, 0.48, (k, dt) => {
        g.position.addScaledVector(fwd, (isAssn ? 28 : 24) * dt);
        g.rotation.y += (isAssn ? 22 : 16) * dt;
        g.children.forEach((ch) => {
          ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
        });
      });
      if (!isRemote) this.burst(p.clone().setY(p.y + 1.2), c, 24, 7, 4, 0.5);
    } else if (K === 'bolt') {
      this.bolt(new THREE.Vector3(q.x, 22, q.z), q.clone(), c || 0xffee66);
      if (!isRemote) this.burst(q.clone().setY(q.y + 0.6), c, 26, 7, 7, 0.6);
    } else if (K === 'stone') {
      const g = new THREE.Group();
      g.position.set(p.x, p.y + 1.3, p.z);
      for (let s = 0; s < 5; s++) {
        const ang = (s / 5) * Math.PI * 2;
        const rk = isMage
          ? new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), addm(c))
          : new THREE.Mesh(new THREE.DodecahedronGeometry(0.48, 0), new THREE.MeshStandardMaterial({ color: c, roughness: 0.5, metalness: 0.25 }));
        rk.position.set(Math.cos(ang) * 2.2, Math.sin(s * 1.2) * 0.25, Math.sin(ang) * 2.2);
        g.add(rk);
      }
      this.fx(g, 0.65, (k, dt) => {
        g.rotation.y += 8 * dt;
        g.scale.setScalar(1 - k * 0.35);
      });
      if (!isRemote) this.burst(p.clone().setY(p.y + 1), c, 22, 6, 5, 0.55);
    } else if (K === 'dash') {
      if (isMage) {
        const dest = p.distanceToSquared(q) > 0.2 ? q : p.clone().add(fwd.clone().multiplyScalar(10));
        this.teleportVfx(p, dest, c || 0x38bdf8);
      } else if (isAssn) {
        const g = new THREE.Group();
        g.position.set(p.x, p.y + 1.35, p.z);
        g.rotation.y = ry;
        const rib = new THREE.Mesh(createOrganicRibbonGeo(1.4, 2.2, Math.PI * 1.1, 20), addm(c, getFlameRibbonTex(), 0.85));
        rib.rotation.x = Math.PI / 2;
        const cres = new THREE.Mesh(createCrescentGeometry(1.5, 0.65, Math.PI * 0.95, 18), addm(0xffffff));
        cres.position.z = 0.7;
        g.add(rib, cres);
        this.fx(g, 0.36, (k, dt) => {
          g.position.addScaledVector(fwd, 30 * dt);
          g.scale.setScalar(1.15 - k * 0.4);
          (rib.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;
          (cres.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.8;
        });
        if (!isRemote) this.burst(p.clone().setY(p.y + 1.2), c, 20, 6, 4, 0.45);
      } else {
        // Swordsman: Shield Charge with dramatic expanding energy shield barrier!
        const shieldCol = c || 0x38bdf8;
        const g = new THREE.Group();
        g.position.set(p.x, p.y + 1.35, p.z);
        g.rotation.y = ry;

        const shieldObj = createKnightShieldVfxMesh(shieldCol, 0x93c5fd, 0xffffff);
        shieldObj.position.z = 0.9;
        const shockRingA = new THREE.Mesh(new THREE.TorusGeometry(0.95, 0.08, 8, 28), addm(0xffffff, undefined, 0.85));
        shockRingA.position.z = 0.7;
        const shockRingB = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.06, 8, 28), addm(shieldCol, undefined, 0.75));
        shockRingB.position.z = 0.3;
        g.add(shieldObj, shockRingA, shockRingB);

        this.fx(g, 0.42, (k, dt) => {
          g.position.addScaledVector(fwd, 28 * dt);
          const expand = 0.68 + Math.pow(k, 0.68) * 2.25;
          shieldObj.scale.setScalar(expand);
          shockRingA.scale.setScalar(0.85 + k * 1.9);
          shockRingB.scale.setScalar(0.75 + k * 2.35);
          const fade = Math.min(1, (1 - k) * 1.45);
          g.traverse((ch) => {
            if (ch instanceof THREE.Sprite) ch.material.opacity = fade * 0.72;
            else {
              const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
              if (mat && typeof mat.opacity === 'number') mat.opacity = fade * 0.9;
            }
          });
        });
        this.ring(p, shieldCol, 5.2, 0.38, p.y + 0.16);
        if (!isRemote) this.burst(p.clone().add(fwd.clone().multiplyScalar(2)).setY(p.y + 1.3), shieldCol, 28, 7, 5, 0.5);
      }
    } else if (K === 'lance') {
      if (!isMage && !isAssn) {
        // Swordsman: Throw spinning 3D Knight Shield projectile!
        const shieldCol = c || 0x38bdf8;
        const g = new THREE.Group();
        g.position.set(p.x, p.y + 1.35, p.z);
        g.rotation.y = ry;

        const spinWrap = new THREE.Group();
        spinWrap.position.z = 1.2;
        spinWrap.rotation.x = Math.PI / 2 - 0.15;
        const thrownShield = createKnightShieldVfxMesh(shieldCol, 0xe0f2fe, 0xffffff);
        thrownShield.scale.setScalar(1.32);
        const outerDisk = new THREE.Mesh(new THREE.RingGeometry(0.95, 1.22, 32), addm(shieldCol, undefined, 0.85));
        const wakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.92, 0.06, 8, 28), addm(0xffffff, undefined, 0.82));
        spinWrap.add(thrownShield, outerDisk, wakeRing);
        g.add(spinWrap);

        this.fx(g, 0.52, (k, dt) => {
          g.position.addScaledVector(fwd, 30 * dt);
          spinWrap.rotation.z += 22 * dt;
          wakeRing.scale.setScalar(0.95 + k * 0.85);
          const fade = Math.min(1, (1 - k) * 1.4);
          g.traverse((ch) => {
            if (ch instanceof THREE.Sprite) ch.material.opacity = fade * 0.72;
            else {
              const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
              if (mat && typeof mat.opacity === 'number') mat.opacity = fade * 0.9;
            }
          });
        });
        if (!isRemote) {
          this.later(0.18, () => {
            const impactPos = p.clone().add(fwd.clone().multiplyScalar(6.5));
            this.ring(impactPos, shieldCol, 4.8, 0.42, impactPos.y + 0.16);
            this.burst(impactPos.clone().setY(impactPos.y + 1.25), shieldCol, 30, 8, 6, 0.55);
          });
        }
      } else {
        const g = new THREE.Group();
        g.position.set(p.x, p.y + 1.35, p.z);
        g.rotation.y = ry;
        const spM = new THREE.Mesh(new THREE.ConeGeometry(0.42, 6.2, 10), addm(c));
        spM.rotation.x = Math.PI / 2;
        spM.position.z = 2.4;
        const spCore = new THREE.Mesh(new THREE.ConeGeometry(0.18, 5.6, 8), addm(0xffffff));
        spCore.rotation.x = Math.PI / 2;
        spCore.position.z = 2.5;
        const wakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.72, 0.05, 6, 20), addm(c));
        wakeRing.position.z = 0.9;
        g.add(spM, spCore, wakeRing);
        this.fx(g, 0.46, (k, dt) => {
          g.position.addScaledVector(fwd, 28 * dt);
          wakeRing.scale.setScalar(1 + k * 0.9);
          (spM.material as THREE.MeshBasicMaterial).opacity = 1 - k;
          (spCore.material as THREE.MeshBasicMaterial).opacity = 1 - k;
          (wakeRing.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.7;
        });
        if (!isRemote) this.burst(p.clone().add(fwd.clone().multiplyScalar(4)).setY(p.y + 1.3), c, 28, 7, 5, 0.55);
      }
    } else if (K === 'frost') {
      const origin = isMage ? q : p;
      const g = new THREE.Group();
      g.position.set(origin.x, origin.y + 0.2, origin.z);
      for (let f = 0; f < 8; f++) {
        const a = (f / 8) * Math.PI * 2;
        const spire = new THREE.Mesh(new THREE.ConeGeometry(0.45, 2.8 + (f % 2) * 0.8, 5), addm(f % 2 ? 0xe0f2fe : c));
        spire.position.set(Math.cos(a) * 4.2, 1.1, Math.sin(a) * 4.2);
        spire.rotation.z = Math.sin(a) * 0.25;
        spire.rotation.x = -Math.cos(a) * 0.25;
        g.add(spire);
      }
      this.fx(g, 0.75, (k, dt) => {
        g.rotation.y += 2.2 * dt;
        const sc = k < 0.2 ? k / 0.2 : 1;
        g.scale.set(0.75 + k * 0.45, sc, 0.75 + k * 0.45);
        g.children.forEach((ch) => {
          ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
        });
      });
      this.ring(origin, c, 9, 0.7, origin.y + 0.15);
    } else if (K === 'chain') {
      const g = new THREE.Group();
      g.position.set(p.x, p.y + 1.3, p.z);
      g.rotation.y = ry;
      for (let i = 1; i <= 6; i++) {
        const lk = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.08, 8, 16), addm(i % 2 ? 0xffffff : c));
        lk.position.z = i * 1.25;
        lk.rotation.y = i % 2 ? Math.PI / 2 : 0;
        g.add(lk);
      }
      this.fx(g, 0.65, (k) => {
        g.scale.set(1, 1, 0.5 + k * 0.85);
        g.children.forEach((ch) => {
          ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
        });
      });
      this.ring(q, c, 3.8, 0.5, q.y + 0.15);
    } else if (K === 'heal') {
      this.ring(p, c || 0x66ff99, 6.5, 0.7, p.y + 0.15);
      this.pillar(p, c || 0x66ff99, 1.05, 12, 0.7);
      if (!isRemote) this.burst(p.clone().setY(p.y + 1.2), c || 0x66ff99, 32, 5, 7, 0.75);
    } else if (K === 'tidal') {
      if (!isMage && !isAssn) {
        // Swordsman: Throw 6 spinning Knight Shields orbiting radially around caster!
        const shieldCol = c || 0x38bdf8;
        const g = new THREE.Group();
        g.position.set(p.x, p.y + 1.25, p.z);
        const shields: { sh: THREE.Group; ang: number }[] = [];
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const sh = createKnightShieldVfxMesh(shieldCol, 0xe0f2fe, 0xffffff);
          sh.scale.setScalar(1.05);
          sh.rotation.x = Math.PI / 2 - 0.25;
          sh.position.set(Math.cos(ang) * 1.4, 0, Math.sin(ang) * 1.4);
          g.add(sh);
          shields.push({ sh, ang });
        }
        const orbitRing = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.14, 8, 36), addm(shieldCol, undefined, 0.8));
        orbitRing.rotation.x = Math.PI / 2;
        g.add(orbitRing);

        this.fx(g, 0.82, (k, dt) => {
          g.rotation.y += 6.2 * dt;
          const rad = 1.4 + Math.sin(k * Math.PI * 0.85) * 7.6;
          orbitRing.scale.setScalar(rad / 4.2);
          for (let i = 0; i < shields.length; i++) {
            const item = shields[i];
            item.sh.position.set(Math.cos(item.ang) * rad, Math.sin(k * Math.PI) * 0.35, Math.sin(item.ang) * rad);
            item.sh.rotation.z += 15 * dt;
          }
          const fade = Math.min(1, (1 - k) * 1.35);
          g.traverse((ch) => {
            if (ch instanceof THREE.Sprite) ch.material.opacity = fade * 0.7;
            else {
              const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
              if (mat && typeof mat.opacity === 'number') mat.opacity = fade * 0.88;
            }
          });
        });
        this.ring(p, shieldCol, 9.8, 0.82, p.y + 0.16);
        if (!isRemote) this.burst(p.clone().setY(p.y + 1.2), shieldCol, 34, 8, 5, 0.65);
      } else {
        const origin = isMage ? q : p;
        const g = new THREE.Group();
        g.position.set(origin.x, origin.y + 1.1, origin.z);
        const waveM = new THREE.Mesh(new THREE.CylinderGeometry(7.2, 8.6, 2.4, 36, 1, true), addm(c));
        const crestRing = new THREE.Mesh(new THREE.TorusGeometry(7.3, 0.24, 8, 36), addm(0xe0f2fe));
        crestRing.rotation.x = Math.PI / 2;
        crestRing.position.y = 1.15;
        g.add(waveM, crestRing);
        this.fx(g, 0.8, (k, dt) => {
          g.rotation.y += 3 * dt;
          g.scale.set(0.28 + k * 0.95, 1 + k * 0.35, 0.28 + k * 0.95);
          (waveM.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.82;
          (crestRing.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
        });
        this.ring(origin, c, 9.5, 0.8, origin.y + 0.15);
      }
    } else if (K === 'meteor') {
      const targetSigil = createRuneSigilGroup(4.6, c || 0xff4422);
      targetSigil.position.set(q.x, q.y + 0.18, q.z);
      this.fx(targetSigil, 0.85, (k, dt) => {
        targetSigil.rotation.y += 3 * dt;
        targetSigil.scale.setScalar(0.75 + Math.sin(k * Math.PI) * 0.3);
        const op = k < 0.85 ? 0.9 : (1 - k) / 0.15;
        targetSigil.traverse((ch) => {
          const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
          if (mat && typeof mat.opacity === 'number') mat.opacity = op;
        });
      });

      const meteorGrp = new THREE.Group();
      meteorGrp.position.set(q.x, 22, q.z);
      const mBall = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.45, 1),
        new THREE.MeshStandardMaterial({ color: 0x3b120c, emissive: c || 0xff4411, emissiveIntensity: 2.2, roughness: 0.65 })
      );
      const flameShell = new THREE.Mesh(new THREE.ConeGeometry(1.9, 6.2, 14, 1, true), addm(c || 0xff6622));
      flameShell.position.y = 2.5;
      const flameCore = new THREE.Mesh(new THREE.ConeGeometry(0.95, 4.8, 12, 1, true), addm(0xfff3b0));
      flameCore.position.y = 2.0;
      meteorGrp.add(mBall, flameShell, flameCore);
      this.fx(meteorGrp, 0.84, (k, dt) => {
        const drop = Math.pow(k, 1.35);
        meteorGrp.position.y = 22 * (1 - drop) + q.y + 1.0;
        mBall.rotation.x += 10 * dt;
        mBall.rotation.y += 12 * dt;
        flameShell.rotation.y += 8 * dt;
      });
      this.later(0.82, () => {
        this.ring(q, c || 0xff4422, 9.5, 0.85, q.y + 0.2);
        this.fissures(q, c || 0xff5522, 8.0, 1.15, 8);
        this.burst(q.clone().setY(q.y + 1), c || 0xff6622, isRemote ? 42 : 75, 11, 13, 1);
        this.pillar(q, c || 0xff7a22, 2.6, 18, 0.8);
        if (!isRemote) this.onShake?.(0.95);
      });
    } else if (K === 'solar') {
      if (!isMage && !isAssn) {
        // Swordsman: Leap & slam shield onto ground, expanding giant ground shield sigil!
        const origin = p.clone();
        const shieldCol = c || 0xfacc15;
        this.ring(origin, 0xfef08a, 3.2, 0.32, origin.y + 0.15);
        this.later(0.18, () => {
          const groundShield = new THREE.Group();
          groundShield.position.set(origin.x, origin.y + 0.18, origin.z);
          const flatShield = createKnightShieldVfxMesh(shieldCol, 0xfff7ed, 0xffffff);
          flatShield.rotation.x = -Math.PI / 2;
          flatShield.rotation.z = ry;
          const haloRing = new THREE.Mesh(new THREE.RingGeometry(0.84, 0.96, 48), addm(shieldCol, undefined, 0.9));
          haloRing.rotation.x = -Math.PI / 2;
          groundShield.add(flatShield, haloRing);

          this.fx(groundShield, 0.92, (k) => {
            const ease = 1 - Math.pow(1 - k, 2.3);
            const sc = 0.5 + ease * 12.2;
            groundShield.scale.set(sc, 1, sc);
            const op = Math.pow(1 - k, 1.15);
            groundShield.traverse((ch) => {
              if (ch instanceof THREE.Sprite) ch.material.opacity = op * 0.72;
              else {
                const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
                if (mat && typeof mat.opacity === 'number') mat.opacity = op * 0.92;
              }
            });
          });
          this.ring(origin, shieldCol, 13.5, 0.86, origin.y + 0.2);
          this.fissures(origin, shieldCol, 11.2, 1.0, 10);
          this.pillar(origin, shieldCol, 2.6, 18, 0.74);
          this.burst(origin.clone().setY(origin.y + 1.0), shieldCol, isRemote ? 36 : 64, 11, 10, 0.85);
          if (!isRemote) this.onShake?.(0.95);
        });
      } else {
        const origin = isMage ? q : p;
        const g = new THREE.Group();
        g.position.set(origin.x, origin.y + 1.4, origin.z);
        for (let i = 0; i < 4; i++) {
          const sl = new THREE.Mesh(createCrescentGeometry(4.8, 1.1, Math.PI * 0.9, 24), addm(i % 2 ? 0xffffff : c));
          sl.rotation.y = (i / 4) * Math.PI * 2;
          g.add(sl);
        }
        this.fx(g, 0.75, (k, dt) => {
          g.rotation.y += 6 * dt;
          g.scale.setScalar(0.4 + k * 0.95);
          g.children.forEach((ch) => {
            ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
          });
        });
        this.pillar(origin, c, 2.2, 16, 0.75);
      }
    } else if (K === 'flurry') {
      const origin = isMage ? q : p;
      if (isMage) {
        // Mage Arcane Meteor (ฝนดาวตกอาร์เคน): Falling Ice Star Seals from the sky!
        const iceMain = c || 0x38bdf8;
        const flareTex = getSparkFlareTex();
        const smokeTex = getSmokeCloudTex();
        const glowTex = getSoftGlowTex();

        // Ground Ice Star Rune Seal
        const groundSeal = createIceStarSealGroup(5.5, iceMain);
        groundSeal.position.set(origin.x, origin.y + 0.16, origin.z);
        this.fx(groundSeal, 0.98, (k, dt) => {
          groundSeal.rotation.y += 2.2 * dt;
          groundSeal.scale.setScalar(0.8 + Math.sin(k * Math.PI) * 0.3);
          const op = k < 0.72 ? Math.min(1, k / 0.16) : (1 - k) / 0.28;
          groundSeal.traverse((ch) => {
            const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
            if (mat && typeof mat.opacity === 'number') mat.opacity = op * 0.88;
          });
        });

        // Sky Frost Seal Portal overhead
        const skySeal = createIceStarSealGroup(6.2, 0xbae6fd);
        skySeal.position.set(origin.x, origin.y + 17.5, origin.z);
        this.fx(skySeal, 0.92, (k, dt) => {
          skySeal.rotation.y -= 2.8 * dt;
          const op = k < 0.7 ? Math.min(1, k / 0.14) : (1 - k) / 0.3;
          skySeal.traverse((ch) => {
            const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
            if (mat && typeof mat.opacity === 'number') mat.opacity = op * 0.85;
          });
        });

        // 6 Staggered Falling Ice Star Seals slamming down onto target area
        const dropOffsets: [number, number][] = [
          [0, 0],
          [2.6, 1.4],
          [-2.5, 1.8],
          [1.8, -2.6],
          [-2.3, -2.1],
          [0.3, 0.4],
        ];
        dropOffsets.forEach(([ox, oz], wave) => {
          const delay = 0.015 + wave * 0.105;
          this.later(delay, () => {
            const targetSpot = new THREE.Vector3(origin.x + ox, origin.y, origin.z + oz);
            const startSpot = new THREE.Vector3(
              targetSpot.x + (wave % 2 ? 2.8 : -2.6),
              origin.y + 17.2,
              targetSpot.z + (wave % 3 === 0 ? -2.2 : 2.0)
            );

            const starMeteor = new THREE.Group();
            starMeteor.position.copy(startSpot);

            const miniSeal = createIceStarSealGroup(1.55, wave % 2 ? 0xe0f2fe : iceMain);
            miniSeal.rotation.x = Math.PI * 0.35;
            const iceShard = new THREE.Mesh(
              new THREE.OctahedronGeometry(0.68, 0),
              addm(0xe0f2fe, undefined, 0.95)
            );
            iceShard.scale.set(0.85, 2.2, 0.85);
            const coreFlare = new THREE.Sprite(
              new THREE.SpriteMaterial({
                map: flareTex,
                color: 0xffffff,
                transparent: true,
                opacity: 0.95,
                blending: THREE.AdditiveBlending,
                depthWrite: false,
              })
            );
            coreFlare.scale.setScalar(3.4);
            const tailBeam = new THREE.Mesh(
              new THREE.ConeGeometry(0.75, 5.4, 8, 1, true),
              addm(iceMain, glowTex, 0.55)
            );
            tailBeam.position.y = 2.6;
            starMeteor.add(miniSeal, iceShard, coreFlare, tailBeam);

            const fallDur = 0.19;
            this.fx(starMeteor, fallDur, (k, dt) => {
              const ease = Math.pow(k, 1.45);
              starMeteor.position.lerpVectors(startSpot, targetSpot.clone().setY(targetSpot.y + 0.5), ease);
              miniSeal.rotation.y += 12 * dt;
              iceShard.rotation.y -= 10 * dt;
            });

            this.later(fallDur - 0.01, () => {
              // Ground Impact: expanding Ice Star Seal + Frost Mist + Crystal Shatter
              const impactSeal = createIceStarSealGroup(3.1 + (wave === 5 ? 1.4 : 0), wave % 2 ? 0xbae6fd : iceMain);
              impactSeal.position.set(targetSpot.x, targetSpot.y + 0.2, targetSpot.z);
              this.fx(impactSeal, 0.48, (k, dt) => {
                impactSeal.rotation.y += 3.5 * dt;
                impactSeal.scale.setScalar(0.35 + k * 0.95);
                const op = Math.pow(1 - k, 1.25);
                impactSeal.traverse((ch) => {
                  const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
                  if (mat && typeof mat.opacity === 'number') mat.opacity = op;
                });
              });

              const frostCloud = new THREE.Sprite(
                new THREE.SpriteMaterial({
                  map: smokeTex,
                  color: 0xbae6fd,
                  transparent: true,
                  opacity: 0.52,
                  blending: THREE.AdditiveBlending,
                  depthWrite: false,
                })
              );
              frostCloud.position.set(targetSpot.x, targetSpot.y + 0.8, targetSpot.z);
              frostCloud.scale.setScalar(3.2);
              this.fx(frostCloud, 0.46, (k) => {
                frostCloud.scale.setScalar(3.2 + k * 2.8);
                frostCloud.position.y = targetSpot.y + 0.8 + k * 1.1;
                frostCloud.material.opacity = Math.pow(1 - k, 1.35) * 0.5;
              });

              this.ring(targetSpot, wave % 2 ? 0xffffff : iceMain, 4.4, 0.42, targetSpot.y + 0.18);
              this.burst(
                targetSpot.clone().setY(targetSpot.y + 0.55),
                wave % 2 ? 0xe0f2fe : iceMain,
                isRemote ? 10 : 18,
                7.5,
                8.5,
                0.55
              );
              if (wave === 5 && !isRemote) this.onShake?.(0.5);
            });
          });
        });
      } else {
        const g = new THREE.Group();
        g.position.set(origin.x, origin.y + 1.35, origin.z);
        for (let r = 0; r < 3; r++) {
          const cres = new THREE.Mesh(createCrescentGeometry(2.6 + r * 0.7, 0.65, Math.PI * 1.15, 24), addm(r === 1 ? 0xffffff : c));
          cres.rotation.y = r * 2.1;
          cres.rotation.z = (r - 1) * 0.28;
          cres.position.y = (r - 1) * 0.35;
          g.add(cres);
        }
        this.fx(g, 0.95, (k, dt) => {
          g.rotation.y += 18 * dt;
          g.children.forEach((ch) => {
            ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
          });
        });
      }
    } else if (K === 'lunar') {
      const origin = isMage ? q : p;
      const g = new THREE.Group();
      g.position.set(origin.x, origin.y + 1.3, origin.z);
      for (let r = 0; r < 3; r++) {
        const cres = new THREE.Mesh(createCrescentGeometry(2.4 + r * 1.65, 0.85, Math.PI * 1.35, 32), addm(r === 2 ? 0xffffff : c));
        cres.rotation.y = r * 1.4;
        g.add(cres);
      }
      this.fx(g, 0.88, (k, dt) => {
        g.rotation.y -= 8 * dt;
        g.scale.setScalar(0.5 + k * 0.85);
        g.children.forEach((ch) => {
          ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
        });
      });
    } else if (K === 'storm') {
      const origin = isMage ? q : p;
      this.ring(origin, c, 11, 1.2, origin.y + 0.15);
      for (let i = 0; i < 3; i++) {
        this.later(0.12 * i, () => {
          const offset = new THREE.Vector3((Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4);
          this.bolt(new THREE.Vector3(origin.x + offset.x, 24, origin.z + offset.z), origin.clone().add(offset), c || 0x38bdf8);
        });
      }
    } else if (K === 's_lv30') {
      // Realistic Lv.30 Swordsman: surging golden-amber plasma ribbons + billowing luminous mist & sparks (non-geometric)
      const smokeTex = getSmokeCloudTex();
      const glowTex = getSoftGlowTex();
      const ribTex = getFlameRibbonTex();
      const flareTex = getSparkFlareTex();
      const grp = new THREE.Group();
      grp.position.set(p.x, p.y, p.z);
      grp.rotation.y = ry;

      const ribbons: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) {
        const rib = new THREE.Mesh(
          createOrganicRibbonGeo(2.8 + i * 1.4, 1.9 + i * 0.45, Math.PI * 1.15, 28),
          addm(i === 1 ? 0xffffff : i === 0 ? c || 0xfbbf24 : 0xff8c1a, ribTex, 0.88)
        );
        rib.position.y = 1.1 + i * 0.45;
        rib.rotation.z = (i - 1) * 0.16;
        grp.add(rib);
        ribbons.push(rib);
      }

      const plumes: { sp: THREE.Sprite; vx: number; vy: number; vz: number; baseSc: number }[] = [];
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24 - 0.5) * Math.PI * 1.3;
        const speed = 7 + (i % 5) * 2.4;
        const useFlare = i % 3 === 0;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: useFlare ? flareTex : smokeTex,
            color: i % 4 === 0 ? 0xffffff : i % 2 ? c || 0xfbbf24 : 0xff7b00,
            transparent: true,
            opacity: useFlare ? 0.92 : 0.55,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sp.position.set(Math.sin(ang) * 1.1, 0.65 + (i % 4) * 0.4, Math.cos(ang) * 1.1);
        const sc = useFlare ? 1.15 : 2.35 + (i % 3) * 0.6;
        sp.scale.setScalar(sc);
        grp.add(sp);
        plumes.push({ sp, vx: Math.sin(ang) * speed, vy: 1.4 + (i % 4) * 0.8, vz: Math.cos(ang) * speed, baseSc: sc });
      }

      const groundGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowTex, color: c || 0xfbbf24, transparent: true, opacity: 0.72, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      groundGlow.position.set(0, 0.9, 1.4);
      groundGlow.scale.set(9.5, 4.5, 1);
      grp.add(groundGlow);

      this.fx(grp, 0.95, (k, dt) => {
        ribbons.forEach((rb, idx) => {
          rb.position.z += (10 + idx * 3.5) * dt;
          rb.scale.setScalar(0.85 + k * 0.95);
          (rb.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - k, 1.2) * 0.88;
        });
        plumes.forEach((pl) => {
          pl.sp.position.x += pl.vx * dt;
          pl.sp.position.y += pl.vy * dt;
          pl.sp.position.z += pl.vz * dt;
          pl.sp.scale.setScalar(pl.baseSc * (1 + k * 0.8));
          pl.sp.material.opacity = Math.pow(1 - k, 1.35) * 0.65;
        });
        groundGlow.scale.set(9.5 + k * 6, 4.5 + k * 2, 1);
        groundGlow.material.opacity = Math.pow(1 - k, 1.4) * 0.65;
      });
      if (!isRemote) this.onShake?.(0.7);
    } else if (K === 'm_lv30') {
      // Realistic Lv.30 Mage: billowing astral nebula clouds + aurora ribbons + twinkling stardust flares
      const smokeTex = getSmokeCloudTex();
      const glowTex = getSoftGlowTex();
      const ribTex = getFlameRibbonTex();
      const flareTex = getSparkFlareTex();
      const origin = q;
      const grp = new THREE.Group();
      grp.position.set(origin.x, origin.y, origin.z);

      const clouds: { sp: THREE.Sprite; ang: number; rad: number; baseY: number; baseSc: number; speed: number }[] = [];
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const rad = 1.5 + (i % 4) * 2.1;
        const col = i % 3 === 0 ? 0x38bdf8 : i % 3 === 1 ? c || 0xc084fc : 0xf472b6;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: smokeTex,
            color: col,
            transparent: true,
            opacity: 0.48,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        const sc = 3.2 + (i % 3) * 1.1;
        sp.scale.setScalar(sc);
        sp.position.set(Math.cos(ang) * rad, 0.8 + (i % 5) * 0.55, Math.sin(ang) * rad);
        grp.add(sp);
        clouds.push({ sp, ang, rad, baseY: sp.position.y, baseSc: sc, speed: (i % 2 ? 1 : -1) * (1.2 + (i % 3) * 0.45) });
      }

      const auroras: THREE.Mesh[] = [];
      for (let i = 0; i < 3; i++) {
        const rib = new THREE.Mesh(
          createOrganicRibbonGeo(3.6 + i * 1.8, 2.2, Math.PI * 1.35, 30),
          addm(i === 0 ? 0x38bdf8 : c || 0xc084fc, ribTex, 0.82)
        );
        rib.position.y = 1.6 + i * 0.7;
        rib.rotation.y = i * 2.1;
        grp.add(rib);
        auroras.push(rib);
      }

      const stars: { sp: THREE.Sprite; vx: number; vy: number; vz: number }[] = [];
      for (let i = 0; i < 16; i++) {
        const a = Math.random() * Math.PI * 2;
        const r = 1.5 + Math.random() * 6.5;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: flareTex,
            color: i % 2 ? 0xffffff : 0x7dd3fc,
            transparent: true,
            opacity: 0.9,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sp.position.set(Math.cos(a) * r, 0.6 + Math.random() * 2.5, Math.sin(a) * r);
        sp.scale.setScalar(0.9 + Math.random() * 0.8);
        grp.add(sp);
        stars.push({ sp, vx: Math.cos(a) * 2.2, vy: 2.2 + Math.random() * 2.4, vz: Math.sin(a) * 2.2 });
      }

      const coreGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowTex, color: 0xe0f2fe, transparent: true, opacity: 0.88, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      coreGlow.position.y = 1.8;
      coreGlow.scale.setScalar(8.5);
      grp.add(coreGlow);

      this.fx(grp, 1.15, (k, dt) => {
        clouds.forEach((cl) => {
          cl.ang += cl.speed * dt;
          const r = cl.rad * (0.65 + k * 0.85);
          cl.sp.position.set(Math.cos(cl.ang) * r, cl.baseY + k * 2.4, Math.sin(cl.ang) * r);
          cl.sp.scale.setScalar(cl.baseSc * (0.85 + k * 0.75));
          cl.sp.material.opacity = (k < 0.2 ? k / 0.2 : Math.pow(1 - (k - 0.2) / 0.8, 1.25)) * 0.52;
        });
        auroras.forEach((au, idx) => {
          au.rotation.y += (idx % 2 ? 3.2 : -2.6) * dt;
          au.scale.setScalar(0.65 + k * 0.75);
          (au.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - k, 1.2) * 0.78;
        });
        stars.forEach((st) => {
          st.sp.position.x += st.vx * dt;
          st.sp.position.y += st.vy * dt;
          st.sp.position.z += st.vz * dt;
          st.sp.material.opacity = Math.pow(1 - k, 1.1) * 0.92;
        });
        coreGlow.scale.setScalar(8.5 * (0.6 + Math.sin(k * Math.PI) * 0.65));
        coreGlow.material.opacity = Math.pow(1 - k, 1.3) * 0.82;
      });
      if (!isRemote) this.onShake?.(0.65);
    } else if (K === 'a_lv30') {
      // Realistic Lv.30 Assassin: crimson-shadow mist vortex + sweeping blood-smoke ribbons & razor mist flares
      const smokeTex = getSmokeCloudTex();
      const glowTex = getSoftGlowTex();
      const ribTex = getFlameRibbonTex();
      const flareTex = getSparkFlareTex();
      const grp = new THREE.Group();
      grp.position.set(p.x, p.y, p.z);

      const mists: { sp: THREE.Sprite; ang: number; rad: number; y: number; sc: number }[] = [];
      for (let i = 0; i < 24; i++) {
        const ang = (i / 24) * Math.PI * 2;
        const rad = 1.2 + (i % 4) * 1.9;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: smokeTex,
            color: i % 3 === 0 ? 0x1e1b2e : i % 2 ? c || 0xf43f5e : 0xbe123c,
            transparent: true,
            opacity: 0.62,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        const sc = 2.6 + (i % 3) * 0.9;
        sp.scale.setScalar(sc);
        sp.position.set(Math.cos(ang) * rad, 0.7 + (i % 3) * 0.5, Math.sin(ang) * rad);
        grp.add(sp);
        mists.push({ sp, ang, rad, y: sp.position.y, sc });
      }

      const ribbons: THREE.Mesh[] = [];
      for (let i = 0; i < 4; i++) {
        const rib = new THREE.Mesh(
          createOrganicRibbonGeo(2.8 + i * 1.1, 1.65, Math.PI * 1.1, 24),
          addm(i % 2 === 0 ? c || 0xf43f5e : 0x34d399, ribTex, 0.88)
        );
        rib.position.y = 1.0 + i * 0.35;
        rib.rotation.y = (i / 4) * Math.PI * 2;
        rib.rotation.z = (i % 2 ? 1 : -1) * 0.25;
        grp.add(rib);
        ribbons.push(rib);
      }

      const petals: { sp: THREE.Sprite; vx: number; vy: number; vz: number }[] = [];
      for (let i = 0; i < 18; i++) {
        const a = (i / 18) * Math.PI * 2;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: flareTex,
            color: i % 3 === 0 ? 0xffffff : 0xfb7185,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sp.position.set(Math.cos(a) * 1.2, 1.1, Math.sin(a) * 1.2);
        sp.scale.set(1.3, 0.65, 1);
        grp.add(sp);
        petals.push({ sp, vx: Math.cos(a) * (7 + (i % 3) * 2.5), vy: 1.8 + (i % 4) * 0.6, vz: Math.sin(a) * (7 + (i % 3) * 2.5) });
      }

      const haze = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowTex, color: 0xf43f5e, transparent: true, opacity: 0.68, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      haze.position.y = 1.1;
      haze.scale.setScalar(8.0);
      grp.add(haze);

      this.fx(grp, 0.95, (k, dt) => {
        mists.forEach((m, idx) => {
          m.ang += (idx % 2 ? 4.8 : -4.0) * dt;
          const r = m.rad * (0.55 + k * 0.95);
          m.sp.position.set(Math.cos(m.ang) * r, m.y + k * 1.5, Math.sin(m.ang) * r);
          m.sp.scale.setScalar(m.sc * (0.9 + k * 0.65));
          m.sp.material.opacity = Math.pow(1 - k, 1.2) * 0.58;
        });
        ribbons.forEach((rb, idx) => {
          rb.rotation.y += (idx % 2 ? 7.5 : -6.2) * dt;
          rb.scale.setScalar(0.6 + k * 1.05);
          (rb.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - k, 1.25) * 0.85;
        });
        petals.forEach((pt) => {
          pt.sp.position.x += pt.vx * dt;
          pt.sp.position.y += pt.vy * dt;
          pt.sp.position.z += pt.vz * dt;
          pt.sp.material.opacity = Math.pow(1 - k, 1.3) * 0.9;
        });
        haze.scale.setScalar(8.0 + k * 4.5);
        haze.material.opacity = Math.pow(1 - k, 1.35) * 0.62;
      });
      if (!isRemote) this.onShake?.(0.65);
    } else if (K === 'sand') {
      // Realistic billowing vortex mist & ember wind ribbons (replacing raw geometric cones)
      const origin = isMage ? q : p;
      const smokeTex = getSmokeCloudTex();
      const ribTex = getFlameRibbonTex();
      const glowTex = getSoftGlowTex();
      const g = new THREE.Group();
      g.position.set(origin.x, origin.y, origin.z);

      const swirls: { sp: THREE.Sprite; ang: number; rad: number; y: number; sc: number; spd: number }[] = [];
      for (let i = 0; i < 28; i++) {
        const hRatio = i / 27;
        const rad = 1.6 + hRatio * 5.2;
        const ang = i * 1.05;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: smokeTex,
            color: i % 3 === 0 ? 0xfef3c7 : c || 0xffb74d,
            transparent: true,
            opacity: 0.48,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        const sc = 2.6 + hRatio * 3.2;
        sp.scale.setScalar(sc);
        sp.position.set(Math.cos(ang) * rad, 0.7 + hRatio * 7.2, Math.sin(ang) * rad);
        g.add(sp);
        swirls.push({ sp, ang, rad, y: sp.position.y, sc, spd: 5.5 + (1 - hRatio) * 4.5 });
      }

      const windRibbons: THREE.Mesh[] = [];
      for (let r = 0; r < 3; r++) {
        const rib = new THREE.Mesh(
          createOrganicRibbonGeo(3.0 + r * 1.5, 2.0, Math.PI * 1.4, 28),
          addm(r === 1 ? 0xfef3c7 : c || 0xffb74d, ribTex, 0.65)
        );
        rib.position.y = 1.4 + r * 2.1;
        rib.rotation.y = r * 2.0;
        g.add(rib);
        windRibbons.push(rib);
      }

      const dustHaze = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowTex, color: c || 0xffb74d, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      dustHaze.position.y = 1.1;
      dustHaze.scale.setScalar(11);
      g.add(dustHaze);

      this.fx(g, 1.05, (k, dt) => {
        swirls.forEach((sw) => {
          sw.ang += sw.spd * dt;
          const r = sw.rad * (1.15 - k * 0.42);
          sw.sp.position.set(Math.cos(sw.ang) * r, sw.y + k * 1.4, Math.sin(sw.ang) * r);
          sw.sp.material.opacity = Math.pow(1 - k, 1.2) * 0.5;
        });
        windRibbons.forEach((rb, idx) => {
          rb.rotation.y += (6.5 + idx * 1.5) * dt;
          rb.scale.setScalar(1.1 - k * 0.35);
          (rb.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - k, 1.25) * 0.62;
        });
        dustHaze.material.opacity = Math.pow(1 - k, 1.3) * 0.5;
      });
    } else if (
      K === 'aegis' ||
      K === 's_banner' ||
      K === 's_immortal' ||
      K === 'm_blessing' ||
      K === 'm_avatar' ||
      K === 'a_frenzy' ||
      K === 'a_shroud'
    ) {
      // Organic volumetric aura burst & spiraling energy veil around caster (zero wireframe icosahedrons)
      const smokeTex = getSmokeCloudTex();
      const ribTex = getFlameRibbonTex();
      const glowTex = getSoftGlowTex();
      const flareTex = getSparkFlareTex();
      const shGrp = new THREE.Group();
      shGrp.position.set(p.x, p.y, p.z);

      const colMain = c || 0xffe27a;
      const colAccent = K === 's_immortal' || K === 'm_avatar' ? 0x38bdf8 : K === 'a_frenzy' ? 0xfb7185 : 0xffffff;

      const veils: THREE.Mesh[] = [];
      for (let i = 0; i < 2; i++) {
        const rib = new THREE.Mesh(
          createOrganicRibbonGeo(1.75 + i * 0.65, 2.2, Math.PI * 1.45, 26),
          addm(i === 0 ? colMain : colAccent, ribTex, 0.85)
        );
        rib.position.y = 1.45 + i * 0.45;
        rib.rotation.y = i * Math.PI;
        shGrp.add(rib);
        veils.push(rib);
      }

      const auraGlow = new THREE.Sprite(
        new THREE.SpriteMaterial({ map: glowTex, color: colMain, transparent: true, opacity: 0.78, blending: THREE.AdditiveBlending, depthWrite: false })
      );
      auraGlow.position.y = 1.6;
      auraGlow.scale.setScalar(5.5);
      shGrp.add(auraGlow);

      const plumes: { sp: THREE.Sprite; ang: number; rad: number; speed: number }[] = [];
      for (let i = 0; i < 14; i++) {
        const ang = (i / 14) * Math.PI * 2;
        const sp = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: i % 2 ? flareTex : smokeTex,
            color: i % 2 ? colAccent : colMain,
            transparent: true,
            opacity: i % 2 ? 0.9 : 0.5,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        sp.scale.setScalar(i % 2 ? 0.9 : 2.1);
        sp.position.set(Math.cos(ang) * 1.5, 0.6 + (i % 3) * 0.45, Math.sin(ang) * 1.5);
        shGrp.add(sp);
        plumes.push({ sp, ang, rad: 1.45 + (i % 3) * 0.35, speed: 3.2 + (i % 3) * 0.8 });
      }

      this.fx(shGrp, 0.92, (k, dt) => {
        veils.forEach((v, idx) => {
          v.rotation.y += (idx === 0 ? 4.8 : -3.8) * dt;
          v.position.y += 1.4 * dt;
          (v.material as THREE.MeshBasicMaterial).opacity = Math.pow(1 - k, 1.2) * 0.82;
        });
        plumes.forEach((pl) => {
          pl.ang += pl.speed * dt;
          pl.sp.position.x = Math.cos(pl.ang) * pl.rad * (0.9 + k * 0.45);
          pl.sp.position.z = Math.sin(pl.ang) * pl.rad * (0.9 + k * 0.45);
          pl.sp.position.y += 2.6 * dt;
          pl.sp.material.opacity = Math.pow(1 - k, 1.3) * 0.72;
        });
        auraGlow.scale.setScalar(5.5 + k * 2.2);
        auraGlow.material.opacity = Math.pow(1 - k, 1.35) * 0.72;
      });
      this.ring(p, colMain, 6.2, 0.78, p.y + 0.16);
    } else if (K === 'rift') {
      const g = new THREE.Group();
      g.position.set(q.x, q.y + 1.8, q.z);
      g.rotation.y = ry;
      const cres1 = new THREE.Mesh(createCrescentGeometry(4.8, 1.5, Math.PI * 1.4, 32), addm(c));
      cres1.rotation.x = Math.PI / 2;
      const cres2 = new THREE.Mesh(createCrescentGeometry(4.8, 0.7, Math.PI * 1.2, 28), addm(0xffffff));
      cres2.rotation.x = Math.PI / 2;
      g.add(cres1, cres2);
      this.fx(g, 0.95, (k) => {
        g.scale.set(0.35 + k * 1.15, 1.2 - k * 0.3, 1);
        (cres1.material as THREE.MeshBasicMaterial).opacity = 1 - k;
        (cres2.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.85;
      });
      this.ring(q, c, 8, 0.9, q.y + 0.15);
    } else if (K === 'volc') {
      const origin = isMage ? q : p;
      this.ring(origin, c, 12, 1.05, origin.y + 0.2);
      this.fissures(origin, c || 0xff4500, 10.5, 1.2, 9);
      this.pillar(origin, c || 0xff2200, 3.0, 22, 1.05);
      if (!isRemote) this.onShake?.(0.95);
    } else if (K === 'dragon') {
      if (!isMage && !isAssn) {
        // Swordsman: Spectacular Golden Lightning Boomerang Shield Throw & Pull-Back!
        const goldMain = 0xfacc15;
        const goldBright = 0xfef08a;
        const startAnchor = p.clone().setY(p.y + 1.35);
        const turnPos = p.clone().add(fwd.clone().multiplyScalar(14.5));
        const shieldPos = startAnchor.clone();

        const g = new THREE.Group();
        const shieldWrap = new THREE.Group();
        shieldWrap.position.copy(startAnchor);
        shieldWrap.rotation.x = Math.PI / 2 - 0.1;
        const flyShield = createKnightShieldVfxMesh(goldMain, 0xffffff, goldBright);
        flyShield.scale.setScalar(1.55);
        const haloRingA = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.08, 8, 32), addm(goldMain, undefined, 0.94));
        const haloRingB = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.06, 8, 28), addm(0xffffff, undefined, 0.9));
        haloRingB.rotation.y = Math.PI / 3;
        shieldWrap.add(flyShield, haloRingA, haloRingB);
        g.add(shieldWrap);

        // Twin zero-GC dynamic jagged golden lightning tether lines connecting knight <-> flying shield
        const segs = 14;
        const createLightningTether = (col: number) => {
          const arr = new Float32Array((segs + 1) * 3);
          const geo = new THREE.BufferGeometry();
          const attr = new THREE.BufferAttribute(arr, 3);
          attr.setUsage(THREE.DynamicDrawUsage);
          geo.setAttribute('position', attr);
          const mat = new THREE.LineBasicMaterial({
            color: col,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const line = new THREE.Line(geo, mat);
          line.frustumCulled = false;
          return { line, attr, mat };
        };
        const tetherGold = createLightningTether(goldMain);
        const tetherWhite = createLightningTether(0xffffff);
        g.add(tetherGold.line, tetherWhite.line);

        this.fx(g, 0.95, (k, dt) => {
          const outK = k <= 0.48 ? 1 - Math.pow(1 - k / 0.48, 2) : 1 - Math.pow((k - 0.48) / 0.52, 1.35);
          const reach = Math.max(0, outK);
          shieldPos.lerpVectors(startAnchor, turnPos.clone().setY(turnPos.y + 1.35), reach);
          shieldWrap.position.copy(shieldPos);
          shieldWrap.rotation.z += 26 * dt;
          haloRingA.rotation.x += 12 * dt;
          haloRingB.rotation.z -= 14 * dt;

          const updateLine = (teth: { attr: THREE.BufferAttribute; mat: THREE.LineBasicMaterial }, jitterAmp: number) => {
            for (let i = 0; i <= segs; i++) {
              const u = i / segs;
              const env = Math.sin(u * Math.PI);
              const bx = THREE.MathUtils.lerp(startAnchor.x, shieldPos.x, u) + (Math.random() - 0.5) * jitterAmp * env;
              const by = THREE.MathUtils.lerp(startAnchor.y, shieldPos.y, u) + (Math.random() - 0.5) * jitterAmp * 0.6 * env;
              const bz = THREE.MathUtils.lerp(startAnchor.z, shieldPos.z, u) + (Math.random() - 0.5) * jitterAmp * env;
              teth.attr.setXYZ(i, bx, by, bz);
            }
            teth.attr.needsUpdate = true;
            teth.mat.opacity = Math.min(1, (1 - k) * 1.65) * (0.75 + Math.random() * 0.25);
          };
          updateLine(tetherGold, 1.25);
          updateLine(tetherWhite, 0.75);

          const fade = Math.min(1, (1 - k) * 1.55);
          shieldWrap.traverse((ch) => {
            if (ch instanceof THREE.Sprite) ch.material.opacity = fade * 0.85;
            else {
              const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
              if (mat && typeof mat.opacity === 'number') mat.opacity = fade * 0.92;
            }
          });
        });

        this.bolt(p.clone().add(fwd.clone().multiplyScalar(5)).setY(p.y + 18), p.clone().add(fwd.clone().multiplyScalar(5)).setY(p.y + 0.2), goldMain);
        this.later(0.45, () => {
          this.bolt(turnPos.clone().setY(turnPos.y + 22), turnPos, goldMain);
          this.ring(turnPos, goldMain, 11.5, 0.78, turnPos.y + 0.2);
          this.pillar(turnPos, goldMain, 2.3, 22, 0.72);
          this.burst(turnPos.clone().setY(turnPos.y + 1.3), goldBright, isRemote ? 32 : 58, 10, 11, 0.85);
          if (!isRemote) {
            this.onFlash?.('#facc15');
            this.onShake?.(1.0);
          }
        });
        this.later(0.68, () => {
          const midPull = p.clone().add(fwd.clone().multiplyScalar(6.5));
          this.bolt(midPull.clone().setY(midPull.y + 19), midPull, goldMain);
          this.ring(p, goldMain, 10.5, 0.65, p.y + 0.2);
        });
      } else {
        const origin = isMage ? q : p;
        const ribTex = getFlameRibbonTex();
        const smokeTex = getSmokeCloudTex();
        const g = new THREE.Group();
        g.position.set(origin.x, origin.y + 1.5, origin.z);
        for (let i = 0; i < 4; i++) {
          const rib = new THREE.Mesh(
            createOrganicRibbonGeo(2.8 + i * 1.15, 2.1, Math.PI * 1.45, 28),
            addm(i % 2 === 0 ? c || 0xf59e0b : 0xffffff, ribTex, 0.9)
          );
          rib.rotation.y = (i / 4) * Math.PI * 2;
          rib.rotation.z = (i % 2 ? 1 : -1) * 0.35;
          rib.position.y = i * 0.65;
          g.add(rib);
        }
        for (let i = 0; i < 12; i++) {
          const a = (i / 12) * Math.PI * 2;
          const sp = new THREE.Sprite(
            new THREE.SpriteMaterial({
              map: smokeTex,
              color: c || 0xff7722,
              transparent: true,
              opacity: 0.55,
              blending: THREE.AdditiveBlending,
              depthWrite: false,
            })
          );
          sp.position.set(Math.cos(a) * 3.5, 0.8 + (i % 4) * 0.8, Math.sin(a) * 3.5);
          sp.scale.setScalar(2.8);
          g.add(sp);
        }
        this.fx(g, 1.2, (k, dt) => {
          g.rotation.y += 7.5 * dt;
          g.scale.setScalar(0.55 + k * 0.95);
          g.children.forEach((ch) => {
            if (ch instanceof THREE.Sprite) ch.material.opacity = (1 - k) * 0.55;
            else ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
          });
        });
        this.ring(origin, c, 13, 1.1, origin.y + 0.2);
      }
    } else if (K === 'sword') {
      if (isMage) {
        const sig = createRuneSigilGroup(7.0, c || 0x38bdf8);
        sig.position.set(q.x, q.y + 0.22, q.z);
        this.fx(sig, 1.15, (k, dt) => {
          sig.rotation.y += 2.8 * dt;
          const op = 1 - k;
          sig.traverse((ch) => {
            const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
            if (mat && typeof mat.opacity === 'number') mat.opacity = op;
          });
        });
        this.ring(q, c || 0x38bdf8, 15, 1.15, q.y + 0.2);
        this.pillar(q, c || 0x818cf8, 3.6, 34, 1.05);
      } else if (isAssn) {
        this.slash(q, ry + 0.4, 3.6, c || 0xf43f5e, q.y + 1.8, 0.65);
        this.slash(q, ry - 0.4, 3.6, 0x34d399, q.y + 1.8, -0.65);
        this.ring(q, c, 14, 1.0, q.y + 0.2);
      } else {
        const swGroup = new THREE.Group();
        swGroup.position.set(q.x, 19, q.z);
        const blade = new THREE.Mesh(new THREE.BoxGeometry(1.05, 13.0, 0.26), addm(c));
        const innerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.42, 12.6, 0.34), addm(0xffffff));
        const tip = new THREE.Mesh(new THREE.BoxGeometry(0.75, 2.2, 0.24), addm(0xffffff));
        tip.position.y = -6.8;
        tip.rotation.z = Math.PI / 4;
        const crossguard = new THREE.Mesh(new THREE.BoxGeometry(4.6, 0.45, 0.6), addm(0xffe57f));
        crossguard.position.y = 5.4;
        swGroup.add(blade, innerBlade, tip, crossguard);
        this.fx(swGroup, 0.85, (k) => {
          const drop = Math.pow(k, 1.3);
          swGroup.position.y = 19 * (1 - drop) + q.y + 6.2;
          const op = k > 0.78 ? (1 - k) / 0.22 : 1;
          (blade.material as THREE.MeshBasicMaterial).opacity = op * 0.9;
          (innerBlade.material as THREE.MeshBasicMaterial).opacity = op * 0.85;
          (tip.material as THREE.MeshBasicMaterial).opacity = op * 0.85;
          (crossguard.material as THREE.MeshBasicMaterial).opacity = op;
        });
        this.ring(q, c, 15, 1.1, q.y + 0.2);
      }
      this.later(0.82, () => {
        if (!isRemote) {
          this.onFlash?.('#' + (c || 0xffd0ff).toString(16).padStart(6, '0'));
          this.onShake?.(1.45);
        }
        this.fissures(q, c || 0xffd0ff, 12, 1.35, 10);
        this.pillar(q, c, 5.0, 38, 1.15);
        this.burst(q.clone().setY(q.y + 1), c, isRemote ? 55 : 110, 15, 17, 1.35);
      });
    } else if (K === 'valkyrie') {
      const origin = isMage ? q : p;
      if (isMage) {
        const grp = new THREE.Group();
        grp.position.set(origin.x, origin.y + 2.2, origin.z);
        const core = new THREE.Mesh(new THREE.SphereGeometry(1.3, 18, 14), addm(c || 0xa855f7));
        const orbit = new THREE.Mesh(new THREE.TorusGeometry(4.8, 0.16, 10, 44), addm(0x38bdf8));
        orbit.rotation.x = Math.PI / 2.6;
        grp.add(core, orbit);
        for (let i = 0; i < 4; i++) {
          const sat = new THREE.Mesh(new THREE.OctahedronGeometry(0.55, 0), addm(0xfef08a));
          const ang = (i / 4) * Math.PI * 2;
          sat.position.set(Math.cos(ang) * 4.8, 0, Math.sin(ang) * 4.8);
          grp.add(sat);
        }
        this.fx(grp, 1.05, (k, dt) => {
          grp.rotation.y += 7.5 * dt;
          core.scale.setScalar(1.3 - k * 0.7);
          orbit.rotation.z += 5 * dt;
          grp.children.forEach((ch) => {
            ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k * 0.85;
          });
        });
        this.ring(origin, c, 12.5, 1.0, origin.y + 0.18);
      } else if (isAssn) {
        this.ring(origin, c || 0xf43f5e, 11.5, 0.85, origin.y + 0.18);
        for (let i = 0; i < 4; i++) {
          this.slash(origin, ry + (i / 4) * Math.PI, 2.0, i % 2 ? 0xffffff : c || 0xf43f5e, origin.y + 1.4, (i % 2 ? 1 : -1) * 0.35);
        }
      } else {
        const grp = new THREE.Group();
        grp.position.set(origin.x, origin.y + 2.0, origin.z);
        grp.rotation.y = ry;
        for (let i = 0; i < 4; i++) {
          const sl = new THREE.Mesh(createCrescentGeometry(5.8, 1.35, Math.PI * 1.15, 28), addm(i % 2 ? 0xffffff : c || 0xffd166));
          sl.rotation.y = (i / 4) * Math.PI * 2;
          sl.rotation.z = i % 2 ? 0.45 : -0.45;
          grp.add(sl);
        }
        this.fx(grp, 0.95, (k, dt) => {
          grp.rotation.y += 5.5 * dt;
          grp.scale.setScalar(0.65 + k * 0.85);
          grp.children.forEach((ch) => {
            ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
          });
        });
        this.ring(origin, c, 12.5, 0.95, origin.y + 0.18);
      }
      if (!isRemote) {
        this.onShake?.(0.75);
        this.burst(origin.clone().setY(origin.y + 1.2), c, 48, 11, 12, 0.95);
      }
    } else if (K === 'tempest') {
      const origin = isMage ? q : p;
      const grp = new THREE.Group();
      grp.position.set(origin.x, origin.y + 0.4, origin.z);
      if (isMage) {
        const sigil = createRuneSigilGroup(7.2, c || 0x22d3ee);
        grp.add(sigil);
        this.fx(grp, 1.25, (k, dt) => {
          sigil.rotation.y += 4.5 * dt;
          grp.scale.setScalar(0.7 + k * 0.75);
          const op = 1 - k;
          sigil.traverse((ch) => {
            const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
            if (mat && typeof mat.opacity === 'number') mat.opacity = op;
          });
        });
        this.pillar(origin, c, 2.8, 22, 1.1);
      } else if (isAssn) {
        for (let b = 0; b < 8; b++) {
          const ang = (b / 8) * Math.PI * 2;
          const cres = new THREE.Mesh(createCrescentGeometry(4.8, 0.85, Math.PI * 0.75, 18), addm(b % 2 ? c || 0x34d399 : 0xf43f5e));
          cres.rotation.y = ang;
          cres.position.y = 0.8 + (b % 3) * 0.55;
          grp.add(cres);
        }
        this.fx(grp, 1.1, (k, dt) => {
          grp.rotation.y += 14 * dt;
          grp.scale.setScalar(0.55 + k * 1.15);
          grp.children.forEach((ch) => {
            ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
          });
        });
      } else {
        for (let r = 0; r < 4; r++) {
          const cres = new THREE.Mesh(createCrescentGeometry(2.8 + r * 1.45, 0.85, Math.PI * 1.5, 28), addm(r % 2 ? 0xffffff : c || 0x38bdf8));
          cres.position.y = 0.6 + r * 1.25;
          cres.rotation.y = r * 1.3;
          grp.add(cres);
        }
        this.fx(grp, 1.15, (k, dt) => {
          grp.rotation.y += 12 * dt;
          grp.scale.setScalar(0.65 + k * 0.95);
          grp.children.forEach((ch) => {
            ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
          });
        });
      }
      this.ring(origin, c, 14, 1.15, origin.y + 0.18);
      if (!isRemote) {
        this.onShake?.(0.9);
        this.burst(origin.clone().setY(origin.y + 1.2), c, 55, 13, 13, 1.0);
      }
    } else if (K === 'imperium') {
      const targetPos = isMage ? q : p.clone().add(fwd.clone().multiplyScalar(5));
      if (isMage) {
        const sigil = createRuneSigilGroup(8.2, c || 0xfef08a);
        sigil.position.set(targetPos.x, targetPos.y + 0.24, targetPos.z);
        this.fx(sigil, 1.3, (k, dt) => {
          sigil.rotation.y += 2.5 * dt;
          const op = 1 - k;
          sigil.traverse((ch) => {
            const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
            if (mat && typeof mat.opacity === 'number') mat.opacity = op;
          });
        });
        this.ring(targetPos, c || 0xfef08a, 18, 1.35, targetPos.y + 0.22);
        this.pillar(targetPos, c || 0xfef08a, 4.6, 42, 1.25);
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const pos = targetPos.clone().add(new THREE.Vector3(Math.cos(ang) * 7, 0, Math.sin(ang) * 7));
          this.later(0.1 + i * 0.09, () => {
            this.pillar(pos, i % 2 ? 0x38bdf8 : 0xc084fc, 1.4, 28, 0.7);
            this.ring(pos, 0xffffff, 5, 0.6, pos.y + 0.18);
          });
        }
      } else if (isAssn) {
        const grp = new THREE.Group();
        grp.position.set(targetPos.x, targetPos.y + 1.8, targetPos.z);
        for (let i = 0; i < 6; i++) {
          const sl = new THREE.Mesh(createCrescentGeometry(7.2, 1.45, Math.PI * 1.1, 24), addm(i % 2 ? c || 0xe11d48 : 0x34d399));
          sl.rotation.y = (i / 6) * Math.PI * 2;
          sl.rotation.z = i % 2 ? 0.45 : -0.45;
          grp.add(sl);
        }
        this.fx(grp, 1.1, (k, dt) => {
          grp.rotation.y += 5.5 * dt;
          grp.scale.setScalar(0.55 + k * 1.1);
          grp.children.forEach((ch) => {
            ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
          });
        });
        this.ring(targetPos, c || 0xe11d48, 16, 1.2, targetPos.y + 0.2);
      } else {
        const grp = new THREE.Group();
        grp.position.set(targetPos.x, targetPos.y, targetPos.z);
        for (let i = 0; i < 6; i++) {
          const ang = (i / 6) * Math.PI * 2;
          const sw = new THREE.Group();
          const bMain = new THREE.Mesh(new THREE.BoxGeometry(0.52, 9.5, 0.16), addm(i % 2 ? 0xffffff : c || 0xffb703));
          const bHilt = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.28, 0.28), addm(0xffe57f));
          bHilt.position.y = 3.8;
          sw.add(bMain, bHilt);
          sw.position.set(Math.cos(ang) * 5.2, 16, Math.sin(ang) * 5.2);
          grp.add(sw);
        }
        this.fx(grp, 1.05, (k) => {
          const dropY = Math.max(4.5, 16 * (1 - k * 1.35) + 4.5);
          const op = k > 0.7 ? (1 - k) / 0.3 : 1;
          grp.children.forEach((sw) => {
            sw.position.y = dropY;
            sw.traverse((ch) => {
              const mat = (ch as THREE.Mesh).material as THREE.MeshBasicMaterial;
              if (mat) mat.opacity = op;
            });
          });
        });
        this.ring(targetPos, c || 0xffb703, 17, 1.25, targetPos.y + 0.22);
      }
      this.later(0.68, () => {
        if (!isRemote) {
          this.onFlash?.('#' + (c || 0xffd700).toString(16).padStart(6, '0'));
          this.onShake?.(1.55);
        }
        this.fissures(targetPos, c || 0xffd700, 12.5, 1.3, 10);
        this.pillar(targetPos, c, 5.4, 40, 1.15);
        this.burst(targetPos.clone().setY(targetPos.y + 1), c, isRemote ? 60 : 120, 16, 18, 1.4);
      });
    } else if (K === 'eternity') {
      const targetPos = isMage ? q : p.clone().add(fwd.clone().multiplyScalar(4));
      const sigil = createRuneSigilGroup(9.0, c || 0xffffff);
      sigil.position.set(targetPos.x, targetPos.y + 0.24, targetPos.z);
      this.fx(sigil, 1.2, (k, dt) => {
        sigil.rotation.y -= 3.2 * dt;
        const op = 1 - k;
        sigil.traverse((ch) => {
          const mat = (ch as THREE.Mesh).material as THREE.Material & { opacity?: number };
          if (mat && typeof mat.opacity === 'number') mat.opacity = op;
        });
      });

      const grp = new THREE.Group();
      grp.position.set(targetPos.x, targetPos.y + 1.8, targetPos.z);
      const count = 8;
      for (let i = 0; i < count; i++) {
        const sl = new THREE.Mesh(
          createCrescentGeometry(7.5, 1.5, Math.PI * 1.15, 26),
          addm(i % 2 === 0 ? 0xffffff : c || (isAssn ? 0xf43f5e : isMage ? 0xa78bfa : 0x38bdf8))
        );
        sl.rotation.y = (i / count) * Math.PI * 2;
        sl.rotation.z = (i % 2 ? 1 : -1) * 0.45;
        grp.add(sl);
      }
      this.fx(grp, 1.2, (k, dt) => {
        grp.rotation.y += (isAssn ? 7 : 5) * dt;
        grp.scale.setScalar(0.45 + k * 1.35);
        grp.children.forEach((ch) => {
          ((ch as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 1 - k;
        });
      });
      this.ring(targetPos, 0xffffff, 19, 1.25, targetPos.y + 0.25);
      this.ring(targetPos, c, 14, 1.0, targetPos.y + 0.22);
      this.later(0.38, () => {
        if (!isRemote) {
          this.onFlash?.('#' + (c || 0xffffff).toString(16).padStart(6, '0'));
          this.onShake?.(1.7);
        }
        this.fissures(targetPos, c || 0xffffff, 13.5, 1.4, 12);
        this.pillar(targetPos, c || 0xffffff, 6.0, 46, 1.25);
        this.burst(targetPos.clone().setY(targetPos.y + 1.2), c || 0xffffff, isRemote ? 70 : 135, 18, 20, 1.5);
      });
    }
  }

  update(dt: number) {
    for (let i = this.laterTasks.length - 1; i >= 0; i--) {
      this.laterTasks[i].d -= dt;
      if (this.laterTasks[i].d <= 0) {
        const fn = this.laterTasks[i].f;
        this.laterTasks.splice(i, 1);
        fn();
      }
    }
    for (let i = this.FX.length - 1; i >= 0; i--) {
      const f = this.FX[i];
      f.t += dt;
      const k = Math.min(1, f.t / f.dur);
      f.u(k, dt);
      if (f.t >= f.dur) {
        this.scene.remove(f.o);
        disposeFxObj(f.o);
        this.FX.splice(i, 1);
      }
    }
    for (let i = this.PT.length - 1; i >= 0; i--) {
      const pt = this.PT[i];
      pt.l -= dt;
      pt.v.y -= 14 * dt;
      pt.m.position.addScaledVector(pt.v, dt);
      (pt.m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, pt.l / pt.L);
      if (pt.l <= 0) {
        this.scene.remove(pt.m);
        this.PT.splice(i, 1);
      }
    }
  }
}
