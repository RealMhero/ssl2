import * as THREE from 'three';
import { FASHIONS, getFashionForClass, WC } from './constants';
import { CharacterAppearance, ClassId, SkillAnimKind } from './types';

export interface CharacterRig {
  root: THREE.Group;
  hips: THREE.Group;
  spine: THREE.Group;
  chest: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  forearmL: THREE.Group;
  handL: THREE.Group;
  armR: THREE.Group;
  forearmR: THREE.Group;
  handR: THREE.Group;
  thighL: THREE.Group;
  shinL: THREE.Group;
  footL: THREE.Group;
  thighR: THREE.Group;
  shinR: THREE.Group;
  footR: THREE.Group;
  capeTop: THREE.Group;
  capeMid: THREE.Group;
  weaponR: THREE.Group;
  weaponL: THREE.Group;
  staffOrb?: THREE.Mesh;
  staffRing?: THREE.Mesh;
  mageHalo?: THREE.Group;
  bladeMesh?: THREE.Mesh;
  bladeMeshL?: THREE.Mesh;
  shieldPivot?: THREE.Group;
  shieldGroup?: THREE.Group;
  auraRing: THREE.Mesh;
  blobShadow: THREE.Mesh;
  fashAuraGroup: THREE.Group;
  fashAuraUpdaters: ((t: number, dt: number) => void)[];
  fashArmorNodes: THREE.Object3D[];
  weaponAuraNodes: THREE.Object3D[];
  weaponAuraUpdaters: ((t: number, dt: number) => void)[];
  mats: {
    armor: THREE.MeshStandardMaterial;
    accent: THREE.MeshStandardMaterial;
    dark: THREE.MeshStandardMaterial;
    cape: THREE.MeshStandardMaterial;
    scarf: THREE.MeshStandardMaterial;
    skin: THREE.MeshStandardMaterial;
    hair: THREE.MeshStandardMaterial;
    metal: THREE.MeshStandardMaterial;
    gold: THREE.MeshStandardMaterial;
    blade: THREE.MeshStandardMaterial;
  };
  classId: ClassId;
  dispose: () => void;
}

export interface CharacterAnimInput {
  moving: boolean;
  speedRatio: number; // 0..1.4
  walkPhase: number;
  idleDuration?: number;
  attackTimer: number; // >0 while swinging
  attackDuration: number;
  comboStep: number; // 0, 1, 2
  skillTimer: number;
  skillDuration: number;
  skillAnim: SkillAnimKind;
  evading: boolean;
  hitTimer: number;
  isDead: boolean;
  elapsed: number;
  dt: number;
}

let cachedMetalBump: THREE.CanvasTexture | null = null;
function getMetalBumpTexture(): THREE.CanvasTexture {
  if (cachedMetalBump) return cachedMetalBump;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#8b95a5';
  ctx.fillRect(0, 0, 256, 256);
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2;
  ctx.strokeRect(10, 10, 236, 236);
  ctx.strokeStyle = 'rgba(15,23,42,0.25)';
  ctx.lineWidth = 1;
  ctx.strokeRect(20, 20, 216, 216);
  for (let i = 0; i < 800; i++) {
    const x = (i * 73) % 256;
    const y = (i * 137) % 256;
    ctx.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(12,18,32,0.18)';
    ctx.fillRect(x, y, 10, 2);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  tex.userData.__sharedResource = true;
  cachedMetalBump = tex;
  return tex;
}

let cachedFabricBump: THREE.CanvasTexture | null = null;
function getFabricBumpTexture(): THREE.CanvasTexture {
  if (cachedFabricBump) return cachedFabricBump;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#7f848f';
  ctx.fillRect(0, 0, 128, 128);
  for (let y = 0; y < 128; y += 4) {
    ctx.fillStyle = y % 8 === 0 ? 'rgba(255,255,255,0.16)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(0, y, 128, 2);
  }
  for (let x = 0; x < 128; x += 4) {
    ctx.fillStyle = x % 8 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.1)';
    ctx.fillRect(x, 0, 2, 128);
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(4, 4);
  tex.userData.__sharedResource = true;
  cachedFabricBump = tex;
  return tex;
}

let cachedAuraWispTex: THREE.CanvasTexture | null = null;
function getAuraWispTexture(): THREE.CanvasTexture {
  if (cachedAuraWispTex) return cachedAuraWispTex;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  const grad = ctx.createRadialGradient(64, 64, 2, 64, 64, 62);
  grad.addColorStop(0, 'rgba(255,255,255,1)');
  grad.addColorStop(0.22, 'rgba(255,255,255,0.72)');
  grad.addColorStop(0.52, 'rgba(255,255,255,0.22)');
  grad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 128, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.__sharedResource = true;
  cachedAuraWispTex = tex;
  return tex;
}

let cachedAuraStreakTex: THREE.CanvasTexture | null = null;
function getAuraStreakTexture(): THREE.CanvasTexture {
  if (cachedAuraStreakTex) return cachedAuraStreakTex;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  const vGrad = ctx.createLinearGradient(0, 256, 0, 0);
  vGrad.addColorStop(0, 'rgba(255,255,255,0)');
  vGrad.addColorStop(0.18, 'rgba(255,255,255,0.45)');
  vGrad.addColorStop(0.52, 'rgba(255,255,255,0.72)');
  vGrad.addColorStop(0.84, 'rgba(255,255,255,0.35)');
  vGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = vGrad;
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 18; i++) {
    const x = (i / 18) * 256 + (i % 2 ? 6 : -4);
    const w = 14 + (i % 4) * 6;
    const sGrad = ctx.createRadialGradient(x, 128 + ((i * 37) % 60) - 30, 2, x, 128, w * 3.4);
    sGrad.addColorStop(0, 'rgba(255,255,255,0.55)');
    sGrad.addColorStop(0.5, 'rgba(255,255,255,0.18)');
    sGrad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = sGrad;
    ctx.fillRect(0, 0, 256, 256);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.userData.__sharedResource = true;
  cachedAuraStreakTex = tex;
  return tex;
}

let cachedOrganicGroundTex: THREE.CanvasTexture | null = null;
function getOrganicGroundAuraTexture(): THREE.CanvasTexture {
  if (cachedOrganicGroundTex) return cachedOrganicGroundTex;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 256);

  // Soft outer ethereal nebula base (zero hard borders)
  const baseGrad = ctx.createRadialGradient(128, 128, 6, 128, 128, 120);
  baseGrad.addColorStop(0, 'rgba(255,255,255,0.85)');
  baseGrad.addColorStop(0.28, 'rgba(255,255,255,0.46)');
  baseGrad.addColorStop(0.62, 'rgba(255,255,255,0.14)');
  baseGrad.addColorStop(0.88, 'rgba(255,255,255,0.03)');
  baseGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = baseGrad;
  ctx.fillRect(0, 0, 256, 256);

  // Overlapping curved organic mist petals around the center
  ctx.save();
  ctx.translate(128, 128);
  for (let i = 0; i < 14; i++) {
    const ang = (i / 14) * Math.PI * 2;
    const dist = 44 + (i % 3) * 16;
    const px = Math.cos(ang) * dist;
    const py = Math.sin(ang) * dist;
    const g = ctx.createRadialGradient(px, py, 2, px, py, 36 + (i % 2) * 12);
    g.addColorStop(0, 'rgba(255,255,255,0.34)');
    g.addColorStop(0.5, 'rgba(255,255,255,0.1)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(px, py, 48, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();

  // Gentle circular edge mask so corners never clip
  ctx.globalCompositeOperation = 'destination-in';
  const maskGrad = ctx.createRadialGradient(128, 128, 10, 128, 128, 124);
  maskGrad.addColorStop(0, 'rgba(255,255,255,1)');
  maskGrad.addColorStop(0.75, 'rgba(255,255,255,0.65)');
  maskGrad.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = maskGrad;
  ctx.fillRect(0, 0, 256, 256);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.__sharedResource = true;
  cachedOrganicGroundTex = tex;
  return tex;
}

let cachedFlowingSilkTex: THREE.CanvasTexture | null = null;
function getFlowingSilkTexture(): THREE.CanvasTexture {
  if (cachedFlowingSilkTex) return cachedFlowingSilkTex;
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 128);

  // Seamless undulating mist/silk strands along U
  for (let s = 0; s < 5; s++) {
    const baseY = 26 + s * 19;
    const amp = 9 + (s % 3) * 4;
    const phase = s * 1.3;
    const freq = (s % 2) + 1;
    ctx.beginPath();
    for (let x = 0; x <= 256; x += 4) {
      const u = (x / 256) * Math.PI * 2 * freq;
      const y = baseY + Math.sin(u + phase) * amp;
      if (x === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 14 + (s % 2) * 6;
    ctx.lineCap = 'round';
    ctx.filter = 'blur(5px)';
    ctx.stroke();

    ctx.strokeStyle = 'rgba(255,255,255,0.45)';
    ctx.lineWidth = 4;
    ctx.filter = 'blur(2px)';
    ctx.stroke();
  }
  ctx.filter = 'none';

  // Soft vertical alpha vignette
  ctx.globalCompositeOperation = 'destination-in';
  const vMask = ctx.createLinearGradient(0, 0, 0, 128);
  vMask.addColorStop(0, 'rgba(255,255,255,0)');
  vMask.addColorStop(0.24, 'rgba(255,255,255,0.85)');
  vMask.addColorStop(0.5, 'rgba(255,255,255,1)');
  vMask.addColorStop(0.76, 'rgba(255,255,255,0.85)');
  vMask.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = vMask;
  ctx.fillRect(0, 0, 256, 128);
  ctx.globalCompositeOperation = 'source-over';

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.userData.__sharedResource = true;
  cachedFlowingSilkTex = tex;
  return tex;
}

let cachedSoftFlameWispTex: THREE.CanvasTexture | null = null;
function getSoftFlameWispTexture(): THREE.CanvasTexture {
  if (cachedSoftFlameWispTex) return cachedSoftFlameWispTex;
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  ctx.clearRect(0, 0, 128, 128);

  // Feathered teardrop energy plume (wide misty center, soft tapered top & base)
  for (let i = 0; i < 7; i++) {
    const prog = i / 6;
    const cy = 92 - prog * 58;
    const rad = (1 - prog * 0.58) * 34;
    const g = ctx.createRadialGradient(64, cy, 1, 64, cy, rad);
    g.addColorStop(0, `rgba(255,255,255,${(0.45 - prog * 0.22).toFixed(2)})`);
    g.addColorStop(0.5, `rgba(255,255,255,${(0.18 - prog * 0.08).toFixed(2)})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(64, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.userData.__sharedResource = true;
  cachedSoftFlameWispTex = tex;
  return tex;
}

function createOrganicFlowRibbonMaterial(
  colorA: number,
  colorB: number,
  opacity: number,
  speed: number,
  phase: number,
  waveAmp: number
): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTime: { value: 0 },
      uMap: { value: getFlowingSilkTexture() },
      uColorA: { value: new THREE.Color(colorA) },
      uColorB: { value: new THREE.Color(colorB) },
      uOpacity: { value: opacity },
      uSpeed: { value: speed },
      uPhase: { value: phase },
      uWaveAmp: { value: waveAmp },
    },
    vertexShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform float uPhase;
      uniform float uWaveAmp;
      void main() {
        vUv = uv;
        vec3 p = position;
        float envelope = sin(uv.y * 3.14159265);
        float swirl = sin(uv.x * 12.5663706 + uTime * 2.1 + uPhase) * uWaveAmp;
        float lift = cos(uv.x * 6.2831853 - uTime * 1.55 + uPhase) * (uWaveAmp * 0.85);
        p.x += normalize(vec2(p.x + 0.0001, p.z + 0.0001)).x * swirl * envelope;
        p.z += normalize(vec2(p.x + 0.0001, p.z + 0.0001)).y * swirl * envelope;
        p.y += lift * envelope;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }
    `,
    fragmentShader: `
      varying vec2 vUv;
      uniform float uTime;
      uniform sampler2D uMap;
      uniform vec3 uColorA;
      uniform vec3 uColorB;
      uniform float uOpacity;
      uniform float uSpeed;
      uniform float uPhase;
      void main() {
        vec2 suv1 = vec2(vUv.x * 2.0 - uTime * uSpeed, clamp(vUv.y + sin(vUv.x * 6.28318 + uTime * 1.7 + uPhase) * 0.06, 0.02, 0.98));
        vec2 suv2 = vec2(vUv.x * 1.5 + uTime * (uSpeed * 0.65), clamp(vUv.y + cos(vUv.x * 9.42477 - uTime * 1.4) * 0.05, 0.02, 0.98));
        float t1 = texture2D(uMap, suv1).a;
        float t2 = texture2D(uMap, suv2).a;
        float vFade = pow(sin(clamp(vUv.y, 0.0, 1.0) * 3.14159265), 1.55);
        float intensity = (t1 * 0.72 + t2 * 0.48) * vFade;
        vec3 col = mix(uColorA, uColorB, clamp(0.5 + 0.5 * sin(vUv.x * 6.28318 + uTime * 1.3 + uPhase), 0.0, 1.0));
        gl_FragColor = vec4(col, intensity * uOpacity);
      }
    `,
    transparent: true,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

function addMat(color: number, opacity = 0.85, map?: THREE.Texture): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    color,
    map: map || null,
    transparent: true,
    opacity,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
}

// Sculpted Beveled Armor Plate helper (no blob cylinders/spheres)
function makeBeveledPlateGeo(
  points: [number, number][],
  depth = 0.032,
  bevelSize = 0.014,
  bevelThickness = 0.012
): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: true,
    bevelSize,
    bevelThickness,
    bevelSegments: 2,
  });
  geo.center();
  return geo;
}

function buildLongsword(
  mBlade: THREE.MeshStandardMaterial,
  mGold: THREE.MeshStandardMaterial,
  mLeather: THREE.MeshStandardMaterial,
  mGem: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();
  // Blade shape in XY, then rotated Y by 90 deg so the sharp edge lies along +/-Z (forward/back in swing plane)
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.072, 0.05);
  shape.lineTo(0.062, 1.32);
  shape.lineTo(0.014, 1.54);
  shape.lineTo(0, 1.66);
  shape.lineTo(-0.014, 1.54);
  shape.lineTo(-0.062, 1.32);
  shape.lineTo(-0.072, 0.05);
  shape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.01,
    bevelSegments: 2,
  });
  bladeGeo.center();
  const blade = new THREE.Mesh(bladeGeo, mBlade);
  blade.position.y = 1.05;
  blade.rotation.y = Math.PI / 2; // Sharp edge along Z, flat face along X!
  blade.name = 'mainBlade';

  const fuller = new THREE.Mesh(
    new THREE.BoxGeometry(0.048, 1.12, 0.024),
    new THREE.MeshStandardMaterial({ color: 0x2a3242, metalness: 0.88, roughness: 0.22 })
  );
  fuller.position.y = 0.92;

  // Sculpted winged crossguard aligned along Z (matches edge axis)
  const guardShape = new THREE.Shape();
  guardShape.moveTo(-0.28, 0.06);
  guardShape.lineTo(-0.14, 0.01);
  guardShape.lineTo(0.14, 0.01);
  guardShape.lineTo(0.28, 0.06);
  guardShape.lineTo(0.24, -0.02);
  guardShape.lineTo(0.08, -0.05);
  guardShape.lineTo(-0.08, -0.05);
  guardShape.lineTo(-0.24, -0.02);
  guardShape.closePath();
  const crossGeo = new THREE.ExtrudeGeometry(guardShape, {
    depth: 0.085,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 2,
  });
  crossGeo.center();
  const crossguard = new THREE.Mesh(crossGeo, mGold);
  crossguard.position.y = 0.22;
  crossguard.rotation.y = Math.PI / 2;

  const guardTipF = new THREE.Mesh(new THREE.OctahedronGeometry(0.045, 0), mGold);
  guardTipF.position.set(0, 0.25, 0.28);
  const guardTipB = guardTipF.clone();
  guardTipB.position.z = -0.28;

  // Grip centered cleanly at y = 0.0 inside gauntlet palm
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.036, 0.34, 14), mLeather);
  grip.position.y = 0.01;
  for (let r = -1; r <= 1; r++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.037, 0.008, 6, 14), mGold);
    band.rotation.x = Math.PI / 2;
    band.position.y = r * 0.08;
    g.add(band);
  }

  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 1), mGold);
  pommel.position.y = -0.18;
  pommel.scale.set(0.9, 1.2, 0.9);
  const gemL = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), mGem);
  gemL.position.set(0.052, 0.22, 0);
  const gemR = gemL.clone();
  gemR.position.x = -0.052;

  g.add(blade, fuller, crossguard, guardTipF, guardTipB, grip, pommel, gemL, gemR);
  return g;
}

function buildArcaneStaff(
  mGold: THREE.MeshStandardMaterial,
  mWood: THREE.MeshStandardMaterial,
  mGem: THREE.MeshStandardMaterial
): {
  group: THREE.Group;
  orb: THREE.Mesh;
  ring: THREE.Mesh;
} {
  const g = new THREE.Group();
  const pts = [
    new THREE.Vector2(0.012, -0.38),
    new THREE.Vector2(0.038, -0.26),
    new THREE.Vector2(0.028, 0.4),
    new THREE.Vector2(0.035, 1.25),
    new THREE.Vector2(0.068, 1.44),
    new THREE.Vector2(0.022, 1.56),
  ];
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(pts, 16), mWood);
  const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.058, 0.042, 0.16, 12), mGold);
  ferrule.position.y = 1.44;

  // Sculpted double-wing celestial cradle
  const cradle = new THREE.Mesh(new THREE.TorusGeometry(0.185, 0.024, 8, 28, Math.PI * 1.45), mGold);
  cradle.position.y = 1.72;
  cradle.rotation.z = -Math.PI * 0.225;
  [-1, 1].forEach((sg) => {
    const prong = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.22, 5), mGold);
    prong.position.set(sg * 0.17, 1.74, 0);
    prong.rotation.z = -sg * 0.35;
    g.add(prong);
  });

  const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.128, 1), mGem);
  orb.position.y = 1.74;

  const ring = new THREE.Mesh(
    new THREE.TorusGeometry(0.245, 0.015, 8, 30),
    new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.85 })
  );
  ring.position.y = 1.74;
  ring.rotation.x = Math.PI / 3;

  g.add(shaft, ferrule, cradle, orb, ring);
  return { group: g, orb, ring };
}

function buildShadowDagger(
  mBlade: THREE.MeshStandardMaterial,
  mDark: THREE.MeshStandardMaterial,
  mGem: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.052, 0.07);
  shape.lineTo(0.072, 0.44);
  shape.lineTo(0.012, 0.88);
  shape.lineTo(-0.042, 0.46);
  shape.lineTo(-0.035, 0.05);
  shape.closePath();

  const bladeGeo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.014,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  bladeGeo.center();
  const blade = new THREE.Mesh(bladeGeo, mBlade);
  blade.position.y = 0.56;
  blade.rotation.y = Math.PI / 2; // Edge aligned forward along Z
  blade.name = 'mainBlade';

  const guard = new THREE.Mesh(new THREE.BoxGeometry(0.075, 0.042, 0.25), mDark);
  guard.position.y = 0.14;
  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.24, 10), mDark);
  grip.position.y = 0.0;
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.044, 0), mGem);
  pommel.position.y = -0.14;

  g.add(blade, guard, grip, pommel);
  return g;
}

