import * as THREE from 'three';

const EYEC = [
  0xe0f2fe,
  0xff44ff,
  0xffaa00,
  0x66ffff,
  0xffee00,
  0xccff00,
  0xe0f7ff,
  0xff2255,
  0x66ffcc,
  0xff66ff,
  0x5ce1ff,
  0xfff3b0,
  0xff1e4d,
  0xffb703,
  0x38bdf8,
  0xfef08a,
];
export const TOPY = [1.9, 2.0, 1.65, 2.85, 2.95, 2.05, 2.65, 1.9, 3.35, 3.45, 3.25, 3.7, 3.9, 3.9, 3.95, 4.2];

export type MonsterTextureStyle =
  | 'slime'
  | 'fur'
  | 'chitin'
  | 'crystal'
  | 'magma'
  | 'amphibian'
  | 'storm'
  | 'armor'
  | 'bone'
  | 'dragon';

export interface MonsterLegJoint {
  pivot: THREE.Group;
  lower?: THREE.Group;
  phase: number;
  side: -1 | 1;
  kind: 'biped' | 'quad' | 'arachnid' | 'hopper';
  baseRotX: number;
  baseRotZ: number;
}

export interface MonsterArmJoint {
  pivot: THREE.Group;
  forearm?: THREE.Group;
  side: -1 | 1;
  baseRotX: number;
  baseRotZ: number;
  style: 'slash' | 'crush' | 'pincer' | 'cast' | 'spear';
}

export interface MonsterWingJoint {
  inner: THREE.Group;
  outer?: THREE.Group;
  side: -1 | 1;
  baseRotY: number;
  baseRotZ: number;
  speed: number;
  amp: number;
}

export interface MonsterTailSegment {
  pivot: THREE.Group;
  baseRotX: number;
  idx: number;
}

export interface MonsterOrbitalPart {
  obj: THREE.Object3D;
  axis: 'x' | 'y' | 'z';
  speed: number;
  bobAmp?: number;
  baseY: number;
}

export interface MonsterAnimRig {
  g: THREE.Group;
  b: THREE.Group;
  mat: THREE.MeshStandardMaterial;
  bob: number;
  archetype: MonsterTextureStyle | 'hover';
  isFloating: boolean;
  isScorpionTail: boolean;
  torso?: THREE.Group;
  head?: THREE.Group;
  jaw?: THREE.Group;
  throatSac?: THREE.Mesh;
  legs: MonsterLegJoint[];
  arms: MonsterArmJoint[];
  wings: MonsterWingJoint[];
  tail: MonsterTailSegment[];
  orbitals: MonsterOrbitalPart[];
}

export interface MonsterAnimState {
  moving: boolean;
  speedRatio: number;
  walkPhase: number;
  atkProgress: number; // 0 when idle, 0..1 across attack windup -> strike -> recover
  hitTimer: number;
  elapsed: number;
  phaseSeed: number;
  isBoss: boolean;
}

export function makeGroundTextures() {
  const mk = (mode: 'ground' | 'groundBump' | 'cobble' | 'bark' | 'water') => {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 512;
    const ctx = cv.getContext('2d')!;
    if (mode === 'ground') {
      ctx.fillStyle = '#9aa396';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 160; i++) {
        const x = (i * 89) % 512;
        const y = (i * 149) % 512;
        const r = 12 + (i % 24);
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,245,0.06)' : 'rgba(20,28,18,0.08)';
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(24,32,20,0.22)';
      ctx.lineWidth = 1.5;
      for (let i = 0; i < 110; i++) {
        const x = (i * 67) % 512;
        const y = (i * 113) % 512;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + ((i % 5) - 2) * 14, y + ((i % 7) - 3) * 14);
        ctx.stroke();
      }
      for (let i = 0; i < 4200; i++) {
        const x = (i * 97) % 512;
        const y = (i * 173) % 512;
        const v = i % 4;
        ctx.fillStyle =
          v === 0
            ? 'rgba(255,255,255,0.12)'
            : v === 1
            ? 'rgba(0,0,0,0.14)'
            : v === 2
            ? 'rgba(180,220,130,0.11)'
            : 'rgba(110,95,75,0.09)';
        ctx.fillRect(x, y, 2, 4);
      }
    } else if (mode === 'groundBump') {
      ctx.fillStyle = '#808080';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 240; i++) {
        const x = (i * 73) % 512;
        const y = (i * 137) % 512;
        const r = 6 + (i % 16);
        const shade = 108 + ((i * 29) % 52);
        ctx.fillStyle = `rgb(${shade},${shade},${shade})`;
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }
      for (let i = 0; i < 3200; i++) {
        const x = (i * 101) % 512;
        const y = (i * 193) % 512;
        ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.18)' : 'rgba(0,0,0,0.18)';
        ctx.fillRect(x, y, 2, 2);
      }
    } else if (mode === 'cobble') {
      ctx.fillStyle = '#1c2230';
      ctx.fillRect(0, 0, 512, 512);
      const rows = 8;
      const cols = 8;
      const rowH = 512 / rows;
      const colW = 512 / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (colW * 0.5);
        for (let c = -1; c <= cols; c++) {
          const sx = c * colW + offset + 3;
          const sy = r * rowH + 3;
          const sw = colW - 6;
          const sh = rowH - 6;
          const tone = 56 + ((r * 13 + c * 29 + 7) % 24);
          ctx.fillStyle = `rgb(${tone}, ${tone + 8}, ${tone + 22})`;
          ctx.fillRect(sx, sy, sw, sh);
          ctx.fillStyle = 'rgba(170,210,255,0.12)';
          ctx.fillRect(sx + 2, sy + 2, sw - 4, 4);
          ctx.fillStyle = 'rgba(10,14,24,0.35)';
          ctx.fillRect(sx + 2, sy + sh - 5, sw - 4, 4);
        }
      }
      for (let i = 0; i < 1600; i++) {
        const x = (i * 83) % 512;
        const y = (i * 157) % 512;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(120,220,255,0.08)' : 'rgba(255,255,255,0.05)';
        ctx.fillRect(x, y, 2, 2);
      }
    } else if (mode === 'water') {
      ctx.fillStyle = '#7bb8e8';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 85; i++) {
        const x = (i * 71) % 512;
        const y = (i * 131) % 512;
        const rx = 18 + (i % 24);
        const ry = 8 + (i % 12);
        ctx.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.22)' : 'rgba(20,60,110,0.18)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(x, y, rx, ry, (i % 5) * 0.25, 0, Math.PI * 2);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#755336';
      ctx.fillRect(0, 0, 512, 512);
      for (let x = 0; x < 512; x += 8) {
        ctx.fillStyle = (x / 8) % 2 ? 'rgba(25,14,6,0.38)' : 'rgba(255,215,170,0.16)';
        ctx.fillRect(x, 0, 4, 512);
      }
      for (let i = 0; i < 1400; i++) {
        const x = (i * 53) % 512;
        const y = (i * 139) % 512;
        ctx.fillStyle = i % 3 === 0 ? 'rgba(15,8,3,0.24)' : 'rgba(120,145,95,0.08)';
        ctx.fillRect(x, y, 3, 18);
      }
    }
    const tex = new THREE.CanvasTexture(cv);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    const rep = mode === 'ground' || mode === 'groundBump' ? 34 : mode === 'cobble' ? 28 : mode === 'water' ? 6 : 2;
    tex.repeat.set(rep, rep);
    tex.colorSpace = mode === 'groundBump' ? THREE.NoColorSpace : THREE.SRGBColorSpace;
    return tex;
  };
  return {
    groundTex: mk('ground'),
    groundBumpTex: mk('groundBump'),
    cobbleTex: mk('cobble'),
    barkTex: mk('bark'),
    waterTex: mk('water'),
  };
}

const sharedSphereGeos = new Map<string, THREE.SphereGeometry>();
const sharedConeGeos = new Map<string, THREE.ConeGeometry>();
const sharedBoxGeos = new Map<string, THREE.BoxGeometry>();
const sharedCylGeos = new Map<string, THREE.CylinderGeometry>();
const sharedTorusGeos = new Map<string, THREE.TorusGeometry>();
const sharedDodecaGeos = new Map<string, THREE.DodecahedronGeometry>();
const sharedPlaneGeos = new Map<string, THREE.PlaneGeometry>();

function markShared<T extends THREE.BufferGeometry | THREE.Material | THREE.Texture>(res: T): T {
  (res as { userData: Record<string, unknown> }).userData.__sharedResource = true;
  return res;
}

function getSphereGeo(r: number, w = 18, h = 14) {
  const key = `${r.toFixed(3)}:${w}:${h}`;
  let g = sharedSphereGeos.get(key);
  if (!g) {
    g = markShared(new THREE.SphereGeometry(r, w, h));
    sharedSphereGeos.set(key, g);
  }
  return g;
}

function getConeGeo(r: number, h: number, seg = 10) {
  const key = `${r.toFixed(3)}:${h.toFixed(3)}:${seg}`;
  let g = sharedConeGeos.get(key);
  if (!g) {
    g = markShared(new THREE.ConeGeometry(r, h, seg));
    sharedConeGeos.set(key, g);
  }
  return g;
}

function getBoxGeo(w: number, h: number, d: number) {
  const key = `${w.toFixed(3)}:${h.toFixed(3)}:${d.toFixed(3)}`;
  let g = sharedBoxGeos.get(key);
  if (!g) {
    g = markShared(new THREE.BoxGeometry(w, h, d));
    sharedBoxGeos.set(key, g);
  }
  return g;
}

function getCylGeo(r1: number, r2: number, h: number, seg = 10) {
  const key = `${r1.toFixed(3)}:${r2.toFixed(3)}:${h.toFixed(3)}:${seg}`;
  let g = sharedCylGeos.get(key);
  if (!g) {
    g = markShared(new THREE.CylinderGeometry(r1, r2, h, seg));
    sharedCylGeos.set(key, g);
  }
  return g;
}

function getTorusGeo(r: number, tube: number, rSeg = 10, tSeg = 32) {
  const key = `${r.toFixed(3)}:${tube.toFixed(3)}:${rSeg}:${tSeg}`;
  let g = sharedTorusGeos.get(key);
  if (!g) {
    g = markShared(new THREE.TorusGeometry(r, tube, rSeg, tSeg));
    sharedTorusGeos.set(key, g);
  }
  return g;
}

function getDodecaGeo(r: number, detail = 0) {
  const key = `${r.toFixed(3)}:${detail}`;
  let g = sharedDodecaGeos.get(key);
  if (!g) {
    g = markShared(new THREE.DodecahedronGeometry(r, detail));
    sharedDodecaGeos.set(key, g);
  }
  return g;
}

