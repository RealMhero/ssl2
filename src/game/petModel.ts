import * as THREE from 'three';
import type { PetClassTier } from './types';

export interface PetDragonRig {
  root: THREE.Group;
  bodyGroup: THREE.Group;
  neckGroup: THREE.Group;
  headGroup: THREE.Group;
  jawGroup: THREE.Group;
  wingL: THREE.Group;
  wingR: THREE.Group;
  wingOuterL: THREE.Group;
  wingOuterR: THREE.Group;
  wingLowerL?: THREE.Group;
  wingLowerR?: THREE.Group;
  tailGroup: THREE.Group;
  tailSeg2: THREE.Group;
  tailSeg3: THREE.Group;
  halo?: THREE.Mesh;
  auraRing: THREE.Mesh;
  tier: PetClassTier;
  dispose: () => void;
}

interface TierPalette {
  scaleHex: string;
  scaleDarkHex: string;
  bellyHex: string;
  wingHex: string;
  wingVeinHex: string;
  hornHex: string;
  glowHex: string;
  eyeHex: string;
  gemHex: string;
  scaleMetal: number;
  scaleRough: number;
}

const TIER_PALETTES: Record<PetClassTier, TierPalette> = {
  1: {
    scaleHex: '#10b981',
    scaleDarkHex: '#065f46',
    bellyHex: '#d1fae5',
    wingHex: '#34d399',
    wingVeinHex: '#064e3b',
    hornHex: '#fef08a',
    glowHex: '#6ee7b7',
    eyeHex: '#fbbf24',
    gemHex: '#34d399',
    scaleMetal: 0.18,
    scaleRough: 0.42,
  },
  2: {
    scaleHex: '#2563eb',
    scaleDarkHex: '#1e3a8a',
    bellyHex: '#dbeafe',
    wingHex: '#38bdf8',
    wingVeinHex: '#0c4a6e',
    hornHex: '#e0f2fe',
    glowHex: '#60a5fa',
    eyeHex: '#38bdf8',
    gemHex: '#60a5fa',
    scaleMetal: 0.36,
    scaleRough: 0.34,
  },
  3: {
    scaleHex: '#f59e0b',
    scaleDarkHex: '#92400e',
    bellyHex: '#fef3c7',
    wingHex: '#f43f5e',
    wingVeinHex: '#fbbf24',
    hornHex: '#fde047',
    glowHex: '#fbbf24',
    eyeHex: '#ef4444',
    gemHex: '#ff2e55',
    scaleMetal: 0.56,
    scaleRough: 0.25,
  },
};

const sharedScaleTexCache = new Map<PetClassTier, THREE.CanvasTexture>();
const sharedWingTexCache = new Map<PetClassTier, THREE.CanvasTexture>();
let sharedScaleBumpTex: THREE.CanvasTexture | null = null;
let sharedShadowDiscTex: THREE.CanvasTexture | null = null;