function buildKnightShield(
  mArmor: THREE.MeshStandardMaterial,
  mMetal: THREE.MeshStandardMaterial,
  mGold: THREE.MeshStandardMaterial,
  mLeather: THREE.MeshStandardMaterial,
  mDark: THREE.MeshStandardMaterial,
  mGem: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();

  // Outer sculpted steel kite/heater shield rim (beveled extruded armor silhouette)
  const outerGeo = makeBeveledPlateGeo([
    [0, 0.44],
    [0.24, 0.39],
    [0.3, 0.14],
    [0.24, -0.15],
    [0, -0.45],
    [-0.24, -0.15],
    [-0.3, 0.14],
    [-0.24, 0.39],
  ], 0.032, 0.015, 0.014);
  const outerRim = new THREE.Mesh(outerGeo, mMetal);
  outerRim.name = 'shieldRim';

  // Recessed enameled heraldic field (sits slightly proud of rim core with crisp step)
  const faceGeo = makeBeveledPlateGeo([
    [0, 0.37],
    [0.19, 0.33],
    [0.24, 0.12],
    [0.19, -0.12],
    [0, -0.37],
    [-0.19, -0.12],
    [-0.24, 0.12],
    [-0.19, 0.33],
  ], 0.024, 0.01, 0.008);
  const shieldFace = new THREE.Mesh(faceGeo, mArmor);
  shieldFace.position.z = 0.018;
  shieldFace.name = 'shieldFace';

  // Sculpted vertical spine ridge + horizontal heraldic crossbar
  const spineRidge = new THREE.Mesh(
    makeBeveledPlateGeo([[0, 0.39], [0.036, 0.08], [0.026, -0.36], [0, -0.4], [-0.026, -0.36], [-0.036, 0.08]], 0.018, 0.006, 0.006),
    mMetal
  );
  spineRidge.position.z = 0.036;

  const crossBar = new THREE.Mesh(
    makeBeveledPlateGeo([[-0.22, 0.036], [0.22, 0.036], [0.19, -0.026], [-0.19, -0.026]], 0.016, 0.006, 0.005),
    mGold
  );
  crossBar.position.set(0, 0.05, 0.034);

  // Upper royal brow crest & lower forged chape guard
  const browCrest = new THREE.Mesh(
    makeBeveledPlateGeo([[0, 0.08], [0.2, 0.03], [0.16, -0.02], [0, 0.015], [-0.16, -0.02], [-0.2, 0.03]], 0.018, 0.006, 0.006),
    mGold
  );
  browCrest.position.set(0, 0.34, 0.033);

  const bottomChape = new THREE.Mesh(
    makeBeveledPlateGeo([[0, 0.06], [0.09, -0.02], [0, -0.13], [-0.09, -0.02]], 0.02, 0.006, 0.006),
    mGold
  );
  bottomChape.position.set(0, -0.33, 0.033);

  // Central sculpted octagonal shield boss + dark bezel + glowing crest gem
  const bossRing = new THREE.Mesh(new THREE.CylinderGeometry(0.092, 0.112, 0.034, 8), mGold);
  bossRing.rotation.x = Math.PI / 2;
  bossRing.rotation.z = Math.PI / 8;
  bossRing.position.set(0, 0.05, 0.044);

  const bossBezel = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.078, 0.024, 8), mDark);
  bossBezel.rotation.x = Math.PI / 2;
  bossBezel.position.set(0, 0.05, 0.058);

  const bossGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.054, 0), mGem);
  bossGem.position.set(0, 0.05, 0.068);
  bossGem.scale.set(0.85, 1.25, 0.58);

  // Forged border rivets along the steel rim
  const rivetGeo = new THREE.OctahedronGeometry(0.016, 0);
  const rivetPositions: [number, number][] = [
    [-0.22, 0.34],
    [0.22, 0.34],
    [-0.27, 0.12],
    [0.27, 0.12],
    [-0.21, -0.13],
    [0.21, -0.13],
  ];
  rivetPositions.forEach(([rx, ry]) => {
    const rivet = new THREE.Mesh(rivetGeo, mGold);
    rivet.position.set(rx, ry, 0.034);
    rivet.scale.z = 0.65;
    g.add(rivet);
  });

  // Rear forearm leather straps & steel grip handle (matte leather contrast)
  [-0.12, 0.16].forEach((sy) => {
    const strap = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.016, 6, 14, Math.PI * 1.15), mLeather);
    strap.rotation.x = Math.PI / 2;
    strap.rotation.z = -Math.PI * 0.075;
    strap.position.set(0, sy, -0.025);
    g.add(strap);
  });
  const gripBar = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.2, 8), mDark);
  gripBar.position.set(0, -0.02, -0.078);

  g.add(outerRim, shieldFace, spineRidge, crossBar, browCrest, bottomChape, bossRing, bossBezel, bossGem, gripBar);
  return g;
}

export function createCharacterRig(
  classId: ClassId = 'swordsman',
  appearance?: Partial<CharacterAppearance>,
  fashionId = 'f0',
  gearMaxPlus = 0
): CharacterRig {
  const bump = getMetalBumpTexture();
  const fabricBump = getFabricBumpTexture();
  const fash = getFashionForClass(fashionId, classId);

  const skinHex = appearance?.skinTone || '#e0b08a';
  const hairHex = appearance?.hairColor || '#4a2b1a';
  const hairStyle = Number(appearance?.hairStyle ?? 0);
  const accentHex = appearance?.accentColor ? parseInt(appearance.accentColor.replace('#', ''), 16) : fash.arm;

  const isDefaultFash = fash.id === 'f0';
  const armorColor = isDefaultFash ? accentHex : fash.arm;

  const mSkin = new THREE.MeshStandardMaterial({ color: skinHex, roughness: 0.5, metalness: 0.02 });
  const mHair = new THREE.MeshStandardMaterial({ color: hairHex, roughness: 0.72, metalness: 0.08 });
  const mArmor = new THREE.MeshPhysicalMaterial({
    color: armorColor,
    roughness: classId === 'mage' ? 0.58 : classId === 'assassin' ? 0.4 : 0.26,
    metalness: classId === 'swordsman' ? 0.72 : classId === 'assassin' ? 0.42 : 0.2,
    clearcoat: classId === 'swordsman' ? 0.45 : classId === 'assassin' ? 0.3 : 0.12,
    clearcoatRoughness: 0.24,
    bumpMap: classId === 'mage' ? fabricBump : bump,
    bumpScale: classId === 'mage' ? 0.012 : 0.02,
  });
  const mAccent = new THREE.MeshStandardMaterial({
    color: classId === 'mage' ? 0x38bdf8 : classId === 'assassin' ? 0xf43f5e : 0xf2c94c,
    roughness: 0.24,
    metalness: 0.68,
    bumpMap: bump,
    bumpScale: 0.012,
  });
  const mDark = new THREE.MeshStandardMaterial({
    color: fash.helm,
    roughness: 0.46,
    metalness: 0.45,
    bumpMap: classId === 'swordsman' ? bump : fabricBump,
    bumpScale: 0.014,
  });
  const mCape = new THREE.MeshStandardMaterial({
    color: fash.cape,
    side: THREE.DoubleSide,
    roughness: 0.72,
    metalness: 0.05,
    bumpMap: fabricBump,
    bumpScale: 0.012,
  });
  const mScarf = new THREE.MeshStandardMaterial({
    color: fash.scarf,
    roughness: 0.6,
    metalness: 0.08,
    bumpMap: fabricBump,
    bumpScale: 0.01,
  });
  const mLeather = new THREE.MeshStandardMaterial({ color: 0x3d2515, roughness: 0.68, metalness: 0.08, bumpMap: fabricBump, bumpScale: 0.01 });
  const mMetal = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.22, metalness: 0.88, bumpMap: bump, bumpScale: 0.016 });
  const mGold = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.2, metalness: 0.9, bumpMap: bump, bumpScale: 0.012 });
  const mWhite = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.18 });
  const mBlack = new THREE.MeshStandardMaterial({ color: 0x10131d, roughness: 0.25 });

  const plusCol = WC[Math.min(WC.length - 1, Math.max(0, gearMaxPlus))];
  const mBlade = new THREE.MeshStandardMaterial({
    color: gearMaxPlus > 0 ? plusCol : classId === 'assassin' ? 0x94a3b8 : 0xe2e8f0,
    metalness: 0.88,
    roughness: 0.16,
    emissive: new THREE.Color(
      gearMaxPlus > 0 ? plusCol : classId === 'assassin' ? 0xe11d48 : classId === 'mage' ? 0x38bdf8 : 0x3b82f6
    ),
    emissiveIntensity: gearMaxPlus > 0 ? 0.35 + gearMaxPlus * 0.12 : 0.28,
  });
  const mGem = new THREE.MeshPhysicalMaterial({
    color: classId === 'mage' ? 0x38bdf8 : classId === 'assassin' ? 0xf43f5e : 0x60a5fa,
    emissive: classId === 'mage' ? 0x0ea5e9 : classId === 'assassin' ? 0xe11d48 : 0x2563eb,
    emissiveIntensity: 1.45,
    roughness: 0.12,
    metalness: 0.15,
    clearcoat: 1.0,
    clearcoatRoughness: 0.08,
  });

  const root = new THREE.Group();
  const hips = new THREE.Group();
  hips.position.y = 1.02;
  root.add(hips);

  // Anatomical Pelvis + Layered Belt + Class Skirt/Tassets
  const pelvisPts = [
    new THREE.Vector2(0.24, -0.14),
    new THREE.Vector2(0.32, -0.02),
    new THREE.Vector2(0.31, 0.12),
  ];
  const pelvis = new THREE.Mesh(new THREE.LatheGeometry(pelvisPts, 18), mDark);
  pelvis.scale.z = 0.72;
  const belt = new THREE.Mesh(new THREE.CylinderGeometry(0.335, 0.345, 0.11, 18), mLeather);
  belt.position.y = 0.07;
  belt.scale.z = 0.74;
  const buckleGeo = makeBeveledPlateGeo([
    [-0.08, 0.055],
    [0.08, 0.055],
    [0.06, -0.055],
    [-0.06, -0.055],
  ], 0.025, 0.01, 0.01);
  const buckle = new THREE.Mesh(buckleGeo, mGold);
  buckle.position.set(0, 0.07, 0.26);
  hips.add(pelvis, belt, buckle);

  if (classId === 'swordsman') {
    const tassetGeo = makeBeveledPlateGeo([
      [-0.12, 0.17],
      [0.12, 0.17],
      [0.14, -0.12],
      [0, -0.2],
      [-0.14, -0.12],
    ], 0.03, 0.012, 0.01);
    [-1, 1].forEach((sg) => {
      const tasset = new THREE.Mesh(tassetGeo, mArmor);
      tasset.position.set(sg * 0.25, -0.13, 0.16);
      tasset.rotation.set(-0.2, sg * 0.34, sg * 0.12);
      const tRim = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.055), mGold);
      tRim.position.set(0, 0.15, 0);
      tasset.add(tRim);
      hips.add(tasset);
    });
    const centerFauld = new THREE.Mesh(
      makeBeveledPlateGeo([[-0.08, 0.15], [0.08, 0.15], [0.06, -0.18], [0, -0.24], [-0.06, -0.18]], 0.024, 0.01, 0.008),
      mDark
    );
    centerFauld.position.set(0, -0.14, 0.24);
    centerFauld.rotation.x = -0.16;
    hips.add(centerFauld);
  } else if (classId === 'mage') {
    const robePts = [
      new THREE.Vector2(0.56, -0.78),
      new THREE.Vector2(0.45, -0.45),
      new THREE.Vector2(0.37, -0.18),
      new THREE.Vector2(0.31, 0.09),
    ];
    const robeSkirt = new THREE.Mesh(new THREE.LatheGeometry(robePts, 24), mArmor);
    robeSkirt.scale.z = 0.85;
    hips.add(robeSkirt);
    const hemTrim = new THREE.Mesh(new THREE.TorusGeometry(0.51, 0.018, 6, 24), mGold);
    hemTrim.rotation.x = Math.PI / 2;
    hemTrim.position.y = -0.75;
    hemTrim.scale.y = 0.85;
    hips.add(hemTrim);
    const sash = new THREE.Mesh(
      makeBeveledPlateGeo([[-0.08, 0.34], [0.08, 0.34], [0.09, -0.28], [0, -0.36], [-0.09, -0.28]], 0.02, 0.008, 0.008),
      mAccent
    );
    sash.position.set(0, -0.31, 0.3);
    sash.rotation.x = -0.14;
    hips.add(sash);
  } else {
    // Assassin split stealth coat tails + thigh dagger holsters
    const tailGeo = makeBeveledPlateGeo([
      [-0.1, 0.24],
      [0.1, 0.24],
      [0.13, -0.2],
      [0, -0.3],
      [-0.11, -0.2],
    ], 0.02, 0.008, 0.006);
    [-1, 1].forEach((sg) => {
      const tail = new THREE.Mesh(tailGeo, mDark);
      tail.position.set(sg * 0.2, -0.23, -0.19);
      tail.rotation.set(0.24, sg * 0.22, sg * 0.14);
      hips.add(tail);
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.12), mLeather);
      pouch.position.set(sg * 0.33, -0.02, 0.05);
      hips.add(pouch);
    });
  }

  // Spine & Sculpted Athletic Torso (Lathe V-taper + articulated cuirass plates)
  const spine = new THREE.Group();
  spine.position.y = 0.14;
  hips.add(spine);

  const waistPts = [
    new THREE.Vector2(0.29, 0.0),
    new THREE.Vector2(0.27, 0.18),
    new THREE.Vector2(0.32, 0.42),
  ];
  const lowerTorso = new THREE.Mesh(new THREE.LatheGeometry(waistPts, 18), mDark);
  lowerTorso.scale.z = 0.68;
  spine.add(lowerTorso);
  // Ab plate segments
  for (let ab = 0; ab < 2; ab++) {
    const abBand = new THREE.Mesh(new THREE.BoxGeometry(0.32 - ab * 0.03, 0.09, 0.04), mMetal);
    abBand.position.set(0, 0.24 - ab * 0.12, 0.19);
    spine.add(abBand);
  }

  const chest = new THREE.Group();
  chest.position.y = 0.42;
  spine.add(chest);

  const chestW = classId === 'swordsman' ? 0.46 : classId === 'mage' ? 0.39 : 0.41;
  const chestPts = [
    new THREE.Vector2(0.31, 0.0),
    new THREE.Vector2(chestW * 0.92, 0.26),
    new THREE.Vector2(chestW, 0.44),
    new THREE.Vector2(0.26, 0.56),
  ];
  const cuirass = new THREE.Mesh(new THREE.LatheGeometry(chestPts, 20), mArmor);
  cuirass.scale.z = 0.7;
  chest.add(cuirass);

  // Sculpted beveled breastplate overlay + collar gorget
  const breastGeo = makeBeveledPlateGeo(
    classId === 'mage'
      ? [[-0.18, 0.18], [0.18, 0.18], [0.12, -0.18], [0, -0.24], [-0.12, -0.18]]
      : [[-0.25, 0.19], [0.25, 0.19], [0.21, -0.12], [0, -0.22], [-0.21, -0.12]],
    0.045,
    0.016,
    0.014
  );
  const chestPlate = new THREE.Mesh(breastGeo, classId === 'mage' ? mCape : mArmor);
  chestPlate.position.set(0, 0.29, 0.23);
  const chestEmblem = new THREE.Mesh(new THREE.OctahedronGeometry(0.082, 0), mGem);
  chestEmblem.position.set(0, 0.33, 0.29);
  chestEmblem.scale.set(0.85, 1.25, 0.55);
  chest.add(chestPlate, chestEmblem);

  // Back plate spine ridge
  const backRidge = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.42, 0.05), mMetal);
  backRidge.position.set(0, 0.28, -0.24);
  chest.add(backRidge);

  // Collar / Scarf sculpted ring + class lapel
  const scarf = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.068, 12, 24), mScarf);
  scarf.rotation.x = Math.PI / 2;
  scarf.position.y = 0.55;
  chest.add(scarf);
  if (classId === 'mage' || classId === 'assassin') {
    const highCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.23, 0.18, 16, 1, true, Math.PI * 0.2, Math.PI * 1.6), mDark);
    highCollar.position.set(0, 0.62, -0.02);
    highCollar.rotation.y = Math.PI;
    chest.add(highCollar);
  }

  // Sculpted Layered Pauldrons (Shoulders)
  const pauldronPlateGeo = makeBeveledPlateGeo([
    [-0.17, 0.08],
    [0.17, 0.11],
    [0.2, -0.08],
    [-0.16, -0.1],
  ], 0.045, 0.015, 0.015);
  [-1, 1].forEach((sg) => {
    const pScale = classId === 'swordsman' ? 1.15 : classId === 'mage' ? 0.92 : 0.88;
    const pGrp = new THREE.Group();
    pGrp.position.set(sg * 0.49, 0.49, 0);
    pGrp.rotation.z = -sg * 0.34;
    const plateMain = new THREE.Mesh(pauldronPlateGeo, mArmor);
    plateMain.scale.set(pScale, pScale, pScale * 1.35);
    plateMain.rotation.y = sg * Math.PI * 0.5;
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.18 * pScale, 0.02, 8, 18), mGold);
    rim.rotation.x = Math.PI / 2;
    rim.position.y = -0.04;
    pGrp.add(plateMain, rim);
    if (classId === 'swordsman') {
      const crestFin = new THREE.Mesh(
        makeBeveledPlateGeo([[0, 0.16], [0.06, 0], [-0.04, 0]], 0.024, 0.008, 0.008),
        mGold
      );
      crestFin.position.set(sg * 0.04, 0.15, 0);
      crestFin.rotation.z = -sg * 0.25;
      pGrp.add(crestFin);
    }
    chest.add(pGrp);
  });

  // Neck & Sculpted Realistic Head
  const neck = new THREE.Group();
  neck.position.y = 0.57;
  chest.add(neck);
  const neckMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.128, 0.19, 14), mSkin);
  neckMesh.position.y = 0.08;
  neck.add(neckMesh);

  const head = new THREE.Group();
  head.position.y = 0.34;
  neck.add(head);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.255, 22, 18), mSkin);
  cranium.scale.set(0.92, 1.08, 1.0);
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.18, 18, 14), mSkin);
  jaw.position.set(0, -0.145, 0.055);
  jaw.scale.set(0.95, 0.78, 0.94);
  const chin = new THREE.Mesh(new THREE.SphereGeometry(0.065, 10, 8), mSkin);
  chin.position.set(0, -0.22, 0.16);
  chin.scale.set(1.1, 0.75, 0.9);
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.095, 6), mSkin);
  nose.position.set(0, -0.04, 0.255);
  nose.rotation.x = Math.PI / 2 - 0.15;
  head.add(cranium, jaw, chin, nose);

  // Expressive Eyes, Upper Lash Line, Brow Ridge & Ears
  const irisColor = classId === 'mage' ? 0x0ea5e9 : classId === 'assassin' ? 0xe11d48 : 0x1e293b;
  const mIris = new THREE.MeshStandardMaterial({ color: irisColor, roughness: 0.15, metalness: 0.1 });
  [-1, 1].forEach((sg) => {
    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8), mWhite);
    sclera.position.set(sg * 0.092, 0.012, 0.235);
    sclera.scale.set(1.25, 0.78, 0.55);
    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.021, 10, 8), mIris);
    iris.position.set(sg * 0.092, 0.012, 0.252);
    const lash = new THREE.Mesh(new THREE.BoxGeometry(0.082, 0.012, 0.022), mBlack);
    lash.position.set(sg * 0.092, 0.036, 0.252);
    lash.rotation.z = -sg * 0.08;
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.088, 0.016, 0.024), mHair);
    brow.position.set(sg * 0.092, 0.065, 0.246);
    brow.rotation.z = -sg * 0.14;
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 8, 8), mSkin);
    ear.position.set(sg * 0.24, -0.015, -0.01);
    ear.scale.set(0.42, 0.92, 0.68);
    head.add(sclera, iris, lash, brow, ear);
  });

  // Layered Hair + Hair Style + Class Headgear
  const hairBase = new THREE.Mesh(new THREE.SphereGeometry(0.275, 20, 16), mHair);
  hairBase.position.set(0, 0.07, -0.045);
  hairBase.scale.set(0.98, 0.92, 1.05);
  head.add(hairBase);

  if (hairStyle === 0) {
    for (let b = -2; b <= 2; b++) {
      const bang = new THREE.Mesh(new THREE.ConeGeometry(0.058, 0.22, 6), mHair);
      bang.position.set(b * 0.062, 0.14, 0.215);
      bang.rotation.set(2.3, 0, b * 0.18);
      head.add(bang);
    }
  } else if (hairStyle === 1) {
    const backHair = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.31, 0.52, 14), mHair);
    backHair.position.set(0, -0.14, -0.13);
    backHair.scale.z = 0.58;
    head.add(backHair);
  } else {
    for (let k = 0; k < 7; k++) {
      const sp = new THREE.Mesh(new THREE.ConeGeometry(0.062, 0.24, 6), mHair);
      const a = ((k - 3) / 3) * 0.9;
      sp.position.set(Math.sin(a) * 0.175, 0.255, Math.cos(a) * 0.12 - 0.04);
      sp.rotation.set(0.4, 0, -a * 0.7);
      head.add(sp);
    }
  }

  if (classId === 'swordsman') {
    const circlet = new THREE.Mesh(new THREE.TorusGeometry(0.265, 0.025, 8, 24), mGold);
    circlet.rotation.x = Math.PI / 2;
    circlet.position.y = 0.13;
    const crestGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), mGem);
    crestGem.position.set(0, 0.14, 0.27);
    head.add(circlet, crestGem);
  } else if (classId === 'mage') {
    const crown = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.022, 8, 24), mGold);
    crown.rotation.x = Math.PI / 2;
    crown.position.y = 0.14;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), mGem);
    star.position.set(0, 0.23, 0.25);
    head.add(crown, star);
  } else {
    // Assassin sculpted stealth respirator mask
    const mask = new THREE.Mesh(
      makeBeveledPlateGeo([[-0.18, 0.06], [0.18, 0.06], [0.14, -0.1], [0, -0.16], [-0.14, -0.1]], 0.075, 0.015, 0.012),
      mDark
    );
    mask.position.set(0, -0.12, 0.17);
    const vent = new THREE.Mesh(new THREE.BoxGeometry(0.09, 0.06, 0.03), mMetal);
    vent.position.set(0, -0.14, 0.23);
    head.add(mask, vent);
  }

  // Flowing Two-Segment Cape
  const capeTop = new THREE.Group();
  capeTop.position.set(0, 0.5, -0.25);
  chest.add(capeTop);
  const capeWidth = classId === 'assassin' ? 0.44 : 0.88;
  const capePanel1 = new THREE.Mesh(new THREE.PlaneGeometry(capeWidth, 0.72, 2, 2), mCape);
  capePanel1.position.y = -0.36;
  capeTop.add(capePanel1);

  const capeMid = new THREE.Group();
  capeMid.position.y = -0.72;
  capeTop.add(capeMid);
  const capePanel2 = new THREE.Mesh(new THREE.PlaneGeometry(capeWidth * 1.12, 0.78, 2, 2), mCape);
  capePanel2.position.y = -0.39;
  capeMid.add(capePanel2);

  let mageHalo: THREE.Group | undefined;
  if (classId === 'mage') {
    mageHalo = new THREE.Group();
    mageHalo.position.set(0, 0.42, -0.4);
    const outerR = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.024, 8, 36), addMat(0x38bdf8, 0.8));
    const innerR = new THREE.Mesh(new THREE.TorusGeometry(0.38, 0.018, 6, 6), addMat(0xc084fc, 0.8));
    mageHalo.add(outerR, innerR);
    chest.add(mageHalo);
  }

  // Sculpted Articulated Arms + Clenched Fist Gauntlets (proper weapon grip!)
  function buildArm(side: -1 | 1) {
    const arm = new THREE.Group();
    arm.position.set(side * 0.51, 0.44, 0);
    const shoulderJoint = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 10), mArmor);
    const bicepPts = [
      new THREE.Vector2(0.082, -0.42),
      new THREE.Vector2(0.106, -0.21),
      new THREE.Vector2(0.1, 0.0),
    ];
    const upperArm = new THREE.Mesh(new THREE.LatheGeometry(bicepPts, 14), mArmor);
    arm.add(shoulderJoint, upperArm);

    const forearm = new THREE.Group();
    forearm.position.y = -0.42;
    arm.add(forearm);
    const elbowJoint = new THREE.Mesh(new THREE.SphereGeometry(0.088, 10, 8), mMetal);
    const elbowCop = new THREE.Mesh(new THREE.OctahedronGeometry(0.075, 0), mArmor);
    elbowCop.position.set(0, 0, -0.075);
    elbowCop.scale.set(0.85, 1.15, 0.55);
    const bracerPts = [
      new THREE.Vector2(0.072, -0.4),
      new THREE.Vector2(0.098, -0.14),
      new THREE.Vector2(0.085, 0.0),
    ];
    const bracer = new THREE.Mesh(
      new THREE.LatheGeometry(bracerPts, 14),
      classId === 'mage' ? mCape : mMetal
    );
    const wristCuff = new THREE.Mesh(new THREE.CylinderGeometry(0.086, 0.078, 0.08, 12), mGold);
    wristCuff.position.y = -0.36;
    forearm.add(elbowJoint, elbowCop, bracer, wristCuff);

    const hand = new THREE.Group();
    hand.position.y = -0.42;
    forearm.add(hand);

    // Sculpted palm + wrapped fist fingers gripping weapon shaft
    const palmMat = classId === 'swordsman' ? mMetal : classId === 'assassin' ? mDark : mSkin;
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.115, 0.125), palmMat);
    palm.position.set(0, -0.02, 0.01);
    const fingers = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.075, 0.095), palmMat);
    fingers.position.set(-side * 0.015, -0.055, 0.045);
    const knuckleBar = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.035, 0.045), mGold);
    knuckleBar.position.set(0, -0.025, 0.078);
    const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.042, 0.055, 0.07), palmMat);
    thumb.position.set(-side * 0.052, 0.015, 0.045);
    hand.add(palm, fingers, knuckleBar, thumb);

    chest.add(arm);
    return { arm, forearm, hand };
  }

  const leftArm = buildArm(-1);
  const rightArm = buildArm(1);

  // Sculpted Articulated Legs + Knee Cops + Flanged Sabaton Boots
  function buildLeg(side: -1 | 1) {
    const thigh = new THREE.Group();
    thigh.position.set(side * 0.21, -0.06, 0);
    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.14, 12, 10), mDark);
    const thighPts = [
      new THREE.Vector2(0.112, -0.46),
      new THREE.Vector2(0.146, -0.18),
      new THREE.Vector2(0.14, 0.0),
    ];
    const thighMesh = new THREE.Mesh(new THREE.LatheGeometry(thighPts, 14), mDark);
    const cuisse = new THREE.Mesh(
      makeBeveledPlateGeo([[-0.1, 0.16], [0.1, 0.16], [0.08, -0.16], [-0.08, -0.16]], 0.03, 0.01, 0.008),
      mArmor
    );
    cuisse.position.set(0, -0.22, 0.12);
    thigh.add(hipBall, thighMesh, cuisse);

    const shin = new THREE.Group();
    shin.position.y = -0.46;
    thigh.add(shin);
    const kneeCap = new THREE.Mesh(
      makeBeveledPlateGeo([[-0.085, 0.09], [0.085, 0.09], [0.065, -0.09], [0, -0.13], [-0.065, -0.09]], 0.045, 0.012, 0.01),
      classId === 'mage' ? mDark : mMetal
    );
    kneeCap.position.set(0, 0.01, 0.11);
    const greavePts = [
      new THREE.Vector2(0.088, -0.44),
      new THREE.Vector2(0.122, -0.15),
      new THREE.Vector2(0.112, 0.0),
    ];
    const greave = new THREE.Mesh(
      new THREE.LatheGeometry(greavePts, 14),
      classId === 'swordsman' ? mMetal : mLeather
    );
    shin.add(kneeCap, greave);

    const foot = new THREE.Group();
    foot.position.y = -0.44;
    shin.add(foot);
    const bootCol = classId === 'swordsman' ? mMetal : mLeather;
    const bootMain = new THREE.Mesh(new THREE.BoxGeometry(0.155, 0.105, 0.26), bootCol);
    bootMain.position.set(0, -0.035, 0.045);
    const toeCap = new THREE.Mesh(
      makeBeveledPlateGeo([[-0.07, 0.055], [0.07, 0.055], [0.048, -0.06], [-0.048, -0.06]], 0.06, 0.012, 0.01),
      classId === 'swordsman' ? mGold : bootCol
    );
    toeCap.rotation.x = Math.PI / 2;
    toeCap.position.set(0, -0.05, 0.185);
    foot.add(bootMain, toeCap);

    hips.add(thigh);
    return { thigh, shin, foot };
  }

  const leftLeg = buildLeg(-1);
  const rightLeg = buildLeg(1);

  // Weapons per Class mounted directly inside palm grip center
  const weaponR = new THREE.Group();
  weaponR.position.set(0, -0.045, 0.03);
  weaponR.rotation.x = Math.PI / 2;
  rightArm.hand.add(weaponR);

  const weaponL = new THREE.Group();
  weaponL.position.set(0, -0.045, 0.03);
  weaponL.rotation.x = Math.PI / 2;
  leftArm.hand.add(weaponL);

  let staffOrb: THREE.Mesh | undefined;
  let staffRing: THREE.Mesh | undefined;
  let bladeMesh: THREE.Mesh | undefined;
  let bladeMeshL: THREE.Mesh | undefined;
  let shieldPivot: THREE.Group | undefined;
  let shieldGroup: THREE.Group | undefined;

  if (classId === 'swordsman') {
    const sword = buildLongsword(mBlade, mGold, mLeather, mGem);
    weaponR.add(sword);
    bladeMesh = sword.getObjectByName('mainBlade') as THREE.Mesh;

    // Sculpted Royal Kite Shield mounted on outer-left bracer
    shieldPivot = new THREE.Group();
    shieldPivot.position.set(-0.105, -0.22, 0.02);
    shieldPivot.rotation.set(0.06, -Math.PI * 0.5 + 0.28, 0.04);
    shieldGroup = buildKnightShield(mArmor, mMetal, mGold, mLeather, mDark, mGem);
    shieldGroup.position.set(0, 0.04, 0.048);
    shieldPivot.add(shieldGroup);
    leftArm.forearm.add(shieldPivot);

    // Hip scabbard tucked cleanly behind left hip
    const scb = new THREE.Group();
    scb.position.set(-0.31, -0.06, -0.19);
    scb.rotation.set(-0.46, 0, 0.28);
    const scbBody = new THREE.Mesh(new THREE.BoxGeometry(0.085, 1.32, 0.055), mLeather);
    const scbTip = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.075), mGold);
    scbTip.position.y = -0.68;
    scb.add(scbBody, scbTip);
    hips.add(scb);
  } else if (classId === 'mage') {
    const staff = buildArcaneStaff(mGold, mLeather, mGem);
    staff.group.position.y = -0.4;
    weaponR.add(staff.group);
    staffOrb = staff.orb;
    staffRing = staff.ring;

    // Floating Grimoire Tome in left hand
    const tome = new THREE.Group();
    const cover = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.3, 0.05), mArmor);
    const pages = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.26, 0.04), mWhite);
    const sigil = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), mGem);
    sigil.position.z = 0.035;
    tome.add(cover, pages, sigil);
    tome.position.set(0, 0.16, 0.12);
    tome.rotation.x = -0.5;
    weaponL.add(tome);
  } else {
    const dagR = buildShadowDagger(mBlade, mDark, mGem);
    weaponR.add(dagR);
    bladeMesh = dagR.getObjectByName('mainBlade') as THREE.Mesh;

    const dagL = buildShadowDagger(mBlade, mDark, mGem);
    weaponL.add(dagL);
    bladeMeshL = dagL.getObjectByName('mainBlade') as THREE.Mesh;
  }

  root.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) {
      o.castShadow = true;
      o.receiveShadow = false;
    }
  });

  // Grounding contact shadow + gear aura ring
  const auraRing = new THREE.Mesh(new THREE.TorusGeometry(1.05, 0.055, 8, 36), addMat(plusCol, 0.85));
  auraRing.rotation.x = Math.PI / 2;
  auraRing.position.y = 0.1;
  auraRing.visible = gearMaxPlus >= 5 || fashionId === 'f4';
  root.add(auraRing);

  const blobShadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.88, 24),
    new THREE.MeshBasicMaterial({
      color: 0x000000,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    })
  );
  blobShadow.rotation.x = -Math.PI / 2;
  blobShadow.position.y = 0.06;
  root.add(blobShadow);

  const fashAuraGroup = new THREE.Group();
  const fashAuraUpdaters: ((t: number, dt: number) => void)[] = [];
  root.add(fashAuraGroup);
  const fashArmorNodes: THREE.Object3D[] = [];
  const weaponAuraNodes: THREE.Object3D[] = [];
  const weaponAuraUpdaters: ((t: number, dt: number) => void)[] = [];

  const rig: CharacterRig = {
    root,
    hips,
    spine,
    chest,
    neck,
    head,
    armL: leftArm.arm,
    forearmL: leftArm.forearm,
    handL: leftArm.hand,
    armR: rightArm.arm,
    forearmR: rightArm.forearm,
    handR: rightArm.hand,
    thighL: leftLeg.thigh,
    shinL: leftLeg.shin,
    footL: leftLeg.foot,
    thighR: rightLeg.thigh,
    shinR: rightLeg.shin,
    footR: rightLeg.foot,
    capeTop,
    capeMid,
    weaponR,
    weaponL,
    staffOrb,
    staffRing,
    mageHalo,
    bladeMesh,
    bladeMeshL,
    shieldPivot,
    shieldGroup,
    auraRing,
    blobShadow,
    fashAuraGroup,
    fashAuraUpdaters,
    fashArmorNodes,
    weaponAuraNodes,
    weaponAuraUpdaters,
    mats: {
      armor: mArmor,
      accent: mAccent,
      dark: mDark,
      cape: mCape,
      scarf: mScarf,
      skin: mSkin,
      hair: mHair,
      metal: mMetal,
      gold: mGold,
      blade: mBlade,
    },
    classId,
    dispose: () => {
      root.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.geometry && !m.geometry.userData?.__sharedResource) m.geometry.dispose();
        if (m.material) {
          if (Array.isArray(m.material)) {
            m.material.forEach((mt) => {
              if (mt && !mt.userData?.__sharedResource) mt.dispose();
            });
          } else if (!m.material.userData?.__sharedResource) {
            m.material.dispose();
          }
        }
      });
    },
  };

  rebuildRigFashionAura(rig, fashionId, gearMaxPlus);
  return rig;
}