function getPlaneGeo(w: number, h: number) {
  const key = `${w.toFixed(2)}:${h.toFixed(2)}`;
  let g = sharedPlaneGeos.get(key);
  if (!g) {
    g = markShared(new THREE.PlaneGeometry(w, h));
    sharedPlaneGeos.set(key, g);
  }
  return g;
}

// ==================== PROCEDURAL ORGANIC TEXTURE LIBRARY ====================
const mobAlbedoTexCache = new Map<string, THREE.CanvasTexture>();
const mobBumpTexCache = new Map<string, THREE.CanvasTexture>();
let sharedShadowMat: THREE.MeshBasicMaterial | null = null;

function getContactShadowMaterial(): THREE.MeshBasicMaterial {
  if (sharedShadowMat) return sharedShadowMat;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 6, 64, 64, 60);
  grad.addColorStop(0, 'rgba(3, 6, 14, 0.58)');
  grad.addColorStop(0.55, 'rgba(3, 6, 14, 0.28)');
  grad.addColorStop(1, 'rgba(3, 6, 14, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = markShared(new THREE.CanvasTexture(cv));
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedShadowMat = markShared(
    new THREE.MeshBasicMaterial({
      map: tex,
      transparent: true,
      depthWrite: false,
      opacity: 0.9,
    })
  );
  return sharedShadowMat;
}

function getMonsterAlbedoTexture(style: MonsterTextureStyle): THREE.CanvasTexture {
  const cached = mobAlbedoTexCache.get(style);
  if (cached) return cached;
  const sz = 256;
  const cv = document.createElement('canvas');
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext('2d')!;

  // White/light neutral grayscale base so Three.js multiplies cleanly with entity color `c`
  if (style === 'slime') {
    ctx.fillStyle = '#e8fff2';
    ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 64; i++) {
      const x = (i * 97 + 23) % sz;
      const y = (i * 151 + 41) % sz;
      const r = 6 + (i % 18);
      const gr = ctx.createRadialGradient(x - r * 0.25, y - r * 0.25, 1, x, y, r);
      gr.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      gr.addColorStop(0.7, 'rgba(180, 235, 210, 0.35)');
      gr.addColorStop(1, 'rgba(110, 175, 150, 0.08)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'fur') {
    ctx.fillStyle = '#8b919d';
    ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 950; i++) {
      const x = (i * 79) % sz;
      const y = (i * 137) % sz;
      const len = 10 + (i % 16);
      const ang = ((i % 9) - 4) * 0.08 + Math.PI * 0.5;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(255,255,255,0.28)' : i % 2 === 0 ? 'rgba(30,36,48,0.36)' : 'rgba(185,195,210,0.22)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
      ctx.stroke();
    }
  } else if (style === 'chitin') {
    ctx.fillStyle = '#b4b9c2';
    ctx.fillRect(0, 0, sz, sz);
    const bands = 8;
    const bh = sz / bands;
    for (let b = 0; b < bands; b++) {
      const y = b * bh;
      const grad = ctx.createLinearGradient(0, y, 0, y + bh);
      grad.addColorStop(0, '#eef2f6');
      grad.addColorStop(0.35, '#bfc6d2');
      grad.addColorStop(0.84, '#6b7280');
      grad.addColorStop(1, '#374151');
      ctx.fillStyle = grad;
      ctx.fillRect(0, y, sz, bh);
      ctx.fillStyle = 'rgba(255,255,255,0.2)';
      ctx.fillRect(0, y + 2, sz, 2);
    }
    for (let i = 0; i < 420; i++) {
      const x = (i * 71) % sz;
      const y = (i * 163) % sz;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.14)' : 'rgba(255,255,255,0.12)';
      ctx.fillRect(x, y, 2, 2);
    }
  } else if (style === 'crystal') {
    ctx.fillStyle = '#c9e6ff';
    ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 48; i++) {
      const x = (i * 83) % sz;
      const y = (i * 149) % sz;
      const w = 18 + (i % 34);
      const h = 24 + ((i * 7) % 44);
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.45)' : i % 2 === 0 ? 'rgba(130,190,235,0.34)' : 'rgba(60,110,165,0.28)';
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + w, y + h * 0.4);
      ctx.lineTo(x + w * 0.35, y + h);
      ctx.closePath();
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.48)';
    ctx.lineWidth = 1.2;
    for (let i = 0; i < 36; i++) {
      const x = (i * 67) % sz;
      const y = (i * 131) % sz;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((i % 5) - 2) * 20, y + 26);
      ctx.stroke();
    }
  } else if (style === 'magma') {
    ctx.fillStyle = '#2d2326';
    ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 65; i++) {
      const x = (i * 73) % sz;
      const y = (i * 139) % sz;
      const r = 14 + (i % 20);
      ctx.fillStyle = i % 2 === 0 ? 'rgba(72,56,58,0.65)' : 'rgba(22,16,18,0.72)';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = '#ff9854';
    ctx.lineWidth = 3;
    for (let i = 0; i < 22; i++) {
      let px = (i * 59) % sz;
      let py = (i * 103) % sz;
      ctx.beginPath();
      ctx.moveTo(px, py);
      for (let s = 0; s < 4; s++) {
        px += ((i + s * 3) % 5 - 2) * 18;
        py += 18 + (s % 2) * 10;
        ctx.lineTo(px, py);
      }
      ctx.stroke();
    }
  } else if (style === 'amphibian') {
    ctx.fillStyle = '#9aa88c';
    ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 88; i++) {
      const x = (i * 89) % sz;
      const y = (i * 149) % sz;
      const r = 5 + (i % 14);
      const gr = ctx.createRadialGradient(x - 1, y - 1, 1, x, y, r);
      gr.addColorStop(0, i % 3 === 0 ? 'rgba(245,255,215,0.65)' : 'rgba(180,210,140,0.45)');
      gr.addColorStop(0.75, 'rgba(65,85,48,0.42)');
      gr.addColorStop(1, 'rgba(28,38,20,0)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (style === 'dragon') {
    ctx.fillStyle = '#5f6b7a';
    ctx.fillRect(0, 0, sz, sz);
    const cols = 10;
    const rows = 10;
    const cw = sz / cols;
    const rh = sz / rows;
    for (let r = 0; r <= rows; r++) {
      const ox = (r % 2) * (cw * 0.5);
      for (let c = -1; c <= cols; c++) {
        const cx = c * cw + ox;
        const cy = r * rh;
        const gr = ctx.createRadialGradient(cx, cy - rh * 0.14, 1, cx, cy, cw * 0.65);
        gr.addColorStop(0, '#eef2f7');
        gr.addColorStop(0.42, '#9ca8b8');
        gr.addColorStop(0.85, '#3d4756');
        gr.addColorStop(1, '#181e28');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.ellipse(cx, cy, cw * 0.54, rh * 0.62, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (style === 'bone') {
    ctx.fillStyle = '#ddd4c0';
    ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 240; i++) {
      const x = (i * 61) % sz;
      const y = (i * 127) % sz;
      ctx.strokeStyle = i % 3 === 0 ? 'rgba(78,64,48,0.34)' : 'rgba(255,250,238,0.38)';
      ctx.lineWidth = i % 4 === 0 ? 1.8 : 1;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((i % 3) - 1) * 8, y + 18 + (i % 14));
      ctx.stroke();
    }
  } else if (style === 'armor') {
    ctx.fillStyle = '#9aa3b2';
    ctx.fillRect(0, 0, sz, sz);
    for (let y = 0; y < sz; y += 32) {
      const gr = ctx.createLinearGradient(0, y, 0, y + 32);
      gr.addColorStop(0, '#eef3fb');
      gr.addColorStop(0.18, '#b4becf');
      gr.addColorStop(0.85, '#667085');
      gr.addColorStop(1, '#343b49');
      ctx.fillStyle = gr;
      ctx.fillRect(0, y, sz, 32);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 1;
    for (let i = 0; i < 95; i++) {
      const x = (i * 83) % sz;
      const y = (i * 157) % sz;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + 14 + (i % 18), y + ((i % 3) - 1) * 6);
      ctx.stroke();
    }
  } else {
    // storm / arcane mist
    ctx.fillStyle = '#9db4d8';
    ctx.fillRect(0, 0, sz, sz);
    for (let i = 0; i < 48; i++) {
      const x = (i * 89) % sz;
      const y = (i * 151) % sz;
      const r = 16 + (i % 26);
      const gr = ctx.createRadialGradient(x, y, 2, x, y, r);
      gr.addColorStop(0, 'rgba(255,255,255,0.55)');
      gr.addColorStop(1, 'rgba(70,95,145,0.06)');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  const tex = markShared(new THREE.CanvasTexture(cv));
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(style === 'dragon' || style === 'chitin' ? 2 : 1.5, style === 'dragon' || style === 'chitin' ? 2 : 1.5);
  mobAlbedoTexCache.set(style, tex);
  return tex;
}

function getMonsterBumpTexture(style: MonsterTextureStyle): THREE.CanvasTexture {
  const cached = mobBumpTexCache.get(style);
  if (cached) return cached;
  const sz = 256;
  const cv = document.createElement('canvas');
  cv.width = sz;
  cv.height = sz;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#808080';
  ctx.fillRect(0, 0, sz, sz);

  if (style === 'dragon' || style === 'chitin') {
    const cols = style === 'dragon' ? 10 : 6;
    const rows = style === 'dragon' ? 10 : 8;
    const cw = sz / cols;
    const rh = sz / rows;
    for (let r = 0; r <= rows; r++) {
      const ox = style === 'dragon' ? (r % 2) * (cw * 0.5) : 0;
      for (let c = -1; c <= cols; c++) {
        const cx = c * cw + ox;
        const cy = r * rh;
        const gr = ctx.createRadialGradient(cx, cy - rh * 0.12, 1, cx, cy, cw * 0.62);
        gr.addColorStop(0, '#f4f4f4');
        gr.addColorStop(0.66, '#a4a4a4');
        gr.addColorStop(1, '#262626');
        ctx.fillStyle = gr;
        ctx.beginPath();
        ctx.ellipse(cx, cy, cw * 0.52, rh * 0.56, 0, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  } else if (style === 'fur') {
    for (let i = 0; i < 1100; i++) {
      const x = (i * 79) % sz;
      const y = (i * 137) % sz;
      ctx.strokeStyle = i % 2 === 0 ? 'rgba(240,240,240,0.45)' : 'rgba(25,25,25,0.45)';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + ((i % 5) - 2) * 2, y + 12 + (i % 10));
      ctx.stroke();
    }
  } else if (style === 'amphibian' || style === 'magma') {
    for (let i = 0; i < 140; i++) {
      const x = (i * 73) % sz;
      const y = (i * 139) % sz;
      const r = 4 + (i % 12);
      const gr = ctx.createRadialGradient(x, y, 1, x, y, r);
      gr.addColorStop(0, '#efefef');
      gr.addColorStop(0.75, '#8a8a8a');
      gr.addColorStop(1, '#323232');
      ctx.fillStyle = gr;
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else {
    for (let i = 0; i < 500; i++) {
      const x = (i * 67) % sz;
      const y = (i * 131) % sz;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(230,230,230,0.35)' : 'rgba(30,30,30,0.35)';
      ctx.fillRect(x, y, 3, 7);
    }
  }

  const tex = markShared(new THREE.CanvasTexture(cv));
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(style === 'dragon' || style === 'chitin' ? 2 : 1.5, style === 'dragon' || style === 'chitin' ? 2 : 1.5);
  mobBumpTexCache.set(style, tex);
  return tex;
}

function getTextureStyleForMonster(i: number): MonsterTextureStyle {
  if (i === 0) return 'slime';
  if (i === 1) return 'fur';
  if (i === 2) return 'chitin';
  if (i === 3) return 'crystal';
  if (i === 4) return 'magma';
  if (i === 5) return 'amphibian';
  if (i === 6 || i === 9) return 'storm';
  if (i === 7) return 'chitin';
  if (i === 10) return 'bone';
  if (i === 14) return 'dragon';
  return 'armor';
}

const sharedEyeMats = new Map<number, THREE.MeshStandardMaterial>();
const sharedGlowMats = new Map<number, THREE.MeshStandardMaterial>();
const sharedAccentMats = new Map<string, THREE.MeshStandardMaterial>();
let sharedDkMat: THREE.MeshStandardMaterial | null = null;
let sharedBoneMat: THREE.MeshStandardMaterial | null = null;
let sharedHornBossMat: THREE.MeshStandardMaterial | null = null;
let sharedHornNormMat: THREE.MeshStandardMaterial | null = null;
let sharedBossRingMat: THREE.MeshStandardMaterial | null = null;
let sharedBlackCoreMat: THREE.MeshStandardMaterial | null = null;

function getSharedMonsterMaterials(i: number, c: number, isBoss: boolean) {
  const eyeHex = EYEC[i % EYEC.length];
  let eye = sharedEyeMats.get(eyeHex);
  if (!eye) {
    eye = markShared(
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        emissive: eyeHex,
        emissiveIntensity: 2.6,
        roughness: 0.15,
      })
    );
    sharedEyeMats.set(eyeHex, eye);
  }
  if (!sharedDkMat) {
    sharedDkMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0x161923,
        roughness: 0.72,
        metalness: 0.16,
      })
    );
  }
  if (!sharedBoneMat) {
    sharedBoneMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0xe6dec8,
        map: getMonsterAlbedoTexture('bone'),
        bumpMap: getMonsterBumpTexture('bone'),
        bumpScale: 0.03,
        roughness: 0.62,
        metalness: 0.08,
      })
    );
  }

  let glow = sharedGlowMats.get(c);
  if (!glow) {
    glow = markShared(
      new THREE.MeshStandardMaterial({
        color: c,
        emissive: c,
        emissiveIntensity: 1.85,
        roughness: 0.22,
        metalness: 0.25,
      })
    );
    sharedGlowMats.set(c, glow);
  }

  const accKey = `${c}:${isBoss ? 1 : 0}`;
  let accent = sharedAccentMats.get(accKey);
  if (!accent) {
    const darker = new THREE.Color(c).multiplyScalar(0.55);
    accent = markShared(
      new THREE.MeshStandardMaterial({
        color: darker,
        map: getMonsterAlbedoTexture(isBoss ? 'armor' : 'chitin'),
        roughness: 0.45,
        metalness: isBoss ? 0.55 : 0.25,
      })
    );
    sharedAccentMats.set(accKey, accent);
  }

  let horn: THREE.MeshStandardMaterial;
  if (isBoss) {
    if (!sharedHornBossMat) {
      sharedHornBossMat = markShared(
        new THREE.MeshStandardMaterial({
          color: 0xf7c948,
          roughness: 0.26,
          metalness: 0.84,
          emissive: 0x3f2400,
          emissiveIntensity: 0.35,
        })
      );
    }
    horn = sharedHornBossMat;
  } else {
    if (!sharedHornNormMat) {
      sharedHornNormMat = markShared(
        new THREE.MeshStandardMaterial({
          color: 0xd4ccb8,
          roughness: 0.38,
          metalness: 0.18,
        })
      );
    }
    horn = sharedHornNormMat;
  }

  if (!sharedBossRingMat) {
    sharedBossRingMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0xffd23a,
        emissive: 0xff8800,
        emissiveIntensity: 0.75,
        metalness: 0.88,
        roughness: 0.22,
      })
    );
  }
  if (!sharedBlackCoreMat) {
    sharedBlackCoreMat = markShared(
      new THREE.MeshStandardMaterial({
        color: 0x05070e,
        roughness: 0.85,
        metalness: 0.1,
      })
    );
  }

  return {
    eye,
    dk: sharedDkMat,
    bone: sharedBoneMat,
    glow,
    accent,
    horn,
    bossRing: sharedBossRingMat,
    blackCore: sharedBlackCoreMat,
  };
}

