import * as THREE from 'three';

export interface BiomeBuildInput {
  combatIdx: number; // 0..9 (MAPS[1..10])
  mapG: THREE.Group;
  barkTex: THREE.CanvasTexture;
  waterTex: THREE.CanvasTexture;
  ponds: [number, number, number][];
  camps: { x: number; z: number }[];
  lair: { x: number; z: number };
  hAt: (x: number, z: number) => number;
  rng: () => number;
  isSoftwareGl: boolean;
}

type PropPart = [THREE.BufferGeometry, THREE.Material, number, number?, number?];

function placeInstancedGroup(
  mapG: THREE.Group,
  parts: PropPart[],
  positions: [number, number, number, number][],
  hAt: (x: number, z: number) => number,
  isSoftwareGl: boolean,
  tintFn?: (idx: number, col: THREE.Color) => void
) {
  if (!positions.length) return;
  const dummy = new THREE.Object3D();
  const c = new THREE.Color();
  for (const [geo, mat, yo, ox = 0, oz = 0] of parts) {
    const im = new THREE.InstancedMesh(geo, mat, positions.length);
    positions.forEach(([px, pz, sc, rot], idx) => {
      const rx = px + (ox * Math.cos(rot) - oz * Math.sin(rot)) * sc;
      const rz = pz + (ox * Math.sin(rot) + oz * Math.cos(rot)) * sc;
      dummy.position.set(rx, hAt(px, pz) + yo * sc, rz);
      dummy.rotation.set(0, rot, 0);
      dummy.scale.setScalar(sc);
      dummy.updateMatrix();
      im.setMatrixAt(idx, dummy.matrix);
      if (tintFn) {
        tintFn(idx, c);
        im.setColorAt(idx, c);
      }
    });
    if (tintFn && im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    im.castShadow = !isSoftwareGl;
    im.receiveShadow = true;
    mapG.add(im);
  }
}

function sampleClearPositions(
  count: number,
  minR: number,
  maxR: number,
  camps: { x: number; z: number }[],
  lair: { x: number; z: number },
  ponds: [number, number, number][],
  rng: () => number,
  minScale = 0.8,
  spanScale = 0.95
): [number, number, number, number][] {
  const out: [number, number, number, number][] = [];
  for (let k = 0; k < count; k++) {
    const a = rng() * 6.283;
    const r = minR + Math.sqrt(rng()) * (maxR - minR);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    const sc = minScale + rng() * spanScale;
    const rot = rng() * 6.283;
    const nearCamp = camps.some((c) => Math.hypot(x - c.x, z - c.z) < 5.5);
    const nearLair = Math.hypot(x - lair.x, z - lair.z) < 8.5;
    const nearPond = ponds.some((p) => Math.hypot(x - p[0], z - p[1]) < p[2] + 2.2);
    if (!nearCamp && !nearLair && !nearPond) {
      out.push([x, z, sc, rot]);
    }
  }
  return out;
}

export function getBiomeShoreColor(combatIdx: number): number {
  switch (combatIdx) {
    case 2: // Blazing Desert oasis
      return 0xd6b87c;
    case 3: // Snow mountain glacier
      return 0xbfdcf0;
    case 4: // Inferno volcano magma rim
      return 0x5c2314;
    case 5: // Toxic swamp mire
      return 0x354d2b;
    case 7: // Crystal realm
      return 0x4b3f75;
    case 9: // Demon realm
      return 0x3c1b30;
    case 10: // Dragon graveyard
      return 0x594e3f;
    case 11: // Fallen celestial sanctuary
      return 0xd6ccb6;
    case 12: // Eternal abyss
      return 0x3b0b1c;
    case 14: // Ancient Dragon Valley
      return 0x26445e;
    case 15: // Eternal Celestial Throne
      return 0xc9b478;
    default:
      return 0x8e7d62;
  }
}

export function buildBiomeEnvironment(input: BiomeBuildInput) {
  const { combatIdx, mapG, barkTex, waterTex, ponds, camps, lair, hAt, rng, isSoftwareGl } = input;

  // 1. Realistic Biome Water / Lava / Ice / Toxic Pools + Shoreline Ring Stones
  const isLava = combatIdx === 4;
  const isToxic = combatIdx === 5;
  const isIce = combatIdx === 3;
  const isCrystal = combatIdx === 7 || combatIdx === 14;
  const isDemon = combatIdx === 9 || combatIdx === 12;
  const isCelestial = combatIdx === 11 || combatIdx === 15;

  const poolColor = isLava
    ? 0xff4510
    : isToxic
    ? 0x45d64a
    : isIce
    ? 0x9ce3ff
    : combatIdx === 14
    ? 0x38bdf8
    : isCrystal
    ? 0x5be8ff
    : combatIdx === 15
    ? 0xfde047
    : isCelestial
    ? 0xfff0b3
    : isDemon
    ? 0x8f1d4e
    : 0x2682d4;
  const poolEmissive = isLava
    ? 0xff3b00
    : isToxic
    ? 0x1e6b24
    : combatIdx === 14
    ? 0x0284c7
    : isCrystal
    ? 0x155e8a
    : combatIdx === 15
    ? 0xb45309
    : isCelestial
    ? 0x8a6d20
    : isDemon
    ? 0x4a0b26
    : 0x0a2540;
  const poolMat = new THREE.MeshStandardMaterial({
    color: poolColor,
    map: waterTex,
    emissive: poolEmissive,
    emissiveIntensity: isLava ? 1.45 : isToxic ? 0.65 : isCrystal || isDemon || combatIdx >= 14 ? 0.62 : 0.15,
    roughness: isIce ? 0.08 : isLava ? 0.4 : 0.12,
    metalness: isIce ? 0.3 : isLava ? 0.1 : 0.5,
    transparent: !isLava && !isIce,
    opacity: isLava || isIce ? 1 : 0.84,
  });

  const shoreStoneMat = new THREE.MeshStandardMaterial({
    color: isLava ? 0x271e22 : isIce ? 0x9ab4c7 : 0x6f7785,
    roughness: 0.88,
    metalness: 0.06,
  });

  ponds.forEach((o) => {
    const w = new THREE.Mesh(new THREE.CircleGeometry(o[2] * 0.96, 40), poolMat);
    w.rotation.x = -Math.PI / 2;
    w.position.set(o[0], -0.1, o[1]);
    w.receiveShadow = true;
    mapG.add(w);

    // Shoreline boulders around each pond rim
    const shoreCount = Math.max(8, Math.round(o[2] * 1.1));
    const shorePos: [number, number, number, number][] = [];
    for (let s = 0; s < shoreCount; s++) {
      const ang = (s / shoreCount) * Math.PI * 2 + rng() * 0.25;
      const rad = o[2] * (0.86 + rng() * 0.12);
      shorePos.push([o[0] + Math.cos(ang) * rad, o[1] + Math.sin(ang) * rad, 0.45 + rng() * 0.65, rng() * 6.28]);
    }
    placeInstancedGroup(
      mapG,
      [[new THREE.DodecahedronGeometry(0.75, 1), shoreStoneMat, 0.25]],
      shorePos,
      hAt,
      isSoftwareGl
    );
  });

  // 2. Shared Materials
  const trunkMat = new THREE.MeshStandardMaterial({
    map: barkTex,
    bumpMap: barkTex,
    bumpScale: 0.045,
    roughness: 0.88,
    metalness: 0.03,
  });
  const charredMat = new THREE.MeshStandardMaterial({ color: 0x241d1c, roughness: 0.94, metalness: 0.05 });
  const darkStoneMat = new THREE.MeshStandardMaterial({ color: 0x3b4254, roughness: 0.86, metalness: 0.12 });

  // 3. Biome-Specific Trees, Flora & Architectural Landmarks
  const primaryPos = sampleClearPositions(165, 13, 114, camps, lair, ponds, rng, 0.8, 0.95);
  const accentPos = sampleClearPositions(44, 15, 108, camps, lair, ponds, rng, 0.75, 0.7);

  if (combatIdx === 0) {
    // ทุ่งหญ้าเริ่มต้น: Lush multi-sphere oak canopies + colorful wildflowers + trail rocks
    const oakLeafA = new THREE.MeshStandardMaterial({ color: 0x368c3a, roughness: 0.78 });
    const oakLeafB = new THREE.MeshStandardMaterial({ color: 0x62cc4c, roughness: 0.72 });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.24, 0.42, 2.4, 9), trunkMat, 1.15],
        [new THREE.DodecahedronGeometry(1.45, 1), oakLeafA, 2.75, 0, 0],
        [new THREE.DodecahedronGeometry(1.1, 1), oakLeafB, 3.65, 0.35, 0.2],
        [new THREE.DodecahedronGeometry(1.0, 1), oakLeafA, 2.95, -0.55, -0.35],
      ],
      primaryPos,
      hAt,
      isSoftwareGl,
      (i, c) => c.setHSL(0.28 + (i % 5) * 0.015, 0.55, 0.48 + (i % 3) * 0.06)
    );
    // Wildflowers & moss boulders
    const flowerPos = sampleClearPositions(180, 9, 106, camps, lair, ponds, rng, 0.6, 0.65);
    const flowerMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.65 });
    placeInstancedGroup(
      mapG,
      [[new THREE.OctahedronGeometry(0.24, 0), flowerMat, 0.24]],
      flowerPos,
      hAt,
      isSoftwareGl,
      (i, c) => c.setHex([0xffdf4d, 0xff80b5, 0xffffff, 0x88e1ff][i % 4])
    );
  } else if (combatIdx === 1) {
    // ป่าลึกต้องสาป (🌲 ประตูสู่ป่า): Towering dark pines + glowing spirit mushrooms + mossy monoliths
    const deepPineA = new THREE.MeshStandardMaterial({ color: 0x193826, roughness: 0.84 });
    const deepPineB = new THREE.MeshStandardMaterial({ color: 0x28593a, roughness: 0.76 });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.26, 0.46, 3.2, 10), trunkMat, 1.5],
        [new THREE.ConeGeometry(1.85, 2.5, 10), deepPineA, 3.2],
        [new THREE.ConeGeometry(1.45, 2.4, 10), deepPineB, 4.45],
        [new THREE.ConeGeometry(0.95, 2.1, 10), deepPineB, 5.6],
      ],
      primaryPos,
      hAt,
      isSoftwareGl
    );
    // Glowing forest spirit mushrooms
    const mushPos = sampleClearPositions(85, 11, 104, camps, lair, ponds, rng, 0.65, 0.75);
    const mushStem = new THREE.MeshStandardMaterial({ color: 0xd9d2c5, roughness: 0.8 });
    const mushCap = new THREE.MeshStandardMaterial({
      color: 0x62f2ff,
      emissive: 0x3b82f6,
      emissiveIntensity: 1.15,
      roughness: 0.32,
    });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.11, 0.16, 0.6, 7), mushStem, 0.3],
        [new THREE.ConeGeometry(0.46, 0.28, 9), mushCap, 0.65],
      ],
      mushPos,
      hAt,
      isSoftwareGl,
      (i, c) => c.setHex(i % 2 === 0 ? 0x5eeeff : 0xc07dff)
    );
    // Mossy ancient forest monoliths
    const monoMat = new THREE.MeshStandardMaterial({ color: 0x394542, roughness: 0.88 });
    const runeMat = new THREE.MeshStandardMaterial({ color: 0x6ff5ff, emissive: 0x33c8ff, emissiveIntensity: 1.3 });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.BoxGeometry(1.2, 3.6, 0.85), monoMat, 1.75],
        [new THREE.BoxGeometry(0.35, 1.6, 0.92), runeMat, 1.9],
      ],
      accentPos.slice(0, 22),
      hAt,
      isSoftwareGl
    );
  } else if (combatIdx === 2) {
    // ทะเลทรายเพลิง: Multi-arm saguaro cacti + layered sandstone mesas + ancient obelisks
    const cactusMat = new THREE.MeshStandardMaterial({ color: 0x3f7d42, roughness: 0.75 });
    const mesaMat = new THREE.MeshStandardMaterial({ color: 0xb8763e, roughness: 0.9 });
    const mesaTopMat = new THREE.MeshStandardMaterial({ color: 0xd69658, roughness: 0.86 });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.3, 0.36, 3.1, 10), cactusMat, 1.5],
        [new THREE.CylinderGeometry(0.2, 0.22, 1.2, 8), cactusMat, 1.95, 0.55, 0],
        [new THREE.CylinderGeometry(0.2, 0.22, 1.0, 8), cactusMat, 2.25, -0.52, 0],
      ],
      primaryPos.slice(0, 100),
      hAt,
      isSoftwareGl
    );
    // Sandstone mesas & desert rocks
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(1.6, 2.35, 2.2, 7), mesaMat, 1.05],
        [new THREE.CylinderGeometry(1.15, 1.55, 1.4, 7), mesaTopMat, 2.65],
      ],
      primaryPos.slice(100),
      hAt,
      isSoftwareGl
    );
    // Ancient sun obelisks
    const obMat = new THREE.MeshStandardMaterial({ color: 0xc99c5b, roughness: 0.78 });
    const sunTip = new THREE.MeshStandardMaterial({ color: 0xffd15c, emissive: 0xff9500, emissiveIntensity: 1.0, metalness: 0.7, roughness: 0.25 });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.BoxGeometry(1.3, 0.7, 1.3), obMat, 0.35],
        [new THREE.CylinderGeometry(0.45, 0.72, 4.2, 4), obMat, 2.6],
        [new THREE.ConeGeometry(0.45, 0.8, 4), sunTip, 5.05],
      ],
      accentPos.slice(0, 18),
      hAt,
      isSoftwareGl
    );
  } else if (combatIdx === 3) {
    // ภูเขาหิมะนิรันดร์: Snow-capped alpine pines + translucent faceted frost crystal spires
    const pineDark = new THREE.MeshStandardMaterial({ color: 0x204754, roughness: 0.82 });
    const snowMat = new THREE.MeshStandardMaterial({ color: 0xeef7ff, roughness: 0.52 });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.24, 0.38, 2.4, 9), trunkMat, 1.15],
        [new THREE.ConeGeometry(1.72, 2.2, 10), pineDark, 2.65],
        [new THREE.ConeGeometry(1.22, 1.2, 10), snowMat, 3.25],
        [new THREE.ConeGeometry(1.25, 2.0, 10), pineDark, 3.95],
        [new THREE.ConeGeometry(0.88, 1.0, 10), snowMat, 4.55],
      ],
      primaryPos,
      hAt,
      isSoftwareGl
    );
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0xa6eeff,
      emissive: 0x2c8fb8,
      emissiveIntensity: 0.7,
      roughness: 0.14,
      metalness: 0.35,
    });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.ConeGeometry(0.85, 3.8, 6), iceMat, 1.8],
        [new THREE.ConeGeometry(0.55, 2.4, 6), iceMat, 1.1, 0.7, 0.3],
      ],
      accentPos,
      hAt,
      isSoftwareGl
    );
  } else if (combatIdx === 4) {
    // ปล่องภูเขาไฟนรก: Basalt rock spires, glowing magma cracks & charred dead trees
    const magmaGlow = new THREE.MeshStandardMaterial({
      color: 0xff621a,
      emissive: 0xff3b00,
      emissiveIntensity: 1.75,
      roughness: 0.35,
    });
    const basaltMat = new THREE.MeshStandardMaterial({ color: 0x231b1d, roughness: 0.9, metalness: 0.12 });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.22, 0.45, 3.5, 7), charredMat, 1.7],
        [new THREE.CylinderGeometry(0.08, 0.16, 1.4, 6), charredMat, 2.65, 0.45, 0.1],
      ],
      primaryPos.slice(0, 75),
      hAt,
      isSoftwareGl
    );
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.7, 1.15, 3.6, 6), basaltMat, 1.75],
        [new THREE.CylinderGeometry(0.42, 0.65, 2.1, 6), basaltMat, 1.0, 0.85, 0.35],
        [new THREE.OctahedronGeometry(0.52, 0), magmaGlow, 0.45, -0.5, 0.4],
      ],
      primaryPos.slice(75),
      hAt,
      isSoftwareGl
    );
    placeInstancedGroup(
      mapG,
      [
        [new THREE.DodecahedronGeometry(1.1, 0), basaltMat, 0.5],
        [new THREE.DodecahedronGeometry(0.75, 0), magmaGlow, 0.25],
      ],
      accentPos,
      hAt,
      isSoftwareGl
    );
  } else if (combatIdx === 5) {
    // หนองน้ำพิษมรณะ: Gnarled swamp trees + glowing toxic spore mushrooms
    const swampLeaf = new THREE.MeshStandardMaterial({ color: 0x3b5924, roughness: 0.85 });
    const sporeGlow = new THREE.MeshStandardMaterial({
      color: 0x8aff38,
      emissive: 0x45c419,
      emissiveIntensity: 1.35,
      roughness: 0.35,
    });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.28, 0.5, 2.9, 8), trunkMat, 1.4],
        [new THREE.DodecahedronGeometry(1.65, 1), swampLeaf, 3.0],
        [new THREE.CylinderGeometry(0.14, 0.08, 1.4, 6), swampLeaf, 2.0, 0.85, 0.2],
      ],
      primaryPos,
      hAt,
      isSoftwareGl
    );
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.24, 0.34, 1.5, 8), darkStoneMat, 0.75],
        [new THREE.ConeGeometry(1.05, 0.65, 10), sporeGlow, 1.7],
      ],
      accentPos,
      hAt,
      isSoftwareGl
    );
  } else if (combatIdx === 6) {
    // ปราสาทร้างแห่งความมืด: Ruined gothic stone pillars, arches & spectral flame braziers
    const deadPine = new THREE.MeshStandardMaterial({ color: 0x2f364a, roughness: 0.85 });
    const ruinStone = new THREE.MeshStandardMaterial({ color: 0x464e66, roughness: 0.86, metalness: 0.14 });
    const spectralFlame = new THREE.MeshStandardMaterial({
      color: 0x72d6ff,
      emissive: 0x3ba8ff,
      emissiveIntensity: 1.65,
      roughness: 0.25,
    });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.2, 0.34, 2.4, 8), charredMat, 1.15],
        [new THREE.ConeGeometry(1.05, 3.4, 9), deadPine, 3.3],
      ],
      primaryPos.slice(0, 95),
      hAt,
      isSoftwareGl
    );
    // Broken castle pillars & gothic ruins
    placeInstancedGroup(
      mapG,
      [
        [new THREE.BoxGeometry(1.4, 0.55, 1.4), ruinStone, 0.27],
        [new THREE.CylinderGeometry(0.45, 0.52, 4.2, 10), ruinStone, 2.35],
        [new THREE.BoxGeometry(1.3, 0.45, 1.3), ruinStone, 4.5],
      ],
      primaryPos.slice(95),
      hAt,
      isSoftwareGl
    );
    // Spectral braziers
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.42, 0.62, 1.4, 8), ruinStone, 0.7],
        [new THREE.OctahedronGeometry(0.42, 0), spectralFlame, 1.75],
      ],
      accentPos.slice(0, 24),
      hAt,
      isSoftwareGl
    );
  } else if (combatIdx === 7) {
    // ดินแดนคริสตัล: Towering prismatic cyan & violet crystals + glowing crystal trees
    const cryMatA = new THREE.MeshStandardMaterial({
      color: 0x5beaff,
      emissive: 0x1680c4,
      emissiveIntensity: 0.95,
      roughness: 0.15,
      metalness: 0.45,
    });
    const cryMatB = new THREE.MeshStandardMaterial({
      color: 0xc970ff,
      emissive: 0x6f22c9,
      emissiveIntensity: 0.95,
      roughness: 0.18,
      metalness: 0.45,
    });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.ConeGeometry(0.95, 4.6, 6), cryMatA, 2.25],
        [new THREE.ConeGeometry(0.65, 3.0, 6), cryMatB, 1.45, 0.75, 0.35],
        [new THREE.ConeGeometry(0.55, 2.5, 6), cryMatA, 1.2, -0.65, -0.3],
      ],
      primaryPos,
      hAt,
      isSoftwareGl
    );
    placeInstancedGroup(
      mapG,
      [[new THREE.OctahedronGeometry(0.9, 0), cryMatB, 1.45]],
      accentPos,
      hAt,
      isSoftwareGl
    );
  } else if (combatIdx === 8) {
    // วิหารโบราณใต้พิภพ: Fluted ancient temple columns, carved pedestals & jade flame braziers
    const templeStone = new THREE.MeshStandardMaterial({ color: 0x6a6b60, roughness: 0.76, metalness: 0.15 });
    const goldTrim = new THREE.MeshStandardMaterial({ color: 0xd9a83e, roughness: 0.35, metalness: 0.75 });
    const jadeGlow = new THREE.MeshStandardMaterial({
      color: 0x4df5b8,
      emissive: 0x1cb883,
      emissiveIntensity: 1.5,
      roughness: 0.25,
    });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.BoxGeometry(1.6, 0.6, 1.6), templeStone, 0.3],
        [new THREE.CylinderGeometry(0.52, 0.58, 4.8, 12), templeStone, 2.9],
        [new THREE.BoxGeometry(1.5, 0.45, 1.5), goldTrim, 5.45],
      ],
      primaryPos.slice(0, 95),
      hAt,
      isSoftwareGl
    );
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.45, 0.65, 1.5, 10), templeStone, 0.75],
        [new THREE.OctahedronGeometry(0.46, 0), jadeGlow, 1.9],
      ],
      accentPos,
      hAt,
      isSoftwareGl
    );
  } else if (combatIdx === 9) {
    // ขอบฟ้าเอเธอร์: Jagged obsidian void spires + glowing crimson demon monoliths
    const obsidianMat = new THREE.MeshStandardMaterial({ color: 0x1b1526, roughness: 0.42, metalness: 0.55 });
    const crimsonRune = new THREE.MeshStandardMaterial({
      color: 0xff2a66,
      emissive: 0xd90b3f,
      emissiveIntensity: 1.6,
      roughness: 0.25,
    });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.ConeGeometry(1.1, 5.4, 5), obsidianMat, 2.6],
        [new THREE.OctahedronGeometry(0.48, 0), crimsonRune, 5.7],
        [new THREE.ConeGeometry(0.65, 3.0, 5), obsidianMat, 1.4, 0.9, 0.3],
      ],
      primaryPos,
      hAt,
      isSoftwareGl
    );
    placeInstancedGroup(
      mapG,
      [
        [new THREE.BoxGeometry(1.1, 3.4, 1.1), obsidianMat, 1.7],
        [new THREE.BoxGeometry(0.35, 2.2, 1.18), crimsonRune, 1.8],
      ],
      accentPos,
      hAt,
      isSoftwareGl
    );
  } else if (combatIdx === 10) {
    // สุสานมังกรบรรพกาล: Giant weathered dragon rib arches & cyan soul lanterns
    const boneMat = new THREE.MeshStandardMaterial({ color: 0xd8cdb8, roughness: 0.72, metalness: 0.08 });
    const darkRock = new THREE.MeshStandardMaterial({ color: 0x3b332b, roughness: 0.88, metalness: 0.06 });
    const soulFlame = new THREE.MeshStandardMaterial({
      color: 0x5ce1ff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 1.6,
      roughness: 0.25,
    });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.28, 0.48, 5.6, 8), boneMat, 2.75, -1.2, 0],
        [new THREE.CylinderGeometry(0.28, 0.48, 5.6, 8), boneMat, 2.75, 1.2, 0],
        [new THREE.DodecahedronGeometry(0.95, 1), darkRock, 0.4],
      ],
      primaryPos.slice(0, 90),
      hAt,
      isSoftwareGl
    );
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.32, 0.45, 1.6, 8), boneMat, 0.8],
        [new THREE.OctahedronGeometry(0.45, 0), soulFlame, 2.1],
      ],
      accentPos,
      hAt,
      isSoftwareGl
    );
  } else if (combatIdx === 11) {
    // วิหารสวรรค์ล่มสลาย: White-gold celestial marble columns, sun rings & golden crystals
    const marbleMat = new THREE.MeshStandardMaterial({ color: 0xe6dfd1, roughness: 0.45, metalness: 0.15 });
    const sunGold = new THREE.MeshStandardMaterial({
      color: 0xffd23a,
      emissive: 0xd99b00,
      emissiveIntensity: 1.15,
      roughness: 0.22,
      metalness: 0.78,
    });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.BoxGeometry(1.75, 0.65, 1.75), marbleMat, 0.32],
        [new THREE.CylinderGeometry(0.55, 0.62, 5.2, 12), marbleMat, 3.1],
        [new THREE.TorusGeometry(0.82, 0.09, 8, 24), sunGold, 6.1],
      ],
      primaryPos.slice(0, 95),
      hAt,
      isSoftwareGl
    );
    placeInstancedGroup(
      mapG,
      [
        [new THREE.OctahedronGeometry(0.68, 0), sunGold, 1.5],
      ],
      accentPos,
      hAt,
      isSoftwareGl
    );
  } else if (combatIdx === 12) {
    // ขุมนรกนิรันดร์กาล: Blood-obsidian jagged pillars & floating abyssal shards
    const abyssStone = new THREE.MeshStandardMaterial({ color: 0x160a12, roughness: 0.45, metalness: 0.5 });
    const bloodCore = new THREE.MeshStandardMaterial({
      color: 0xff1e4d,
      emissive: 0xd90429,
      emissiveIntensity: 1.9,
      roughness: 0.2,
    });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.ConeGeometry(1.2, 5.8, 5), abyssStone, 2.8],
        [new THREE.OctahedronGeometry(0.55, 0), bloodCore, 6.0],
        [new THREE.ConeGeometry(0.7, 3.2, 5), abyssStone, 1.5, 0.95, 0.3],
      ],
      primaryPos,
      hAt,
      isSoftwareGl
    );
    placeInstancedGroup(
      mapG,
      [
        [new THREE.BoxGeometry(1.2, 3.6, 1.2), abyssStone, 1.8],
        [new THREE.OctahedronGeometry(0.62, 0), bloodCore, 4.1],
      ],
      accentPos,
      hAt,
      isSoftwareGl
    );
  } else if (combatIdx === 14) {
    // หุบเขามังกรโบราณ: Azure storm basalt monoliths, dragon tooth spires & glowing thunder crystals
    const valleySlate = new THREE.MeshStandardMaterial({ color: 0x243347, roughness: 0.72, metalness: 0.25 });
    const drakeSilver = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.55 });
    const stormCrystal = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      emissive: 0x0284c7,
      emissiveIntensity: 1.65,
      roughness: 0.2,
      metalness: 0.45,
    });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.75, 1.35, 5.2, 6), valleySlate, 2.5],
        [new THREE.ConeGeometry(0.82, 2.4, 6), stormCrystal, 5.9],
        [new THREE.ConeGeometry(0.55, 2.8, 5), valleySlate, 1.35, 0.95, 0.25],
      ],
      primaryPos.slice(0, 110),
      hAt,
      isSoftwareGl
    );
    placeInstancedGroup(
      mapG,
      [
        [new THREE.BoxGeometry(1.5, 0.7, 1.5), valleySlate, 0.35],
        [new THREE.CylinderGeometry(0.45, 0.62, 3.4, 8), drakeSilver, 2.2],
        [new THREE.OctahedronGeometry(0.62, 0), stormCrystal, 4.4],
      ],
      accentPos,
      hAt,
      isSoftwareGl
    );
  } else {
    // บัลลังก์แห่งเทพนิรันดร์: Starlit amethyst obsidian pillars, gilded celestial arches & solar halo beacons
    const astralStone = new THREE.MeshStandardMaterial({ color: 0x2b1e40, roughness: 0.48, metalness: 0.45 });
    const eternalGold = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 1.25,
      roughness: 0.22,
      metalness: 0.82,
    });
    const starCore = new THREE.MeshStandardMaterial({
      color: 0xfef08a,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.85,
      roughness: 0.15,
    });
    placeInstancedGroup(
      mapG,
      [
        [new THREE.BoxGeometry(1.85, 0.75, 1.85), astralStone, 0.36],
        [new THREE.CylinderGeometry(0.56, 0.72, 5.6, 10), astralStone, 3.2],
        [new THREE.TorusGeometry(0.92, 0.1, 8, 24), eternalGold, 6.4],
        [new THREE.OctahedronGeometry(0.42, 0), starCore, 6.4],
      ],
      primaryPos.slice(0, 100),
      hAt,
      isSoftwareGl
    );
    placeInstancedGroup(
      mapG,
      [
        [new THREE.CylinderGeometry(0.42, 0.65, 2.2, 8), astralStone, 1.1],
        [new THREE.OctahedronGeometry(0.68, 0), starCore, 2.8],
      ],
      accentPos,
      hAt,
      isSoftwareGl
    );
  }

  // 4. General Scatter Boulders (avoiding camps & lair)
  const rockPos = sampleClearPositions(38, 10, 110, camps, lair, ponds, rng, 0.65, 0.95);
  const rockMat = new THREE.MeshStandardMaterial({
    color: isLava ? 0x3b1f18 : isIce ? 0x9fc2d9 : isDemon ? 0x2d1e38 : 0x7e8799,
    roughness: 0.86,
    metalness: 0.08,
  });
  placeInstancedGroup(mapG, [[new THREE.DodecahedronGeometry(0.85, 1), rockMat, 0.36]], rockPos, hAt, isSoftwareGl);
}