function getScaleBumpTexture(): THREE.CanvasTexture {
  if (sharedScaleBumpTex) return sharedScaleBumpTex;
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#606060';
  ctx.fillRect(0, 0, 128, 128);

  const cols = 8;
  const rows = 8;
  const cw = 128 / cols;
  const rh = 128 / rows;
  for (let r = 0; r < rows + 1; r++) {
    const ox = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const cx = col * cw + ox;
      const cy = r * rh;
      const g = ctx.createRadialGradient(cx, cy - rh * 0.12, 1, cx, cy, cw * 0.65);
      g.addColorStop(0, '#f2f2f2');
      g.addColorStop(0.62, '#a8a8a8');
      g.addColorStop(1, '#323232');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.52, rh * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  sharedScaleBumpTex = tex;
  return tex;
}

function getScaleColorTexture(tier: PetClassTier): THREE.CanvasTexture {
  const cached = sharedScaleTexCache.get(tier);
  if (cached) return cached;
  const pal = TIER_PALETTES[tier];
  const c = document.createElement('canvas');
  c.width = 128;
  c.height = 128;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = pal.scaleDarkHex;
  ctx.fillRect(0, 0, 128, 128);

  const cols = 8;
  const rows = 8;
  const cw = 128 / cols;
  const rh = 128 / rows;
  for (let r = 0; r < rows + 1; r++) {
    const ox = (r % 2) * (cw * 0.5);
    for (let col = -1; col <= cols; col++) {
      const cx = col * cw + ox;
      const cy = r * rh;
      const g = ctx.createRadialGradient(cx, cy - rh * 0.14, 1, cx, cy, cw * 0.64);
      g.addColorStop(0, pal.bellyHex);
      g.addColorStop(0.28, pal.scaleHex);
      g.addColorStop(0.85, pal.scaleDarkHex);
      g.addColorStop(1, '#090d16');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.ellipse(cx, cy, cw * 0.52, rh * 0.58, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(3, 3);
  sharedScaleTexCache.set(tier, tex);
  return tex;
}

function getWingMembraneTexture(tier: PetClassTier): THREE.CanvasTexture {
  const cached = sharedWingTexCache.get(tier);
  if (cached) return cached;
  const pal = TIER_PALETTES[tier];
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 192;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 256, 192);
  grad.addColorStop(0, pal.scaleDarkHex);
  grad.addColorStop(0.45, pal.wingHex);
  grad.addColorStop(1, pal.glowHex);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 192);

  // Fine organic capillary veins across the leather membrane
  ctx.strokeStyle = pal.wingVeinHex;
  ctx.globalAlpha = tier === 3 ? 0.55 : 0.4;
  ctx.lineWidth = 2.2;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    ctx.moveTo(12, 16 + i * 10);
    ctx.quadraticCurveTo(95 + i * 14, 48 + i * 20, 245, 34 + i * 28);
    ctx.stroke();

    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(90 + i * 12, 42 + i * 16);
    ctx.lineTo(135 + i * 14, 80 + i * 18);
    ctx.stroke();
    ctx.lineWidth = 2.2;
  }

  // Tier 3 glowing arcane rune filigree near trailing tips
  if (tier === 3) {
    ctx.globalAlpha = 0.72;
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 1.6;
    for (let k = 0; k < 4; k++) {
      ctx.beginPath();
      ctx.arc(165 + k * 18, 95 + k * 16, 8, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  sharedWingTexCache.set(tier, tex);
  return tex;
}

function getContactShadowTexture(): THREE.CanvasTexture {
  if (sharedShadowDiscTex) return sharedShadowDiscTex;
  const c = document.createElement('canvas');
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext('2d')!;
  const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
  g.addColorStop(0, 'rgba(0,0,0,0.62)');
  g.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  g.addColorStop(1, 'rgba(0,0,0,0)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  sharedShadowDiscTex = tex;
  return tex;
}

function createCurvedHorn(
  side: -1 | 1,
  len: number,
  radius: number,
  mat: THREE.Material,
  ridgeMat: THREE.Material,
  sweepY = 1.0
): THREE.Group {
  const grp = new THREE.Group();
  const pts = [
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(side * len * 0.2, len * 0.42 * sweepY, -len * 0.25),
    new THREE.Vector3(side * len * 0.34, len * 0.82 * sweepY, -len * 0.72),
    new THREE.Vector3(side * len * 0.22, len * 1.06 * sweepY, -len * 1.12),
  ];
  const curve = new THREE.CatmullRomCurve3(pts);

  // Tapered multi-ring horn along curve
  const segs = 12;
  const tubeGeo = new THREE.TubeGeometry(curve, segs, radius, 8, false);
  const posAttr = tubeGeo.attributes.position;
  const v = new THREE.Vector3();
  const cPt = new THREE.Vector3();
  const radial = new THREE.Vector3();
  for (let i = 0; i < posAttr.count; i++) {
    const ringIdx = Math.floor(i / 9);
    const t = Math.min(1, ringIdx / segs);
    const taper = Math.pow(1 - t * 0.9, 0.85);
    curve.getPointAt(t, cPt);
    v.fromBufferAttribute(posAttr, i);
    radial.subVectors(v, cPt).multiplyScalar(taper);
    v.copy(cPt).add(radial);
    posAttr.setXYZ(i, v.x, v.y, v.z);
  }
  tubeGeo.computeVertexNormals();
  const hornMesh = new THREE.Mesh(tubeGeo, mat);
  hornMesh.castShadow = true;
  grp.add(hornMesh);

  // Horn keratin rings near base
  for (let r = 0; r < 3; r++) {
    const t = 0.14 + r * 0.16;
    const pt = curve.getPointAt(t);
    const tangent = curve.getTangentAt(t);
    const ring = new THREE.Mesh(
      new THREE.TorusGeometry(radius * (1 - t * 0.55) * 1.04, radius * 0.16, 6, 12),
      ridgeMat
    );
    ring.position.copy(pt);
    ring.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), tangent);
    grp.add(ring);
  }

  return grp;
}

function buildSculptedWingMesh(
  span: number,
  chord: number,
  side: -1 | 1,
  mat: THREE.Material
): THREE.Mesh {
  const shape = new THREE.Shape();
  // Origin at wrist joint, extending outward along +X (scaled by side) & trailing in -Y (mapped to -Z after rotation)
  shape.moveTo(0, 0);
  shape.lineTo(side * span * 0.52, chord * 0.16);
  shape.lineTo(side * span * 1.0, chord * 0.04);
  // Scalloped bat-dragon trailing edges between wing fingers
  shape.quadraticCurveTo(side * span * 0.78, -chord * 0.28, side * span * 0.74, -chord * 0.54);
  shape.quadraticCurveTo(side * span * 0.55, -chord * 0.42, side * span * 0.44, -chord * 0.76);
  shape.quadraticCurveTo(side * span * 0.25, -chord * 0.52, side * span * 0.14, -chord * 0.84);
  shape.quadraticCurveTo(side * span * 0.04, -chord * 0.56, 0, -chord * 0.42);
  shape.closePath();

  const geo = new THREE.ShapeGeometry(shape, 10);
  // Subtle aerodynamic camber curve across the wing membrane
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const u = Math.min(1, Math.abs(x) / Math.max(0.01, span));
    const camber = Math.sin(u * Math.PI) * 0.08 - (y / Math.max(0.01, chord)) * 0.06;
    pos.setZ(i, camber);
  }
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2;
  mesh.castShadow = true;
  return mesh;
}

export function buildPetDragonRig(tier: PetClassTier): PetDragonRig {
  const pal = TIER_PALETTES[tier];
  const root = new THREE.Group();
  const bodyGroup = new THREE.Group();
  root.add(bodyGroup);

  const scaleBody = tier === 3 ? 1.18 : tier === 2 ? 1.04 : 0.88;
  bodyGroup.scale.setScalar(scaleBody);

  const scaleColorTex = getScaleColorTexture(tier);
  const scaleBumpTex = getScaleBumpTexture();
  const wingTex = getWingMembraneTexture(tier);

  const scaleMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: scaleColorTex,
    bumpMap: scaleBumpTex,
    bumpScale: 0.032,
    roughness: pal.scaleRough,
    metalness: pal.scaleMetal,
  });

  const darkScaleMat = new THREE.MeshStandardMaterial({
    color: pal.scaleDarkHex,
    bumpMap: scaleBumpTex,
    bumpScale: 0.025,
    roughness: pal.scaleRough + 0.08,
    metalness: Math.min(0.65, pal.scaleMetal + 0.12),
  });

  const bellyMat = new THREE.MeshStandardMaterial({
    color: pal.bellyHex,
    roughness: 0.56,
    metalness: 0.12,
  });

  const wingMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: wingTex,
    emissive: pal.glowHex,
    emissiveIntensity: tier === 3 ? 0.34 : tier === 2 ? 0.18 : 0.1,
    roughness: 0.36,
    metalness: 0.1,
    clearcoat: 0.25,
    clearcoatRoughness: 0.35,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.92,
  });

  const hornMat = new THREE.MeshStandardMaterial({
    color: pal.hornHex,
    emissive: tier === 3 ? '#b45309' : '#000000',
    emissiveIntensity: tier === 3 ? 0.35 : 0,
    roughness: 0.26,
    metalness: tier === 3 ? 0.55 : 0.35,
  });

  const fangMat = new THREE.MeshStandardMaterial({
    color: '#f8fafc',
    roughness: 0.22,
    metalness: 0.1,
  });

  const glowGemMat = new THREE.MeshStandardMaterial({
    color: pal.gemHex,
    emissive: pal.glowHex,
    emissiveIntensity: tier === 3 ? 1.55 : 1.0,
    roughness: 0.14,
    metalness: 0.2,
  });

  const eyeIrisMat = new THREE.MeshStandardMaterial({
    color: pal.eyeHex,
    emissive: pal.eyeHex,
    emissiveIntensity: 1.35,
    roughness: 0.12,
    metalness: 0.1,
  });
  const darkSocketMat = new THREE.MeshStandardMaterial({
    color: 0x090d16,
    roughness: 0.5,
  });
  const corneaMat = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    roughness: 0.05,
    metalness: 0,
    clearcoat: 1,
    transparent: true,
    opacity: 0.35,
  });

  // ==================== 1. SCULPTED ANATOMICAL TORSO ====================
  // Lathe profile oriented along Z (deep muscular ribcage tapering smoothly into athletic waist/pelvis)
  const torsoPts = [
    new THREE.Vector2(0.01, -0.56),
    new THREE.Vector2(0.18, -0.46),
    new THREE.Vector2(0.27, -0.22),
    new THREE.Vector2(0.32, 0.02),
    new THREE.Vector2(0.39, 0.24),
    new THREE.Vector2(0.35, 0.44),
    new THREE.Vector2(0.22, 0.55),
    new THREE.Vector2(0.01, 0.58),
  ];
  const torsoGeo = new THREE.LatheGeometry(torsoPts, 16);
  torsoGeo.rotateX(Math.PI / 2);
  torsoGeo.scale(0.92, 0.94, 1.08);
  const torso = new THREE.Mesh(torsoGeo, scaleMat);
  torso.position.set(0, 0.56, 0.02);
  torso.castShadow = true;
  bodyGroup.add(torso);

  // Overlapping ventral sternum armor plates along chest & belly
  for (let b = 0; b < 6; b++) {
    const t = b / 5;
    const plateW = 0.24 + Math.sin(t * Math.PI) * 0.12;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(plateW, 0.08, 0.18), bellyMat);
    plate.position.set(0, 0.34 - Math.sin(t * Math.PI) * 0.05 + t * 0.1, 0.38 - b * 0.15);
    plate.rotation.x = 0.25 - t * 0.35;
    bodyGroup.add(plate);
  }

  // Pectoral chest crest / armored keel
  const keel = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.42, 6), bellyMat);
  keel.rotation.x = Math.PI * 0.72;
  keel.position.set(0, 0.44, 0.48);
  bodyGroup.add(keel);

  // Dorsal Spine Vertebrae Fins along back
  const spineCount = tier === 3 ? 6 : tier === 2 ? 5 : 3;
  for (let s = 0; s < spineCount; s++) {
    const t = s / Math.max(1, spineCount - 1);
    const finH = (tier === 3 ? 0.24 : tier === 2 ? 0.17 : 0.12) * (1 - Math.abs(t - 0.35) * 0.4);
    const fin = new THREE.Mesh(new THREE.ConeGeometry(0.05, finH, 4), hornMat);
    fin.scale.set(0.55, 1, 1.4);
    fin.position.set(0, 0.89 - t * 0.14, 0.32 - t * 0.74);
    fin.rotation.x = -0.52;
    bodyGroup.add(fin);
  }

  // ==================== 2. MUSCULAR LIMBS & 3-TOED CLAWED PAWS ====================
  const limbConfigs: { side: -1 | 1; isFront: boolean; x: number; y: number; z: number }[] = [
    { side: -1, isFront: true, x: -0.28, y: 0.44, z: 0.32 },
    { side: 1, isFront: true, x: 0.28, y: 0.44, z: 0.32 },
    { side: -1, isFront: false, x: -0.28, y: 0.46, z: -0.28 },
    { side: 1, isFront: false, x: 0.28, y: 0.46, z: -0.28 },
  ];
  limbConfigs.forEach(({ side, isFront, x, y, z }) => {
    const legGrp = new THREE.Group();
    legGrp.position.set(x, y, z);

    // Shoulder / thigh muscle
    const upper = new THREE.Mesh(
      new THREE.CapsuleGeometry(isFront ? 0.085 : 0.1, 0.16, 4, 8),
      darkScaleMat
    );
    upper.rotation.x = isFront ? 0.45 : -0.55;
    upper.rotation.z = side * 0.22;
    upper.position.set(side * 0.04, -0.1, isFront ? 0.04 : -0.05);
    legGrp.add(upper);

    // Foreleg / shin swept back gracefully in flight posture
    const lower = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.048, 0.22, 8),
      scaleMat
    );
    lower.rotation.x = -0.55;
    lower.position.set(side * 0.06, -0.24, isFront ? -0.02 : -0.12);
    legGrp.add(lower);

    // Three-toed clawed dragon talon foot
    const footPos = new THREE.Vector3(side * 0.06, -0.34, isFront ? 0.03 : -0.06);
    for (let toe = -1; toe <= 1; toe++) {
      const talon = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.095, 5), hornMat);
      talon.rotation.x = Math.PI * 0.56;
      talon.rotation.z = -toe * 0.28;
      talon.position.set(footPos.x + toe * 0.036, footPos.y - 0.02, footPos.z + 0.06);
      legGrp.add(talon);
    }

    bodyGroup.add(legGrp);
  });

  // ==================== 3. S-CURVE ARCHED SERPENTINE NECK ====================
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 0.68, 0.42);
  bodyGroup.add(neckGroup);

  const neckCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, -0.04, -0.06),
    new THREE.Vector3(0, 0.15, 0.1),
    new THREE.Vector3(0, 0.34, 0.18),
    new THREE.Vector3(0, 0.46, 0.26),
  ]);
  const neckGeo = new THREE.TubeGeometry(neckCurve, 10, 0.165, 10, false);
  const nPos = neckGeo.attributes.position;
  const nv = new THREE.Vector3();
  const nc = new THREE.Vector3();
  const nr = new THREE.Vector3();
  for (let i = 0; i < nPos.count; i++) {
    const ring = Math.floor(i / 11);
    const t = Math.min(1, ring / 10);
    const taper = 1.08 - t * 0.3;
    neckCurve.getPointAt(t, nc);
    nv.fromBufferAttribute(nPos, i);
    nr.subVectors(nv, nc).multiplyScalar(taper);
    nv.copy(nc).add(nr);
    nPos.setXYZ(i, nv.x, nv.y, nv.z);
  }
  neckGeo.computeVertexNormals();
  const neckMesh = new THREE.Mesh(neckGeo, scaleMat);
  neckMesh.castShadow = true;
  neckGroup.add(neckMesh);

  // Throat belly scales & neck dorsal spikes
  for (let i = 0; i < 4; i++) {
    const t = 0.2 + i * 0.22;
    const pt = neckCurve.getPointAt(t);
    const throat = new THREE.Mesh(new THREE.BoxGeometry(0.15 - i * 0.015, 0.07, 0.08), bellyMat);
    throat.position.set(pt.x, pt.y - 0.05, pt.z + 0.09);
    throat.rotation.x = -0.35;
    neckGroup.add(throat);

    const nFin = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.12, 4), hornMat);
    nFin.position.set(pt.x, pt.y + 0.1, pt.z - 0.1);
    nFin.rotation.x = -0.85;
    neckGroup.add(nFin);
  }

  // ==================== 4. REALISTIC SCULPTED DRAGON HEAD & FACE ====================
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.47, 0.27);
  neckGroup.add(headGroup);

  // Angular sculpted dragon cranium (wider cheekbones, tapered back)
  const skull = new THREE.Mesh(new THREE.DodecahedronGeometry(0.24, 1), scaleMat);
  skull.scale.set(1.06, 0.86, 1.16);
  skull.castShadow = true;
  headGroup.add(skull);

  // Tapered beveled upper muzzle/snout extending toward +Z
  const muzzleShape = new THREE.Shape();
  muzzleShape.moveTo(-0.15, -0.04);
  muzzleShape.lineTo(0.15, -0.04);
  muzzleShape.lineTo(0.1, 0.1);
  muzzleShape.lineTo(-0.1, 0.1);
  muzzleShape.closePath();
  const muzzleGeo = new THREE.ExtrudeGeometry(muzzleShape, {
    depth: 0.34,
    bevelEnabled: true,
    bevelThickness: 0.035,
    bevelSize: 0.03,
    bevelSegments: 2,
  });
  // Taper muzzle tip narrower along +Z
  const mPos = muzzleGeo.attributes.position;
  for (let i = 0; i < mPos.count; i++) {
    const zVal = mPos.getZ(i);
    const zNorm = Math.max(0, Math.min(1, zVal / 0.38));
    const scaleX = 1 - zNorm * 0.42;
    const scaleY = 1 - zNorm * 0.25;
    mPos.setX(i, mPos.getX(i) * scaleX);
    mPos.setY(i, mPos.getY(i) * scaleY - zNorm * 0.02);
  }
  muzzleGeo.computeVertexNormals();
  const muzzleMesh = new THREE.Mesh(muzzleGeo, scaleMat);
  muzzleMesh.position.set(0, -0.02, 0.12);
  muzzleMesh.castShadow = true;
  headGroup.add(muzzleMesh);

  // Nasal bridge horn & flared nostrils at snout tip
  const nasalHorn = new THREE.Mesh(
    new THREE.ConeGeometry(0.035, tier === 3 ? 0.14 : 0.095, 5),
    hornMat
  );
  nasalHorn.position.set(0, 0.09, 0.42);
  nasalHorn.rotation.x = -0.45;
  headGroup.add(nasalHorn);

  [-1, 1].forEach((side) => {
    const sg = side as -1 | 1;
    // Nostril ridge + dark pit
    const nostrilRim = new THREE.Mesh(new THREE.SphereGeometry(0.026, 7, 6), darkScaleMat);
    nostrilRim.position.set(sg * 0.062, 0.032, 0.44);
    const nostrilPit = new THREE.Mesh(new THREE.SphereGeometry(0.014, 6, 5), darkSocketMat);
    nostrilPit.position.set(sg * 0.068, 0.036, 0.462);
    headGroup.add(nostrilRim, nostrilPit);

    // Superciliary brow ridge (gives noble, fierce dragon gaze)
    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.045, 0.22), darkScaleMat);
    brow.position.set(sg * 0.145, 0.105, 0.16);
    brow.rotation.set(0.18, sg * 0.22, -sg * 0.24);
    headGroup.add(brow);

    // Layered dragon eye: recessed socket, glowing iris, vertical slit pupil, glossy cornea
    const eyeSocket = new THREE.Mesh(new THREE.SphereGeometry(0.066, 10, 8), darkSocketMat);
    eyeSocket.scale.set(0.85, 0.78, 0.95);
    eyeSocket.position.set(sg * 0.15, 0.042, 0.18);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), eyeIrisMat);
    iris.scale.set(0.85, 0.88, 0.92);
    iris.position.set(sg * 0.168, 0.044, 0.2);

    const slitPupil = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.068, 0.024), darkSocketMat);
    slitPupil.position.set(sg * 0.194, 0.044, 0.226);
    slitPupil.rotation.y = sg * 0.42;

    const cornea = new THREE.Mesh(new THREE.SphereGeometry(0.056, 10, 8), corneaMat);
    cornea.position.copy(iris.position);
    headGroup.add(eyeSocket, iris, slitPupil, cornea);

    // Cheek jaw armor spikes & chin barbels
    const cheekSpike = new THREE.Mesh(
      new THREE.ConeGeometry(0.036, tier === 3 ? 0.22 : 0.15, 5),
      hornMat
    );
    cheekSpike.position.set(sg * 0.23, -0.02, -0.02);
    cheekSpike.rotation.set(-0.95, sg * 0.35, -sg * 0.75);
    headGroup.add(cheekSpike);

    // Swept multi-ringed Curved Horns (evolve dramatically per tier)
    const hornLen = tier === 3 ? 0.72 : tier === 2 ? 0.5 : 0.26;
    const hornRad = tier === 3 ? 0.058 : tier === 2 ? 0.045 : 0.034;
    const mainHorn = createCurvedHorn(sg, hornLen, hornRad, hornMat, darkScaleMat, 1.0);
    mainHorn.position.set(sg * 0.13, 0.13, 0.0);
    headGroup.add(mainHorn);

    // Secondary swept lower temple horn & ear frills for Tier 2 & 3
    if (tier >= 2) {
      const subHorn = createCurvedHorn(sg, hornLen * 0.58, hornRad * 0.7, hornMat, darkScaleMat, 0.35);
      subHorn.position.set(sg * 0.18, 0.06, -0.05);
      subHorn.rotation.z = -sg * 0.45;
      headGroup.add(subHorn);

      const earFin = new THREE.Mesh(new THREE.ConeGeometry(0.055, 0.28, 4), wingMat);
      earFin.scale.set(0.35, 1, 1.3);
      earFin.position.set(sg * 0.24, 0.02, -0.14);
      earFin.rotation.set(-1.15, sg * 0.4, -sg * 0.65);
      headGroup.add(earFin);
    }
  });

  // Upper jaw fangs
  [-1, 1].forEach((side) => {
    const sg = side as -1 | 1;
    const fangMain = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.065, 5), fangMat);
    fangMain.rotation.x = Math.PI;
    fangMain.position.set(sg * 0.082, -0.068, 0.39);
    const fangRear = new THREE.Mesh(new THREE.ConeGeometry(0.012, 0.048, 5), fangMat);
    fangRear.rotation.x = Math.PI;
    fangRear.position.set(sg * 0.1, -0.064, 0.29);
    headGroup.add(fangMain, fangRear);
  });

  // Articulated Lower Jaw with lower fangs
  const jawGroup = new THREE.Group();
  jawGroup.position.set(0, -0.075, 0.12);
  headGroup.add(jawGroup);

  const jawGeo = new THREE.BoxGeometry(0.18, 0.065, 0.33);
  const jPos = jawGeo.attributes.position;
  for (let i = 0; i < jPos.count; i++) {
    if (jPos.getZ(i) > 0) {
      jPos.setX(i, jPos.getX(i) * 0.68);
    }
  }
  jawGeo.computeVertexNormals();
  const jawMesh = new THREE.Mesh(jawGeo, bellyMat);
  jawMesh.position.set(0, -0.02, 0.14);
  jawGroup.add(jawMesh);

  [-1, 1].forEach((side) => {
    const sg = side as -1 | 1;
    const lowerFang = new THREE.Mesh(new THREE.ConeGeometry(0.013, 0.052, 5), fangMat);
    lowerFang.position.set(sg * 0.06, 0.032, 0.26);
    jawGroup.add(lowerFang);
  });

  // Forehead gem / Tier 3 Royal Crown Jewel
  if (tier >= 2) {
    const crownGem = new THREE.Mesh(new THREE.OctahedronGeometry(tier === 3 ? 0.075 : 0.045, 0), glowGemMat);
    crownGem.scale.set(0.85, 1.35, 0.65);
    crownGem.position.set(0, tier === 3 ? 0.21 : 0.16, 0.12);
    headGroup.add(crownGem);
  }

  // ==================== 5. ARTICULATED 2-JOINT DRAGON WINGS ====================
  const buildRealisticWing = (side: -1 | 1, scaleMult = 1.0): { shoulder: THREE.Group; outer: THREE.Group } => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * 0.24, 0.77, 0.08);

    const upperLen = (tier === 3 ? 0.56 : tier === 2 ? 0.44 : 0.32) * scaleMult;
    const outerLen = (tier === 3 ? 0.94 : tier === 2 ? 0.72 : 0.5) * scaleMult;
    const chord = (tier === 3 ? 0.88 : tier === 2 ? 0.68 : 0.46) * scaleMult;

    // Shoulder ball + upper wing arm bone reaching out and slightly up/forward
    const armBone = new THREE.Mesh(
      new THREE.CylinderGeometry(0.036 * scaleMult, 0.052 * scaleMult, upperLen, 7),
      darkScaleMat
    );
    armBone.rotation.z = -side * (Math.PI / 2 - 0.16);
    armBone.position.set(side * upperLen * 0.48, 0.08 * scaleMult, 0.02);
    armBone.castShadow = true;
    shoulder.add(armBone);

    // Inner wing membrane connecting shoulder-elbow to torso side
    const innerShape = new THREE.Shape();
    innerShape.moveTo(0, -0.02);
    innerShape.lineTo(side * upperLen * 0.96, 0.08 * scaleMult);
    innerShape.quadraticCurveTo(side * upperLen * 0.62, -chord * 0.42, 0, -chord * 0.46);
    innerShape.closePath();
    const innerGeo = new THREE.ShapeGeometry(innerShape, 6);
    const innerMembrane = new THREE.Mesh(innerGeo, wingMat);
    innerMembrane.rotation.x = -Math.PI / 2;
    innerMembrane.position.set(0, 0.06 * scaleMult, 0);
    shoulder.add(innerMembrane);

    // Outer Wing Articulated Wrist Joint (feathers & lags during wingbeats!)
    const outer = new THREE.Group();
    outer.position.set(side * upperLen * 0.95, 0.15 * scaleMult, 0.02);
    shoulder.add(outer);

    // Wing wrist thumb claw (iconic dragon wing hook!)
    const thumbClaw = new THREE.Mesh(new THREE.ConeGeometry(0.028 * scaleMult, 0.14 * scaleMult, 5), hornMat);
    thumbClaw.rotation.x = Math.PI * 0.32;
    thumbClaw.rotation.z = -side * 0.3;
    thumbClaw.position.set(side * 0.02, 0.05, 0.07);
    outer.add(thumbClaw);

    // Leading edge wing spar bone
    const leadingSpar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.016 * scaleMult, 0.036 * scaleMult, outerLen, 7),
      darkScaleMat
    );
    leadingSpar.rotation.z = -side * (Math.PI / 2 + 0.05);
    leadingSpar.position.set(side * outerLen * 0.48, -0.02, 0.02);
    leadingSpar.castShadow = true;
    outer.add(leadingSpar);

    // 3 radiating phalanx wing fingers supporting scalloped membrane
    const fingerSpecs = [
      { len: outerLen * 0.9, angleY: side * 0.48 },
      { len: outerLen * 0.82, angleY: side * 0.92 },
      { len: outerLen * 0.62, angleY: side * 1.28 },
    ];
    fingerSpecs.forEach((f) => {
      const fMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.01 * scaleMult, 0.022 * scaleMult, f.len, 6),
        darkScaleMat
      );
      fMesh.rotation.z = -side * (Math.PI / 2);
      fMesh.rotation.y = f.angleY;
      const dirX = Math.cos(Math.abs(f.angleY)) * side;
      const dirZ = -Math.sin(Math.abs(f.angleY));
      fMesh.position.set(dirX * f.len * 0.48, -0.01, dirZ * f.len * 0.48);
      outer.add(fMesh);
    });

    // Sculpted scalloped veined membrane
    const outerMembrane = buildSculptedWingMesh(outerLen, chord, side, wingMat);
    outer.add(outerMembrane);

    return { shoulder, outer };
  };

  const builtWingL = buildRealisticWing(-1, 1.0);
  const builtWingR = buildRealisticWing(1, 1.0);
  const wingL = builtWingL.shoulder;
  const wingR = builtWingR.shoulder;
  const wingOuterL = builtWingL.outer;
  const wingOuterR = builtWingR.outer;
  bodyGroup.add(wingL, wingR);

  // Secondary lower dragon pinions for Tier 3 Ancient Dragon (majestic quad-wing silhouette)
  let wingLowerL: THREE.Group | undefined;
  let wingLowerR: THREE.Group | undefined;
  if (tier === 3) {
    const lowL = buildRealisticWing(-1, 0.62);
    const lowR = buildRealisticWing(1, 0.62);
    lowL.shoulder.position.set(-0.22, 0.62, -0.18);
    lowR.shoulder.position.set(0.22, 0.62, -0.18);
    wingLowerL = lowL.shoulder;
    wingLowerR = lowR.shoulder;
    bodyGroup.add(wingLowerL, wingLowerR);
  }

  // ==================== 6. MULTI-SEGMENT ARTICULATED DRAGON TAIL ====================
  const tailGroup = new THREE.Group();
  tailGroup.position.set(0, 0.48, -0.48);
  bodyGroup.add(tailGroup);

  const seg1Mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 0.42, 8), scaleMat);
  seg1Mesh.rotation.x = Math.PI / 2;
  seg1Mesh.position.set(0, 0, -0.18);
  tailGroup.add(seg1Mesh);

  const seg1Fin = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.1, 4), hornMat);
  seg1Fin.rotation.x = -0.6;
  seg1Fin.position.set(0, 0.12, -0.2);
  tailGroup.add(seg1Fin);

  const tailSeg2 = new THREE.Group();
  tailSeg2.position.set(0, 0.01, -0.37);
  tailGroup.add(tailSeg2);

  const seg2Mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.11, 0.44, 8), scaleMat);
  seg2Mesh.rotation.x = Math.PI / 2;
  seg2Mesh.position.set(0, 0, -0.2);
  tailSeg2.add(seg2Mesh);

  const seg2Fin = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.09, 4), hornMat);
  seg2Fin.rotation.x = -0.6;
  seg2Fin.position.set(0, 0.09, -0.22);
  tailSeg2.add(seg2Fin);

  const tailSeg3 = new THREE.Group();
  tailSeg3.position.set(0, 0.01, -0.4);
  tailSeg2.add(tailSeg3);

  const seg3Mesh = new THREE.Mesh(new THREE.CylinderGeometry(0.036, 0.072, 0.4, 8), darkScaleMat);
  seg3Mesh.rotation.x = Math.PI / 2;
  seg3Mesh.position.set(0, 0, -0.18);
  tailSeg3.add(seg3Mesh);

  // Spear spade / glowing dragon crystal tail tip
  const spadeShape = new THREE.Shape();
  spadeShape.moveTo(0, 0);
  spadeShape.lineTo(0.12, -0.1);
  spadeShape.lineTo(0, -0.26);
  spadeShape.lineTo(-0.12, -0.1);
  spadeShape.closePath();
  const spadeGeo = new THREE.ExtrudeGeometry(spadeShape, {
    depth: 0.03,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.01,
    bevelSegments: 1,
  });
  const tailSpade = new THREE.Mesh(spadeGeo, glowGemMat);
  tailSpade.rotation.x = Math.PI / 2;
  tailSpade.position.set(0, 0.02, -0.34);
  tailSeg3.add(tailSpade);

  // ==================== 7. TIER 3 HALO + GROUND CONTACT SHADOW & AURA ====================
  let halo: THREE.Mesh | undefined;
  if (tier === 3) {
    halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.56, 0.035, 8, 36),
      new THREE.MeshBasicMaterial({
        color: 0xfde047,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    halo.position.set(0, 1.32, -0.18);
    bodyGroup.add(halo);
  }

  // Ground contact shadow disc anchored flush to terrain y=0.025 inside root
  const shadowDisc = new THREE.Mesh(
    new THREE.PlaneGeometry(1.55 * scaleBody, 1.55 * scaleBody),
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      opacity: 0.85,
      depthWrite: false,
    })
  );
  shadowDisc.rotation.x = -Math.PI / 2;
  shadowDisc.position.y = 0.025;
  root.add(shadowDisc);

  // Grounded luminous rune ring anchored at y=0.045 inside root
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(0.46 * scaleBody, 0.62 * scaleBody, 32),
    new THREE.MeshBasicMaterial({
      color: pal.glowHex,
      transparent: true,
      opacity: tier === 3 ? 0.68 : tier === 2 ? 0.45 : 0.28,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.045;
  root.add(auraRing);

  return {
    root,
    bodyGroup,
    neckGroup,
    headGroup,
    jawGroup,
    wingL,
    wingR,
    wingOuterL,
    wingOuterR,
    wingLowerL,
    wingLowerR,
    tailGroup,
    tailSeg2,
    tailSeg3,
    halo,
    auraRing,
    tier,
    dispose: () => {
      root.traverse((obj) => {
        const mesh = obj as THREE.Mesh & {
          geometry?: THREE.BufferGeometry;
          material?: THREE.Material | THREE.Material[];
        };
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          if (Array.isArray(mesh.material)) mesh.material.forEach((m) => m.dispose());
          else mesh.material.dispose();
        }
      });
    },
  };
}