export function createMonsterMesh(i: number, c: number, isBoss: boolean): MonsterAnimRig {
  const style = getTextureStyleForMonster(i);
  const albedo = getMonsterAlbedoTexture(style);
  const bump = getMonsterBumpTexture(style);

  const roughByStyle: Record<MonsterTextureStyle, number> = {
    slime: 0.16,
    fur: 0.86,
    chitin: 0.32,
    crystal: 0.18,
    magma: 0.78,
    amphibian: 0.42,
    storm: 0.36,
    armor: 0.3,
    bone: 0.68,
    dragon: 0.42,
  };
  const metalByStyle: Record<MonsterTextureStyle, number> = {
    slime: 0.04,
    fur: 0.04,
    chitin: 0.22,
    crystal: 0.28,
    magma: 0.15,
    amphibian: 0.06,
    storm: 0.26,
    armor: 0.78,
    bone: 0.08,
    dragon: 0.32,
  };

  // Unique body material per entity so hit-flash and boss enrage tint stay isolated,
  // with rich procedural texture + bump shading and subtle emissive so muscles/scales show depth!
  const mat: THREE.MeshStandardMaterial =
    style === 'slime'
      ? new THREE.MeshPhysicalMaterial({
          color: c,
          map: albedo,
          bumpMap: bump,
          bumpScale: 0.035,
          roughness: 0.14,
          metalness: 0.02,
          clearcoat: 0.85,
          clearcoatRoughness: 0.12,
          transparent: true,
          opacity: 0.82,
          emissive: new THREE.Color(c).multiplyScalar(0.12),
          emissiveIntensity: 0.55,
        })
      : new THREE.MeshStandardMaterial({
          color: c,
          map: albedo,
          bumpMap: bump,
          bumpScale: style === 'fur' ? 0.04 : 0.06,
          roughness: roughByStyle[style],
          metalness: metalByStyle[style],
          emissive: new THREE.Color(c).multiplyScalar(style === 'magma' || style === 'storm' ? 0.22 : 0.08),
          emissiveIntensity: style === 'magma' ? 0.85 : 0.55,
        });

  const { eye, dk, bone, glow, accent, horn, bossRing, blackCore } = getSharedMonsterMaterials(i, c, isBoss);

  const g = new THREE.Group();
  const b = new THREE.Group();
  g.add(b);

  // Ground contact shadow disc so every creature sits firmly on terrain
  const shadowDisc = new THREE.Mesh(getPlaneGeo(2.3, 2.3), getContactShadowMaterial());
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.035;
  g.add(shadowDisc);

  const legs: MonsterLegJoint[] = [];
  const arms: MonsterArmJoint[] = [];
  const wings: MonsterWingJoint[] = [];
  const tail: MonsterTailSegment[] = [];
  const orbitals: MonsterOrbitalPart[] = [];

  const isFloating = i === 6 || i === 9 || i === 11 || i >= 15;
  const rig: MonsterAnimRig = {
    g,
    b,
    mat,
    bob: isFloating ? 0.22 : isBoss ? 0.07 : 0.05,
    archetype: isFloating ? 'hover' : style,
    isFloating,
    isScorpionTail: i === 2,
    legs,
    arms,
    wings,
    tail,
    orbitals,
  };

  const addSphere = (
    parent: THREE.Object3D,
    r: number,
    m: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    sx = 1,
    sy = 1,
    sz = 1
  ) => {
    const o = new THREE.Mesh(getSphereGeo(r, 18, 14), m);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  const addDodeca = (
    parent: THREE.Object3D,
    r: number,
    m: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    sx = 1,
    sy = 1,
    sz = 1
  ) => {
    const o = new THREE.Mesh(getDodecaGeo(r), m);
    o.position.set(x, y, z);
    o.scale.set(sx, sy, sz);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  const addCone = (
    parent: THREE.Object3D,
    r: number,
    h: number,
    m: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    const o = new THREE.Mesh(getConeGeo(r, h, 10), m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  const addBox = (
    parent: THREE.Object3D,
    w: number,
    h: number,
    d: number,
    m: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0
  ) => {
    const o = new THREE.Mesh(getBoxGeo(w, h, d), m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  const addCyl = (
    parent: THREE.Object3D,
    r1: number,
    r2: number,
    h: number,
    m: THREE.Material,
    x = 0,
    y = 0,
    z = 0,
    rx = 0,
    ry = 0,
    rz = 0,
    seg = 10
  ) => {
    const o = new THREE.Mesh(getCylGeo(r1, r2, h, seg), m);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, rz);
    o.castShadow = true;
    parent.add(o);
    return o;
  };
  const addEyes = (parent: THREE.Object3D, x: number, y: number, z: number, s: number, browAng = 0.45) => {
    [-1, 1].forEach((sg) => {
      // Recessed eye socket + luminous iris + slit pupil
      addSphere(parent, 0.16 * s, dk, sg * x, y, z - 0.02 * s, 1.15, 0.9, 0.6);
      addSphere(parent, 0.125 * s, eye, sg * x, y, z + 0.02 * s, 1, 0.88, 0.72);
      addSphere(parent, 0.048 * s, dk, sg * x, y, z + 0.1 * s, 0.55, 1.15, 0.5);
      const brow = addBox(parent, 0.32 * s, 0.06 * s, 0.1 * s, dk, sg * x, y + 0.16 * s, z + 0.03 * s);
      brow.rotation.z = -sg * browAng;
    });
  };
  const addFangs = (parent: THREE.Object3D, w: number, y: number, z: number, n: number, s: number, down: boolean) => {
    for (let k = 0; k < n; k++) {
      addCone(parent, 0.042 * s, 0.28 * s, bone, (k - (n - 1) / 2) * w, y, z, down ? Math.PI : 0, 0, 0);
    }
  };
  const addBackSpines = (parent: THREE.Object3D, count: number, startZ: number, stepZ: number, baseY: number, m: THREE.Material, scale = 1) => {
    for (let k = 0; k < count; k++) {
      const sz = scale * (1 - k * 0.09);
      addCone(parent, 0.09 * sz, 0.42 * sz, m, 0, baseY + 0.06 * sz, startZ + k * stepZ, -0.35, 0, 0);
    }
  };
  const addLeg = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    upperLen: number,
    lowerLen: number,
    rUpper: number,
    rLower: number,
    mMain: THREE.Material,
    mJoint: THREE.Material,
    phase: number,
    side: -1 | 1,
    kind: MonsterLegJoint['kind'],
    baseRotX = 0,
    baseRotZ = 0
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.rotation.set(baseRotX, 0, baseRotZ);
    parent.add(pivot);

    addSphere(pivot, rUpper * 1.15, mJoint, 0, 0, 0);
    addCyl(pivot, rUpper, rUpper * 0.78, upperLen, mMain, 0, -upperLen * 0.5, 0);

    const lower = new THREE.Group();
    lower.position.set(0, -upperLen, 0);
    pivot.add(lower);

    addSphere(lower, rLower * 1.15, mJoint, 0, 0, 0);
    addCyl(lower, rLower, rLower * 0.72, lowerLen, mMain, 0, -lowerLen * 0.5, 0);
    // Grounded paw/foot + claw toes
    addSphere(lower, rLower * 1.15, mJoint, 0, -lowerLen, 0.08, 1.15, 0.58, 1.55);
    addCone(lower, rLower * 0.35, 0.18, horn, -rLower * 0.45, -lowerLen + 0.02, 0.2, Math.PI * 0.45, 0, 0);
    addCone(lower, rLower * 0.35, 0.18, horn, rLower * 0.45, -lowerLen + 0.02, 0.2, Math.PI * 0.45, 0, 0);

    legs.push({ pivot, lower, phase, side, kind, baseRotX, baseRotZ });
    return { pivot, lower };
  };
  const addArm = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    upperLen: number,
    foreLen: number,
    r: number,
    mMain: THREE.Material,
    mJoint: THREE.Material,
    side: -1 | 1,
    styleMode: MonsterArmJoint['style'],
    baseRotX = 0.25,
    baseRotZ = side * 0.25
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    pivot.rotation.set(baseRotX, 0, baseRotZ);
    parent.add(pivot);

    addSphere(pivot, r * 1.28, mJoint, 0, 0, 0);
    addCyl(pivot, r, r * 0.82, upperLen, mMain, 0, -upperLen * 0.5, 0);

    const forearm = new THREE.Group();
    forearm.position.set(0, -upperLen, 0);
    forearm.rotation.x = -0.55;
    pivot.add(forearm);

    addSphere(forearm, r * 0.92, mJoint, 0, 0, 0);
    addCyl(forearm, r * 0.82, r * 0.68, foreLen, mMain, 0, -foreLen * 0.5, 0);
    addSphere(forearm, r * 0.88, mJoint, 0, -foreLen, 0.04, 1, 0.9, 1.2);
    // Claws on fist
    [-0.06, 0, 0.06].forEach((cx) => {
      addCone(forearm, 0.032, 0.22, horn, cx, -foreLen - 0.08, 0.12, Math.PI * 0.72, 0, 0);
    });

    arms.push({ pivot, forearm, side, baseRotX, baseRotZ, style: styleMode });
    return { pivot, forearm };
  };
  const addSegmentedWing = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    side: -1 | 1,
    variant: 'bat' | 'dragon' | 'angel',
    mBone: THREE.Material,
    mMembrane: THREE.Material,
    scale = 1
  ) => {
    const inner = new THREE.Group();
    inner.position.set(x, y, z);
    inner.rotation.set(0.18, -side * 0.28, side * 0.24);
    parent.add(inner);

    const outer = new THREE.Group();
    outer.position.set(side * 0.95 * scale, 0.18 * scale, -0.05 * scale);
    outer.rotation.set(0.08, -side * 0.18, -side * 0.15);
    inner.add(outer);

    if (variant === 'angel') {
      // Multi-feather sculpted angelic wings (NOT flat rectangles!)
      addCyl(inner, 0.07 * scale, 0.05 * scale, 0.98 * scale, mBone, side * 0.48 * scale, 0.08 * scale, 0, 0, 0, -side * 1.38);
      for (let f = 0; f < 5; f++) {
        const len = (1.05 - f * 0.12) * scale;
        const feather = addBox(
          inner,
          0.16 * scale,
          len,
          0.035 * scale,
          f % 2 === 0 ? mMembrane : horn,
          side * (0.24 + f * 0.15) * scale,
          -len * 0.42 + 0.06 * scale,
          -0.02 * f,
          0.1,
          0,
          side * (0.14 + f * 0.08)
        );
        feather.scale.x = 1.1;
      }
      addCyl(outer, 0.05 * scale, 0.025 * scale, 1.05 * scale, mBone, side * 0.5 * scale, 0.04 * scale, 0, 0, 0, -side * 1.48);
      for (let f = 0; f < 5; f++) {
        const len = (1.28 - f * 0.16) * scale;
        addBox(
          outer,
          0.15 * scale,
          len,
          0.03 * scale,
          f < 2 ? mMembrane : horn,
          side * (0.18 + f * 0.18) * scale,
          -len * 0.44,
          -0.02 * f,
          0.12,
          0,
          side * (0.25 + f * 0.1)
        );
      }
    } else {
      // Ribbed bat/dragon wing bones + tapered multi-panel membranes
      addCyl(inner, 0.08 * scale, 0.06 * scale, 1.0 * scale, mBone, side * 0.48 * scale, 0.08 * scale, 0, 0, 0, -side * 1.38);
      addSphere(inner, 0.09 * scale, mBone, side * 0.95 * scale, 0.18 * scale, -0.02 * scale);
      addCone(inner, 0.04 * scale, 0.22 * scale, horn, side * 0.95 * scale, 0.3 * scale, 0.08 * scale, 0.3, 0, 0);
      for (let r = 0; r < 3; r++) {
        addBox(
          inner,
          0.34 * scale,
          (0.9 - r * 0.1) * scale,
          0.035 * scale,
          mMembrane,
          side * (0.25 + r * 0.26) * scale,
          -0.36 * scale,
          -0.05 * scale,
          0.14,
          0,
          side * (0.12 + r * 0.08)
        );
      }
      // Outer finger spars + scalloped webbing
      [0.12, 0.45, 0.85].forEach((ang, idx) => {
        const ribLen = (1.15 - idx * 0.16) * scale;
        addCyl(
          outer,
          0.045 * scale,
          0.02 * scale,
          ribLen,
          mBone,
          side * Math.cos(ang) * ribLen * 0.48,
          -Math.sin(ang) * ribLen * 0.48,
          0,
          0,
          0,
          -side * (Math.PI * 0.5 - ang)
        );
        addBox(
          outer,
          0.36 * scale,
          ribLen * 0.85,
          0.03 * scale,
          mMembrane,
          side * (0.24 + idx * 0.28) * scale,
          (-0.22 - idx * 0.16) * scale,
          -0.04 * scale,
          0.1,
          0,
          side * (0.35 + idx * 0.16)
        );
      });
    }

    wings.push({
      inner,
      outer,
      side,
      baseRotY: inner.rotation.y,
      baseRotZ: inner.rotation.z,
      speed: variant === 'dragon' ? 5.2 : 4.6,
      amp: variant === 'angel' ? 0.34 : 0.44,
    });
    return { inner, outer };
  };
  const addTailChain = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    segCount: number,
    segLen: number,
    rStart: number,
    rEnd: number,
    mMain: THREE.Material,
    baseAngleX = -0.35,
    curveStepX = 0.18,
    stingerTip = false
  ) => {
    let curParent = parent;
    for (let k = 0; k < segCount; k++) {
      const t = k / Math.max(1, segCount - 1);
      const r1 = rStart + (rEnd - rStart) * t;
      const r2 = rStart + (rEnd - rStart) * Math.min(1, t + 1 / segCount);
      const piv = new THREE.Group();
      if (k === 0) piv.position.set(x, y, z);
      else piv.position.set(0, 0, -segLen * 0.92);
      const rx = k === 0 ? baseAngleX : curveStepX;
      piv.rotation.x = rx;
      curParent.add(piv);
      addCyl(piv, r2, r1, segLen, mMain, 0, 0, -segLen * 0.48, Math.PI / 2, 0, 0);
      addSphere(piv, r1 * 1.04, accent, 0, 0, 0);
      if (stingerTip && k === segCount - 1) {
        addSphere(piv, r1 * 1.45, glow, 0, 0, -segLen * 0.95);
        addCone(piv, r1 * 0.95, segLen * 1.25, horn, 0, 0.08, -segLen * 1.35, -Math.PI * 0.38, 0, 0);
      }
      tail.push({ pivot: piv, baseRotX: rx, idx: k });
      curParent = piv;
    }
  };

  // ==================== BUILD ALL 16 REALISTIC MONSTER ARCHETYPES ====================
  if (i === 0) {
    // Slime / King Slime — Translucent gelatinous outer dome + glowing core + internal bones & chomping maw
    const torso = new THREE.Group();
    b.add(torso);
    rig.torso = torso;

    // Inner nucleus & absorbed bones
    addSphere(torso, 0.5, glow, 0, 0.72, -0.04, 1.05, 0.92, 1.02);
    addSphere(torso, 0.24, bone, 0.34, 0.54, 0.18, 1.15, 0.85, 0.95);
    addCyl(torso, 0.06, 0.06, 0.55, bone, -0.32, 0.62, -0.1, 0.6, 0.3, 0.8);
    // Gelatinous dome shell
    addSphere(torso, 1.08, mat, 0, 0.78, 0, 1.14, 0.84, 1.08);
    // Wet puddle base skirt
    addSphere(torso, 1.16, mat, 0, 0.14, 0, 1.22, 0.18, 1.18);
    // Gel spikes
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      addCone(torso, 0.12, 0.48, mat, Math.cos(a) * 0.74, 1.32, Math.sin(a) * 0.74, Math.sin(a) * 0.65, 0, -Math.cos(a) * 0.65);
    }

    const head = new THREE.Group();
    head.position.set(0, 0.85, 0.72);
    torso.add(head);
    rig.head = head;
    addEyes(head, 0.36, 0.18, 0.24, 1.25, 0.58);
    addFangs(head, 0.18, -0.1, 0.34, 5, 1.15, true);

    const jaw = new THREE.Group();
    jaw.position.set(0, -0.25, 0.12);
    head.add(jaw);
    rig.jaw = jaw;
    addSphere(jaw, 0.42, dk, 0, -0.05, 0.14, 1.25, 0.35, 0.75);
    addFangs(jaw, 0.17, 0.06, 0.24, 4, 0.95, false);
  } else if (i === 1) {
    // Shadow Wolf / Alpha Pack Leader — Muscular fur torso, articulated neck/jaw, 4 jointed legs, bushy tail
    const torso = new THREE.Group();
    torso.position.set(0, 0.98, 0);
    b.add(torso);
    rig.torso = torso;

    // Ribcage chest + tapered waist + hindquarters + mane ruff
    addSphere(torso, 0.62, mat, 0, 0.08, 0.45, 0.92, 0.94, 1.18);
    addSphere(torso, 0.54, mat, 0, 0.04, -0.45, 0.82, 0.84, 1.12);
    addSphere(torso, 0.48, accent, 0, 0.18, 0.78, 1.12, 1.05, 0.82); // neck mane fur
    addBackSpines(torso, 4, 0.55, -0.38, 0.52, accent, 0.9);

    const head = new THREE.Group();
    head.position.set(0, 0.36, 1.02);
    torso.add(head);
    rig.head = head;
    addSphere(head, 0.44, mat, 0, 0.06, 0.22, 0.92, 0.86, 1.05);
    addSphere(head, 0.24, mat, 0, -0.02, 0.68, 0.74, 0.58, 1.25); // upper muzzle
    addSphere(head, 0.075, dk, 0, 0.05, 0.98); // wet nose
    addCone(head, 0.15, 0.46, mat, -0.26, 0.48, 0.06, -0.18, 0, 0.32);
    addCone(head, 0.15, 0.46, mat, 0.26, 0.48, 0.06, -0.18, 0, -0.32);
    addEyes(head, 0.22, 0.16, 0.52, 0.92, 0.68);
    addFangs(head, 0.12, -0.14, 0.8, 4, 0.95, true);

    const jaw = new THREE.Group();
    jaw.position.set(0, -0.15, 0.32);
    head.add(jaw);
    rig.jaw = jaw;
    addBox(jaw, 0.26, 0.1, 0.46, accent, 0, -0.02, 0.26);
    addFangs(jaw, 0.11, 0.05, 0.42, 3, 0.78, false);

    // 4 Articulated quadruped legs (front & back pairs opposite phase)
    addLeg(b, -0.4, 0.96, 0.62, 0.48, 0.48, 0.16, 0.11, mat, accent, 0, -1, 'quad', -0.12);
    addLeg(b, 0.4, 0.96, 0.62, 0.48, 0.48, 0.16, 0.11, mat, accent, Math.PI, 1, 'quad', -0.12);
    addLeg(b, -0.38, 0.94, -0.68, 0.5, 0.46, 0.18, 0.11, mat, accent, Math.PI, -1, 'quad', 0.18);
    addLeg(b, 0.38, 0.94, -0.68, 0.5, 0.46, 0.18, 0.11, mat, accent, 0, 1, 'quad', 0.18);

    addTailChain(torso, 0, 0.08, -0.95, 3, 0.42, 0.18, 0.08, accent, -0.38, 0.24, false);
  } else if (i === 2) {
    // Sand Scorpion / Scorpion King — Chitin carapace, pincer arms, 6 arachnid legs, 5-seg arched stinger tail
    const torso = new THREE.Group();
    torso.position.set(0, 0.68, 0);
    b.add(torso);
    rig.torso = torso;

    // Segmented chitin body plates
    addSphere(torso, 0.72, mat, 0, 0, -0.05, 1.15, 0.48, 1.32);
    addSphere(torso, 0.56, accent, 0, 0.16, 0.18, 1.05, 0.36, 0.92);
    addSphere(torso, 0.48, accent, 0, 0.12, -0.32, 0.96, 0.35, 0.72);

    const head = new THREE.Group();
    head.position.set(0, 0.08, 0.78);
    torso.add(head);
    rig.head = head;
    addSphere(head, 0.38, mat, 0, 0, 0.1, 1.05, 0.65, 0.95);
    addEyes(head, 0.17, 0.12, 0.38, 0.78, 0.35);

    const jaw = new THREE.Group();
    jaw.position.set(0, -0.1, 0.32);
    head.add(jaw);
    rig.jaw = jaw;
    addCone(jaw, 0.07, 0.28, horn, -0.12, 0, 0.12, Math.PI * 0.45, 0.25, 0);
    addCone(jaw, 0.07, 0.28, horn, 0.12, 0, 0.12, Math.PI * 0.45, -0.25, 0);

    // 2 Articulated forward Pincer Claws
    [-1, 1].forEach((sg) => {
      const arm = addArm(torso, sg * 0.65, 0.08, 0.65, 0.58, 0.56, 0.12, mat, accent, sg as -1 | 1, 'pincer', -0.95, -sg * 0.5);
      // Giant scorpion pincer claws on forearm tip
      if (arm.forearm) {
        addSphere(arm.forearm, 0.24, mat, 0, -0.58, 0.24, 0.9, 0.6, 1.35);
        addCone(arm.forearm, 0.1, 0.54, horn, -sg * 0.1, -0.58, 0.58, Math.PI * 0.48, sg * 0.18, 0);
        addCone(arm.forearm, 0.08, 0.46, horn, sg * 0.12, -0.56, 0.52, Math.PI * 0.48, -sg * 0.18, 0);
      }
    });

    // 6 Articulated chitin legs
    [-1, 1].forEach((sg) => {
      for (let k = 0; k < 3; k++) {
        const z = -0.35 + k * 0.42;
        addLeg(
          b,
          sg * 0.68,
          0.66,
          z,
          0.42,
          0.52,
          0.075,
          0.05,
          accent,
          dk,
          (k % 2) * Math.PI + (sg === 1 ? Math.PI : 0),
          sg as -1 | 1,
          'arachnid',
          0,
          sg * 0.85
        );
      }
    });

    // 5-segment Scorpion Arched Stinger Tail curving up & forward over its head
    addTailChain(torso, 0, 0.14, -0.82, 5, 0.42, 0.24, 0.11, mat, -0.95, -0.45, true);
  } else if (i === 3) {
    // Ice Golem / Frost King — Faceted glacial ice colossus with glowing frost heart, pauldrons & jointed fists
    const torso = new THREE.Group();
    torso.position.set(0, 1.48, 0);
    b.add(torso);
    rig.torso = torso;

    addDodeca(torso, 0.85, mat, 0, 0.08, 0, 1.05, 1.1, 0.78);
    addDodeca(torso, 0.58, accent, 0, -0.48, 0, 0.92, 0.6, 0.75); // waist pelvis
    addSphere(torso, 0.34, glow, 0, 0.14, 0.52, 0.95, 1.25, 0.52); // glowing frost core

    const head = new THREE.Group();
    head.position.set(0, 0.95, 0.08);
    torso.add(head);
    rig.head = head;
    addDodeca(head, 0.42, mat, 0, 0.12, 0, 0.95, 1.05, 0.95);
    addCone(head, 0.12, 0.62, glow, -0.25, 0.56, -0.04, -0.2, 0, 0.22);
    addCone(head, 0.12, 0.62, glow, 0.25, 0.56, -0.04, -0.2, 0, -0.22);
    addEyes(head, 0.17, 0.12, 0.38, 0.82, 0.3);

    [-1, 1].forEach((sg) => {
      // Crystal shoulder pauldrons
      const arm = addArm(torso, sg * 1.05, 0.45, 0, 0.65, 0.72, 0.24, mat, accent, sg as -1 | 1, 'crush', 0.12, sg * 0.14);
      addCone(arm.pivot, 0.22, 0.78, glow, sg * 0.08, 0.36, 0, 0, 0, -sg * 0.32);
      if (arm.forearm) {
        addDodeca(arm.forearm, 0.34, mat, 0, -0.68, 0.04, 1.0, 1.15, 1.0);
      }
    });

    addLeg(b, -0.46, 0.98, 0, 0.48, 0.5, 0.24, 0.22, mat, accent, 0, -1, 'biped');
    addLeg(b, 0.46, 0.98, 0, 0.48, 0.5, 0.24, 0.22, mat, accent, Math.PI, 1, 'biped');
  } else if (i === 4) {
    // Lava Demon / Ancient Fire Dragon — Magma-veined volcanic hide, horned jaw, 2-jointed dragon wings & tail
    const torso = new THREE.Group();
    torso.position.set(0, 1.38, 0);
    b.add(torso);
    rig.torso = torso;

    addSphere(torso, 0.78, mat, 0, 0.04, 0, 1.02, 1.18, 0.82);
    addSphere(torso, 0.42, glow, 0, 0.12, 0.52, 0.88, 1.25, 0.42); // magma heart
    addBackSpines(torso, 4, -0.35, -0.15, 0.42, horn, 1.0);

    const head = new THREE.Group();
    head.position.set(0, 0.98, 0.12);
    torso.add(head);
    rig.head = head;
    addSphere(head, 0.46, mat, 0, 0.08, 0.06, 0.95, 0.96, 1.15);
    addCone(head, 0.16, 1.15, horn, -0.34, 0.65, -0.05, -0.25, 0, 0.42);
    addCone(head, 0.16, 1.15, horn, 0.34, 0.65, -0.05, -0.25, 0, -0.42);
    addEyes(head, 0.2, 0.14, 0.44, 0.86, 0.72);
    addFangs(head, 0.12, -0.12, 0.48, 4, 0.9, true);

    const jaw = new THREE.Group();
    jaw.position.set(0, -0.14, 0.22);
    head.add(jaw);
    rig.jaw = jaw;
    addBox(jaw, 0.36, 0.12, 0.38, accent, 0, -0.02, 0.14);

    [-1, 1].forEach((sg) => {
      addArm(torso, sg * 0.88, 0.46, 0.08, 0.62, 0.62, 0.17, mat, accent, sg as -1 | 1, 'slash', 0.28, sg * 0.24);
      addSegmentedWing(torso, sg * 0.42, 0.48, -0.46, sg as -1 | 1, 'bat', horn, dk, 1.02);
    });

    addLeg(b, -0.42, 0.92, 0, 0.48, 0.44, 0.2, 0.15, accent, dk, 0, -1, 'biped');
    addLeg(b, 0.42, 0.92, 0, 0.48, 0.44, 0.2, 0.15, accent, dk, Math.PI, 1, 'biped');
    addTailChain(torso, 0, -0.35, -0.45, 4, 0.42, 0.22, 0.07, mat, -0.5, 0.22, false);
  } else if (i === 5) {
    // Venom Toad / Demon Toad King — Warty mottled skin, pulsing throat sac, wide snapping jaw, leaping frog legs
    const torso = new THREE.Group();
    torso.position.set(0, 0.85, 0);
    b.add(torso);
    rig.torso = torso;

    addSphere(torso, 1.05, mat, 0, 0.05, 0, 1.24, 0.78, 1.12);
    addSphere(torso, 0.88, accent, 0, 0.18, -0.12, 1.12, 0.62, 0.95);
    // Pulsing vocal throat sac
    const sac = addSphere(torso, 0.62, glow, 0, -0.22, 0.72, 1.15, 0.62, 0.85);
    rig.throatSac = sac;

    const head = new THREE.Group();
    head.position.set(0, 0.28, 0.72);
    torso.add(head);
    rig.head = head;
    addSphere(head, 0.72, mat, 0, 0.06, 0.05, 1.18, 0.56, 0.92);
    [-1, 1].forEach((sg) => {
      addSphere(head, 0.28, eye, sg * 0.52, 0.42, 0.08);
      addSphere(head, 0.1, dk, sg * 0.52, 0.44, 0.32, 0.5, 1.5, 0.5);
    });
    addFangs(head, 0.22, -0.14, 0.54, 5, 1.1, true);

    const jaw = new THREE.Group();
    jaw.position.set(0, -0.18, 0.25);
    head.add(jaw);
    rig.jaw = jaw;
    addSphere(jaw, 0.66, dk, 0, -0.05, 0.22, 1.18, 0.24, 0.82);

    // Muscular frog legs (short front + powerful bent hind legs)
    addLeg(b, -0.68, 0.62, 0.62, 0.34, 0.3, 0.15, 0.11, mat, accent, 0, -1, 'hopper', -0.2, -0.18);
    addLeg(b, 0.68, 0.62, 0.62, 0.34, 0.3, 0.15, 0.11, mat, accent, 0.2, 1, 'hopper', -0.2, 0.18);
    addLeg(b, -0.92, 0.74, -0.45, 0.44, 0.42, 0.26, 0.15, mat, accent, Math.PI, -1, 'hopper', 0.38, -0.22);
    addLeg(b, 0.92, 0.74, -0.45, 0.44, 0.42, 0.26, 0.15, mat, accent, Math.PI + 0.2, 1, 'hopper', 0.38, 0.22);
  } else if (i === 6) {
    // Storm Spirit / Thunder God — Floating armored storm core, orbiting thunder halos, articulated floating gauntlets
    const torso = new THREE.Group();
    torso.position.set(0, 1.68, 0);
    b.add(torso);
    rig.torso = torso;

    addSphere(torso, 0.62, glow, 0, 0.05, 0);
    addCone(torso, 0.58, 1.15, mat, 0, -0.58, 0, Math.PI, 0, 0); // tapered storm tail shroud
    addBox(torso, 1.05, 0.46, 0.58, accent, 0, 0.18, 0);

    const head = new THREE.Group();
    head.position.set(0, 0.65, 0.06);
    torso.add(head);
    rig.head = head;
    addDodeca(head, 0.42, mat, 0, 0, 0, 0.95, 1.1, 0.95);
    addEyes(head, 0.2, 0.06, 0.38, 0.95, 0.6);
    addCone(head, 0.12, 0.65, glow, -0.34, 0.44, 0, 0, 0, 0.38);
    addCone(head, 0.12, 0.65, glow, 0.34, 0.44, 0, 0, 0, -0.38);

    const r1 = new THREE.Mesh(getTorusGeo(1.18, 0.055, 8, 32), glow);
    r1.rotation.set(1.15, 0.35, 0);
    torso.add(r1);
    orbitals.push({ obj: r1, axis: 'z', speed: 2.8, baseY: 0 });

    const r2 = new THREE.Mesh(getTorusGeo(1.45, 0.045, 8, 32), horn);
    r2.rotation.set(0.3, 1.1, 0);
    torso.add(r2);
    orbitals.push({ obj: r2, axis: 'y', speed: -2.2, baseY: 0 });

    [-1, 1].forEach((sg) => {
      addArm(torso, sg * 0.95, 0.28, 0.08, 0.48, 0.52, 0.16, mat, glow, sg as -1 | 1, 'cast', -0.25, sg * 0.32);
    });
  } else if (i === 7) {
    // Crystal Spider / Crystal Queen — Faceted abdomen + 6-eyed cephalothorax + fangs + 8 two-jointed arachnid legs
    const torso = new THREE.Group();
    torso.position.set(0, 1.05, 0);
    b.add(torso);
    rig.torso = torso;

    addSphere(torso, 0.92, mat, 0, 0.08, -0.82, 1.02, 0.9, 1.32);
    addDodeca(torso, 0.48, glow, 0, 0.36, -0.92, 0.85, 0.72, 1.15); // crystal growths on abdomen
    addSphere(torso, 0.56, accent, 0, 0.02, 0.42, 0.96, 0.78, 0.98);

    const head = new THREE.Group();
    head.position.set(0, 0.04, 0.92);
    torso.add(head);
    rig.head = head;
    addEyes(head, 0.25, 0.12, 0.22, 0.9, 0.45);
    addSphere(head, 0.085, eye, -0.1, 0.26, 0.28);
    addSphere(head, 0.085, eye, 0.1, 0.26, 0.28);

    const jaw = new THREE.Group();
    jaw.position.set(0, -0.12, 0.22);
    head.add(jaw);
    rig.jaw = jaw;
    addCone(jaw, 0.09, 0.52, bone, -0.18, -0.12, 0.15, Math.PI * 0.85, 0, 0.15);
    addCone(jaw, 0.09, 0.52, bone, 0.18, -0.12, 0.15, Math.PI * 0.85, 0, -0.15);

    // 8 Articulated spider legs (4 per side, alternating wave phases)
    [-1, 1].forEach((sg) => {
      for (let k = 0; k < 4; k++) {
        const z = -0.35 + k * 0.42;
        const phase = k * (Math.PI * 0.5) + (sg === 1 ? Math.PI : 0);
        const leg = addLeg(
          b,
          sg * 0.55,
          1.05,
          z,
          0.95,
          1.35,
          0.072,
          0.046,
          dk,
          mat,
          phase,
          sg as -1 | 1,
          'arachnid',
          (k - 1.5) * 0.16,
          sg * 0.98
        );
        if (leg.lower) {
          leg.lower.rotation.z = -sg * 1.38;
        }
      }
    });
  } else if (i === 8) {
    // Spirit Knight / Grim Reaper — Forged armor torso, horned skull helm, flowing cloak plates, articulated greatsword
    const torso = new THREE.Group();
    torso.position.set(0, 1.55, 0);
    b.add(torso);
    rig.torso = torso;

    addCone(torso, 0.88, 1.55, accent, 0, -0.78, 0); // armored war-skirt
    addBox(torso, 1.05, 1.05, 0.62, mat, 0, 0.15, 0);
    addSphere(torso, 0.26, glow, 0, 0.22, 0.34, 0.9, 1.2, 0.45);

    const head = new THREE.Group();
    head.position.set(0, 0.88, 0.04);
    torso.add(head);
    rig.head = head;
    addSphere(head, 0.38, bone, 0, 0.08, 0.04, 0.88, 1.1, 0.95);
    addSphere(head, 0.44, dk, 0, 0.18, -0.02, 1.02, 0.86, 1.04);
    addCone(head, 0.11, 0.62, horn, -0.38, 0.36, 0, 0, 0, 0.42);
    addCone(head, 0.11, 0.62, horn, 0.38, 0.36, 0, 0, 0, -0.42);
    addEyes(head, 0.16, 0.08, 0.34, 0.84, 0.5);

    // Left shield/claw arm + Right Greatsword arm
    addArm(torso, -0.78, 0.48, 0.05, 0.58, 0.58, 0.16, mat, accent, -1, 'slash', 0.25, -0.2);
    const swordArm = addArm(torso, 0.78, 0.48, 0.05, 0.58, 0.58, 0.16, mat, accent, 1, 'slash', -0.45, 0.22);
    if (swordArm.forearm) {
      const gs = new THREE.Group();
      gs.position.set(0, -0.56, 0.12);
      gs.rotation.x = Math.PI * 0.42;
      addBox(gs, 0.42, 0.09, 0.14, horn, 0, 0.15, 0); // crossguard
      addBox(gs, 0.18, 2.25, 0.05, bone, 0, 1.3, 0);
      addBox(gs, 0.05, 2.15, 0.07, glow, 0, 1.3, 0);
      swordArm.forearm.add(gs);
    }

    addLeg(b, -0.34, 0.85, 0, 0.44, 0.42, 0.17, 0.14, dk, accent, 0, -1, 'biped');
    addLeg(b, 0.34, 0.85, 0, 0.44, 0.42, 0.17, 0.14, dk, accent, Math.PI, 1, 'biped');
  } else if (i === 9) {
    // Void Phantom / Void King — Floating eldritch robe, void crown, orbiting rift crystals, tentacle-claw arms
    const torso = new THREE.Group();
    torso.position.set(0, 1.65, 0);
    b.add(torso);
    rig.torso = torso;

    addCone(torso, 0.96, 2.2, dk, 0, -0.45, 0);
    addSphere(torso, 0.52, blackCore, 0, 0.45, 0.12);
    addSphere(torso, 0.34, glow, 0, 0.25, 0.44, 0.85, 1.25, 0.4);

    const head = new THREE.Group();
    head.position.set(0, 0.92, 0.04);
    torso.add(head);
    rig.head = head;
    addSphere(head, 0.54, dk, 0, 0.06, 0, 0.95, 1.15, 0.95);
    addSphere(head, 0.36, blackCore, 0, 0.02, 0.26);
    addEyes(head, 0.19, 0.08, 0.48, 0.98, 0.62);
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      addCone(head, 0.09, 0.68, glow, Math.cos(a) * 0.42, 0.55, Math.sin(a) * 0.42, Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25);
    }

    [-1, 1].forEach((sg) => {
      addArm(torso, sg * 0.85, 0.38, 0.12, 0.62, 0.68, 0.14, dk, glow, sg as -1 | 1, 'cast', -0.4, sg * 0.34);
    });

    const voidRing = new THREE.Mesh(getTorusGeo(1.15, 0.05, 8, 28), glow);
    voidRing.position.y = -0.3;
    voidRing.rotation.x = Math.PI / 2.2;
    torso.add(voidRing);
    orbitals.push({ obj: voidRing, axis: 'z', speed: 2.2, baseY: -0.3 });
  } else if (i === 10) {
    // Ancient Bone Wyvern / Bone Dragon King — Weathered ivory ribcage, glowing soul core, dragon skull + jaw, 2-joint wings, spiked tail
    const torso = new THREE.Group();
    torso.position.set(0, 1.38, 0);
    b.add(torso);
    rig.torso = torso;

    addSphere(torso, 0.68, bone, 0, 0, 0, 0.88, 0.72, 1.55);
    addSphere(torso, 0.42, glow, 0, 0.02, 0.12, 0.6, 0.5, 1.05);
    for (let r = -2; r <= 2; r++) {
      const rib = new THREE.Mesh(getTorusGeo(0.64, 0.065, 6, 18), bone);
      rib.position.set(0, 0.02, r * 0.3);
      torso.add(rib);
    }

    const head = new THREE.Group();
    head.position.set(0, 0.66, 1.15);
    torso.add(head);
    rig.head = head;
    addSphere(head, 0.46, bone, 0, 0.08, 0.15, 0.84, 0.76, 1.32);
    addEyes(head, 0.2, 0.12, 0.56, 0.92, 0.6);
    addFangs(head, 0.14, -0.18, 0.68, 4, 1.05, true);
    addCone(head, 0.13, 0.98, horn, -0.3, 0.52, -0.05, -0.45, 0, 0.35);
    addCone(head, 0.13, 0.98, horn, 0.3, 0.52, -0.05, -0.45, 0, -0.35);

    const jaw = new THREE.Group();
    jaw.position.set(0, -0.16, 0.25);
    head.add(jaw);
    rig.jaw = jaw;
    addBox(jaw, 0.32, 0.12, 0.55, bone, 0, -0.02, 0.22);

    [-1, 1].forEach((sg) => {
      addSegmentedWing(torso, sg * 0.5, 0.35, -0.1, sg as -1 | 1, 'bat', bone, mat, 1.08);
    });
    addLeg(b, -0.48, 0.96, -0.18, 0.5, 0.46, 0.15, 0.11, bone, dk, 0, -1, 'biped');
    addLeg(b, 0.48, 0.96, -0.18, 0.5, 0.46, 0.15, 0.11, bone, dk, Math.PI, 1, 'biped');
    addTailChain(torso, 0, 0.05, -0.95, 4, 0.46, 0.19, 0.07, bone, -0.22, 0.15, false);
  } else if (i === 11) {
    // Fallen Seraph / Fallen Archangel — Sculpted gilded armor, rotating broken halo, feathered angel wings, spear arm
    const torso = new THREE.Group();
    torso.position.set(0, 1.72, 0);
    b.add(torso);
    rig.torso = torso;

    addCone(torso, 0.85, 2.0, mat, 0, -0.78, 0);
    addBox(torso, 1.05, 1.1, 0.62, horn, 0, 0.25, 0);
    addSphere(torso, 0.28, glow, 0, 0.28, 0.36, 0.95, 1.25, 0.42);

    const head = new THREE.Group();
    head.position.set(0, 0.98, 0.05);
    torso.add(head);
    rig.head = head;
    addSphere(head, 0.4, bone, 0, 0.08, 0.02);
    addSphere(head, 0.44, horn, 0, 0.24, -0.04, 1.04, 0.72, 1.05); // crown helm
    addEyes(head, 0.16, 0.08, 0.38, 0.85, 0.45);

    const halo = new THREE.Mesh(getTorusGeo(0.72, 0.055, 8, 28), glow);
    halo.position.set(0, 0.68, -0.14);
    halo.rotation.x = Math.PI / 2.6;
    head.add(halo);
    orbitals.push({ obj: halo, axis: 'z', speed: 1.8, baseY: 0.68 });

    [-1, 1].forEach((sg) => {
      addSegmentedWing(torso, sg * 0.45, 0.48, -0.35, sg as -1 | 1, 'angel', horn, mat, 1.05);
    });

    addArm(torso, -0.76, 0.55, 0.05, 0.55, 0.55, 0.15, mat, horn, -1, 'spear', 0.2, -0.2);
    const spArm = addArm(torso, 0.76, 0.55, 0.05, 0.55, 0.55, 0.15, mat, horn, 1, 'spear', -0.45, 0.22);
    if (spArm.forearm) {
      const spear = new THREE.Group();
      spear.position.set(0, -0.52, 0.12);
      spear.rotation.x = Math.PI * 0.45;
      addCyl(spear, 0.05, 0.04, 3.0, horn, 0, 0.75, 0);
      addCone(spear, 0.16, 0.65, glow, 0, 2.38, 0);
      spArm.forearm.add(spear);
    }
  } else if (i === 12 || i === 13) {
    // Abyssal Overlord / Ancient Arena Gladiator — Heavy horned warlord, articulated stomping legs, dual greatswords
    const torso = new THREE.Group();
    torso.position.set(0, 1.65, 0);
    b.add(torso);
    rig.torso = torso;

    addCone(torso, 1.08, 1.75, dk, 0, -0.68, 0); // war tassets skirt
    addBox(torso, 1.42, 1.32, 0.84, mat, 0, 0.28, 0);
    addSphere(torso, 0.38, glow, 0, 0.28, 0.46, 1.15, 1.25, 0.55);

    const head = new THREE.Group();
    head.position.set(0, 1.08, 0.06);
    torso.add(head);
    rig.head = head;
    addSphere(head, 0.54, dk, 0, 0.14, 0, 1.02, 1.12, 1.04);
    addEyes(head, 0.22, 0.14, 0.48, 1.08, 0.65);
    addCone(head, 0.2, 1.38, horn, -0.44, 0.78, -0.05, -0.24, 0, 0.42);
    addCone(head, 0.2, 1.38, horn, 0.44, 0.78, -0.05, -0.24, 0, -0.42);

    const jaw = new THREE.Group();
    jaw.position.set(0, -0.16, 0.25);
    head.add(jaw);
    rig.jaw = jaw;
    addBox(jaw, 0.42, 0.16, 0.34, horn, 0, -0.02, 0.12);

    [-1, 1].forEach((sg) => {
      const arm = addArm(torso, sg * 0.98, 0.62, 0.08, 0.66, 0.66, 0.22, mat, horn, sg as -1 | 1, 'slash', -0.4, sg * 0.26);
      // Giant shoulder pauldron
      addSphere(arm.pivot, 0.36, horn, sg * 0.06, 0.12, 0, 1.15, 0.9, 1.1);
      if (arm.forearm) {
        const blade = new THREE.Group();
        blade.position.set(0, -0.62, 0.14);
        blade.rotation.x = Math.PI * 0.44;
        addBox(blade, 0.32, 0.1, 0.14, horn, 0, 0.12, 0);
        addBox(blade, 0.2, 2.25, 0.06, glow, 0, 1.25, 0);
        arm.forearm.add(blade);
      }
    });

    addLeg(b, -0.44, 0.96, 0, 0.5, 0.46, 0.22, 0.18, dk, horn, 0, -1, 'biped');
    addLeg(b, 0.44, 0.96, 0, 0.5, 0.46, 0.22, 0.18, dk, horn, Math.PI, 1, 'biped');
  } else if (i === 14) {
    // Sky-Stone Dragon / Azure Thunder Dragon King — Overlapping scale texture, 4 dragon legs, 2-joint dragon wings, dorsal spines, tail
    const torso = new THREE.Group();
    torso.position.set(0, 1.38, 0);
    b.add(torso);
    rig.torso = torso;

    addSphere(torso, 0.84, mat, 0, 0.08, 0, 1.02, 0.84, 1.58);
    addSphere(torso, 0.52, glow, 0, -0.04, 0.28, 0.72, 0.55, 1.12);
    addBackSpines(torso, 5, 0.65, -0.35, 0.62, horn, 1.15);

    const head = new THREE.Group();
    head.position.set(0, 0.84, 1.18);
    torso.add(head);
    rig.head = head;
    addSphere(head, 0.52, mat, 0, 0.08, 0.14, 0.92, 0.82, 1.32);
    addEyes(head, 0.22, 0.14, 0.58, 0.98, 0.58);
    addFangs(head, 0.16, -0.18, 0.72, 4, 1.15, true);
    addCone(head, 0.17, 1.18, glow, -0.34, 0.62, -0.06, -0.45, 0, 0.35);
    addCone(head, 0.17, 1.18, glow, 0.34, 0.62, -0.06, -0.45, 0, -0.35);

    const jaw = new THREE.Group();
    jaw.position.set(0, -0.18, 0.26);
    head.add(jaw);
    rig.jaw = jaw;
    addBox(jaw, 0.38, 0.14, 0.58, accent, 0, -0.02, 0.22);

    [-1, 1].forEach((sg) => {
      addSegmentedWing(torso, sg * 0.55, 0.42, -0.08, sg as -1 | 1, 'dragon', horn, glow, 1.15);
    });
    addLeg(b, -0.54, 1.05, 0.62, 0.52, 0.52, 0.19, 0.14, mat, accent, 0, -1, 'quad');
    addLeg(b, 0.54, 1.05, 0.62, 0.52, 0.52, 0.19, 0.14, mat, accent, Math.PI, 1, 'quad');
    addLeg(b, -0.52, 1.05, -0.62, 0.54, 0.5, 0.2, 0.14, mat, accent, Math.PI, -1, 'quad');
    addLeg(b, 0.52, 1.05, -0.62, 0.54, 0.5, 0.2, 0.14, mat, accent, 0, 1, 'quad');
    addTailChain(torso, 0, 0.08, -1.08, 4, 0.5, 0.22, 0.08, mat, -0.25, 0.18, false);
  } else {
    // Eternal Sun-Star Guardian / Sun-Moon Deity — Radiant gold armor, twin rotating celestial halos, tiered seraph wings, halberd
    const torso = new THREE.Group();
    torso.position.set(0, 1.82, 0);
    b.add(torso);
    rig.torso = torso;

    addCone(torso, 0.98, 2.25, dk, 0, -0.82, 0);
    addBox(torso, 1.24, 1.28, 0.72, mat, 0, 0.28, 0);
    addSphere(torso, 0.36, glow, 0, 0.28, 0.42, 1.05, 1.35, 0.45);

    const head = new THREE.Group();
    head.position.set(0, 1.08, 0.04);
    torso.add(head);
    rig.head = head;
    addSphere(head, 0.46, horn, 0, 0.1, 0);
    addEyes(head, 0.19, 0.1, 0.42, 0.95, 0.55);

    const haloOuter = new THREE.Mesh(getTorusGeo(0.92, 0.075, 8, 32), glow);
    haloOuter.position.set(0, 0.72, -0.14);
    haloOuter.rotation.x = Math.PI / 2.5;
    head.add(haloOuter);
    orbitals.push({ obj: haloOuter, axis: 'z', speed: 2.1, baseY: 0.72 });

    const haloInner = new THREE.Mesh(getTorusGeo(0.62, 0.045, 8, 28), horn);
    haloInner.position.set(0, 0.72, -0.14);
    haloInner.rotation.x = Math.PI / 2.5;
    head.add(haloInner);
    orbitals.push({ obj: haloInner, axis: 'y', speed: -2.6, baseY: 0.72 });

    [-1, 1].forEach((sg) => {
      addSegmentedWing(torso, sg * 0.52, 0.54, -0.35, sg as -1 | 1, 'angel', horn, glow, 1.18);
    });

    addArm(torso, -0.84, 0.6, 0.05, 0.6, 0.6, 0.17, mat, horn, -1, 'spear', 0.2, -0.22);
    const spArm = addArm(torso, 0.84, 0.6, 0.05, 0.6, 0.6, 0.17, mat, horn, 1, 'spear', -0.42, 0.24);
    if (spArm.forearm) {
      const halberd = new THREE.Group();
      halberd.position.set(0, -0.58, 0.12);
      halberd.rotation.x = Math.PI * 0.42;
      addCyl(halberd, 0.06, 0.045, 3.4, horn, 0, 0.85, 0);
      addCone(halberd, 0.22, 0.8, glow, 0, 2.68, 0);
      addBox(halberd, 0.48, 0.36, 0.05, glow, 0.14, 2.25, 0);
      spArm.forearm.add(halberd);
    }
  }

  if (isBoss) {
    const rB = new THREE.Mesh(getTorusGeo(1.22, 0.075, 10, 32), bossRing);
    rB.rotation.x = Math.PI / 2;
    rB.position.y = 1.05;
    b.add(rB);
    orbitals.push({ obj: rB, axis: 'z', speed: 1.5, bobAmp: 0.08, baseY: 1.05 });

    // Crown crest spikes around boss head/top
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      addCone(b, 0.09, 0.72, horn, Math.cos(a) * 0.42, (TOPY[i] ?? 3.4) - 0.15, Math.sin(a) * 0.42, Math.sin(a) * 0.28, 0, -Math.cos(a) * 0.28);
    }
  }

  return rig;
}