export const ARENA_MAX_RADIUS = 61.5;

export const ARENA_BRAZIER_COLLIDERS: { x: number; z: number; r: number }[] = Array.from({ length: 8 }, (_, b) => {
  const ang = (b / 8) * Math.PI * 2 + Math.PI / 8;
  return {
    x: Number((Math.sin(ang) * 55).toFixed(3)),
    z: Number((Math.cos(ang) * 55).toFixed(3)),
    r: 1.45,
  };
});

function createArenaLogoTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 512;
  const ctx = cv.getContext('2d');
  if (!ctx) return null;

  ctx.clearRect(0, 0, 512, 512);
  const cx = 256;
  const cy = 256;

  // Radial crest medallion
  const bg = ctx.createRadialGradient(cx, cy, 24, cx, cy, 246);
  bg.addColorStop(0, 'rgba(32, 20, 42, 0.88)');
  bg.addColorStop(0.65, 'rgba(20, 15, 30, 0.78)');
  bg.addColorStop(1, 'rgba(20, 15, 30, 0)');
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.arc(cx, cy, 246, 0, Math.PI * 2);
  ctx.fill();

  // Outer golden filigree rings
  ctx.strokeStyle = 'rgba(255, 198, 64, 0.88)';
  ctx.lineWidth = 5;
  ctx.beginPath();
  ctx.arc(cx, cy, 224, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(255, 92, 122, 0.65)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.arc(cx, cy, 206, 0, Math.PI * 2);
  ctx.stroke();

  // Ornate geometric rune star
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(255, 210, 90, 0.45)';
  ctx.lineWidth = 2;
  for (let i = 0; i < 8; i++) {
    ctx.rotate(Math.PI / 4);
    ctx.beginPath();
    ctx.moveTo(0, -195);
    ctx.lineTo(14, -145);
    ctx.lineTo(0, -108);
    ctx.lineTo(-14, -145);
    ctx.closePath();
    ctx.stroke();
  }

  // Crossed twin longswords emblem
  for (const dir of [-1, 1]) {
    ctx.save();
    ctx.rotate(dir * (Math.PI / 4.3));
    const bladeGrad = ctx.createLinearGradient(0, -135, 0, 55);
    bladeGrad.addColorStop(0, '#fff7d6');
    bladeGrad.addColorStop(0.55, '#fbbf24');
    bladeGrad.addColorStop(1, '#b45309');
    ctx.fillStyle = bladeGrad;
    ctx.beginPath();
    ctx.moveTo(0, -142);
    ctx.lineTo(13, -106);
    ctx.lineTo(10, 42);
    ctx.lineTo(-10, 42);
    ctx.lineTo(-13, -106);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#f59e0b';
    ctx.fillRect(-34, 42, 68, 10);
    ctx.fillStyle = '#78350f';
    ctx.fillRect(-6, 52, 12, 34);
    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, 92, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Central diamond crest
  ctx.fillStyle = '#140f24';
  ctx.strokeStyle = '#ffd166';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(0, -42);
  ctx.lineTo(36, 0);
  ctx.lineTo(0, 42);
  ctx.lineTo(-36, 0);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#ff4d6d';
  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(18, 0);
  ctx.lineTo(0, 22);
  ctx.lineTo(-18, 0);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  // Crisp SwordSlowLife title ribbon
  ctx.fillStyle = 'rgba(14, 11, 24, 0.9)';
  ctx.strokeStyle = 'rgba(255, 200, 72, 0.85)';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(cx - 168, cy + 56, 336, 56, 12);
  ctx.fill();
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = 'bold 31px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#fde68a';
  ctx.fillText('SWORD SLOW LIFE', cx, cy + 80);

  ctx.font = 'bold 13px system-ui, -apple-system, sans-serif';
  ctx.fillStyle = '#fda4af';
  ctx.fillText('COLOSSEUM GRAND ARENA', cx, cy + 101);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export function buildArenaEnvironment(
  mapG: THREE.Group,
  cobbleTex: THREE.CanvasTexture | null,
  isSoftwareGl: boolean
) {
  const stoneFloorMat = new THREE.MeshStandardMaterial({
    color: 0x6b6154,
    map: cobbleTex || null,
    roughness: 0.78,
    metalness: 0.14,
  });
  const marbleColMat = new THREE.MeshStandardMaterial({
    color: 0x8f8578,
    roughness: 0.62,
    metalness: 0.18,
  });
  const darkSlateMat = new THREE.MeshStandardMaterial({
    color: 0x332b28,
    roughness: 0.82,
    metalness: 0.22,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xffb703,
    emissive: 0x9a6500,
    emissiveIntensity: 0.85,
    roughness: 0.28,
    metalness: 0.75,
  });
  const crimsonGlowMat = new THREE.MeshStandardMaterial({
    color: 0xff4d6d,
    emissive: 0xd90429,
    emissiveIntensity: 1.55,
    roughness: 0.25,
  });
  const bannerMat = new THREE.MeshStandardMaterial({
    color: 0x9b1c31,
    roughness: 0.65,
    side: THREE.DoubleSide,
  });

  // Central Paved Combat Floor & Golden Duel Rings
  const floorDisk = new THREE.Mesh(new THREE.CylinderGeometry(64, 65, 0.22, 64), stoneFloorMat);
  floorDisk.position.y = 0.02;
  floorDisk.receiveShadow = true;
  mapG.add(floorDisk);

  const innerRing = new THREE.Mesh(new THREE.RingGeometry(15.2, 16.0, 64), goldTrimMat);
  innerRing.rotation.x = -Math.PI / 2;
  innerRing.position.y = 0.15;
  const outerRing = new THREE.Mesh(new THREE.RingGeometry(36.0, 36.8, 64), crimsonGlowMat);
  outerRing.rotation.x = -Math.PI / 2;
  outerRing.position.y = 0.15;
  const crossLineNS = new THREE.Mesh(new THREE.BoxGeometry(0.6, 0.04, 72), goldTrimMat);
  crossLineNS.position.y = 0.14;
  const crossLineEW = new THREE.Mesh(new THREE.BoxGeometry(72, 0.04, 0.6), goldTrimMat);
  crossLineEW.position.y = 0.14;
  mapG.add(innerRing, outerRing, crossLineNS, crossLineEW);

  // Center Floor SwordSlowLife Game Logo Medallion
  const logoTex = createArenaLogoTexture();
  if (logoTex) {
    const logoPlane = new THREE.Mesh(
      new THREE.CircleGeometry(13.8, 48),
      new THREE.MeshStandardMaterial({
        map: logoTex,
        transparent: true,
        roughness: 0.45,
        metalness: 0.35,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -3,
      })
    );
    logoPlane.rotation.x = -Math.PI / 2;
    logoPlane.position.y = 0.165;
    mapG.add(logoPlane);
  }

  // Monumental Colosseum Wall Arches & Tiers (radius 68..78, open gap at South gate z~58)
  const bayCount = isSoftwareGl ? 18 : 24;
  for (let i = 0; i < bayCount; i++) {
    const ang = (i / bayCount) * Math.PI * 2;
    const x = Math.sin(ang) * 69;
    const z = Math.cos(ang) * 69;
    // Leave subtle decorative archway space around south exit portal (0, 58)
    const bay = new THREE.Group();
    bay.position.set(x, 0, z);
    bay.rotation.y = ang + Math.PI;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(10.5, 2.2, 4.2), darkSlateMat);
    plinth.position.y = 1.1;
    const pillarL = new THREE.Mesh(new THREE.CylinderGeometry(0.65, 0.78, 9.5, 10), marbleColMat);
    pillarL.position.set(-4.2, 6.2, 0);
    const pillarR = pillarL.clone();
    pillarR.position.x = 4.2;
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(10.8, 1.8, 3.8), marbleColMat);
    lintel.position.y = 11.4;
    const crest = new THREE.Mesh(new THREE.BoxGeometry(11.2, 0.45, 4.1), goldTrimMat);
    crest.position.y = 12.5;
    const wallBack = new THREE.Mesh(new THREE.BoxGeometry(10.2, 8.8, 1.4), darkSlateMat);
    wallBack.position.set(0, 6.2, -1.5);

    bay.add(plinth, pillarL, pillarR, lintel, crest, wallBack);
    if (i % 2 === 0) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 5.2), bannerMat);
      banner.position.set(0, 7.6, -0.5);
      bay.add(banner);
    }
    mapG.add(bay);
  }

  // 8 Flaming Duel Braziers around the Arena Perimeter (r = 55)
  for (let b = 0; b < 8; b++) {
    const ang = (b / 8) * Math.PI * 2 + Math.PI / 8;
    const bx = Math.sin(ang) * 55;
    const bz = Math.cos(ang) * 55;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 1.05, 2.8, 10), darkSlateMat);
    ped.position.set(bx, 1.4, bz);
    const bowl = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 0.55, 0.8, 10), goldTrimMat);
    bowl.position.set(bx, 3.0, bz);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.72, 0), crimsonGlowMat);
    flame.scale.y = 1.65;
    flame.position.set(bx, 3.9, bz);
    mapG.add(ped, bowl, flame);
  }

  // Warm Arena Spotlights
  const centerLight = new THREE.PointLight(0xffb703, 2.1, 90);
  centerLight.position.set(0, 14, 0);
  const northLight = new THREE.PointLight(0xff4d6d, 1.8, 70);
  northLight.position.set(0, 9, -34);
  const southLight = new THREE.PointLight(0xff8c42, 1.6, 65);
  southLight.position.set(0, 9, 34);
  mapG.add(centerLight, northLight, southLight);
}