function disposeTempObject(obj: THREE.Object3D) {
  obj.traverse((child) => {
    const m = child as THREE.Mesh;
    if (m.geometry && !m.geometry.userData?.__sharedResource) m.geometry.dispose();
    if (m.material) {
      if (Array.isArray(m.material)) {
        m.material.forEach((mt) => {
          if (mt && !mt.userData?.__sharedResource) mt.dispose();
        });
      } else if (!m.material.userData?.__sharedResource) {
        m.material.dispose();
      }
    }
  });
}

// Helper to create a zero-GC procedural flowing lightning strand from yStart -> yEnd
function createFlowingLightningStrand(
  yStart: number,
  yEnd: number,
  baseRadius: number,
  segments: number,
  colorHex: number,
  phaseOffset: number,
  speedMult = 1
) {
  const count = segments + 1;
  const positions = new Float32Array(count * 3);
  const geo = new THREE.BufferGeometry();
  const posAttr = new THREE.BufferAttribute(positions, 3);
  posAttr.setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', posAttr);

  const mat = new THREE.LineBasicMaterial({
    color: colorHex,
    transparent: true,
    opacity: 0.92,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const line = new THREE.Line(geo, mat);
  line.frustumCulled = false;

  const update = (t: number) => {
    const len = yEnd - yStart;
    // Traveling surge packet from 0 -> 1 along blade
    const packetCenter = ((t * 1.15 * speedMult + phaseOffset * 0.37) % 1.25) - 0.12;
    for (let i = 0; i < count; i++) {
      const u = i / segments;
      const y = yStart + u * len;
      const endTaper = Math.sin(u * Math.PI);
      const distToPacket = Math.abs(u - packetCenter);
      const packetBoost = Math.max(0.28, Math.exp(-distToPacket * distToPacket * 18) * 1.45);
      // Smooth flowing helical wave + rapid electric micro-snap traveling upward (u*k - t*speed)
      const flowAngle = u * 11.5 - t * (13.5 * speedMult) + phaseOffset * 2.1;
      const crackle = Math.sin(u * 27.0 - t * 24.0 + phaseOffset * 4.3) * 0.45;
      const r = baseRadius * endTaper * packetBoost * (0.65 + Math.abs(crackle));
      const x = Math.cos(flowAngle) * r + crackle * baseRadius * 0.45 * endTaper;
      const z = Math.sin(flowAngle) * r + Math.cos(u * 23 - t * 21 + phaseOffset) * baseRadius * 0.4 * endTaper;
      posAttr.setXYZ(i, x, y, z);
    }
    posAttr.needsUpdate = true;
    mat.opacity = 0.72 + Math.sin(t * 9.0 + phaseOffset) * 0.24;
  };

  return { line, update };
}

export function rebuildRigFashionAura(rig: CharacterRig, fashionId: string, gearMaxPlus: number) {
  while (rig.fashAuraGroup.children.length > 0) {
    const ch = rig.fashAuraGroup.children[0];
    rig.fashAuraGroup.remove(ch);
    disposeTempObject(ch);
  }
  rig.fashAuraUpdaters.length = 0;

  while (rig.fashArmorNodes.length > 0) {
    const node = rig.fashArmorNodes.pop()!;
    node.parent?.remove(node);
    disposeTempObject(node);
  }

  while (rig.weaponAuraNodes.length > 0) {
    const node = rig.weaponAuraNodes.pop()!;
    node.parent?.remove(node);
    disposeTempObject(node);
  }
  rig.weaponAuraUpdaters.length = 0;

  const bump = getMetalBumpTexture();
  const fIdx = Math.max(0, FASHIONS.findIndex((f) => f.id === fashionId));
  const f = getFashionForClass(fashionId, rig.classId);
  rig.mats.cape.color.setHex(f.cape);
  rig.mats.scarf.color.setHex(f.scarf);
  rig.mats.dark.color.setHex(f.helm);
  if (fIdx > 0) rig.mats.armor.color.setHex(f.arm);

  const c = f.auraPrimary;
  const c2 = f.auraSecondary || 0xffffff;

  const plusCol = WC[Math.min(WC.length - 1, Math.max(0, gearMaxPlus))];
  rig.mats.blade.color.setHex(gearMaxPlus > 0 ? plusCol : rig.classId === 'assassin' ? 0x94a3b8 : 0xe2e8f0);
  rig.mats.blade.emissive.setHex(
    gearMaxPlus > 0 ? plusCol : rig.classId === 'assassin' ? 0xe11d48 : rig.classId === 'mage' ? 0x38bdf8 : 0x3b82f6
  );
  rig.mats.blade.emissiveIntensity =
    gearMaxPlus >= 11 ? 0.98 + (gearMaxPlus - 10) * 0.3 : gearMaxPlus > 0 ? 0.35 + gearMaxPlus * 0.14 : 0.28;
  rig.auraRing.visible = gearMaxPlus >= 5 || fIdx >= 4;
  (rig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(fIdx >= 4 ? c : plusCol);

  // ==================== +11 TO +15 WEAPON GLOW & +15 FLOWING LIGHTNING ====================
  if (gearMaxPlus >= 11) {
    const tier = gearMaxPlus - 10; // 1..5 for +11..+15
    const wCol = plusCol;
    const wSecCol =
      gearMaxPlus >= 15
        ? 0xffe57f
        : gearMaxPlus === 14
        ? 0xff7096
        : gearMaxPlus === 13
        ? 0xa7ffeb
        : gearMaxPlus === 12
        ? 0x99f6ff
        : 0xff99ee;

    const addBladeWeaponAura = (parent: THREE.Group, isDagger: boolean) => {
      const auraGrp = new THREE.Group();
      const yStart = isDagger ? 0.15 : 0.24;
      const yEnd = isDagger ? 0.98 : 1.88;
      const len = yEnd - yStart;
      const midY = (yStart + yEnd) * 0.5;
      const rad = isDagger ? 0.092 : 0.145;

      // Inner translucent blade aura sheath
      const sheathMat = addMat(wCol, 0.24 + tier * 0.045);
      const sheath = new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.42, rad, len, 10, 1, true), sheathMat);
      sheath.position.y = midY;
      auraGrp.add(sheath);

      let outerSheath: THREE.Mesh | null = null;
      if (tier >= 2) {
        const outerMat = addMat(wSecCol, 0.14 + tier * 0.025);
        outerSheath = new THREE.Mesh(
          new THREE.CylinderGeometry(rad * 0.68, rad * 1.38, len * 1.05, 12, 1, true),
          outerMat
        );
        outerSheath.position.y = midY;
        auraGrp.add(outerSheath);
      }

      // Spiraling runic rings around the blade
      const ringA = new THREE.Mesh(
        new THREE.TorusGeometry(isDagger ? 0.14 : 0.21, 0.016, 8, 24),
        addMat(wSecCol, 0.85)
      );
      ringA.position.y = midY - len * 0.2;
      ringA.rotation.x = Math.PI / 2.4;
      auraGrp.add(ringA);

      const ringB = new THREE.Mesh(
        new THREE.TorusGeometry(isDagger ? 0.11 : 0.17, 0.014, 8, 24),
        addMat(wCol, 0.82)
      );
      ringB.position.y = midY + len * 0.2;
      ringB.rotation.x = -Math.PI / 2.4;
      auraGrp.add(ringB);

      // +15 Signature: Smooth Flowing Lightning Streams from Hilt -> Tip + Energy Pulses + Tip Star
      const lightningStrands: { line: THREE.Line; update: (t: number) => void }[] = [];
      const pulseRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
      const shards: THREE.Mesh[] = [];
      let guardHalo: THREE.Mesh | null = null;
      let tipStar: THREE.Mesh | null = null;

      if (tier >= 5) {
        // 3 interwoven flowing lightning arcs streaming continuously from base -> tip
        const strandCols = [0x67e8f9, 0xffffff, 0xffe57f];
        for (let s = 0; s < 3; s++) {
          const strand = createFlowingLightningStrand(
            yStart,
            yEnd + 0.06,
            isDagger ? 0.075 : 0.125,
            isDagger ? 14 : 20,
            strandCols[s],
            s * 2.1,
            1.0 + s * 0.18
          );
          auraGrp.add(strand.line);
          lightningStrands.push(strand);
        }

        // 3 flowing energy rings climbing smoothly from hilt to tip
        for (let p = 0; p < 3; p++) {
          const pMat = addMat(p % 2 === 0 ? 0x67e8f9 : 0xffe57f, 0.85);
          const pMesh = new THREE.Mesh(
            new THREE.TorusGeometry(isDagger ? 0.085 : 0.135, isDagger ? 0.01 : 0.014, 6, 18),
            pMat
          );
          pMesh.rotation.x = Math.PI / 2;
          auraGrp.add(pMesh);
          pulseRings.push({ mesh: pMesh, mat: pMat, phase: p / 3 });
        }

        guardHalo = new THREE.Mesh(
          new THREE.TorusGeometry(isDagger ? 0.19 : 0.3, 0.02, 8, 30),
          addMat(0xffe57f, 0.92)
        );
        guardHalo.position.y = yStart;
        guardHalo.rotation.x = Math.PI / 2;
        auraGrp.add(guardHalo);

        tipStar = new THREE.Mesh(
          new THREE.OctahedronGeometry(isDagger ? 0.052 : 0.08, 0),
          addMat(0xffffff, 0.92)
        );
        tipStar.position.y = yEnd;
        auraGrp.add(tipStar);

        const shardCount = isDagger ? 3 : 4;
        for (let s = 0; s < shardCount; s++) {
          const sh = new THREE.Mesh(
            new THREE.OctahedronGeometry(isDagger ? 0.04 : 0.056, 0),
            addMat(s % 2 ? 0x67e8f9 : 0xffe57f, 0.95)
          );
          sh.scale.y = 1.8;
          auraGrp.add(sh);
          shards.push(sh);
        }
      }

      parent.add(auraGrp);
      rig.weaponAuraNodes.push(auraGrp);
      rig.weaponAuraUpdaters.push((t) => {
        const pulse = 1 + Math.sin(t * 5.2) * 0.08;
        sheath.scale.set(pulse, 1, pulse);
        sheathMat.opacity = 0.2 + tier * 0.045 + Math.sin(t * 4.5) * 0.06;
        if (outerSheath) {
          outerSheath.rotation.y = t * 2.2;
          outerSheath.scale.setScalar(1 + Math.cos(t * 4.2) * 0.07);
        }
        ringA.rotation.z = t * (2.6 + tier * 0.45);
        ringA.rotation.y = t * 1.4;
        ringB.rotation.z = -t * (3.0 + tier * 0.45);
        ringB.rotation.y = -t * 1.6;

        for (let i = 0; i < lightningStrands.length; i++) {
          lightningStrands[i].update(t);
        }
        for (let i = 0; i < pulseRings.length; i++) {
          const pr = pulseRings[i];
          const prog = (t * 1.25 + pr.phase) % 1;
          pr.mesh.position.y = yStart + prog * len;
          const sc = (1.15 - prog * 0.68) * (0.95 + Math.sin(t * 8 + i) * 0.08);
          pr.mesh.scale.setScalar(sc);
          pr.mat.opacity = Math.sin(prog * Math.PI) * 0.92;
        }
        if (guardHalo) {
          guardHalo.rotation.z = t * 3.8;
          guardHalo.scale.setScalar(1 + Math.sin(t * 6) * 0.09);
        }
        if (tipStar) {
          tipStar.rotation.y = t * 5.5;
          tipStar.rotation.z = t * 3.2;
          tipStar.scale.setScalar(0.85 + Math.sin(t * 8.5) * 0.28);
        }
        for (let idx = 0; idx < shards.length; idx++) {
          const sh = shards[idx];
          const a = t * 3.4 + (idx / shards.length) * Math.PI * 2;
          const r = isDagger ? 0.16 : 0.23;
          const travel = ((t * 0.75 + idx / shards.length) % 1);
          sh.position.set(
            Math.cos(a) * r * (1 - travel * 0.35),
            yStart + travel * len,
            Math.sin(a) * r * (1 - travel * 0.35)
          );
          sh.rotation.y = t * 4.5;
        }
      });
    };

    if (rig.classId === 'swordsman') {
      addBladeWeaponAura(rig.weaponR, false);
      if (rig.shieldGroup) {
        const shieldAura = new THREE.Group();
        const bossHalo = new THREE.Mesh(
          new THREE.TorusGeometry(0.165 + tier * 0.012, 0.014, 8, 28),
          addMat(wSecCol, 0.78)
        );
        bossHalo.position.set(0, 0.05, 0.072);
        const rimGlow = new THREE.Mesh(
          new THREE.TorusGeometry(0.32, 0.012, 6, 28),
          addMat(wCol, 0.42 + tier * 0.06)
        );
        rimGlow.scale.set(0.84, 1.24, 1);
        rimGlow.position.set(0, 0, 0.048);
        shieldAura.add(bossHalo, rimGlow);
        rig.shieldGroup.add(shieldAura);
        rig.weaponAuraNodes.push(shieldAura);
        rig.weaponAuraUpdaters.push((t) => {
          bossHalo.rotation.z = t * (2.4 + tier * 0.35);
          bossHalo.scale.setScalar(1 + Math.sin(t * 5.2) * 0.08);
          (rimGlow.material as THREE.MeshBasicMaterial).opacity =
            0.32 + tier * 0.05 + Math.sin(t * 4.4) * 0.1;
        });
      }
    } else if (rig.classId === 'assassin') {
      addBladeWeaponAura(rig.weaponR, true);
      addBladeWeaponAura(rig.weaponL, true);
    } else {
      // Mage: glowing staff crystal aura & flowing lightning along shaft -> crystal orb
      const staffAura = new THREE.Group();
      const orbShell = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.24 + tier * 0.02, 1),
        addMat(wCol, 0.32 + tier * 0.05)
      );
      orbShell.position.y = 1.34;
      staffAura.add(orbShell);

      const halo1 = new THREE.Mesh(
        new THREE.TorusGeometry(0.32 + tier * 0.025, 0.02, 8, 28),
        addMat(wSecCol, 0.88)
      );
      halo1.position.y = 1.34;
      halo1.rotation.x = Math.PI / 3;
      staffAura.add(halo1);

      const halo2 = new THREE.Mesh(
        new THREE.TorusGeometry(0.4 + tier * 0.025, 0.016, 8, 28),
        addMat(wCol, 0.78)
      );
      halo2.position.y = 1.34;
      halo2.rotation.y = Math.PI / 3;
      staffAura.add(halo2);

      const shaftGlow = new THREE.Mesh(
        new THREE.CylinderGeometry(0.064, 0.075, 1.82, 10, 1, true),
        addMat(wCol, 0.18 + tier * 0.03)
      );
      shaftGlow.position.y = 0.22;
      staffAura.add(shaftGlow);

      const staffLightning: { line: THREE.Line; update: (t: number) => void }[] = [];
      const staffPulseRings: { mesh: THREE.Mesh; mat: THREE.MeshBasicMaterial; phase: number }[] = [];
      const staffShards: THREE.Mesh[] = [];
      if (tier >= 5) {
        const strandCols = [0x38bdf8, 0xffffff, 0xffe57f];
        for (let s = 0; s < 3; s++) {
          const strand = createFlowingLightningStrand(-0.68, 1.38, 0.095, 20, strandCols[s], s * 2.2, 1.1 + s * 0.15);
          staffAura.add(strand.line);
          staffLightning.push(strand);
        }
        for (let p = 0; p < 3; p++) {
          const pMat = addMat(p % 2 === 0 ? 0x67e8f9 : 0xffe57f, 0.85);
          const pMesh = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.012, 6, 18), pMat);
          pMesh.rotation.x = Math.PI / 2;
          staffAura.add(pMesh);
          staffPulseRings.push({ mesh: pMesh, mat: pMat, phase: p / 3 });
        }
        for (let s = 0; s < 4; s++) {
          const sh = new THREE.Mesh(new THREE.OctahedronGeometry(0.055, 0), addMat(s % 2 ? 0xffffff : 0xffe57f, 0.95));
          staffAura.add(sh);
          staffShards.push(sh);
        }
      }

      rig.weaponR.add(staffAura);
      rig.weaponAuraNodes.push(staffAura);

      const tomeHalo = new THREE.Mesh(new THREE.TorusGeometry(0.24, 0.016, 8, 24), addMat(wSecCol, 0.85));
      tomeHalo.position.set(0, 0.16, 0.12);
      rig.weaponL.add(tomeHalo);
      rig.weaponAuraNodes.push(tomeHalo);

      rig.weaponAuraUpdaters.push((t) => {
        orbShell.rotation.y = t * 2.8;
        orbShell.scale.setScalar(1 + Math.sin(t * 4.5) * 0.12);
        halo1.rotation.z = t * (2.4 + tier * 0.4);
        halo1.rotation.x = Math.PI / 3 + Math.sin(t * 2.1) * 0.25;
        halo2.rotation.z = -t * (2.8 + tier * 0.45);
        tomeHalo.rotation.z = t * 2.5;
        for (let i = 0; i < staffLightning.length; i++) staffLightning[i].update(t);
        for (let i = 0; i < staffPulseRings.length; i++) {
          const pr = staffPulseRings[i];
          const prog = (t * 1.2 + pr.phase) % 1;
          pr.mesh.position.y = -0.65 + prog * 1.98;
          pr.mat.opacity = Math.sin(prog * Math.PI) * 0.9;
        }
        staffShards.forEach((sh, idx) => {
          const a = t * 3.2 + (idx / 4) * Math.PI * 2;
          sh.position.set(Math.cos(a) * 0.44, 1.34 + Math.sin(t * 3 + idx) * 0.18, Math.sin(a) * 0.44);
          sh.rotation.y = t * 4;
        });
      });
    }
  }

  const mountFashNode = (parent: THREE.Object3D, node: THREE.Object3D) => {
    parent.add(node);
    rig.fashArmorNodes.push(node);
  };

  // ==================== CLASS-SPECIFIC SCULPTED 3D FASHION ARMOR T1–T15 ====================
  const isAssn = rig.classId === 'assassin';
  const isMage = rig.classId === 'mage';
  const fTierMat = new THREE.MeshPhysicalMaterial({
    color: f.arm,
    roughness: isMage ? 0.42 : isAssn ? 0.36 : 0.2,
    metalness: rig.classId === 'swordsman' ? 0.84 : isAssn ? 0.56 : 0.32,
    clearcoat: isAssn ? 0.38 : 0.65,
    clearcoatRoughness: isAssn ? 0.28 : 0.16,
    bumpMap: bump,
    bumpScale: 0.018,
    emissive: c,
    emissiveIntensity: isAssn
      ? fIdx >= 5
        ? 0.06 + Math.min(0.16, (fIdx - 4) * 0.015)
        : 0.02
      : fIdx >= 5
      ? 0.12 + Math.min(0.26, (fIdx - 4) * 0.025)
      : 0.04,
  });
  const fTrimMat = new THREE.MeshPhysicalMaterial({
    color: f.scarf,
    roughness: isAssn ? 0.28 : 0.2,
    metalness: isAssn ? 0.72 : 0.88,
    clearcoat: 0.78,
    clearcoatRoughness: 0.12,
    bumpMap: bump,
    bumpScale: 0.014,
    emissive: c2,
    emissiveIntensity: isAssn
      ? fIdx >= 4
        ? 0.14 + Math.min(0.26, (fIdx - 4) * 0.024)
        : 0.04
      : fIdx >= 4
      ? 0.2 + Math.min(0.24, (fIdx - 4) * 0.02)
      : 0.06,
  });
  const fGemMat = new THREE.MeshPhysicalMaterial({
    color: isAssn ? c2 : c,
    emissive: isAssn ? c2 : c,
    emissiveIntensity: (isAssn ? 0.85 : 0.72) + fIdx * 0.06,
    roughness: 0.1,
    metalness: 0.22,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
  });

  const tierFactor = Math.min(1, fIdx / 14);
  const pScale = 1 + Math.min(0.45, fIdx * 0.032);

  // Sculpted armor shapes (ExtrudeGeometry bevels = crisp forged plates, zero clay look!)
  const crestPlateGeo = makeBeveledPlateGeo([
    [0, 0.14],
    [0.11, 0.04],
    [0.08, -0.11],
    [0, -0.17],
    [-0.08, -0.11],
    [-0.11, 0.04],
  ], 0.03, 0.012, 0.01);

  const pauldronWingGeo = makeBeveledPlateGeo([
    [-0.18, 0.05],
    [0.16, 0.13],
    [0.24, -0.02],
    [0.12, -0.11],
    [-0.18, -0.08],
  ], 0.035, 0.014, 0.012);

  const bladeWingGeo = makeBeveledPlateGeo([
    [0, 0],
    [0.16, 0.22],
    [0.24, 0.85],
    [0.06, 1.32],
    [-0.06, 0.65],
    [-0.04, 0.08],
  ], 0.024, 0.01, 0.01);

  // Class-distinct Chest Filigree Crest & Core Gem
  const chestPlateWrap = new THREE.Group();
  chestPlateWrap.position.set(0, 0.29, 0.24);
  if (isAssn) {
    // Sleek stealth shinobi diamond chest harness & shadow core
    const shinobiHarness = new THREE.Mesh(
      makeBeveledPlateGeo([[0, 0.12], [0.15, 0.02], [0.05, -0.14], [-0.05, -0.14], [-0.15, 0.02]], 0.022, 0.008, 0.008),
      fTierMat
    );
    shinobiHarness.scale.setScalar(0.84 + tierFactor * 0.36);
    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.052 + tierFactor * 0.028, 0), fGemMat);
    coreGem.position.z = 0.036;
    coreGem.scale.set(0.75, 1.45, 0.5);
    chestPlateWrap.add(shinobiHarness, coreGem);
  } else {
    const filigree = new THREE.Mesh(crestPlateGeo, fTrimMat);
    filigree.scale.setScalar(0.82 + tierFactor * 0.42);
    const coreGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.062 + tierFactor * 0.032, 0), fGemMat);
    coreGem.position.z = 0.04;
    coreGem.scale.set(0.85, 1.35, 0.55);
    chestPlateWrap.add(filigree, coreGem);
  }
  mountFashNode(rig.chest, chestPlateWrap);

  // Multi-Tier Beveled Pauldrons / Mantles / Shinobi Guards per Class
  if (rig.classId === 'swordsman') {
    [-1, 1].forEach((sg) => {
      const pauldron = new THREE.Group();
      pauldron.position.set(sg * 0.04, 0.05, 0);
      const baseLayer = new THREE.Mesh(pauldronWingGeo, fTierMat);
      baseLayer.scale.set(pScale, pScale, pScale * 1.2);
      baseLayer.rotation.y = sg * Math.PI * 0.5;
      baseLayer.rotation.x = -sg * 0.22;
      pauldron.add(baseLayer);

      if (fIdx >= 3) {
        const upperPlate = new THREE.Mesh(pauldronWingGeo, fTrimMat);
        upperPlate.scale.set(pScale * 0.82, pScale * 0.78, pScale * 0.95);
        upperPlate.position.set(sg * 0.04, 0.09, 0);
        upperPlate.rotation.y = sg * Math.PI * 0.5;
        upperPlate.rotation.x = -sg * 0.35;
        pauldron.add(upperPlate);
      }
      if (fIdx >= 6) {
        const horn = new THREE.Mesh(
          makeBeveledPlateGeo([[0, 0.24], [0.055, 0], [-0.045, 0]], 0.024, 0.008, 0.008),
          fTrimMat
        );
        horn.position.set(sg * 0.08, 0.16, 0);
        horn.rotation.z = -sg * 0.48;
        pauldron.add(horn);
      }
      if (fIdx >= 10) {
        const shoulderGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.048, 0), fGemMat);
        shoulderGem.position.set(sg * 0.1, 0.05, 0.09);
        pauldron.add(shoulderGem);
      }
      if (fIdx >= 12) {
        const crestSpike = new THREE.Mesh(
          makeBeveledPlateGeo([[0, 0.34], [0.065, 0.06], [0, -0.02], [-0.045, 0.08]], 0.02, 0.008, 0.006),
          fGemMat
        );
        crestSpike.position.set(sg * 0.11, 0.2, -0.02);
        crestSpike.rotation.z = -sg * 0.42;
        pauldron.add(crestSpike);
      }
      mountFashNode(sg < 0 ? rig.armL : rig.armR, pauldron);
    });
    if (rig.shieldGroup && fIdx >= 5) {
      const fashCrest = new THREE.Group();
      const wingScale = 0.78 + Math.min(0.45, (fIdx - 5) * 0.045);
      [-1, 1].forEach((sg) => {
        const shieldWing = new THREE.Mesh(
          makeBeveledPlateGeo([[0, 0], [0.16, 0.06], [0.22, 0.22], [0.06, 0.14]], 0.014, 0.005, 0.005),
          fTrimMat
        );
        shieldWing.position.set(sg * 0.08, 0.05, 0.058);
        if (sg < 0) shieldWing.scale.x = -1;
        shieldWing.scale.multiplyScalar(wingScale);
        fashCrest.add(shieldWing);
      });
      const fashGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.06, 0), fGemMat);
      fashGem.position.set(0, 0.05, 0.076);
      fashGem.scale.set(0.85, 1.3, 0.55);
      fashCrest.add(fashGem);
      mountFashNode(rig.shieldGroup, fashCrest);
    }
  } else if (isMage) {
    [-1, 1].forEach((sg) => {
      const mantle = new THREE.Group();
      mantle.position.set(sg * 0.04, 0.05, 0);
      const wingLapel = new THREE.Mesh(pauldronWingGeo, fTierMat);
      wingLapel.scale.set(pScale * 0.88, pScale * 0.85, pScale);
      wingLapel.rotation.y = sg * Math.PI * 0.5;
      wingLapel.rotation.x = -sg * 0.2;
      mantle.add(wingLapel);
      if (fIdx >= 4) {
        const runeArc = new THREE.Mesh(new THREE.TorusGeometry(0.145 * pScale, 0.014, 6, 20, Math.PI * 1.25), fTrimMat);
        runeArc.rotation.x = Math.PI / 2;
        runeArc.position.y = 0.08;
        mantle.add(runeArc);
      }
      if (fIdx >= 8) {
        const floatingCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.05, 0), fGemMat);
        floatingCrystal.scale.y = 1.6;
        floatingCrystal.position.set(sg * 0.12, 0.2, 0);
        mantle.add(floatingCrystal);
      }
      if (fIdx >= 12) {
        const arcHalo = new THREE.Mesh(new THREE.TorusGeometry(0.18 * pScale, 0.012, 6, 24), fGemMat);
        arcHalo.rotation.x = Math.PI / 2.2;
        arcHalo.rotation.y = sg * 0.35;
        arcHalo.position.set(sg * 0.06, 0.17, 0);
        mantle.add(arcHalo);
      }
      mountFashNode(sg < 0 ? rig.armL : rig.armR, mantle);
    });
  } else {
    // Assassin: Sleek swept shinobi shoulder blades & dark shadow-smoke pauldrons
    [-1, 1].forEach((sg) => {
      const razorGuard = new THREE.Group();
      razorGuard.position.set(sg * 0.03, 0.04, 0);
      const fin = new THREE.Mesh(
        makeBeveledPlateGeo([[-0.12, 0.07], [0.22, 0.17], [0.12, -0.05], [-0.14, -0.08]], 0.022, 0.008, 0.007),
        fTierMat
      );
      fin.scale.setScalar(pScale * 0.9);
      fin.rotation.y = sg * Math.PI * 0.52;
      fin.rotation.z = -sg * 0.18;
      razorGuard.add(fin);
      if (fIdx >= 4) {
        const twinFin = new THREE.Mesh(
          makeBeveledPlateGeo([[-0.08, 0.04], [0.26, 0.19], [0.09, -0.04], [-0.1, -0.06]], 0.016, 0.006, 0.005),
          fTrimMat
        );
        twinFin.scale.setScalar(pScale * 0.78);
        twinFin.position.set(sg * 0.03, 0.08, -0.03);
        twinFin.rotation.y = sg * Math.PI * 0.54;
        razorGuard.add(twinFin);
      }
      if (fIdx >= 9) {
        const phantomEdge = new THREE.Mesh(
          makeBeveledPlateGeo([[0, 0.32], [0.055, 0.06], [0, -0.05], [-0.038, 0.06]], 0.016, 0.006, 0.005),
          fGemMat
        );
        phantomEdge.position.set(sg * 0.11, 0.19, -0.05);
        phantomEdge.rotation.z = -sg * 0.56;
        razorGuard.add(phantomEdge);
      }
      mountFashNode(sg < 0 ? rig.armL : rig.armR, razorGuard);
    });
  }

  // T2+ Architectural Collar Gorget / Ninja Muffler Scarf & Forearm Blades
  if (fIdx >= 1) {
    if (isAssn) {
      // High shinobi collar scarf + trailing twin shadow muffler ribbons behind back
      const scarfWrap = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.055, 8, 20), fTierMat);
      scarfWrap.rotation.x = Math.PI / 2;
      scarfWrap.position.set(0, 0.54, 0.02);
      mountFashNode(rig.chest, scarfWrap);

      const scarfTails: THREE.Mesh[] = [];
      [-1, 1].forEach((sg) => {
        const tailLen = 0.62 + tierFactor * 0.48;
        const tail = new THREE.Mesh(
          new THREE.PlaneGeometry(0.14 + tierFactor * 0.05, tailLen, 1, 3),
          new THREE.MeshStandardMaterial({
            color: fIdx >= 4 ? f.scarf : f.cape,
            emissive: c2,
            emissiveIntensity: fIdx >= 4 ? 0.16 + tierFactor * 0.24 : 0.04,
            side: THREE.DoubleSide,
            roughness: 0.55,
          })
        );
        tail.position.set(sg * 0.12, 0.48 - tailLen * 0.45, -0.24);
        tail.rotation.x = 0.28;
        tail.rotation.z = sg * 0.14;
        mountFashNode(rig.chest, tail);
        scarfTails.push(tail);
      });
      rig.fashAuraUpdaters.push((t) => {
        scarfTails.forEach((tail, idx) => {
          tail.rotation.x = 0.34 + Math.sin(t * 4.4 + idx * 1.1) * 0.16;
          tail.rotation.z = (idx === 0 ? -1 : 1) * (0.14 + Math.cos(t * 3.1 + idx) * 0.08);
        });
      });
    } else {
      const gorgetPts = [
        new THREE.Vector2(0.28, -0.06),
        new THREE.Vector2(0.24, 0.06),
        new THREE.Vector2(0.26, 0.08),
      ];
      const gorget = new THREE.Mesh(new THREE.LatheGeometry(gorgetPts, 16), fTrimMat);
      gorget.position.set(0, 0.52, 0);
      gorget.scale.z = 0.85;
      mountFashNode(rig.chest, gorget);
    }
  }
  if (fIdx >= 3) {
    [-1, 1].forEach((sg) => {
      const armBlade = new THREE.Mesh(
        makeBeveledPlateGeo([[0, 0.18], [0.055, 0], [0, -0.14], [-0.035, 0]], 0.018, 0.006, 0.006),
        isAssn ? fGemMat : fTrimMat
      );
      armBlade.position.set(sg * 0.09, -0.16, -0.02);
      armBlade.rotation.y = Math.PI / 2;
      mountFashNode(sg < 0 ? rig.forearmL : rig.forearmR, armBlade);
    });
  }

  // T3+ Class-Distinct Headgear (Knight Winged Helm / Mage Starlight Circlet / Assassin Shadow Ninja Cowl & Oni Mask)
  if (fIdx >= 2) {
    const helmCrest = new THREE.Group();
    if (isAssn) {
      // Shinobi dark cowl hood rim + glowing dark-purple/crimson visor crest
      const headband = new THREE.Mesh(new THREE.TorusGeometry(0.255, 0.024, 8, 24), fTierMat);
      headband.rotation.x = Math.PI / 2;
      headband.position.y = 0.09;
      const browPlate = new THREE.Mesh(
        makeBeveledPlateGeo([[-0.11, 0.045], [0.11, 0.045], [0.09, -0.035], [-0.09, -0.035]], 0.018, 0.005, 0.005),
        fTrimMat
      );
      browPlate.position.set(0, 0.095, 0.248);
      const crestMark = new THREE.Mesh(new THREE.OctahedronGeometry(0.036, 0), fGemMat);
      crestMark.position.set(0, 0.095, 0.268);
      crestMark.scale.set(1.2, 0.75, 0.5);
      helmCrest.add(headband, browPlate, crestMark);

      // Swept-back shadow ninja ears / crescent horns
      [-1, 1].forEach((sg) => {
        const ninjaHorn = new THREE.Mesh(
          makeBeveledPlateGeo([[0, 0], [0.055, 0.14], [0.02, 0.28 + fIdx * 0.009], [-0.04, 0.1]], 0.014, 0.005, 0.005),
          fIdx >= 6 ? fGemMat : fTrimMat
        );
        ninjaHorn.position.set(sg * 0.22, 0.12, -0.06);
        ninjaHorn.rotation.y = sg * Math.PI * 0.58;
        ninjaHorn.rotation.x = -0.35;
        ninjaHorn.rotation.z = -sg * 0.28;
        helmCrest.add(ninjaHorn);
      });

      if (fIdx >= 5) {
        // Upgraded Oni-Shinobi Shadow Half-Mask & Dark Purple Visor Slit
        const cowlRim = new THREE.Mesh(new THREE.SphereGeometry(0.275, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), fTierMat);
        cowlRim.position.set(0, 0.03, -0.02);
        cowlRim.rotation.x = -0.18;
        const oniFangL = new THREE.Mesh(
          makeBeveledPlateGeo([[0, 0.07], [0.03, -0.02], [-0.02, -0.02]], 0.012, 0.004, 0.004),
          fGemMat
        );
        oniFangL.position.set(-0.1, -0.11, 0.235);
        oniFangL.rotation.z = 0.2;
        const oniFangR = oniFangL.clone();
        oniFangR.position.x = 0.1;
        oniFangR.rotation.z = -0.2;
        helmCrest.add(cowlRim, oniFangL, oniFangR);
      }
      if (fIdx >= 10) {
        // Abyssal Shadow Eclipse Crest curving behind the ninja hood
        const shadowCrescent = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.018, 6, 24, Math.PI * 1.15), fGemMat);
        shadowCrescent.position.set(0, 0.28, -0.08);
        shadowCrescent.rotation.z = -Math.PI * 0.075;
        helmCrest.add(shadowCrescent);
      }
    } else if (isMage) {
      // Arcane Circlet + Floating Crystal Ears + Starlight Tiara
      [-1, 1].forEach((sg) => {
        const wingPlate = new THREE.Mesh(
          makeBeveledPlateGeo([[0, 0], [0.07, 0.13], [0.02, 0.25 + fIdx * 0.007], [-0.03, 0.08]], 0.015, 0.005, 0.005),
          fTrimMat
        );
        wingPlate.position.set(sg * 0.25, 0.15, -0.01);
        wingPlate.rotation.y = sg * Math.PI * 0.48;
        wingPlate.rotation.x = -sg * 0.26;
        helmCrest.add(wingPlate);
      });
      if (fIdx >= 5) {
        const arcaneTiara = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.016, 8, 28), fGemMat);
        arcaneTiara.rotation.x = Math.PI / 2.2;
        arcaneTiara.position.y = 0.18;
        const starCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.068, 0), fGemMat);
        starCrest.position.set(0, 0.26, 0.24);
        starCrest.scale.set(0.85, 1.4, 0.65);
        helmCrest.add(arcaneTiara, starCrest);
      }
      if (fIdx >= 10) {
        const astrolabeCrown = new THREE.Mesh(new THREE.TorusGeometry(0.34, 0.014, 6, 32), fTrimMat);
        astrolabeCrown.rotation.x = Math.PI / 2;
        astrolabeCrown.position.y = 0.34;
        helmCrest.add(astrolabeCrown);
      }
    } else {
      [-1, 1].forEach((sg) => {
        const wingPlate = new THREE.Mesh(
          makeBeveledPlateGeo([[0, 0], [0.08, 0.12], [0.04, 0.24 + fIdx * 0.008], [-0.03, 0.08]], 0.018, 0.006, 0.006),
          fTrimMat
        );
        wingPlate.position.set(sg * 0.24, 0.16, -0.02);
        wingPlate.rotation.y = sg * Math.PI * 0.5;
        wingPlate.rotation.x = -sg * 0.32;
        helmCrest.add(wingPlate);
      });
      if (fIdx >= 5) {
        const diadem = new THREE.Mesh(new THREE.TorusGeometry(0.27, 0.02, 8, 24), fTrimMat);
        diadem.rotation.x = Math.PI / 2;
        diadem.position.y = 0.16;
        const frontCrown = new THREE.Mesh(
          makeBeveledPlateGeo([[0, 0.16], [0.07, 0.02], [0, -0.04], [-0.07, 0.02]], 0.022, 0.006, 0.006),
          fGemMat
        );
        frontCrown.position.set(0, 0.24, 0.25);
        helmCrest.add(diadem, frontCrown);
      }
      if (fIdx >= 10) {
        // Sovereign multi-point imperial crown
        for (let k = -2; k <= 2; k++) {
          const ang = k * 0.34;
          const spire = new THREE.Mesh(
            makeBeveledPlateGeo([[0, 0.18 + (2 - Math.abs(k)) * 0.03], [0.03, 0], [-0.03, 0]], 0.016, 0.005, 0.005),
            k === 0 ? fGemMat : fTrimMat
          );
          spire.position.set(Math.sin(ang) * 0.23, 0.26, Math.cos(ang) * 0.23);
          spire.rotation.y = ang;
          helmCrest.add(spire);
        }
      }
    }
    mountFashNode(rig.head, helmCrest);
  }

  // T6+ Class-Distinct Waist Gear: Knight Tassets / Mage Arcane Belt Crystals / Assassin Kunai Holsters & Pouches
  if (fIdx >= 5) {
    if (isAssn) {
      [-1, 1].forEach((sg) => {
        const holster = new THREE.Group();
        holster.position.set(sg * 0.32, -0.08, -0.04);
        holster.rotation.z = sg * 0.22;
        const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.18, 0.12), fTierMat);
        const kunaiHilt = new THREE.Mesh(new THREE.OctahedronGeometry(0.038, 0), fGemMat);
        kunaiHilt.position.set(0, 0.14, 0.02);
        const kunaiBlade = new THREE.Mesh(
          makeBeveledPlateGeo([[0, 0], [0.03, -0.14], [0, -0.2], [-0.03, -0.14]], 0.01, 0.003, 0.003),
          fTrimMat
        );
        kunaiBlade.position.set(0, -0.02, 0.07);
        holster.add(pouch, kunaiHilt, kunaiBlade);
        mountFashNode(rig.hips, holster);
      });
    } else if (isMage) {
      [-1, 1].forEach((sg) => {
        const manaOrb = new THREE.Mesh(new THREE.OctahedronGeometry(0.065, 0), fGemMat);
        manaOrb.scale.set(0.8, 1.5, 0.8);
        manaOrb.position.set(sg * 0.34, -0.04, 0.08);
        mountFashNode(rig.hips, manaOrb);
      });
    } else {
      const hipPlateGeo = makeBeveledPlateGeo([
        [-0.08, 0.16],
        [0.08, 0.16],
        [0.11, -0.14],
        [0, -0.22],
        [-0.11, -0.14],
      ], 0.028, 0.01, 0.008);
      [-1, 1].forEach((sg) => {
        const tasset = new THREE.Mesh(hipPlateGeo, fTierMat);
        tasset.position.set(sg * 0.3, -0.09, 0.04);
        tasset.rotation.y = sg * Math.PI * 0.48;
        tasset.rotation.x = -sg * 0.2;
        mountFashNode(rig.hips, tasset);
      });
    }
  }
  if (fIdx >= 7) {
    [-1, 1].forEach((sg) => {
      const kneeWing = new THREE.Mesh(
        makeBeveledPlateGeo([[0, 0.14], [0.06, 0], [0, -0.08], [-0.04, 0]], 0.02, 0.006, 0.006),
        isAssn ? fTierMat : fTrimMat
      );
      kneeWing.position.set(sg * 0.11, 0.04, 0.05);
      kneeWing.rotation.y = sg * Math.PI * 0.35;
      mountFashNode(sg < 0 ? rig.shinL : rig.shinR, kneeWing);
    });
  }

  // T8–T15 Sculpted Dorsal Armament, Rotating Astrolabe / Shadow Eclipse Halos, & Class Wings
  if (fIdx >= 7 && fIdx <= 9) {
    [-1, 1].forEach((sg) => {
      const dorsalBlade = new THREE.Mesh(bladeWingGeo, isAssn ? fTierMat : fTrimMat);
      dorsalBlade.scale.setScalar(0.68 + (fIdx - 7) * 0.1);
      dorsalBlade.position.set(sg * 0.32, 0.56, -0.26);
      dorsalBlade.rotation.z = -sg * (isAssn ? 0.62 : 0.42);
      dorsalBlade.rotation.y = sg * (isAssn ? 0.42 : 0.25);
      mountFashNode(rig.chest, dorsalBlade);
    });
  }

  if (fIdx >= 10) {
    const backHaloGrp = new THREE.Group();
    backHaloGrp.position.set(0, 0.44, -0.35);
    const haloRad = 0.48 + (fIdx - 10) * 0.052;
    const isOrganicHighTier = fIdx >= 12;

    let outerHalo: THREE.Mesh | null = null;
    let innerHalo: THREE.Mesh | null = null;
    let softHaloDiscA: THREE.Mesh | null = null;
    let softHaloDiscB: THREE.Mesh | null = null;
    const haloWisps: { sp: THREE.Sprite; baseAngle: number; rad: number; baseScale: number }[] = [];

    if (!isOrganicHighTier) {
      outerHalo = new THREE.Mesh(new THREE.TorusGeometry(haloRad, 0.022, 8, 36), isAssn ? fTierMat : fTrimMat);
      innerHalo = new THREE.Mesh(new THREE.TorusGeometry(haloRad * 0.7, 0.016, 6, isAssn ? 6 : 8), fGemMat);
      backHaloGrp.add(outerHalo, innerHalo);
    } else {
      // T13-T15: Natural luminous mist halo (dark obsidian-purple eclipse for Assassin, celestial for Knight/Mage)
      const mistTex = getOrganicGroundAuraTexture();
      const flameTex = getSoftFlameWispTexture();
      const haloSize = 1.55 + (fIdx - 12) * 0.24;
      softHaloDiscA = new THREE.Mesh(
        new THREE.PlaneGeometry(haloSize, haloSize),
        addMat(c, 0.48 + (fIdx - 12) * 0.06, mistTex)
      );
      softHaloDiscB = new THREE.Mesh(
        new THREE.PlaneGeometry(haloSize * 0.78, haloSize * 0.78),
        addMat(c2, 0.42 + (fIdx - 12) * 0.05, mistTex)
      );
      softHaloDiscB.position.z = 0.015;
      backHaloGrp.add(softHaloDiscA, softHaloDiscB);

      outerHalo = new THREE.Mesh(new THREE.TorusGeometry(haloRad * 0.94, 0.008, 6, 40), addMat(c2, 0.28));
      backHaloGrp.add(outerHalo);

      const wispCnt = fIdx >= 14 ? 12 : fIdx >= 13 ? 10 : 8;
      for (let k = 0; k < wispCnt; k++) {
        const a = (k / wispCnt) * Math.PI * 2;
        const rad = haloRad * (0.85 + (k % 2) * 0.16);
        const spMat = new THREE.SpriteMaterial({
          map: flameTex,
          color: k % 2 === 0 ? c : c2,
          transparent: true,
          opacity: 0.46,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const sp = new THREE.Sprite(spMat);
        const baseScale = 0.34 + (fIdx - 12) * 0.05;
        sp.scale.set(baseScale * 0.75, baseScale * 1.2, 1);
        sp.position.set(Math.cos(a) * rad, Math.sin(a) * rad, 0.02);
        backHaloGrp.add(sp);
        haloWisps.push({ sp, baseAngle: a, rad, baseScale });
      }
    }
    mountFashNode(rig.chest, backHaloGrp);

    // T15 Class-Themed Ethereal Halo Veil above head
    let sovereignHalo: THREE.Group | null = null;
    if (fIdx >= 14) {
      sovereignHalo = new THREE.Group();
      sovereignHalo.position.set(0, 0.56, 0);
      const haloPrimary = isAssn ? c2 : isMage ? 0x67e8f9 : 0xffe57f;
      const haloRim = isAssn ? 0x4c1d95 : isMage ? 0xe0f2fe : 0xfff4b8;
      const mistDisc = new THREE.Mesh(
        new THREE.PlaneGeometry(0.95, 0.95),
        addMat(haloPrimary, 0.44, getOrganicGroundAuraTexture())
      );
      mistDisc.rotation.x = -Math.PI / 2;
      const fineRing = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.008, 6, 36), addMat(haloRim, 0.42));
      fineRing.rotation.x = Math.PI / 2;
      sovereignHalo.add(mistDisc, fineRing);
      const moteTex = getAuraWispTexture();
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2;
        const mote = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: moteTex,
            color: k % 2 === 0 ? haloPrimary : c2,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        mote.scale.setScalar(0.14);
        mote.position.set(Math.cos(ang) * 0.34, 0.03, Math.sin(ang) * 0.34);
        sovereignHalo.add(mote);
      }
      mountFashNode(rig.head, sovereignHalo);
    }

    rig.fashAuraUpdaters.push((t) => {
      if (outerHalo) outerHalo.rotation.z = t * (isOrganicHighTier ? 0.55 : 0.9);
      if (innerHalo) innerHalo.rotation.z = -t * 1.45;
      backHaloGrp.rotation.z = t * (isOrganicHighTier ? 0.24 : 0.35);
      if (softHaloDiscA) {
        softHaloDiscA.rotation.z = t * 0.35;
        softHaloDiscA.scale.setScalar(1 + Math.sin(t * 2.1) * 0.06);
        (softHaloDiscA.material as THREE.MeshBasicMaterial).opacity = 0.42 + (fIdx - 12) * 0.05 + Math.sin(t * 2.4) * 0.08;
      }
      if (softHaloDiscB) {
        softHaloDiscB.rotation.z = -t * 0.48;
        softHaloDiscB.scale.setScalar(1 + Math.cos(t * 2.3) * 0.07);
      }
      for (let k = 0; k < haloWisps.length; k++) {
        const hw = haloWisps[k];
        const a = hw.baseAngle + Math.sin(t * 1.4 + k) * 0.08;
        const r = hw.rad + Math.sin(t * 2.6 + k * 0.9) * 0.05;
        hw.sp.position.set(Math.cos(a) * r, Math.sin(a) * r, 0.02);
        const pulse = 0.8 + Math.sin(t * 3.1 + k * 1.1) * 0.25;
        hw.sp.scale.set(hw.baseScale * 0.72 * pulse, hw.baseScale * 1.18 * pulse, 1);
        hw.sp.material.opacity = 0.3 + (Math.sin(t * 2.8 + k * 0.8) * 0.5 + 0.5) * 0.28;
      }
      if (sovereignHalo) {
        sovereignHalo.rotation.y = t * 0.75;
        sovereignHalo.position.y = 0.55 + Math.sin(t * 2.2) * 0.035;
      }
    });
  }

  // ==================== BODY-CONFORMING LUMINOUS COSTUME AURA & GRADUATED WINGS ====================
  const auraTex = getAuraStreakTexture();
  const wispTex = getAuraWispTexture();
  const bodyGlowCol =
    fIdx === 0 ? (isMage ? 0x38bdf8 : isAssn ? 0x9333ea : 0x60a5fa) : c;
  const bodyGlowSec = fIdx === 0 ? (isAssn ? 0xc084fc : 0xe0f2fe) : c2;

  const armorBaseEm = isAssn ? (fIdx === 0 ? 0.02 : 0.04 + tierFactor * 0.13) : fIdx === 0 ? 0.07 : 0.14 + tierFactor * 0.32;
  const scarfBaseEm = isAssn ? (fIdx === 0 ? 0.03 : 0.08 + tierFactor * 0.18) : fIdx === 0 ? 0.06 : 0.12 + tierFactor * 0.28;
  rig.mats.armor.emissive.setHex(bodyGlowCol);
  rig.mats.armor.emissiveIntensity = armorBaseEm;
  rig.mats.scarf.emissive.setHex(bodyGlowSec);
  rig.mats.scarf.emissiveIntensity = scarfBaseEm;
  rig.mats.cape.emissive.setHex(bodyGlowCol);
  rig.mats.cape.emissiveIntensity = isAssn ? (fIdx === 0 ? 0.02 : 0.05 + tierFactor * 0.14) : fIdx === 0 ? 0.04 : 0.08 + tierFactor * 0.22;

  const shroudOpacityBase = fIdx === 0 ? 0.12 : (isAssn ? 0.13 : 0.16) + tierFactor * 0.26;
  const shroudMats: { mat: THREE.MeshBasicMaterial; baseOp: number; speed: number; phase: number }[] = [];
  const createBodyShroud = (
    parent: THREE.Object3D,
    rTop: number,
    rBot: number,
    height: number,
    yOff: number,
    scaleZ = 1,
    col = bodyGlowCol,
    opMult = 1,
    phase = 0
  ) => {
    const mat = addMat(col, shroudOpacityBase * opMult, auraTex);
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rTop, rBot, height, 18, 1, true), mat);
    mesh.position.y = yOff;
    mesh.scale.z = scaleZ;
    mountFashNode(parent, mesh);
    shroudMats.push({ mat, baseOp: shroudOpacityBase * opMult, speed: 2.6 + tierFactor * 2.2, phase });
    return mesh;
  };

  const chestW = rig.classId === 'swordsman' ? 0.52 : rig.classId === 'mage' ? 0.45 : 0.47;
  createBodyShroud(rig.chest, chestW, 0.38, 0.6, 0.27, 0.76, bodyGlowCol, 0.85, 0);
  if (fIdx >= 4) {
    createBodyShroud(rig.chest, chestW * 1.1, 0.43, 0.66, 0.28, 0.8, bodyGlowSec, 0.55, 1.7);
  }
  if (fIdx >= 2) {
    createBodyShroud(rig.forearmL, 0.12, 0.1, 0.4, -0.2, 1, bodyGlowSec, 0.7, 2.0);
    createBodyShroud(rig.forearmR, 0.12, 0.1, 0.4, -0.2, 1, bodyGlowSec, 0.7, 2.8);
  }

  interface BodyWisp {
    sprite: THREE.Sprite;
    mat: THREE.SpriteMaterial;
    baseY: number;
    baseX: number;
    baseZ: number;
    ampY: number;
    ampR: number;
    speed: number;
    phase: number;
    baseScale: number;
  }
  const bodyWisps: BodyWisp[] = [];
  const addBodyWisp = (
    parent: THREE.Object3D,
    x: number,
    y: number,
    z: number,
    scale: number,
    col: number,
    phase: number,
    ampY = 0.2,
    ampR = 0.05
  ) => {
    const mat = new THREE.SpriteMaterial({
      map: wispTex,
      color: col,
      transparent: true,
      opacity: 0.42 + tierFactor * 0.38,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const sprite = new THREE.Sprite(mat);
    sprite.position.set(x, y, z);
    sprite.scale.setScalar(scale);
    mountFashNode(parent, sprite);
    bodyWisps.push({
      sprite,
      mat,
      baseX: x,
      baseY: y,
      baseZ: z,
      ampY,
      ampR,
      speed: 2.2 + (phase % 3) * 0.65,
      phase,
      baseScale: scale,
    });
  };

  addBodyWisp(rig.chest, 0, 0.34, 0.32, 0.36 + tierFactor * 0.28, bodyGlowSec, 0.2, 0.08, 0.02);
  addBodyWisp(rig.chest, -0.5, 0.5, 0, 0.38 + tierFactor * 0.28, bodyGlowCol, 1.1, 0.15, 0.04);
  addBodyWisp(rig.chest, 0.5, 0.5, 0, 0.38 + tierFactor * 0.28, bodyGlowCol, 2.3, 0.15, 0.04);

  const extraWispCount = fIdx >= 9 ? 6 : fIdx >= 4 ? 4 : fIdx >= 1 ? 2 : 0;
  for (let i = 0; i < extraWispCount; i++) {
    const ang = (i / Math.max(1, extraWispCount)) * Math.PI * 2;
    addBodyWisp(
      rig.spine,
      Math.cos(ang) * 0.44,
      0.24 + (i % 3) * 0.16,
      Math.sin(ang) * 0.36,
      0.3 + tierFactor * 0.24,
      i % 2 === 0 ? bodyGlowCol : bodyGlowSec,
      i * 1.15,
      0.26,
      0.07
    );
  }
  if (fIdx >= 6) {
    addBodyWisp(rig.head, 0, 0.38, -0.05, 0.56 + tierFactor * 0.38, bodyGlowSec, 0.4, 0.08, 0.03);
  }

  rig.fashAuraUpdaters.push((t) => {
    const pulse = Math.sin(t * 3.1);
    rig.mats.armor.emissiveIntensity = armorBaseEm + pulse * (isAssn ? 0.02 + tierFactor * 0.04 : 0.04 + tierFactor * 0.08);
    rig.mats.scarf.emissiveIntensity = scarfBaseEm - pulse * (isAssn ? 0.02 : 0.04);
    shroudMats.forEach((s) => {
      s.mat.opacity = Math.max(0.04, s.baseOp + Math.sin(t * s.speed + s.phase) * (0.05 + tierFactor * 0.08));
    });
    bodyWisps.forEach((bw) => {
      const cyc = (t * bw.speed * 0.42 + bw.phase) % 1;
      bw.sprite.position.set(
        bw.baseX + Math.cos(t * 2.8 + bw.phase) * bw.ampR,
        bw.baseY + cyc * bw.ampY,
        bw.baseZ + Math.sin(t * 2.8 + bw.phase) * bw.ampR
      );
      const fade = Math.sin(cyc * Math.PI);
      bw.mat.opacity = (0.28 + tierFactor * 0.38) * (0.45 + 0.55 * fade);
      bw.sprite.scale.setScalar(bw.baseScale * (0.78 + 0.38 * fade));
    });
  });

  if (fIdx <= 0) return;

  // Ground Aura: soft organic flowing mist for T13–T15, crisp rune rings for T2–T12
  if (fIdx >= 12) {
    const mistTex = getOrganicGroundAuraTexture();
    const flameTex = getSoftFlameWispTexture();
    const outerRadius = 4.1 + (fIdx - 12) * 0.38;
    const innerRadius = 3.0 + (fIdx - 12) * 0.28;

    const groundMistA = new THREE.Mesh(
      new THREE.PlaneGeometry(outerRadius, outerRadius),
      addMat(c, 0.42 + (fIdx - 12) * 0.05, mistTex)
    );
    groundMistA.rotation.x = -Math.PI / 2;
    groundMistA.position.y = 0.06;

    const groundMistB = new THREE.Mesh(
      new THREE.PlaneGeometry(innerRadius, innerRadius),
      addMat(c2, 0.38 + (fIdx - 12) * 0.04, mistTex)
    );
    groundMistB.rotation.x = -Math.PI / 2;
    groundMistB.position.y = 0.075;
    rig.fashAuraGroup.add(groundMistA, groundMistB);

    // Organic flowing spirit-silk mist ribbons curving gently around the hero
    const silkRibbons: { mesh: THREE.Mesh; mat: THREE.ShaderMaterial; tiltX: number; tiltZ: number; rotY: number; spin: number }[] = [];
    const ribbonSpecs = [
      { rTop: 0.92, rBot: 1.08, h: 1.25, y: 1.15, tiltX: 0.14, tiltZ: 0.1, colA: c, colB: c2, op: 0.44, spd: 0.32, amp: 0.11, phase: 0 },
      { rTop: 1.12, rBot: 0.88, h: 1.4, y: 1.28, tiltX: -0.16, tiltZ: -0.12, colA: c2, colB: fIdx >= 14 ? 0xffffff : c, op: 0.36, spd: -0.26, amp: 0.13, phase: 2.1 },
    ];
    if (fIdx >= 14) {
      ribbonSpecs.push({
        rTop: 0.72, rBot: 1.25, h: 1.65, y: 1.38, tiltX: 0.08, tiltZ: -0.14, colA: 0xffe57f, colB: 0x67e8f9, op: 0.32, spd: 0.38, amp: 0.15, phase: 4.2,
      });
    }
    for (let idx = 0; idx < ribbonSpecs.length; idx++) {
      const sp = ribbonSpecs[idx];
      const mat = createOrganicFlowRibbonMaterial(sp.colA, sp.colB, sp.op, sp.spd, sp.phase, sp.amp);
      const geo = new THREE.CylinderGeometry(sp.rTop, sp.rBot, sp.h, 36, 8, true);
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.y = sp.y;
      mesh.rotation.set(sp.tiltX, idx * 1.4, sp.tiltZ);
      rig.fashAuraGroup.add(mesh);
      silkRibbons.push({ mesh, mat, tiltX: sp.tiltX, tiltZ: sp.tiltZ, rotY: idx * 1.4, spin: idx % 2 === 0 ? 0.35 : -0.28 });
    }

    // Rising billowing ethereal energy plumes & drifting motes (zero sharp geometric lines)
    interface RisingPlume {
      sprite: THREE.Sprite;
      mat: THREE.SpriteMaterial;
      phase: number;
      rad: number;
      speed: number;
      maxH: number;
      baseScale: number;
      angleOff: number;
    }
    const plumes: RisingPlume[] = [];
    const plumeCount = fIdx >= 14 ? 18 : fIdx >= 13 ? 15 : 12;
    for (let k = 0; k < plumeCount; k++) {
      const isMote = k % 3 === 2;
      const mat = new THREE.SpriteMaterial({
        map: isMote ? wispTex : flameTex,
        color: k % 3 === 0 ? c : k % 3 === 1 ? c2 : 0xffffff,
        transparent: true,
        opacity: 0.45,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      });
      const sp = new THREE.Sprite(mat);
      const baseScale = isMote ? 0.24 + (fIdx - 12) * 0.03 : 0.44 + (fIdx - 12) * 0.06;
      sp.scale.set(isMote ? baseScale : baseScale * 0.72, isMote ? baseScale : baseScale * 1.35, 1);
      rig.fashAuraGroup.add(sp);
      plumes.push({
        sprite: sp,
        mat,
        phase: k / plumeCount,
        rad: 0.72 + (k % 4) * 0.22,
        speed: 0.32 + (k % 3) * 0.09,
        maxH: 2.1 + (k % 3) * 0.35,
        baseScale,
        angleOff: (k / plumeCount) * Math.PI * 2,
      });
    }

    // Soft floating spirit-fire wisps for T14-T15 (replaces sharp crystal octahedrons + stiff rings)
    const spiritWisps: { grp: THREE.Group; core: THREE.Sprite; trail: THREE.Sprite }[] = [];
    if (fIdx >= 13) {
      for (let k = 0; k < 4; k++) {
        const wGrp = new THREE.Group();
        const core = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: wispTex,
            color: k % 2 === 0 ? 0xffffff : c2,
            transparent: true,
            opacity: 0.78,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        core.scale.setScalar(0.34);
        const trail = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: flameTex,
            color: k % 2 === 0 ? c : c2,
            transparent: true,
            opacity: 0.56,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        trail.scale.set(0.32, 0.54, 1);
        trail.position.y = 0.08;
        wGrp.add(trail, core);
        rig.fashAuraGroup.add(wGrp);
        spiritWisps.push({ grp: wGrp, core, trail });
      }
    }

    rig.fashAuraUpdaters.push((t) => {
      groundMistA.rotation.z = t * 0.28;
      groundMistA.scale.setScalar(1 + Math.sin(t * 1.7) * 0.05);
      (groundMistA.material as THREE.MeshBasicMaterial).opacity = 0.38 + (fIdx - 12) * 0.05 + Math.sin(t * 2.1) * 0.06;
      groundMistB.rotation.z = -t * 0.4;
      groundMistB.scale.setScalar(1 + Math.cos(t * 2.0) * 0.06);
      (groundMistB.material as THREE.MeshBasicMaterial).opacity = 0.34 + (fIdx - 12) * 0.04 + Math.cos(t * 2.3) * 0.06;

      for (let i = 0; i < silkRibbons.length; i++) {
        const sr = silkRibbons[i];
        sr.mat.uniforms.uTime.value = t;
        sr.mesh.rotation.y = sr.rotY + t * sr.spin;
        sr.mesh.rotation.x = sr.tiltX + Math.sin(t * 1.2 + i) * 0.05;
        sr.mesh.rotation.z = sr.tiltZ + Math.cos(t * 1.1 + i) * 0.05;
      }

      for (let k = 0; k < plumes.length; k++) {
        const pl = plumes[k];
        const prog = (t * pl.speed + pl.phase) % 1;
        const life = Math.sin(prog * Math.PI);
        const swirlA = pl.angleOff + t * 0.85 + prog * 1.35;
        const r = pl.rad * (1.06 - prog * 0.26) + Math.sin(t * 2.4 + k) * 0.06;
        pl.sprite.position.set(Math.cos(swirlA) * r, 0.16 + prog * pl.maxH, Math.sin(swirlA) * r);
        pl.mat.opacity = life * (0.42 + (fIdx - 12) * 0.06);
        const sc = 0.65 + life * 0.55;
        if (k % 3 === 2) {
          pl.sprite.scale.setScalar(pl.baseScale * sc);
        } else {
          pl.sprite.scale.set(pl.baseScale * 0.72 * sc, pl.baseScale * 1.38 * sc, 1);
        }
      }

      for (let k = 0; k < spiritWisps.length; k++) {
        const sw = spiritWisps[k];
        const a = (k / 4) * Math.PI * 2 + t * 1.1;
        const rad = (fIdx >= 14 ? 1.06 : 0.96) + Math.sin(t * 1.8 + k) * 0.12;
        sw.grp.position.set(
          Math.cos(a) * rad,
          1.52 + Math.sin(t * 2.2 + k * 1.55) * 0.28,
          Math.sin(a) * rad
        );
        const glowPulse = 0.85 + Math.sin(t * 3.8 + k) * 0.2;
        sw.core.scale.setScalar(0.32 * glowPulse);
        sw.trail.scale.set(0.3 * glowPulse, 0.52 * glowPulse, 1);
        sw.trail.material.opacity = 0.36 + (Math.sin(t * 3.2 + k) * 0.5 + 0.5) * 0.28;
      }
    });
  } else {
    const rotBoost = Math.min(6, fIdx) * 0.22;
    const r1 = new THREE.Mesh(new THREE.RingGeometry(1.12, 1.24, 48), addMat(c, 0.45));
    r1.rotation.x = -Math.PI / 2;
    r1.position.y = 0.14;
    const r2 = new THREE.Mesh(new THREE.RingGeometry(1.52, 1.58, 48), addMat(c2, 0.36));
    r2.rotation.x = -Math.PI / 2;
    r2.position.y = 0.15;
    rig.fashAuraGroup.add(r1, r2);

    let hexLoop: THREE.LineLoop | null = null;
    if (fIdx >= 5) {
      const hexPts: THREE.Vector3[] = [];
      const sides = fIdx >= 11 ? 8 : 6;
      for (let h = 0; h < sides; h++) {
        const a = (h / sides) * Math.PI * 2;
        hexPts.push(new THREE.Vector3(Math.cos(a) * 1.48, 0.16, Math.sin(a) * 1.48));
      }
      hexLoop = new THREE.LineLoop(
        new THREE.BufferGeometry().setFromPoints(hexPts),
        new THREE.LineBasicMaterial({ color: c2, transparent: true, opacity: 0.44, blending: THREE.AdditiveBlending })
      );
      rig.fashAuraGroup.add(hexLoop);
    }

    rig.fashAuraUpdaters.push((t) => {
      r1.rotation.z = t * (0.7 + rotBoost);
      r2.rotation.z = -t * (0.95 + rotBoost * 0.8);
      (r1.material as THREE.MeshBasicMaterial).opacity = 0.34 + Math.sin(t * 2.6) * 0.12;
      if (hexLoop) {
        hexLoop.rotation.y = t * 0.55;
        (hexLoop.material as THREE.LineBasicMaterial).opacity = 0.3 + Math.cos(t * 2.2) * 0.12;
      }
    });

    if (fIdx >= 2) {
      const orbs: THREE.Sprite[] = [];
      const count = Math.min(8, Math.max(3, Math.floor(fIdx * 0.7)));
      const orbScale = 0.28 + Math.min(0.24, fIdx * 0.016);
      for (let k = 0; k < count; k++) {
        const o = new THREE.Sprite(
          new THREE.SpriteMaterial({
            map: wispTex,
            color: k % 2 ? c2 : c,
            transparent: true,
            opacity: 0.72,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          })
        );
        o.scale.setScalar(orbScale);
        rig.fashAuraGroup.add(o);
        orbs.push(o);
      }

      rig.fashAuraUpdaters.push((t) => {
        orbs.forEach((o, k) => {
          const a = (k / count) * 6.283 + t * (1.15 + Math.min(5, fIdx) * 0.12) * (k % 2 ? -1 : 1);
          const rad = 0.82 + (k % 3) * 0.16;
          o.position.set(
            Math.cos(a) * rad,
            0.75 + (k / count) * 1.55 + Math.sin(t * 2.4 + k) * 0.14,
            Math.sin(a) * rad
          );
          o.material.opacity = 0.48 + Math.sin(t * 3.8 + k) * 0.24;
        });
      });
    }
  }

  // Sculpted Multi-Part Class-Distinct Wings (T5+ scaling dramatically through T15!)
  if (fIdx >= 4) {
    const wingCount = fIdx >= 14 ? 8 : fIdx >= 13 ? 7 : fIdx >= 12 ? 6 : fIdx >= 8 ? 5 : 4;
    const wingScale = 0.82 + (fIdx - 4) * 0.062 + (fIdx >= 12 ? (fIdx - 11) * 0.055 : 0);
    const wings: { w: THREE.Group; sg: number; plumes: THREE.Mesh[] }[] = [];

    const sculptedFeatherGeo = makeBeveledPlateGeo(
      isAssn
        ? [
            [0, 0],
            [0.09, 0.34],
            [0.14, 0.92],
            [0.02, 1.48],
            [-0.06, 0.72],
            [-0.08, 0.2],
          ]
        : [
            [0, 0],
            [0.14, 0.28],
            [0.18, 0.75],
            [0.05, 1.25],
            [0, 1.42],
            [-0.08, 0.88],
            [-0.12, 0.3],
          ],
      0.018,
      0.008,
      0.006
    );

    [-1, 1].forEach((sg) => {
      const w = new THREE.Group();
      w.position.set(sg * 0.18, 1.58, -0.26);
      const plumes: THREE.Mesh[] = [];

      // Articulated metallic wing shoulder harness & hinge
      const clasp = new THREE.Mesh(
        makeBeveledPlateGeo([[-0.08, 0.1], [0.08, 0.1], [0.05, -0.1], [-0.05, -0.1]], 0.04, 0.01, 0.01),
        isAssn ? fTierMat : fTrimMat
      );
      w.add(clasp);

      for (let k = 0; k < wingCount; k++) {
        const lenMult = (1.2 - k * 0.115) * wingScale;
        const widMult = (0.98 - k * 0.06) * wingScale;
        const featherMat =
          k % 2 === 0
            ? isAssn
              ? fTierMat
              : fTrimMat
            : new THREE.MeshPhysicalMaterial({
                color: isAssn ? 0x160b26 : c,
                emissive: isAssn ? c2 : c,
                emissiveIntensity: (isAssn ? 0.38 : 0.58) + tierFactor * 0.48,
                roughness: isAssn ? 0.22 : 0.12,
                metalness: isAssn ? 0.62 : 0.48,
                clearcoat: 1.0,
                transparent: true,
                opacity: isAssn ? 0.92 : isMage ? 0.78 : 0.88,
              });
        const feather = new THREE.Mesh(sculptedFeatherGeo, featherMat);
        feather.scale.set(widMult, lenMult, 1);
        feather.position.set(sg * k * 0.062, 0.08 - k * 0.068, -k * (isAssn ? 0.032 : 0.022));
        feather.rotation.z = -sg * ((isAssn ? 0.52 : fIdx >= 13 ? 0.34 : 0.45) + k * 0.21);
        feather.rotation.x = -0.14 - k * 0.022;
        feather.rotation.y = sg * ((isAssn ? 0.13 : 0.09) * k);
        w.add(feather);
      }

      // Wing Root Gem for T13+
      if (fIdx >= 12) {
        const wingGem = new THREE.Mesh(new THREE.OctahedronGeometry(0.082, 0), fGemMat);
        wingGem.scale.set(0.9, 1.35, 0.9);
        wingGem.position.set(sg * 0.05, 0.05, 0.045);
        w.add(wingGem);
      }

      // Luminous wing aura: soft feather plumes for T13-T15, sculpted blades for T10-T12
      const wingMotes: { sp: THREE.Sprite; baseOp: number; phase: number; baseScale: number }[] = [];
      if (fIdx >= 9 && fIdx < 12) {
        const plumeCount = 3;
        for (let m = 0; m < plumeCount; m++) {
          const glowBlade = new THREE.Mesh(
            sculptedFeatherGeo,
            addMat(m % 2 === 1 ? 0xffffff : m === 0 ? c : c2, 0.46)
          );
          glowBlade.scale.set(0.76 * wingScale, (0.92 - m * 0.1) * wingScale, 0.72);
          glowBlade.position.set(sg * (0.04 + m * 0.048), -0.02 - m * 0.065, 0.03);
          glowBlade.rotation.z = -sg * (0.54 + m * 0.23);
          w.add(glowBlade);
          plumes.push(glowBlade);
        }
      } else if (fIdx >= 12) {
        const flameTex = getSoftFlameWispTexture();
        const moteCount = fIdx >= 14 ? 6 : 5;
        for (let m = 0; m < moteCount; m++) {
          const baseOp = fIdx >= 13 ? 0.46 : 0.38;
          const spMat = new THREE.SpriteMaterial({
            map: flameTex,
            color: m % 2 === 0 ? c : c2,
            transparent: true,
            opacity: baseOp,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
          });
          const sp = new THREE.Sprite(spMat);
          const sc = (0.48 - m * 0.04) * wingScale;
          sp.scale.set(sc * 0.9, sc * 1.35, 1);
          sp.position.set(sg * (0.28 + m * 0.19) * wingScale, (0.52 - m * 0.14) * wingScale, 0.05);
          w.add(sp);
          wingMotes.push({ sp, baseOp, phase: m * 0.85, baseScale: sc });
        }
      }

      rig.fashAuraGroup.add(w);
      wings.push({ w, sg, plumes });
      if (wingMotes.length > 0) {
        rig.fashAuraUpdaters.push((t) => {
          for (let m = 0; m < wingMotes.length; m++) {
            const wm = wingMotes[m];
            const wave = Math.sin(t * 3.1 + wm.phase);
            wm.sp.material.opacity = wm.baseOp * (0.72 + 0.28 * wave);
            const s = wm.baseScale * (0.92 + 0.14 * wave);
            wm.sp.scale.set(s * 0.9, s * 1.38, 1);
          }
        });
      }
    });

    rig.fashAuraUpdaters.push((t) => {
      wings.forEach(({ w, sg, plumes }) => {
        w.rotation.y = sg * (0.4 + Math.sin(t * 2.5) * 0.15);
        w.rotation.x = 0.07 + Math.cos(t * 2.5) * 0.06;
        for (let m = 0; m < plumes.length; m++) {
          (plumes[m].material as THREE.MeshBasicMaterial).opacity =
            0.38 + Math.sin(t * 4.0 + m * 0.8) * 0.14;
        }
      });
    });
  }
}

// ==================== REALISTIC ARTICULATED ANIMATION ENGINE ====================
const DAMP_RATE = 14;

export function animateCharacterRig(rig: CharacterRig, inp: CharacterAnimInput) {
  const { dt, elapsed } = inp;
  const damp = (cur: number, target: number, lambda = DAMP_RATE) => THREE.MathUtils.damp(cur, target, lambda, dt);

  let hipsX = 0;
  let hipsY = 1.02;
  let hipsRotY = 0;
  let spineRotX = 0;
  let spineRotY = 0;
  let spineRotZ = 0;
  let headRotX = 0;
  let headRotY = 0;

  let thighLX = 0;
  let shinLX = 0;
  let footLX = 0;
  let thighRX = 0;
  let shinRX = 0;
  let footRX = 0;

  let armLX = 0;
  let armLZ = 0.16;
  let forearmLX = -0.25;
  let armRX = 0;
  let armRZ = -0.16;
  let forearmRX = -0.25;

  let weaponRX = Math.PI / 2 + 0.08;
  let weaponRY = 0;
  let weaponRZ = 0;
  let weaponLX = Math.PI / 2 + 0.08;
  let shieldRotX = 0.06;
  let shieldRotY = -Math.PI * 0.5 + 0.28;

  if (inp.isDead) {
    hipsY = 0.42;
    spineRotX = 1.05;
    headRotX = 0.35;
    thighLX = -1.15;
    shinLX = 1.95;
    thighRX = -1.25;
    shinRX = 1.85;
    armLX = 0.5;
    armRX = 0.45;
    armLZ = 0.45;
    armRZ = -0.45;
  } else if (inp.evading) {
    if (rig.classId === 'mage') {
      hipsY = 1.18 + Math.sin(elapsed * 20) * 0.04;
      spineRotX = -0.22;
      headRotX = 0.16;
      thighLX = 0.35;
      shinLX = 0.35;
      thighRX = 0.25;
      shinRX = 0.45;
      armLX = -0.4;
      armRX = -0.4;
      armLZ = 0.72;
      armRZ = -0.72;
      weaponRX = 0.15;
    } else if (rig.classId === 'assassin') {
      // Shadow ninja dash: low torso, arms swept back, twin blades reverse-gripped pointing behind
      hipsY = 0.72;
      spineRotX = 0.74;
      headRotX = -0.52;
      thighLX = -0.9;
      shinLX = 1.05;
      thighRX = 0.82;
      shinRX = 0.45;
      armLX = 1.26;
      armRX = 1.26;
      armLZ = 0.38;
      armRZ = -0.38;
      forearmLX = -0.14;
      forearmRX = -0.14;
      weaponLX = -2.68;
      weaponRX = -2.68;
    } else {
      hipsY = 0.86;
      spineRotX = 0.46;
      spineRotY = -0.32;
      headRotX = -0.3;
      thighLX = -0.72;
      shinLX = 0.82;
      thighRX = 0.65;
      shinRX = 0.5;
      armLX = -1.05;
      armLZ = 0.28;
      forearmLX = -1.05;
      shieldRotY = -Math.PI * 0.5 + 0.96;
      armRX = 0.85;
      forearmRX = -0.45;
      weaponRX = Math.PI / 2 + 0.22;
    }
  } else if (inp.moving) {
    const p = inp.walkPhase;
    const sp = Math.min(1.3, Math.max(0.4, inp.speedRatio));
    if (rig.classId === 'mage') {
      hipsY = 1.08 + Math.sin(p * 2) * 0.035;
      hipsRotY = Math.sin(p) * 0.08;
      spineRotX = 0.08 * sp;
      spineRotY = -Math.sin(p) * 0.09;
      headRotX = -0.05;
      thighLX = Math.sin(p) * 0.48;
      thighRX = -Math.sin(p) * 0.48;
      shinLX = Math.max(0.08, -Math.cos(p) * 0.65);
      shinRX = Math.max(0.08, Math.cos(p) * 0.65);
      armLX = -0.45 - Math.sin(p) * 0.2;
      armLZ = 0.25;
      forearmLX = -0.75;
      armRX = -0.58 + Math.sin(p) * 0.16;
      armRZ = -0.22;
      forearmRX = -0.45;
      weaponRX = 0.45;
    } else if (rig.classId === 'assassin') {
      // Authentic Shinobi Naruto sprint: deep forward lean, arms swept behind back, reverse-grip blades trailing
      hipsY = 0.84 + Math.abs(Math.cos(p)) * 0.045 * sp - 0.03;
      hipsRotY = Math.sin(p) * 0.12;
      spineRotX = 0.58 * sp;
      spineRotY = -Math.sin(p) * 0.14;
      headRotX = -0.44;
      thighLX = Math.sin(p) * 0.84;
      thighRX = -Math.sin(p) * 0.84;
      shinLX = Math.max(0.1, -Math.cos(p) * 1.1);
      shinRX = Math.max(0.1, Math.cos(p) * 1.1);
      armLX = 1.24 + Math.sin(p) * 0.08;
      armRX = 1.24 - Math.sin(p) * 0.08;
      armLZ = 0.34;
      armRZ = -0.34;
      forearmLX = -0.14;
      forearmRX = -0.14;
      weaponLX = -2.65;
      weaponRX = -2.65;
    } else {
      // Swordsman heroic march with natural sword grip angled cleanly beside/ahead of hip
      hipsY = 1.02 + Math.abs(Math.cos(p)) * 0.065 * sp - 0.04;
      hipsRotY = Math.sin(p) * 0.12;
      spineRotX = 0.14 * sp;
      spineRotY = -Math.sin(p) * 0.14;
      headRotX = -spineRotX * 0.65;
      thighLX = Math.sin(p) * 0.62;
      thighRX = -Math.sin(p) * 0.62;
      shinLX = Math.max(0.05, -Math.cos(p) * 0.95);
      shinRX = Math.max(0.05, Math.cos(p) * 0.95);
      footLX = Math.sin(p) * 0.28;
      footRX = -Math.sin(p) * 0.28;
      armLX = -0.22 - Math.sin(p) * 0.26;
      armLZ = -0.14;
      armRX = Math.sin(p) * 0.34 - 0.12;
      armRZ = -0.22;
      forearmLX = -0.62 - Math.max(0, -Math.sin(p)) * 0.26;
      forearmRX = -0.42;
      weaponRX = Math.PI / 2 + 0.2;
      weaponRY = -0.14;
      shieldRotY = -Math.PI * 0.5 + 0.32;
    }
  } else {
    // Class-distinct realistic idle breathing + expressive 3-second natural idle cycle
    const breath = Math.sin(elapsed * 2.1);
    const idleDur = inp.idleDuration ?? 0;
    const idleBlend = Math.max(0, Math.min(1, (idleDur - 2.75) / 0.85));
    const idleCycle = (idleDur - 2.75) * 0.68;
    const sway = Math.sin(idleCycle);
    const shift = Math.sin(idleCycle * 0.5);
    const lookAround = Math.sin(idleCycle * 0.85) * 0.26 + Math.sin(idleCycle * 1.9) * 0.08;
    // Periodic natural gesture peak (subtle weapon check / grimoire glance / stretch)
    const gestureWindow = Math.max(0, Math.sin(idleCycle * 0.72));

    hipsY = 1.02 + breath * 0.015;
    hipsX = shift * 0.04 * idleBlend;
    hipsRotY = sway * 0.09 * idleBlend;
    spineRotX = breath * 0.025 + (rig.classId === 'assassin' ? 0.08 : 0) - gestureWindow * 0.04 * idleBlend;
    spineRotZ = -shift * 0.045 * idleBlend;
    headRotY = Math.sin(elapsed * 0.7) * 0.07 + lookAround * idleBlend;
    headRotX = (Math.sin(idleCycle * 1.15) * 0.06 - gestureWindow * 0.05) * idleBlend;

    if (rig.classId === 'swordsman') {
      thighLX = -0.08 + Math.max(0, shift) * 0.08 * idleBlend;
      thighRX = 0.1 - Math.max(0, -shift) * 0.08 * idleBlend;
      shinLX = 0.12 + Math.max(0, shift) * 0.1 * idleBlend;
      shinRX = 0.08 + Math.max(0, -shift) * 0.1 * idleBlend;
      armLX = -0.14 + sway * 0.05 * idleBlend;
      armLZ = -0.12 - gestureWindow * 0.04 * idleBlend;
      forearmLX = -0.58 - gestureWindow * 0.14 * idleBlend;
      shieldRotY = -Math.PI * 0.5 + 0.34 + gestureWindow * 0.18 * idleBlend;
      // Natural hero sword guard + periodic edge inspection lift after 3s idle
      armRX = -0.18 + breath * 0.03 - gestureWindow * 0.38 * idleBlend;
      armRZ = -0.22 - gestureWindow * 0.08 * idleBlend;
      forearmRX = -0.44 - gestureWindow * 0.34 * idleBlend;
      weaponRX = Math.PI / 2 + 0.08 - gestureWindow * 0.22 * idleBlend;
      weaponRY = -0.12 - sway * 0.08 * idleBlend;
    } else if (rig.classId === 'mage') {
      hipsY += Math.sin(elapsed * 1.8) * 0.022 + Math.sin(idleCycle * 0.9) * 0.025 * idleBlend;
      armLX = -0.35 - gestureWindow * 0.24 * idleBlend;
      armLZ = 0.28 + sway * 0.06 * idleBlend;
      forearmLX = -0.78 + breath * 0.04 - gestureWindow * 0.2 * idleBlend;
      armRX = -0.42 + sway * 0.07 * idleBlend;
      armRZ = -0.24 - gestureWindow * 0.08 * idleBlend;
      forearmRX = -0.65 - gestureWindow * 0.12 * idleBlend;
      weaponRX = 0.35 + sway * 0.09 * idleBlend;
    } else {
      // Assassin idle: low crouching shinobi stance, right blade hidden behind back, left blade reverse-grip guard
      hipsY = 0.89 + breath * 0.015 + sway * 0.012 * idleBlend;
      hipsRotY = 0.34 + sway * 0.08 * idleBlend;
      spineRotX = 0.22 + breath * 0.025;
      spineRotY = -0.26 - sway * 0.08 * idleBlend;
      thighLX = -0.34 + shift * 0.05 * idleBlend;
      shinLX = 0.56;
      thighRX = 0.26 - shift * 0.05 * idleBlend;
      shinRX = 0.44;
      armLX = -0.34 + sway * 0.06 * idleBlend;
      armLZ = 0.24;
      forearmLX = -0.82;
      armRX = 0.92 - gestureWindow * 0.18 * idleBlend;
      armRZ = -0.34;
      forearmRX = -0.22;
      weaponLX = -0.52;
      weaponRX = -2.42 - gestureWindow * 0.16 * idleBlend;
    }
  }

  // Hit-recoil overlay
  if (inp.hitTimer > 0 && !inp.isDead) {
    const k = Math.sin((inp.hitTimer / 0.2) * Math.PI);
    spineRotX -= 0.35 * k;
    headRotX -= 0.25 * k;
  }

  // 3-Hit Class-Specific Basic Attack Combo Overlay
  if (inp.attackTimer > 0 && !inp.isDead) {
    const dur = Math.max(0.12, inp.attackDuration);
    const k = 1 - inp.attackTimer / dur;
    const whip =
      k < 0.2
        ? -Math.sin((k / 0.2) * Math.PI * 0.5) * 0.16
        : k < 0.62
        ? THREE.MathUtils.smoothstep((k - 0.2) / 0.42, 0, 1) * 1.06
        : 1.06 - (k - 0.62) * 0.15;
    const swing = Math.sin(k * Math.PI);
    const step = inp.comboStep % 3;

    if (rig.classId === 'swordsman') {
      if (step === 0) {
        hipsRotY = THREE.MathUtils.lerp(-0.18, 0.28, whip);
        spineRotY = THREE.MathUtils.lerp(-0.65, 0.85, whip);
        spineRotX += 0.22 * swing;
        thighLX = -0.18 * swing;
        thighRX = 0.22 * swing;
        armLX = -0.52;
        armLZ = -0.18;
        forearmLX = -0.82;
        armRX = -1.16;
        armRZ = THREE.MathUtils.lerp(-1.08, 0.68, whip);
        forearmRX = -0.24;
        weaponRX = Math.PI / 2 + 0.14;
        weaponRY = -0.22;
      } else if (step === 1) {
        hipsRotY = THREE.MathUtils.lerp(0.22, -0.24, whip);
        spineRotY = THREE.MathUtils.lerp(0.75, -0.75, whip);
        spineRotX += 0.24 * swing;
        thighLX = 0.2 * swing;
        thighRX = -0.18 * swing;
        armLX = -0.76;
        armLZ = 0.06;
        forearmLX = -0.92;
        shieldRotY = -Math.PI * 0.5 + 0.56;
        armRX = -1.28 + whip * 0.58;
        armRZ = THREE.MathUtils.lerp(0.74, -0.98, whip);
        forearmRX = -0.2;
        weaponRX = Math.PI / 2 + 0.18;
        weaponRY = 0.22;
      } else {
        hipsY += Math.sin(k * Math.PI) * 0.12;
        spineRotX += THREE.MathUtils.lerp(-0.42, 0.62, whip);
        armRX = THREE.MathUtils.lerp(-2.55, -0.2, whip);
        armLX = THREE.MathUtils.lerp(-0.92, -0.5, whip);
        armLZ = -0.16;
        forearmRX = -0.16;
        forearmLX = -0.92;
        shieldRotY = -Math.PI * 0.5 + 0.45;
        weaponRX = Math.PI / 2 + 0.12 + swing * 0.35;
      }
    } else if (rig.classId === 'mage') {
      if (step === 0) {
        spineRotY = -0.28 * swing;
        armRX = -1.52 * swing - 0.28;
        forearmRX = -0.18;
        weaponRX = 0.2 + swing * 0.82;
      } else if (step === 1) {
        spineRotY = 0.34 * swing;
        armLX = -1.62 * swing - 0.22;
        forearmLX = -0.22;
      } else {
        hipsY += 0.08 * swing;
        spineRotX -= 0.2 * swing;
        armRX = -1.95 * swing - 0.28;
        armLX = -1.65 * swing - 0.2;
        forearmRX = -0.12;
        forearmLX = -0.15;
        weaponRX = 0.12;
      }
    } else {
      if (step === 0) {
        hipsRotY = 0.28 * swing;
        spineRotY = 0.72 * swing;
        spineRotX += 0.3 * swing;
        armLX = -1.65 * swing;
        forearmLX = -0.3;
        armRX = 0.92;
        forearmRX = -0.22;
        weaponLX = -0.48;
        weaponRX = -2.42;
      } else if (step === 1) {
        spineRotX += 0.36 * swing;
        armLX = -1.42 * swing;
        armRX = -1.42 * swing;
        armLZ = THREE.MathUtils.lerp(0.92, -0.4, whip);
        armRZ = THREE.MathUtils.lerp(-0.92, 0.4, whip);
        weaponLX = -0.48;
        weaponRX = -0.48;
      } else {
        hipsRotY = k * Math.PI * 2;
        spineRotX += 0.28;
        armLX = -1.28;
        armRX = -1.28;
        armLZ = 0.85;
        armRZ = -0.85;
        weaponLX = -0.42;
        weaponRX = -0.42;
      }
    }
  }

  // Class-Distinct Skill Cast Pose Overlay
  if (inp.skillTimer > 0 && !inp.isDead) {
    const dur = Math.max(0.15, inp.skillDuration);
    const k = 1 - inp.skillTimer / dur;
    const p = Math.sin(k * Math.PI);

    if (rig.classId === 'mage') {
      switch (inp.skillAnim) {
        case 'spin':
        case 'flurry':
          hipsY = 1.24 + p * 0.12;
          hipsRotY = (elapsed * 14) % (Math.PI * 2);
          spineRotX = -0.18;
          armRX = -2.3;
          armLX = -1.9;
          armRZ = -0.55;
          armLZ = 0.55;
          weaponRX = -0.35;
          break;
        case 'overhead':
          hipsY = 1.22 + p * 0.16;
          spineRotX = -0.32 * p;
          headRotX = -0.28 * p;
          armRX = -2.75 * p - 0.2;
          armLX = -2.45 * p - 0.2;
          armRZ = -0.25;
          armLZ = 0.25;
          weaponRX = 0.1;
          break;
        case 'thrust':
          hipsY = 1.1;
          spineRotY = -0.45 * p;
          armRX = -1.62;
          forearmRX = 0;
          armLX = -1.1;
          forearmLX = -0.4;
          weaponRX = Math.PI / 2 - 0.15;
          break;
        case 'guard':
          hipsY = 1.26;
          spineRotX = -0.06;
          armLX = -0.85;
          armRX = -0.85;
          armLZ = 0.85;
          armRZ = -0.85;
          forearmLX = -1.1;
          forearmRX = -1.1;
          break;
        case 'dash':
          hipsY = 1.25;
          spineRotX = 0.25;
          armLX = 0.65;
          armRX = 0.65;
          armLZ = 0.65;
          armRZ = -0.65;
          break;
        case 'radiance':
          hipsY = 1.42 + p * 0.16;
          spineRotX = -0.22 * p;
          headRotX = -0.18 * p;
          armRX = -1.75;
          armLX = -1.75;
          armRZ = -1.15 * p - 0.3;
          armLZ = 1.15 * p + 0.3;
          weaponRX = -0.15;
          break;
        case 'tempest':
          hipsY = 1.34 + Math.sin(k * Math.PI * 2) * 0.08;
          hipsRotY = (elapsed * 12) % (Math.PI * 2);
          spineRotX = -0.14;
          armRX = -2.45;
          armLX = -1.65;
          armRZ = -0.7;
          armLZ = 0.7;
          weaponRX = 0.05;
          break;
        case 'cataclysm':
          hipsY = 1.45 + (k < 0.55 ? k * 0.35 : (1 - k) * 0.35);
          spineRotX = THREE.MathUtils.lerp(-0.48, 0.36, k);
          headRotX = THREE.MathUtils.lerp(-0.35, 0.15, k);
          armRX = THREE.MathUtils.lerp(-2.85, -0.55, k);
          armLX = THREE.MathUtils.lerp(-2.65, -0.45, k);
          armRZ = -0.25;
          armLZ = 0.25;
          weaponRX = THREE.MathUtils.lerp(0.1, 1.35, k);
          break;
        default:
          hipsY = 1.14;
          spineRotX = -0.16 * p;
          spineRotY = THREE.MathUtils.lerp(-0.4, 0.4, k);
          armRX = -1.85 * p - 0.25;
          armLX = -1.45 * p - 0.2;
          weaponRX = 0.25 + p * 0.55;
          break;
      }
    } else if (rig.classId === 'assassin') {
      switch (inp.skillAnim) {
        case 'spin':
        case 'flurry':
          hipsY = 0.86;
          hipsRotY = (elapsed * 30) % (Math.PI * 2);
          spineRotX = 0.45;
          armRX = -1.25;
          armLX = -1.25;
          armRZ = -0.98;
          armLZ = 0.98;
          weaponRX = -0.42;
          weaponLX = -0.42;
          break;
        case 'overhead':
          hipsY = 1.05 + p * 0.42;
          spineRotX = THREE.MathUtils.lerp(-0.45, 0.65, k);
          armRX = -2.2 + k * 1.4;
          armLX = -2.2 + k * 1.4;
          armRZ = THREE.MathUtils.lerp(-0.8, 0.4, k);
          armLZ = THREE.MathUtils.lerp(0.8, -0.4, k);
          weaponRX = -0.48;
          weaponLX = -0.48;
          break;
        case 'thrust':
          hipsY = 0.78;
          spineRotX = 0.55 * p;
          spineRotY = 0.45 * p;
          armRX = -1.48;
          armLX = -1.38;
          forearmRX = -0.1;
          forearmLX = -0.1;
          thighLX = -0.65 * p;
          thighRX = 0.6 * p;
          weaponRX = -0.45;
          weaponLX = -0.45;
          break;
        case 'guard':
          hipsY = 0.82;
          spineRotX = 0.22;
          armLX = -1.25;
          armRX = -1.25;
          armLZ = -0.55;
          armRZ = 0.55;
          forearmLX = -0.95;
          forearmRX = -0.95;
          weaponRX = -0.35;
          weaponLX = -0.35;
          break;
        case 'dash':
          hipsY = 0.72;
          spineRotX = 0.75;
          armRX = 1.28;
          armLX = 1.28;
          forearmRX = -0.14;
          forearmLX = -0.14;
          weaponRX = -2.68;
          weaponLX = -2.68;
          break;
        case 'radiance':
          hipsY = 1.18 + p * 0.52;
          spineRotX = THREE.MathUtils.lerp(-0.55, 0.78, k);
          armRX = -2.35 + k * 1.65;
          armLX = -2.35 + k * 1.65;
          armRZ = THREE.MathUtils.lerp(-1.1, 0.55, k);
          armLZ = THREE.MathUtils.lerp(1.1, -0.55, k);
          weaponRX = -0.5;
          weaponLX = -0.5;
          break;
        case 'tempest':
          hipsY = 0.86;
          hipsRotY = (elapsed * 34) % (Math.PI * 2);
          spineRotX = 0.48;
          armRX = -1.32;
          armLX = -1.32;
          armRZ = -1.15;
          armLZ = 1.15;
          weaponRX = -0.45;
          weaponLX = -0.45;
          break;
        case 'cataclysm':
          hipsY = k < 0.4 ? 0.68 : 0.96 + Math.sin((k - 0.4) * Math.PI) * 0.35;
          spineRotX = k < 0.4 ? 0.65 : THREE.MathUtils.lerp(0.65, -0.15, (k - 0.4) / 0.6);
          spineRotY = THREE.MathUtils.lerp(-0.9, 1.1, k);
          armRX = THREE.MathUtils.lerp(0.95, -2.15, k);
          armLX = THREE.MathUtils.lerp(0.95, -2.15, k);
          armRZ = THREE.MathUtils.lerp(0.4, -1.2, k);
          armLZ = THREE.MathUtils.lerp(-0.4, 1.2, k);
          weaponRX = -0.48;
          weaponLX = -0.48;
          break;
        default:
          hipsY = 0.88;
          spineRotX = 0.34;
          spineRotY = THREE.MathUtils.lerp(-0.75, 0.85, k);
          armLX = -1.52 * p;
          armRX = 0.92;
          armLZ = THREE.MathUtils.lerp(0.95, -0.45, k);
          armRZ = -0.34;
          weaponLX = -0.48;
          weaponRX = -2.42;
          break;
      }
    } else {
      switch (inp.skillAnim) {
        case 'spin':
        case 'flurry':
          hipsRotY = (elapsed * 22) % (Math.PI * 2);
          spineRotX = 0.22;
          armRX = -1.45;
          armLX = -0.82;
          armRZ = -0.85;
          armLZ = -0.18;
          forearmLX = -0.85;
          weaponRX = Math.PI / 2 + 0.12;
          break;
        case 'overhead':
          spineRotX = THREE.MathUtils.lerp(-0.42, 0.55, k);
          armRX = THREE.MathUtils.lerp(-2.75, -0.32, k);
          armLX = THREE.MathUtils.lerp(-0.95, -0.45, k);
          armLZ = -0.18;
          forearmRX = -0.15;
          forearmLX = -0.9;
          shieldRotY = -Math.PI * 0.5 + 0.45;
          weaponRX = Math.PI / 2 + 0.18;
          break;
        case 'thrust':
          spineRotX = 0.38 * p;
          spineRotY = -0.55 * p;
          armRX = -1.55;
          forearmRX = 0;
          armLX = -0.75;
          armLZ = -0.16;
          forearmLX = -0.95;
          weaponRX = Math.PI / 2 + 0.38;
          thighLX = -0.45 * p;
          thighRX = 0.45 * p;
          break;
        case 'guard':
          hipsY -= 0.08 * p;
          armLX = -1.12;
          armRX = -0.95;
          armLZ = 0.36;
          armRZ = -0.25;
          forearmLX = -1.12;
          forearmRX = -0.75;
          shieldRotX = -0.06;
          shieldRotY = -Math.PI * 0.5 + 0.98;
          weaponRX = Math.PI / 2 + 0.1;
          break;
        case 'cast':
          spineRotX = -0.18 * p;
          armRX = -2.3 * p - 0.2;
          armLX = -0.95 * p;
          armLZ = -0.16;
          forearmRX = -0.15;
          forearmLX = -0.85;
          weaponRX = Math.PI / 2;
          break;
        case 'dash':
          hipsY = 0.84;
          spineRotX = 0.56;
          armRX = 0.9;
          armLX = -1.25;
          armLZ = 0.28;
          forearmLX = -1.05;
          shieldRotY = -Math.PI * 0.5 + 0.96;
          weaponRX = Math.PI / 2 + 0.25;
          break;
        case 'radiance':
          hipsY = 1.18 + p * 0.42;
          spineRotX = THREE.MathUtils.lerp(-0.35, 0.45, k);
          spineRotY = THREE.MathUtils.lerp(-0.7, 0.75, k);
          armRX = THREE.MathUtils.lerp(-2.4, -0.5, k);
          armLX = -0.95;
          armRZ = THREE.MathUtils.lerp(-1.05, 0.65, k);
          armLZ = -0.24;
          forearmLX = -0.82;
          weaponRX = Math.PI / 2 + 0.2;
          break;
        case 'tempest':
          hipsY = 0.98;
          hipsRotY = (elapsed * 26) % (Math.PI * 2);
          spineRotX = 0.28;
          armRX = -1.52;
          armLX = -1.02;
          armRZ = -1.05;
          armLZ = -0.22;
          forearmLX = -0.9;
          weaponRX = Math.PI / 2 + 0.22;
          break;
        case 'cataclysm':
          // Knight leaps up high raising shield, then slams shield down hard onto the ground!
          hipsY =
            k < 0.45
              ? 1.06 + Math.sin((k / 0.45) * Math.PI * 0.5) * 1.45
              : THREE.MathUtils.lerp(2.45, 0.78, (k - 0.45) / 0.55);
          spineRotX = k < 0.45 ? -0.45 : THREE.MathUtils.lerp(-0.45, 0.78, (k - 0.45) / 0.55);
          headRotX = k < 0.45 ? -0.35 : 0.22;
          armRX = k < 0.45 ? -0.25 : 0.65;
          armLX = k < 0.45 ? -2.35 : THREE.MathUtils.lerp(-2.35, -0.58, (k - 0.45) / 0.55);
          armLZ = 0.18;
          forearmRX = -0.25;
          forearmLX = k < 0.45 ? -0.4 : -0.78;
          shieldRotY = k < 0.45 ? -Math.PI * 0.15 : 0.12;
          shieldRotX = k < 0.45 ? -0.35 : 0.72;
          weaponRX = Math.PI / 2 + 0.25;
          break;
        default:
          spineRotY = THREE.MathUtils.lerp(-0.65, 0.85, k);
          armRX = -1.35;
          armLX = -0.62;
          armLZ = -0.18;
          forearmLX = -0.84;
          armRZ = THREE.MathUtils.lerp(-0.95, 0.65, k);
          weaponRX = Math.PI / 2 + 0.16;
          break;
      }
    }
  }

  const fast = 22;
  rig.hips.position.x = damp(rig.hips.position.x, hipsX, 12);
  rig.hips.position.y = damp(rig.hips.position.y, hipsY, 16);
  if (
    inp.skillTimer > 0 &&
    (inp.skillAnim === 'spin' || inp.skillAnim === 'flurry' || inp.skillAnim === 'tempest')
  ) {
    rig.hips.rotation.y = hipsRotY;
  } else {
    const curY = rig.hips.rotation.y;
    const diffY = ((hipsRotY - curY + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
    rig.hips.rotation.y = curY + diffY * (1 - Math.exp(-fast * Math.min(0.05, dt)));
  }
  rig.spine.rotation.x = damp(rig.spine.rotation.x, spineRotX, fast);
  rig.spine.rotation.y = damp(rig.spine.rotation.y, spineRotY, fast);
  rig.spine.rotation.z = damp(rig.spine.rotation.z, spineRotZ, fast);
  rig.head.rotation.x = damp(rig.head.rotation.x, headRotX, 12);
  rig.head.rotation.y = damp(rig.head.rotation.y, headRotY, 10);

  rig.thighL.rotation.x = damp(rig.thighL.rotation.x, thighLX, fast);
  rig.shinL.rotation.x = damp(rig.shinL.rotation.x, shinLX, fast);
  rig.footL.rotation.x = damp(rig.footL.rotation.x, footLX, fast);
  rig.thighR.rotation.x = damp(rig.thighR.rotation.x, thighRX, fast);
  rig.shinR.rotation.x = damp(rig.shinR.rotation.x, shinRX, fast);
  rig.footR.rotation.x = damp(rig.footR.rotation.x, footRX, fast);

  rig.armL.rotation.x = damp(rig.armL.rotation.x, armLX, fast);
  rig.armL.rotation.z = damp(rig.armL.rotation.z, armLZ, fast);
  rig.forearmL.rotation.x = damp(rig.forearmL.rotation.x, forearmLX, fast);

  rig.armR.rotation.x = damp(rig.armR.rotation.x, armRX, fast);
  rig.armR.rotation.z = damp(rig.armR.rotation.z, armRZ, fast);
  rig.forearmR.rotation.x = damp(rig.forearmR.rotation.x, forearmRX, fast);

  rig.weaponR.rotation.x = damp(rig.weaponR.rotation.x, weaponRX, fast);
  rig.weaponR.rotation.y = damp(rig.weaponR.rotation.y, weaponRY, fast);
  rig.weaponR.rotation.z = damp(rig.weaponR.rotation.z, weaponRZ, fast);
  rig.weaponL.rotation.x = damp(rig.weaponL.rotation.x, weaponLX, fast);
  if (rig.shieldPivot) {
    rig.shieldPivot.rotation.x = damp(rig.shieldPivot.rotation.x, shieldRotX, fast);
    rig.shieldPivot.rotation.y = damp(rig.shieldPivot.rotation.y, shieldRotY, fast);
  }

  const capeLift = inp.evading ? 0.95 : inp.moving ? 0.55 * Math.min(1.2, inp.speedRatio) : 0.14;
  rig.capeTop.rotation.x = damp(rig.capeTop.rotation.x, capeLift + Math.sin(elapsed * 4.2) * 0.06, 10);
  rig.capeMid.rotation.x = damp(rig.capeMid.rotation.x, capeLift * 0.35 + Math.sin(elapsed * 4.2 - 0.8) * 0.12, 10);

  if (rig.staffOrb) {
    const spinSpd = inp.attackTimer > 0 || inp.skillTimer > 0 ? 9 : 2.2;
    rig.staffOrb.rotation.y += dt * spinSpd;
    rig.staffOrb.position.y = 1.74 + Math.sin(elapsed * 3.5) * 0.03;
  }
  if (rig.staffRing) {
    rig.staffRing.rotation.z += dt * 3.5;
  }
  if (rig.mageHalo) {
    rig.mageHalo.rotation.z = elapsed * 0.8;
    rig.mageHalo.position.y = 0.42 + Math.sin(elapsed * 2.2) * 0.04;
  }

  for (let i = 0; i < rig.fashAuraUpdaters.length; i++) {
    rig.fashAuraUpdaters[i](elapsed, dt);
  }
  for (let i = 0; i < rig.weaponAuraUpdaters.length; i++) {
    rig.weaponAuraUpdaters[i](elapsed, dt);
  }
}