export function animateMonsterRig(rig: MonsterAnimRig, state: MonsterAnimState) {
  const { moving, speedRatio, walkPhase, atkProgress, hitTimer, elapsed, phaseSeed } = state;
  const t = elapsed + phaseSeed;

  // Compute attack curve: 0..0.32 windup, 0.32..0.68 explosive strike, 0.68..1.0 follow-through
  let atkWind = 0;
  let atkStrike = 0;
  if (atkProgress > 0) {
    if (atkProgress < 0.32) {
      atkWind = Math.sin((atkProgress / 0.32) * (Math.PI * 0.5));
    } else if (atkProgress < 0.68) {
      const k = (atkProgress - 0.32) / 0.36;
      atkWind = (1 - k) * 0.6;
      atkStrike = Math.sin(k * Math.PI);
    } else {
      const k = (atkProgress - 0.68) / 0.32;
      atkStrike = (1 - k) * 0.4;
    }
  }
  const hitRecoil = hitTimer > 0 ? Math.sin(Math.min(1, hitTimer * 5) * Math.PI) * 0.22 : 0;

  // Breathing & hovering base motion
  const breath = Math.sin(t * 2.2) * 0.032;
  const walkBob = moving ? Math.abs(Math.sin(walkPhase)) * (rig.isFloating ? 0.08 : 0.12) * speedRatio : 0;
  const hoverOffset = rig.isFloating ? Math.sin(t * 2.6) * 0.2 : 0;

  // Root body posture & squash/stretch
  if (rig.archetype === 'slime') {
    const hopWave = moving ? Math.abs(Math.sin(walkPhase * 0.75)) : Math.abs(Math.sin(t * 2.4)) * 0.35;
    const stretch = hopWave * 0.16 + atkStrike * 0.22 - atkWind * 0.18;
    const widen = -stretch * 0.65;
    rig.b.scale.set(1 + widen, 1 + stretch, 1 + widen);
    rig.b.position.y = hopWave * (moving ? 0.36 : 0.1) + atkStrike * 0.28;
    rig.b.position.z = atkStrike * 0.45 - atkWind * 0.18;
    rig.b.rotation.x = (moving ? 0.14 : 0) + atkStrike * 0.38 - atkWind * 0.25 - hitRecoil;
  } else {
    rig.b.scale.setScalar(1);
    rig.b.position.y = hoverOffset + walkBob + (rig.isFloating ? 0 : breath * 0.4);
    rig.b.position.z = atkStrike * 0.38 - atkWind * 0.16;
    rig.b.rotation.x = (moving ? 0.1 : 0) + atkStrike * 0.32 - atkWind * 0.24 - hitRecoil;
    rig.b.rotation.z = moving ? Math.sin(walkPhase) * 0.045 * speedRatio : Math.sin(t * 1.4) * 0.015;
  }

  // Torso breathing & subtle twist
  if (rig.torso) {
    if (rig.archetype !== 'slime') {
      rig.torso.scale.set(1 + breath * 0.45, 1 + breath * 0.3, 1 + breath * 0.45);
    }
    rig.torso.rotation.y = moving ? Math.cos(walkPhase) * 0.06 : Math.sin(t * 1.1) * 0.035;
  }

  // Venom Toad vocal throat sac inflation
  if (rig.throatSac) {
    const sacPulse = 1 + Math.max(0, Math.sin(t * 2.8)) * 0.38 + atkWind * 0.45;
    rig.throatSac.scale.set(1.15 * sacPulse, 0.62 * sacPulse, 0.85 * sacPulse);
  }

  // Articulated Head & Snapping Jaw
  if (rig.head) {
    rig.head.rotation.y = moving ? -Math.cos(walkPhase) * 0.06 : Math.sin(t * 1.35) * 0.14;
    rig.head.rotation.x = (moving ? -0.06 : Math.sin(t * 2.1) * 0.04) - atkWind * 0.25 + atkStrike * 0.28;
  }
  if (rig.jaw) {
    const biteOpen = Math.max(0, Math.sin(t * 2.2) * 0.08) + atkWind * 0.55 + atkStrike * 0.2;
    rig.jaw.rotation.x = biteOpen;
  }

  // Articulated Legs (Biped, Quadruped, Arachnid 8-leg wave, Hopper)
  for (let idx = 0; idx < rig.legs.length; idx++) {
    const leg = rig.legs[idx];
    if (!moving) {
      leg.pivot.rotation.x = leg.baseRotX + Math.sin(t * 1.8 + leg.phase) * 0.025;
      leg.pivot.rotation.z = leg.baseRotZ;
      if (leg.lower && leg.kind !== 'arachnid') {
        leg.lower.rotation.x = Math.max(0, -leg.baseRotX * 0.5);
      }
      continue;
    }

    const ph = walkPhase + leg.phase;
    const s = Math.sin(ph);
    const lift = Math.max(0, Math.cos(ph));
    if (leg.kind === 'arachnid') {
      // Arachnid side-to-back rowing + vertical leg lift
      leg.pivot.rotation.y = s * 0.34 * speedRatio;
      leg.pivot.rotation.z = leg.baseRotZ + leg.side * lift * 0.26 * speedRatio;
      if (leg.lower) {
        leg.lower.rotation.z = -leg.side * (1.28 - lift * 0.32);
      }
    } else if (leg.kind === 'hopper') {
      const hopLift = Math.abs(Math.sin(walkPhase * 0.85 + leg.phase * 0.25));
      leg.pivot.rotation.x = leg.baseRotX + (s > 0 ? 0.52 : -0.35) * hopLift;
      if (leg.lower) {
        leg.lower.rotation.x = -hopLift * 0.65;
      }
    } else {
      const amp = leg.kind === 'quad' ? 0.58 : 0.48;
      leg.pivot.rotation.x = leg.baseRotX + s * amp * speedRatio;
      if (leg.lower) {
        leg.lower.rotation.x = lift * 0.55 * speedRatio;
      }
    }
  }

  // Articulated Arms & Weapons (walk counter-swing + windup/strike slash/crush/thrust)
  for (let idx = 0; idx < rig.arms.length; idx++) {
    const arm = rig.arms[idx];
    const walkSwing = moving ? Math.sin(walkPhase + (arm.side === 1 ? Math.PI : 0)) * 0.38 * speedRatio : Math.sin(t * 2.1 + arm.side) * 0.06;
    if (arm.style === 'pincer') {
      arm.pivot.rotation.x = arm.baseRotX - atkWind * 0.55 + atkStrike * 0.85 + walkSwing * 0.35;
      arm.pivot.rotation.y = arm.side * (0.18 + atkWind * 0.25 - atkStrike * 0.35);
    } else if (arm.style === 'spear') {
      arm.pivot.rotation.x = arm.baseRotX - atkWind * 0.85 + atkStrike * 1.15 + walkSwing * 0.45;
      if (arm.forearm) arm.forearm.rotation.x = -0.55 - atkWind * 0.35 + atkStrike * 0.45;
    } else {
      arm.pivot.rotation.x = arm.baseRotX - atkWind * 0.95 + atkStrike * 1.25 + walkSwing;
      arm.pivot.rotation.z = arm.baseRotZ + arm.side * (atkWind * 0.24 - atkStrike * 0.14);
      if (arm.forearm) {
        arm.forearm.rotation.x = -0.52 - atkWind * 0.42 + atkStrike * 0.36;
      }
    }
  }

  // Two-Jointed Articulated Wings (natural inner sweep + delayed outer tip flex)
  for (let idx = 0; idx < rig.wings.length; idx++) {
    const w = rig.wings[idx];
    const flapSpeed = moving || atkProgress > 0 ? w.speed * 1.45 : w.speed * 0.72;
    const flapWave = Math.sin(t * flapSpeed);
    const flapLag = Math.sin(t * flapSpeed - 0.85);
    const flapBoost = atkStrike * 0.48 - atkWind * 0.36;
    w.inner.rotation.z = w.baseRotZ + w.side * (flapWave * w.amp + flapBoost);
    w.inner.rotation.y = w.baseRotY - w.side * (flapWave * 0.16);
    if (w.outer) {
      w.outer.rotation.z = -w.side * (0.18 + flapLag * w.amp * 0.75);
    }
  }

  // Segmented Tail Wave / Scorpion Stinger Whip
  for (let idx = 0; idx < rig.tail.length; idx++) {
    const seg = rig.tail[idx];
    const waveSpeed = moving ? 6.5 : 2.6;
    if (rig.isScorpionTail) {
      const strikeArch = atkStrike * 0.38 - atkWind * 0.22;
      seg.pivot.rotation.x = seg.baseRotX + strikeArch + Math.sin(t * 2.5 - seg.idx * 0.45) * 0.05;
      seg.pivot.rotation.y = Math.sin(t * 2.2 - seg.idx * 0.5) * 0.08;
    } else {
      seg.pivot.rotation.y = Math.sin(t * waveSpeed - seg.idx * 0.72) * (moving ? 0.26 : 0.14);
      seg.pivot.rotation.x = seg.baseRotX + Math.cos(t * 2.2 - seg.idx * 0.5) * 0.05;
    }
  }

  // Orbiting Halos, Thunder Rings, Boss Rings
  for (let idx = 0; idx < rig.orbitals.length; idx++) {
    const orb = rig.orbitals[idx];
    orb.obj.rotation[orb.axis] = t * orb.speed;
    if (orb.bobAmp) {
      orb.obj.position.y = orb.baseY + Math.sin(t * 3.0) * orb.bobAmp;
    }
  }
}