export function animatePetDragonRig(
  rig: PetDragonRig,
  elapsed: number,
  isMoving: boolean,
  fetchingDrop: boolean
) {
  const hoverFreq = fetchingDrop ? 7.6 : isMoving ? 5.6 : 3.4;
  const wingAmp = fetchingDrop ? 0.62 : isMoving ? 0.48 : 0.34;
  const bobHeight = (fetchingDrop ? 0.44 : 0.56) + Math.sin(elapsed * hoverFreq) * 0.11;

  // Hover body vertically inside grounded root (contact shadow & auraRing stay flush on terrain!)
  rig.bodyGroup.position.y = bobHeight;
  rig.bodyGroup.rotation.x = fetchingDrop ? 0.26 : isMoving ? 0.14 : Math.sin(elapsed * 2.2) * 0.04;
  rig.bodyGroup.rotation.z = isMoving ? Math.sin(elapsed * 3.1) * 0.06 : 0;

  // Expressive head & neck counter-balance + breathing jaw
  rig.neckGroup.rotation.x = (fetchingDrop ? 0.18 : isMoving ? 0.08 : 0) + Math.sin(elapsed * 2.4) * 0.05;
  rig.headGroup.rotation.x = -rig.bodyGroup.rotation.x * 0.55 + Math.sin(elapsed * 2.6) * 0.07;
  rig.headGroup.rotation.y = Math.sin(elapsed * 1.45) * 0.14;
  rig.jawGroup.rotation.x = (fetchingDrop ? 0.24 : 0.1) + Math.max(0, Math.sin(elapsed * 3.0)) * 0.08;

  // Primary wingbeat + aerodynamic secondary outer wingtip feathering lag
  const flapPhase = elapsed * hoverFreq;
  const flap = Math.sin(flapPhase) * wingAmp;
  const outerLag = Math.sin(flapPhase - 0.75) * (wingAmp * 0.72);

  rig.wingL.rotation.z = flap + 0.18;
  rig.wingR.rotation.z = -flap - 0.18;
  rig.wingL.rotation.y = Math.cos(flapPhase) * 0.12 - 0.1;
  rig.wingR.rotation.y = -Math.cos(flapPhase) * 0.12 + 0.1;

  rig.wingOuterL.rotation.z = outerLag - 0.12;
  rig.wingOuterR.rotation.z = -outerLag + 0.12;

  if (rig.wingLowerL && rig.wingLowerR) {
    const lowFlap = Math.sin(flapPhase - 0.55) * (wingAmp * 0.8);
    rig.wingLowerL.rotation.z = lowFlap + 0.08;
    rig.wingLowerR.rotation.z = -lowFlap - 0.08;
  }

  // Traveling wave across 3-segment dragon tail
  const tailFreq = fetchingDrop ? 8.5 : isMoving ? 6.0 : 3.6;
  rig.tailGroup.rotation.y = Math.sin(elapsed * tailFreq) * 0.22;
  rig.tailGroup.rotation.x = Math.cos(elapsed * tailFreq * 0.8) * 0.08 - 0.05;
  rig.tailSeg2.rotation.y = Math.sin(elapsed * tailFreq - 0.85) * 0.26;
  rig.tailSeg3.rotation.y = Math.sin(elapsed * tailFreq - 1.7) * 0.32;

  if (rig.halo) {
    rig.halo.rotation.z = elapsed * 1.4;
    rig.halo.rotation.x = Math.sin(elapsed * 1.8) * 0.18;
  }
  rig.auraRing.rotation.z = -elapsed * 0.9;
}
