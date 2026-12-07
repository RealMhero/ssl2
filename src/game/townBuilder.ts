import * as THREE from 'three';
import { animateCharacterRig, CharacterRig, createCharacterRig } from './characterModel';
import { ClassId, TownNpcInfo, TownNpcKind } from './types';

export interface TownCollider {
  kind: 'circle' | 'box';
  x: number;
  z: number;
  r?: number;
  hw?: number;
  hd?: number;
}

export interface TownNpcEntity {
  info: TownNpcInfo;
  group: THREE.Group;
  rig: CharacterRig;
  ring: THREE.Mesh;
  tagEl: HTMLDivElement;
}

interface VillagerEntity {
  id: string;
  name: string;
  roleTitle: string;
  pairIdx: number;
  partnerIdx: number;
  x: number;
  z: number;
  baseRotY: number;
  accentHex: string;
  group: THREE.Group;
  rig: CharacterRig;
  wrapEl: HTMLDivElement;
  bubbleEl: HTMLDivElement;
  nameEl: HTMLDivElement;
  overrideLine: string | null;
  overrideTimer: number;
  clickLines: string[];
  clickLineIdx: number;
}

interface ChatPairScript {
  lines: { speaker: 0 | 1; text: string; mood: string }[];
  turnIdx: number;
  timer: number;
  turnDuration: number;
}

export interface UndergroundTownController {
  npcs: TownNpcEntity[];
  colliders: TownCollider[];
  villagerGroups: THREE.Group[];
  onClickVillagerGroup: (group: THREE.Object3D) => boolean;
  update: (
    elapsed: number,
    dt: number,
    playerPos: THREE.Vector3,
    scrFn: (v: THREE.Vector3) => [number, number, boolean]
  ) => void;
  dispose: () => void;
}

function makeStoneMat(color: number, roughness = 0.86, metalness = 0.08) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function makeGlowMat(color: number, emissiveIntensity = 1.1, opacity = 0.9) {
  return new THREE.MeshStandardMaterial({
    color,
    emissive: color,
    emissiveIntensity,
    roughness: 0.25,
    metalness: 0.2,
    transparent: opacity < 1,
    opacity,
  });
}

function buildHouse(
  x: number,
  z: number,
  facingAngle: number,
  roofColor: number,
  wallColor: number,
  isSoftwareGl: boolean,
  theme: 'forge' | 'shop' | 'home' = 'home'
): THREE.Group {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  g.rotation.y = facingAngle;

  const stoneMat = makeStoneMat(0x3a4154, 0.9, 0.05);
  const wallMat = makeStoneMat(wallColor, 0.82, 0.04);
  const woodMat = makeStoneMat(0x523420, 0.85, 0.05);
  const roofMat = makeStoneMat(roofColor, 0.72, 0.1);
  const trimGold = makeStoneMat(0xd99b26, 0.34, 0.76);
  const winGlow = makeGlowMat(0xffc966, 1.4, 1);

  // Stone plinth trim & foundation
  const base = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.85, 7.4), stoneMat);
  base.position.y = 0.425;
  base.receiveShadow = true;
  base.castShadow = !isSoftwareGl;
  g.add(base);

  const plinthTrim = new THREE.Mesh(new THREE.BoxGeometry(8.7, 0.2, 7.7), woodMat);
  plinthTrim.position.y = 0.88;
  g.add(plinthTrim);

  // Main wall block
  const body = new THREE.Mesh(new THREE.BoxGeometry(7.6, 4.2, 6.6), wallMat);
  body.position.y = 3.0;
  body.castShadow = !isSoftwareGl;
  body.receiveShadow = true;
  g.add(body);

  // Corner timber pillars + horizontal beam
  [
    [-3.75, -3.25],
    [3.75, -3.25],
    [-3.75, 3.25],
    [3.75, 3.25],
  ].forEach(([px, pz]) => {
    const beam = new THREE.Mesh(new THREE.BoxGeometry(0.42, 4.3, 0.42), woodMat);
    beam.position.set(px, 3.0, pz);
    g.add(beam);
  });
  const eave = new THREE.Mesh(new THREE.BoxGeometry(8.3, 0.28, 7.3), woodMat);
  eave.position.y = 5.1;
  g.add(eave);

  // Pitched pyramid roof + dormer gable ornament
  const roof = new THREE.Mesh(new THREE.ConeGeometry(6.4, 3.6, 4), roofMat);
  roof.position.y = 6.95;
  roof.rotation.y = Math.PI / 4;
  roof.castShadow = !isSoftwareGl;
  g.add(roof);

  const crestFinial = new THREE.Mesh(new THREE.OctahedronGeometry(0.32, 0), trimGold);
  crestFinial.scale.y = 1.6;
  crestFinial.position.y = 8.95;
  g.add(crestFinial);

  // Chimney with stone cap & warm ember glow if forge
  const chim = new THREE.Mesh(new THREE.BoxGeometry(0.88, 2.6, 0.88), stoneMat);
  chim.position.set(2.1, 6.75, -1.6);
  const chimCap = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.22, 1.16), stoneMat);
  chimCap.position.set(2.1, 8.1, -1.6);
  g.add(chim, chimCap);
  if (theme === 'forge') {
    const chimEmber = new THREE.Mesh(new THREE.OctahedronGeometry(0.38, 0), makeGlowMat(0xff6b26, 2.0, 0.92));
    chimEmber.position.set(2.1, 8.38, -1.6);
    g.add(chimEmber);
  }

  // Front doorway, porch awning & stone steps
  const door = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.5, 0.3), woodMat);
  door.position.set(0, 2.15, 3.3);
  const doorHandle = new THREE.Mesh(new THREE.SphereGeometry(0.08, 8, 6), trimGold);
  doorHandle.position.set(0.45, 2.05, 3.48);
  const porchAwning = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.2, 1.35), roofMat);
  porchAwning.position.set(0, 3.68, 3.95);
  porchAwning.rotation.x = 0.22;
  g.add(door, doorHandle, porchAwning);

  const step = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.35, 1.3), stoneMat);
  step.position.set(0, 0.18, 3.95);
  g.add(step);

  // Hanging porch signboard for themed houses
  if (theme !== 'home') {
    const signArm = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.12, 1.15), woodMat);
    signArm.position.set(-1.5, 4.15, 3.95);
    const signBoard = new THREE.Mesh(new THREE.BoxGeometry(1.05, 0.72, 0.12), trimGold);
    signBoard.position.set(-1.5, 3.65, 4.35);
    const signGem = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.22, 0),
      makeGlowMat(theme === 'forge' ? 0xff8c2b : 0x3ef0d0, 1.8, 1)
    );
    signGem.position.set(-1.5, 3.65, 4.46);
    g.add(signArm, signBoard, signGem);
  }

  // Warm windows front & sides with timber frames + flower window-boxes
  const blossomCols = [0xf472b6, 0x38bdf8, 0xfacc15, 0x34d399];
  [-2.2, 2.2].forEach((wx, wi) => {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 0.16), woodMat);
    frame.position.set(wx, 3.25, 3.28);
    const win = new THREE.Mesh(new THREE.BoxGeometry(1.05, 1.05, 0.22), winGlow);
    win.position.set(wx, 3.25, 3.32);
    const winBox = new THREE.Mesh(new THREE.BoxGeometry(1.36, 0.28, 0.36), woodMat);
    winBox.position.set(wx, 2.48, 3.45);
    const leafPad = new THREE.Mesh(new THREE.BoxGeometry(1.22, 0.14, 0.28), makeStoneMat(0x1f6b48, 0.85));
    leafPad.position.set(wx, 2.65, 3.45);
    g.add(frame, win, winBox, leafPad);
    for (let b = 0; b < 3; b++) {
      const fl = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.11, 0),
        makeGlowMat(blossomCols[(wi + b) % blossomCols.length], 1.15, 1)
      );
      fl.position.set(wx - 0.38 + b * 0.38, 2.77, 3.48);
      g.add(fl);
    }
  });
  [-3.82, 3.82].forEach((sx) => {
    const sframe = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.25, 1.5), woodMat);
    sframe.position.set(sx * 0.99, 3.25, 0);
    const swin = new THREE.Mesh(new THREE.BoxGeometry(0.22, 1.02, 1.26), winGlow);
    swin.position.set(sx, 3.25, 0);
    g.add(sframe, swin);
  });

  // Warm lantern beside front door
  const post = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 2.6, 8), woodMat);
  post.position.set(1.65, 1.3, 4.2);
  const lamp = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), winGlow);
  lamp.position.set(1.65, 2.7, 4.2);
  g.add(post, lamp);

  return g;
}

function buildFlowerPlanter(x: number, z: number, glowColor = 0x5ce1ff, rotY = 0): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  grp.rotation.y = rotY;
  const stoneMat = makeStoneMat(0x4b556b, 0.84, 0.12);
  const soilMat = makeStoneMat(0x2d2118, 0.95, 0.02);
  const bushMat = makeStoneMat(0x1f6e4a, 0.82, 0.04);
  const rim = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.56, 1.1), stoneMat);
  rim.position.y = 0.28;
  const soil = new THREE.Mesh(new THREE.BoxGeometry(1.82, 0.14, 0.84), soilMat);
  soil.position.y = 0.54;
  grp.add(rim, soil);

  for (let i = 0; i < 4; i++) {
    const fx = -0.62 + i * 0.41;
    const fz = i % 2 === 0 ? 0.12 : -0.14;
    const bush = new THREE.Mesh(new THREE.DodecahedronGeometry(0.28, 0), bushMat);
    bush.position.set(fx, 0.72, fz);
    const blossom = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.14, 0),
      makeGlowMat(i % 2 === 0 ? glowColor : 0xfde047, 1.35, 1)
    );
    blossom.position.set(fx, 0.98, fz);
    grp.add(bush, blossom);
  }
  return grp;
}

function buildTownBench(x: number, z: number, rotY: number): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  grp.rotation.y = rotY;
  const stoneMat = makeStoneMat(0x48536a, 0.8, 0.15);
  const woodMat = makeStoneMat(0x694126, 0.78, 0.06);
  const goldMat = makeStoneMat(0xd4a017, 0.35, 0.78);

  [-0.9, 0.9].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.52, 0.72), stoneMat);
    leg.position.set(lx, 0.26, 0);
    const post = new THREE.Mesh(new THREE.BoxGeometry(0.16, 1.05, 0.16), stoneMat);
    post.position.set(lx, 0.525, -0.32);
    const cap = new THREE.Mesh(new THREE.OctahedronGeometry(0.11, 0), goldMat);
    cap.position.set(lx, 1.12, -0.32);
    grp.add(leg, post, cap);
  });
  const seat = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.14, 0.78), woodMat);
  seat.position.set(0, 0.56, 0.04);
  const back = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.42, 0.12), woodMat);
  back.position.set(0, 0.92, -0.3);
  back.rotation.x = -0.14;
  grp.add(seat, back);
  return grp;
}

function buildCargoCluster(x: number, z: number, rotY = 0, crystalTop = false): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  grp.rotation.y = rotY;
  const woodMat = makeStoneMat(0x5c3922, 0.85, 0.05);
  const crateMat = makeStoneMat(0x70482b, 0.82, 0.04);
  const ironMat = makeStoneMat(0x283042, 0.35, 0.82);

  // Oak barrel with 2 iron hoops
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.34, 0.92, 12), woodMat);
  barrel.position.set(-0.42, 0.46, 0.1);
  const hoop1 = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.03, 6, 14), ironMat);
  hoop1.rotation.x = Math.PI / 2;
  hoop1.position.set(-0.42, 0.26, 0.1);
  const hoop2 = hoop1.clone();
  hoop2.position.y = 0.68;

  // Wooden cargo crate
  const crate = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.8, 0.84), crateMat);
  crate.position.set(0.42, 0.4, -0.05);
  crate.rotation.y = 0.22;
  grp.add(barrel, hoop1, hoop2, crate);

  if (crystalTop) {
    const jar = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), makeGlowMat(0x38bdf8, 1.5, 1));
    jar.position.set(0.42, 0.98, -0.05);
    grp.add(jar);
  }
  return grp;
}

function buildPlazaArch(x: number, z: number, rotY: number, bannerColor: number, gemColor: number): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  grp.rotation.y = rotY;
  const stoneMat = makeStoneMat(0x414d66, 0.76, 0.22);
  const goldMat = makeStoneMat(0xd9a21b, 0.32, 0.82);
  const bannerMat = makeStoneMat(bannerColor, 0.75, 0.05);
  const gemMat = makeGlowMat(gemColor, 1.6, 1);

  [-4.6, 4.6].forEach((px) => {
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.7, 1.15), stoneMat);
    base.position.set(px, 0.35, 0);
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.46, 5.4, 10), stoneMat);
    pillar.position.set(px, 3.05, 0);
    const lantern = new THREE.Mesh(new THREE.OctahedronGeometry(0.3, 0), gemMat);
    lantern.position.set(px, 6.1, 0);
    const flag = new THREE.Mesh(new THREE.BoxGeometry(0.55, 2.2, 0.08), bannerMat);
    flag.position.set(px * 0.88, 3.85, 0.26);
    grp.add(base, pillar, lantern, flag);
  });

  const lintel = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.68, 0.92), stoneMat);
  lintel.position.y = 5.75;
  const trim = new THREE.Mesh(new THREE.BoxGeometry(9.8, 0.16, 1.06), goldMat);
  trim.position.y = 5.75;
  const centerCrest = new THREE.Mesh(new THREE.OctahedronGeometry(0.52, 0), gemMat);
  centerCrest.scale.y = 1.4;
  centerCrest.position.set(0, 6.45, 0);
  grp.add(lintel, trim, centerCrest);
  return grp;
}

function buildNoticeBoard(x: number, z: number, rotY: number): THREE.Group {
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  grp.rotation.y = rotY;
  const woodMat = makeStoneMat(0x523420, 0.82, 0.08);
  const roofMat = makeStoneMat(0x1f3d66, 0.7, 0.15);
  const paperMat = makeStoneMat(0xf5e9c8, 0.9, 0.02);

  [-1.05, 1.05].forEach((px) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 2.9, 8), woodMat);
    post.position.set(px, 1.45, 0);
    grp.add(post);
  });
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.1, 1.35, 0.16), woodMat);
  board.position.set(0, 1.95, 0);
  const cap = new THREE.Mesh(new THREE.BoxGeometry(2.55, 0.22, 0.72), roofMat);
  cap.position.set(0, 2.85, 0);
  grp.add(board, cap);

  [
    [-0.55, 2.15, -0.06],
    [0.05, 2.08, 0.05],
    [0.58, 2.12, -0.04],
    [-0.25, 1.65, 0.04],
  ].forEach(([nx, ny, nzRot], i) => {
    const note = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.48, 0.05), paperMat);
    note.position.set(nx, ny, 0.09);
    note.rotation.z = nzRot;
    const pin = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 6, 6),
      makeGlowMat(i % 2 ? 0xff6b6b : 0x38bdf8, 1.2, 1)
    );
    pin.position.set(nx, ny + 0.18, 0.13);
    grp.add(note, pin);
  });
  return grp;
}

function buildUndergroundCastle(isSoftwareGl: boolean): THREE.Group {
  const castle = new THREE.Group();
  castle.position.set(0, 0, -34);

  const wallMat = makeStoneMat(0x30394d, 0.86, 0.12);
  const trimMat = makeStoneMat(0x475573, 0.72, 0.25);
  const roofMat = makeStoneMat(0x1f365c, 0.58, 0.28);
  const goldMat = makeStoneMat(0xd4a017, 0.35, 0.78);
  const cyanCrystal = makeGlowMat(0x44e2ff, 1.5, 0.92);
  const brazierGlow = makeGlowMat(0xff9233, 1.8, 1);

  const plinth = new THREE.Mesh(new THREE.BoxGeometry(30, 1.6, 20), trimMat);
  plinth.position.y = 0.8;
  plinth.receiveShadow = true;
  castle.add(plinth);

  for (let s = 0; s < 3; s++) {
    const step = new THREE.Mesh(new THREE.BoxGeometry(10 - s * 1.1, 0.45, 2.4), trimMat);
    step.position.set(0, 0.22 + s * 0.45, 10.6 - s * 0.8);
    castle.add(step);
  }

  const keep = new THREE.Mesh(new THREE.BoxGeometry(16, 13.5, 13), wallMat);
  keep.position.set(0, 8.3, -1.5);
  keep.castShadow = !isSoftwareGl;
  keep.receiveShadow = true;
  castle.add(keep);

  const keepRoof = new THREE.Mesh(new THREE.ConeGeometry(8.5, 6.8, 4), roofMat);
  keepRoof.position.set(0, 18.4, -1.5);
  keepRoof.rotation.y = Math.PI / 4;
  castle.add(keepRoof);

  const spireCrystal = new THREE.Mesh(new THREE.OctahedronGeometry(1.15, 0), cyanCrystal);
  spireCrystal.scale.y = 2.0;
  spireCrystal.position.set(0, 22.8, -1.5);
  castle.add(spireCrystal);

  const wingL = new THREE.Mesh(new THREE.BoxGeometry(6.5, 7.6, 9), wallMat);
  wingL.position.set(-10.5, 5.4, 0.5);
  const wingR = wingL.clone();
  wingR.position.x = 10.5;
  castle.add(wingL, wingR);

  [
    [-13.5, -7.8, 15.5],
    [13.5, -7.8, 15.5],
    [-13.5, 7.2, 12.8],
    [13.5, 7.2, 12.8],
  ].forEach(([tx, tz, th]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(2.3, 2.65, th, 14), wallMat);
    tower.position.set(tx, th / 2 + 1.4, tz);
    tower.castShadow = !isSoftwareGl;
    castle.add(tower);

    const tRing = new THREE.Mesh(new THREE.CylinderGeometry(2.65, 2.4, 0.9, 14), trimMat);
    tRing.position.set(tx, th + 1.5, tz);
    castle.add(tRing);

    const tRoof = new THREE.Mesh(new THREE.ConeGeometry(2.9, 4.4, 14), roofMat);
    tRoof.position.set(tx, th + 4.1, tz);
    castle.add(tRoof);

    const beacon = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), cyanCrystal);
    beacon.position.set(tx, th + 6.7, tz);
    castle.add(beacon);
  });

  const gatePillarL = new THREE.Mesh(new THREE.BoxGeometry(1.5, 6.2, 2.2), trimMat);
  gatePillarL.position.set(-3.1, 4.6, 5.4);
  const gatePillarR = gatePillarL.clone();
  gatePillarR.position.x = 3.1;
  const gateLintel = new THREE.Mesh(new THREE.BoxGeometry(8.2, 1.8, 2.4), trimMat);
  gateLintel.position.set(0, 8.2, 5.4);
  const gateDoor = new THREE.Mesh(new THREE.BoxGeometry(4.7, 6.2, 0.6), makeStoneMat(0x1b2030, 0.7, 0.5));
  gateDoor.position.set(0, 4.7, 5.1);
  const crest = new THREE.Mesh(new THREE.OctahedronGeometry(0.75, 0), goldMat);
  crest.position.set(0, 8.2, 6.75);
  castle.add(gatePillarL, gatePillarR, gateLintel, gateDoor, crest);

  [-5.2, 5.2].forEach((bx) => {
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 2.0, 10), trimMat);
    ped.position.set(bx, 2.4, 8.4);
    const bowl = new THREE.Mesh(new THREE.OctahedronGeometry(0.65, 0), brazierGlow);
    bowl.position.set(bx, 3.7, 8.4);
    castle.add(ped, bowl);
  });

  [-4.4, 4.4].forEach((wx) => {
    const cw = new THREE.Mesh(new THREE.BoxGeometry(1.3, 2.4, 0.25), cyanCrystal);
    cw.position.set(wx, 11.4, 5.05);
    castle.add(cw);
  });

  return castle;
}

export function buildUndergroundTown(
  mapG: THREE.Group,
  overlayLayer: HTMLElement,
  textures: {
    cobbleTex: THREE.CanvasTexture;
    groundBumpTex: THREE.CanvasTexture;
    waterTex: THREE.CanvasTexture;
  },
  isSoftwareGl: boolean,
  onClickNpc: (kind: TownNpcKind) => void
): UndergroundTownController {
  // 1. Flat Underground City Cobblestone Floor + Central Plaza + Cardinal, Diagonal & Residential Avenues
  const floorGeo = new THREE.PlaneGeometry(320, 320, 24, 24);
  floorGeo.rotateX(-Math.PI / 2);
  const floorMesh = new THREE.Mesh(
    floorGeo,
    new THREE.MeshStandardMaterial({
      color: 0x3b4459,
      map: textures.cobbleTex,
      bumpMap: textures.groundBumpTex,
      bumpScale: 0.04,
      roughness: 0.78,
      metalness: 0.12,
    })
  );
  floorMesh.receiveShadow = true;
  mapG.add(floorMesh);

  const plazaMat = new THREE.MeshStandardMaterial({
    color: 0x525e78,
    map: textures.cobbleTex,
    roughness: 0.68,
    metalness: 0.18,
  });
  const trimStone = makeStoneMat(0x586685, 0.58, 0.28);
  const plazaOuter = new THREE.Mesh(new THREE.CylinderGeometry(18.5, 19.2, 0.24, 48), plazaMat);
  plazaOuter.position.y = 0.05;
  plazaOuter.receiveShadow = true;
  mapG.add(plazaOuter);

  const plazaInnerRing = new THREE.Mesh(new THREE.RingGeometry(9.6, 10.6, 48), makeGlowMat(0x47e2ff, 0.85, 0.62));
  plazaInnerRing.rotation.x = -Math.PI / 2;
  plazaInnerRing.position.y = 0.19;
  mapG.add(plazaInnerRing);

  const plazaCenterSeal = new THREE.Mesh(new THREE.RingGeometry(15.2, 15.75, 48), makeGlowMat(0xf5b942, 0.65, 0.45));
  plazaCenterSeal.rotation.x = -Math.PI / 2;
  plazaCenterSeal.position.y = 0.19;
  mapG.add(plazaCenterSeal);

  const roadMat = new THREE.MeshStandardMaterial({
    color: 0x4b556e,
    map: textures.cobbleTex,
    roughness: 0.74,
    metalness: 0.14,
  });
  const cornerAngles = [Math.PI * 0.25, Math.PI * 0.75, Math.PI * 1.25, Math.PI * 1.75];
  cornerAngles.forEach((ang) => {
    const road = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.14, 68), roadMat);
    road.position.set(Math.cos(ang) * 34, 0.04, Math.sin(ang) * 34);
    road.rotation.y = Math.atan2(Math.cos(ang), Math.sin(ang));
    road.receiveShadow = true;
    mapG.add(road);
  });

  // Main Cardinal Avenues
  const northRoad = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.16, 26), roadMat);
  northRoad.position.set(0, 0.05, -16);
  northRoad.receiveShadow = true;
  const southRoad = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.15, 36), roadMat);
  southRoad.position.set(0, 0.05, 33);
  southRoad.receiveShadow = true;
  const crossRoad = new THREE.Mesh(new THREE.BoxGeometry(68, 0.15, 7.2), roadMat);
  crossRoad.position.set(0, 0.05, 0);
  crossRoad.receiveShadow = true;
  mapG.add(northRoad, southRoad, crossRoad);

  // Connecting Neighborhood Cobblestone Promenades linking West, East & South Houses cleanly
  const westLane = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.13, 34), roadMat);
  westLane.position.set(-27.2, 0.04, 0);
  westLane.receiveShadow = true;
  const eastLane = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.13, 34), roadMat);
  eastLane.position.set(27.2, 0.04, 0);
  eastLane.receiveShadow = true;
  const southPromenade = new THREE.Mesh(new THREE.BoxGeometry(35, 0.13, 6.2), roadMat);
  southPromenade.position.set(0, 0.04, 27.6);
  southPromenade.receiveShadow = true;
  mapG.add(westLane, eastLane, southPromenade);

  // Arena Gateway Pillars along South Avenue
  const arenaFlameMat = makeGlowMat(0xff5a5f, 1.9, 1);
  const arenaTrimMat = makeGlowMat(0xffb703, 1.1, 0.9);
  [-4.8, 4.8].forEach((ax) => {
    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.54, 4.2, 10), trimStone);
    col.position.set(ax, 2.1, 44);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.09, 8, 16), arenaTrimMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(ax, 4.25, 44);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(0.45, 0), arenaFlameMat);
    flame.position.set(ax, 4.75, 44);
    mapG.add(col, ring, flame);
  });

  // 4 Grand Town Archways over main avenues
  mapG.add(buildPlazaArch(0, -17.5, 0, 0x3b2f6e, 0x5ce1ff));
  mapG.add(buildPlazaArch(0, 21.5, 0, 0x7c1d2c, 0xff9f43));
  mapG.add(buildPlazaArch(-19.5, 0, Math.PI / 2, 0x854d0e, 0xfacc15));
  mapG.add(buildPlazaArch(19.5, 0, Math.PI / 2, 0x0f766e, 0x3ef0d0));

  // Decorative Street Lanterns along avenues & residential lanes
  const lampPostMat = makeStoneMat(0x2d3548, 0.55, 0.5);
  const lampGlowMat = makeGlowMat(0xffd27a, 1.5, 1);
  const lanternCoords: [number, number][] = [
    [-6.2, -16],
    [6.2, -16],
    [-5.5, 24],
    [5.5, 24],
    [-22, -5.2],
    [-22, 5.2],
    [22, -5.2],
    [22, 5.2],
    [-24.2, -16.8],
    [-24.2, 16.8],
    [24.2, -16.8],
    [24.2, 16.8],
  ];
  lanternCoords.forEach(([lx, lz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.2, 3.6, 8), lampPostMat);
    post.position.set(lx, 1.8, lz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.42, 6), lampPostMat);
    cap.position.set(lx, 3.85, lz);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.28, 0), lampGlowMat);
    orb.position.set(lx, 3.5, lz);
    mapG.add(post, cap, orb);
  });

  // 2. Enhanced Central Crystal Fountain at (0, -7)
  const fountainGroup = new THREE.Group();
  fountainGroup.position.set(0, 0, -7);
  const fStepBase = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.15, 0.28, 8), trimStone);
  fStepBase.position.y = 0.14;
  const fBasin = new THREE.Mesh(new THREE.CylinderGeometry(3.1, 3.4, 0.85, 24), trimStone);
  fBasin.position.y = 0.56;
  const fWater = new THREE.Mesh(
    new THREE.CylinderGeometry(2.65, 2.65, 0.12, 24),
    new THREE.MeshStandardMaterial({
      color: 0x35d6ff,
      map: textures.waterTex,
      emissive: 0x1680b8,
      emissiveIntensity: 0.65,
      roughness: 0.12,
      metalness: 0.45,
      transparent: true,
      opacity: 0.88,
    })
  );
  fWater.position.y = 1.0;
  const fSpire = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.85, 2.3, 12), trimStone);
  fSpire.position.y = 1.75;
  const fCrystal = new THREE.Mesh(
    new THREE.OctahedronGeometry(0.84, 0),
    makeGlowMat(0x7af4ff, 1.85, 0.95)
  );
  fCrystal.scale.y = 1.75;
  fCrystal.position.y = 3.85;
  const fHalo = new THREE.Mesh(new THREE.TorusGeometry(1.32, 0.06, 8, 32), makeGlowMat(0xe0f2fe, 1.4, 0.88));
  fHalo.rotation.x = Math.PI / 2.6;
  fHalo.position.y = 3.85;
  fountainGroup.add(fStepBase, fBasin, fWater, fSpire, fCrystal, fHalo);
  for (let sp = 0; sp < 4; sp++) {
    const a = (sp / 4) * Math.PI * 2 + Math.PI / 4;
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.32, 1.05, 8), trimStone);
    ped.position.set(Math.cos(a) * 2.9, 0.65, Math.sin(a) * 2.9);
    const orb = new THREE.Mesh(new THREE.OctahedronGeometry(0.22, 0), makeGlowMat(0x5ce1ff, 1.5, 0.92));
    orb.position.set(Math.cos(a) * 2.9, 1.32, Math.sin(a) * 2.9);
    fountainGroup.add(ped, orb);
  }
  mapG.add(fountainGroup);

  // 3. Underground Castle at (0, -34)
  mapG.add(buildUndergroundCastle(isSoftwareGl));

  // 4. 6 City Houses (Blacksmith West-North, Merchant East-North, 4 Residential Villager Houses)
  const houseSpecs: [number, number, number, number, number, 'forge' | 'shop' | 'home'][] = [
    [-36, -12, Math.PI / 2, 0x8a2d1f, 0x555e74, 'forge'],
    [-36, 12, Math.PI / 2, 0x2d507a, 0x4f5a70, 'home'],
    [36, -12, -Math.PI / 2, 0x0f766e, 0x555e74, 'shop'],
    [36, 12, -Math.PI / 2, 0x7a2b36, 0x4f5a70, 'home'],
    [-13, 36, Math.PI, 0x6b4728, 0x5a6072, 'home'],
    [13, 36, Math.PI, 0x2b6b59, 0x5a6072, 'home'],
  ];
  houseSpecs.forEach(([hx, hz, rot, rCol, wCol, theme]) => {
    mapG.add(buildHouse(hx, hz, rot, rCol, wCol, isSoftwareGl, theme));
    const isSideDistrict = Math.abs(Math.abs(rot) - Math.PI / 2) < 0.2;
    const spur = new THREE.Mesh(
      new THREE.BoxGeometry(isSideDistrict ? 9.5 : 4.2, 0.12, isSideDistrict ? 6.8 : 9.5),
      roadMat
    );
    const dirX = Math.sin(rot);
    const dirZ = Math.cos(rot);
    spur.position.set(hx + dirX * 6.5, 0.04, hz + dirZ * 6.5);
    spur.receiveShadow = true;
    mapG.add(spur);
  });

  // 4b. Rich Plaza & Residential Beautification (Planters, Benches, Notice Board, Barrels & Crates)
  const planterSpecs: [number, number, number, number][] = [
    [-7.8, -11.5, 0x38bdf8, 0.4],
    [7.8, -11.5, 0x34d399, -0.4],
    [-8.6, 5.4, 0xf472b6, -0.5],
    [8.6, 5.4, 0xfacc15, 0.5],
    [-31.2, 16.4, 0x38bdf8, Math.PI / 2],
    [31.2, 16.4, 0xf472b6, -Math.PI / 2],
    [-17.4, 30.8, 0xfacc15, 0],
    [17.4, 30.8, 0x34d399, 0],
  ];
  planterSpecs.forEach(([px, pz, col, rot]) => mapG.add(buildFlowerPlanter(px, pz, col, rot)));

  const benchSpecs: [number, number, number][] = [
    [-11.8, -5.2, Math.PI / 4],
    [11.8, -5.2, -Math.PI / 4],
    [-11.8, 6.2, (Math.PI * 3) / 4],
    [11.8, 6.2, -(Math.PI * 3) / 4],
    [-30.8, 7.6, Math.PI / 2],
    [-8.8, 30.8, Math.PI],
  ];
  benchSpecs.forEach(([bx, bz, rot]) => mapG.add(buildTownBench(bx, bz, rot)));

  // Town Guild Notice Board near spawn Plaza
  mapG.add(buildNoticeBoard(6.4, 8.8, -0.45));

  // Decorative Cargo Barrels & Crates beside Blacksmith, Shop & Houses
  mapG.add(buildCargoCluster(-31.2, -8.2, 0.3, false));
  mapG.add(buildCargoCluster(31.2, -8.2, -0.3, true));
  mapG.add(buildCargoCluster(30.8, 7.6, 0.5, true));
  mapG.add(buildCargoCluster(8.8, 30.8, -0.4, false));

  // 5. Underground Cavern Perimeter Walls, Glowing Mana Crystals & Floating Cavern Chandeliers
  const rockMat = makeStoneMat(0x212738, 0.92, 0.05);
  const crystalCyan = makeGlowMat(0x47d8ff, 1.35, 0.9);
  const crystalViolet = makeGlowMat(0xa86bff, 1.25, 0.9);
  for (let k = 0; k < 28; k++) {
    const a = (k / 28) * Math.PI * 2;
    const rad = 76 + (k % 3) * 6;
    const rx = Math.cos(a) * rad;
    const rz = Math.sin(a) * rad;
    const h = 16 + (k % 4) * 5;
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 5.2, h, 7), rockMat);
    pillar.position.set(rx, h / 2 - 1, rz);
    pillar.rotation.y = k * 0.7;
    mapG.add(pillar);

    if (k % 2 === 0) {
      const cry = new THREE.Mesh(
        new THREE.OctahedronGeometry(1.5, 0),
        k % 4 === 0 ? crystalCyan : crystalViolet
      );
      cry.scale.set(0.9, 2.3, 0.9);
      cry.position.set(rx * 0.93, 3.2 + (k % 3) * 1.1, rz * 0.93);
      cry.rotation.set(0.15, k, -0.15);
      mapG.add(cry);
    }
  }

  // Overhead floating glowing cavern crystal clusters for magical subterranean atmosphere
  const skyCrystals: THREE.Mesh[] = [];
  for (let c = 0; c < 8; c++) {
    const a = (c / 8) * Math.PI * 2 + 0.2;
    const rad = 24 + (c % 2) * 12;
    const skyCry = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.95, 0),
      makeGlowMat(c % 2 === 0 ? 0x5ce1ff : 0xc084fc, 1.45, 0.85)
    );
    skyCry.scale.set(0.75, 2.1, 0.75);
    skyCry.position.set(Math.cos(a) * rad, 24 + (c % 3) * 2.5, Math.sin(a) * rad);
    mapG.add(skyCry);
    skyCrystals.push(skyCry);
  }

  // Soft ambient cavern lights around plaza & house workshops
  const l1 = new THREE.PointLight(0x52dcff, 2.2, 42);
  l1.position.set(0, 7, -7);
  const l2 = new THREE.PointLight(0xff9c42, 2.0, 32);
  l2.position.set(-29, 5, -12);
  const l3 = new THREE.PointLight(0x4ef0d0, 2.0, 32);
  l3.position.set(29, 5, -12);
  mapG.add(l1, l2, l3);

  // 6. Relocated Forge Station (-29.4, -14.8) in front of West-North House & Shop Stall (+29.4, -14.8) in front of East-North House
  const forgeGroup = new THREE.Group();
  forgeGroup.position.set(-29.4, 0, -14.8);
  forgeGroup.rotation.y = Math.PI / 2;
  const fBase = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.6, 2.0), trimStone);
  fBase.position.y = 0.8;
  const fChimney = new THREE.Mesh(new THREE.BoxGeometry(1.1, 2.4, 1.1), makeStoneMat(0x3a4154, 0.9));
  fChimney.position.set(0, 2.6, -0.3);
  const fEmber = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.65, 0.95), makeGlowMat(0xff6b26, 2.0, 1));
  fEmber.position.set(0, 1.28, 0.6);
  const anvil = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.7, 0.65), makeStoneMat(0x1f2533, 0.35, 0.85));
  anvil.position.set(0.1, 0.95, 1.85);
  const anvilPed = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.55, 0.6, 10), makeStoneMat(0x523420));
  anvilPed.position.set(0.1, 0.3, 1.85);
  forgeGroup.add(fBase, fChimney, fEmber, anvil, anvilPed);
  mapG.add(forgeGroup);

  const stallGroup = new THREE.Group();
  stallGroup.position.set(29.4, 0, -14.8);
  stallGroup.rotation.y = -Math.PI / 2;
  const woodCounter = new THREE.Mesh(new THREE.BoxGeometry(2.9, 1.15, 1.55), makeStoneMat(0x633c22, 0.8));
  woodCounter.position.y = 0.58;
  const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 3.05, 8), makeStoneMat(0x4a2c18));
  poleL.position.set(-1.3, 1.52, 0.55);
  const poleR = poleL.clone();
  poleR.position.x = 1.3;
  const awning = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.25, 2.25), makeStoneMat(0x0f766e, 0.6));
  awning.position.set(0, 3.08, 0);
  awning.rotation.x = 0.16;
  const awningStripe = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.27, 2.28), makeStoneMat(0xfacc15, 0.55));
  awningStripe.position.set(0, 3.08, 0);
  awningStripe.rotation.x = 0.16;
  const potionProp = new THREE.Mesh(new THREE.OctahedronGeometry(0.25, 1), makeGlowMat(0xff4d6d, 1.4, 1));
  potionProp.position.set(-0.65, 1.42, 0.2);
  const stoneProp = new THREE.Mesh(new THREE.OctahedronGeometry(0.26, 0), makeGlowMat(0x38e8ff, 1.5, 1));
  stoneProp.position.set(0.6, 1.45, 0.2);
  stallGroup.add(woodCounter, poleL, poleR, awning, awningStripe, potionProp, stoneProp);
  mapG.add(stallGroup);

  // 7. Interactive Functional Town NPCs (Upgrade + Shop moved in front of Houses; Mentor stays in front of Castle)
  const npcDefs: {
    info: TownNpcInfo;
    classId: ClassId;
    appearance: { skinTone: string; hairColor: string; hairStyle: number; accentColor: string };
    fashionId: string;
    gearPlus: number;
    ringColor: number;
    tagBorder: string;
    rotY: number;
  }[] = [
    {
      info: {
        id: 'npc_upgrade',
        kind: 'upgrade',
        name: 'ช่างตีเหล็กวอลแคน',
        title: '🔨 NPC อัพเกรดไอเทม (+15)',
        x: -28.4,
        z: -10.8,
      },
      classId: 'swordsman',
      appearance: { skinTone: '#c58c63', hairColor: '#9e1f33', hairStyle: 0, accentColor: '#b45309' },
      fashionId: 'f5',
      gearPlus: 12,
      ringColor: 0xffaa2b,
      tagBorder: '#ffaa2bcc',
      rotY: Math.PI * 0.45,
    },
    {
      info: {
        id: 'npc_shop',
        kind: 'shop',
        name: 'แม่ค้าเอลาร่า',
        title: '🛍️ NPC ขายโพชั่น · เพชร · แฟชั่น',
        x: 28.4,
        z: -10.8,
      },
      classId: 'mage',
      appearance: { skinTone: '#f0c4a0', hairColor: '#cbd5e1', hairStyle: 1, accentColor: '#0f766e' },
      fashionId: 'f6',
      gearPlus: 10,
      ringColor: 0x3ef0d0,
      tagBorder: '#3ef0d0cc',
      rotY: -Math.PI * 0.45,
    },
    {
      info: {
        id: 'npc_mentor',
        kind: 'mentor',
        name: 'มหาปราชญ์มังกรเซราฟิน',
        title: '🐉 เควสสัตว์เลี้ยง · เปลี่ยนคลาส 2/3',
        x: 0,
        z: -20.5,
      },
      classId: 'mage',
      appearance: { skinTone: '#f0c4a0', hairColor: '#d4a017', hairStyle: 2, accentColor: '#6d28d9' },
      fashionId: 'f14',
      gearPlus: 15,
      ringColor: 0xc084fc,
      tagBorder: '#c084fccc',
      rotY: 0,
    },
  ];

  const npcs: TownNpcEntity[] = npcDefs.map((cfg) => {
    const group = new THREE.Group();
    group.position.set(cfg.info.x, 0, cfg.info.z);
    group.rotation.y = cfg.rotY;

    const rig = createCharacterRig(cfg.classId, cfg.appearance, cfg.fashionId, cfg.gearPlus);
    group.add(rig.root);

    const ring = new THREE.Mesh(
      new THREE.RingGeometry(1.5, 1.85, 36),
      new THREE.MeshBasicMaterial({
        color: cfg.ringColor,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.14;
    group.add(ring);

    mapG.add(group);

    const tagEl = document.createElement('div');
    tagEl.style.cssText = `position:fixed;transform:translate(-50%,-100%);pointer-events:auto;cursor:pointer;display:none;z-index:6;background:#090f22ee;border:1px solid ${cfg.tagBorder};color:#f8fafc;font-size:11px;font-weight:700;padding:4px 10px;border-radius:8px;white-space:nowrap;text-align:center;box-shadow:0 6px 18px rgba(0,0,0,0.45)`;
    tagEl.innerHTML = `<div style="color:#ffd24a;font-size:10px">${cfg.info.title}</div><div>${cfg.info.name}</div>`;
    tagEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      onClickNpc(cfg.info.kind);
    });
    overlayLayer.appendChild(tagEl);

    return {
      info: cfg.info,
      group,
      rig,
      ring,
      tagEl,
    };
  });

  // 7b. 4 Pairs of Colorful Chatting Villagers in front of the 4 Houses without functional NPCs!
  const chatPairs: ChatPairScript[] = [
    {
      // Pair 0: West-South House (-36, 12)
      turnIdx: 0,
      timer: 0.4,
      turnDuration: 3.4,
      lines: [
        { speaker: 0, mood: '✨', text: 'บ้านข้างๆ เสียงค้อนตี +15 ของลุงวอลแคนดังทั้งวันเลยแฮะ!' },
        { speaker: 1, mood: '😂', text: 'จริง! เมื่อกี้แก้วชาสั่นจนน้ำหก หมดแรงไปครึ่งแก้วเลย' },
        { speaker: 0, mood: '😍', text: 'แต่นักผจญภัยแถวนี้ชุดแฟชั่นเรืองแสงวิบวับกันสุดๆ อิจฉาจัง!' },
        { speaker: 1, mood: '🌿', text: 'เดี๋ยวพรุ่งนี้ข้าชวนเจ้าไปเก็บดอกมานาหน้าลานน้ำพุกันไหมล่ะ~' },
        { speaker: 0, mood: '💖', text: 'ได้เลย! แต่อย่าให้มังกรน้อยมาแอบงับดอกไม้เราไปอีกล่ะ!' },
      ],
    },
    {
      // Pair 1: East-South House (36, 12)
      turnIdx: 0,
      timer: 1.7,
      turnDuration: 3.5,
      lines: [
        { speaker: 0, mood: '🎶', text: 'วันนี้แม่ค้าเอลาร่าลดราคาชุดแฟชั่นหรือเปล่านะมีอา~' },
        { speaker: 1, mood: '💎', text: 'เจ๊แกนับเพชรยิ้มแก้มปริทั้งวันแล้วจ้า พี่บาร์ดี้!' },
        { speaker: 0, mood: '🎸', text: 'ไว้ข้าแต่งเพลง "ตำนานเพชรพันเม็ด" ให้เจ๊แกฟัง แลกโพชั่นฟรีดีกว่า!' },
        { speaker: 1, mood: '🤣', text: 'ระวังเจ๊แกเก็บค่าเช่าเวทีร้องเพลงคืนเป็นสองเท่านะพี่!' },
        { speaker: 0, mood: '😅', text: 'อุ๊ย... งั้นแอบซ้อมร้องเพลงเบาๆ หน้าบ้านเราตรงนี้พอ!' },
      ],
    },
    {
      // Pair 2: South-West House (-13, 36)
      turnIdx: 0,
      timer: 2.6,
      turnDuration: 3.6,
      lines: [
        { speaker: 0, mood: '⚔️', text: 'สมัยข้าหนุ่มๆ นะลิลลี่ ฟันดาบทีพื้นสะเทือนถึงประตูลานประลอง!' },
        { speaker: 1, mood: '❄️', text: 'โธ่ลุงแกเร็ธ สมัยนี้จอมเวทย์เขาร่ายฝนดาวตกผนึกดาวน้ำแข็งตกจากฟ้าแล้ว!' },
        { speaker: 0, mood: '😮', text: 'หา! น้ำแข็งรูปดาวตกจากฟ้าเลยเรอะ สวยแต่คงหนาวสะท้านถึงกระดูก!' },
        { speaker: 1, mood: '✨', text: 'แน่นอน! ถ้าลุงเดินเข้าใกล้นักเวทย์ระวังหนวดแข็งเป็นน้ำแข็งนะคิกๆ!' },
        { speaker: 0, mood: '🛡️', text: 'ฮ่าๆ ถ้าหนาวเดี๋ยวลุงใส่เกราะศิลาบังลมเอาก็สิ้นเรื่อง!' },
      ],
    },
    {
      // Pair 3: South-East House (13, 36)
      turnIdx: 0,
      timer: 1.1,
      turnDuration: 3.4,
      lines: [
        { speaker: 0, mood: '🐉', text: 'เจ้ามังกรจิ๋วของข้าวันนี้วิ่งไวมาก แค่บอสตายปุ๊บมันพุ่งเก็บของปั๊บ!' },
        { speaker: 1, mood: '🤩', text: 'ของข้าเลเวล 25 เปลี่ยนร่างแล้วนะปิปปิ้น เท่จนเพื่อนในเมืองเหลียวมอง!' },
        { speaker: 0, mood: '🔥', text: 'รอดูตอนเลเวล 50 สิ ท่านเซราฟินบอกจะได้เสริมพลังตั้ง 5 ช่องเลยนะ!' },
        { speaker: 1, mood: '💎', text: 'เตรียมเพชรไว้สุ่มออฟชั่นทองรัวๆ เลยงานนี้ รวยแน่นอน!' },
        { speaker: 0, mood: '😆', text: 'สู้ๆ! เดี๋ยวพวกเราไปปราบบอสแมพหาเพชรด้วยกัน!' },
      ],
    },
  ];

  const villagerSpecs: {
    id: string;
    name: string;
    roleTitle: string;
    pairIdx: number;
    partnerIdx: number;
    x: number;
    z: number;
    baseRotY: number;
    classId: ClassId;
    appearance: { skinTone: string; hairColor: string; hairStyle: number; accentColor: string };
    fashionId: string;
    accentHex: string;
    clickLines: string[];
  }[] = [
    // West-South House (-36, 12)
    {
      id: 'vil_lumina',
      name: 'ลูมิน่า',
      roleTitle: '💎 ช่างเจียระไน',
      pairIdx: 0,
      partnerIdx: 1,
      x: -29.2,
      z: 10.6,
      baseRotY: 0.35,
      classId: 'mage',
      appearance: { skinTone: '#f4c7a5', hairColor: '#38bdf8', hairStyle: 1, accentColor: '#ec4899' },
      fashionId: 'f0',
      accentHex: '#f472b6',
      clickLines: [
        '🌸 สวัสดีจ้าท่านนักผจญภัย! ชุดสวยจังเลยนะ!',
        '💎 ถ้าได้เพชรมาเยอะ อย่าลืมแวะดูแฟชั่นร้านเอลาร่าน้า~',
      ],
    },
    {
      id: 'vil_oliver',
      name: 'โอลิเวอร์',
      roleTitle: '🌿 นักสมุนไพร',
      pairIdx: 0,
      partnerIdx: 0,
      x: -28.8,
      z: 13.4,
      baseRotY: 2.75,
      classId: 'swordsman',
      appearance: { skinTone: '#d9a47a', hairColor: '#6b4226', hairStyle: 0, accentColor: '#10b981' },
      fashionId: 'f0',
      accentHex: '#34d399',
      clickLines: [
        '🌿 อ้าว! อย่าลืมพกยาฟื้นพลังติดกระเป๋าก่อนออกไปลุยบอสนะ!',
        '🍵 มานั่งจิบชาสมุนไพรหน้าบ้านกับพวกเราไหม?',
      ],
    },
    // East-South House (36, 12)
    {
      id: 'vil_bardy',
      name: 'บาร์ดี้',
      roleTitle: '🎶 นักขับลำนำ',
      pairIdx: 1,
      partnerIdx: 3,
      x: 29.2,
      z: 10.6,
      baseRotY: -0.35,
      classId: 'mage',
      appearance: { skinTone: '#eab996', hairColor: '#f59e0b', hairStyle: 2, accentColor: '#8b5cf6' },
      fashionId: 'f0',
      accentHex: '#c084fc',
      clickLines: [
        '🎵 ท่าทางท่านวันนี้จะดวงดีนะ! ให้ข้าบรรเลงเพลงนำโชคให้ไหม?',
        '🎶 ฟังเพลงประจำเมืองนี้เพลินๆ ก่อนออกล่ามอนเตอร์ได้เลย!',
      ],
    },
    {
      id: 'vil_mia',
      name: 'มีอา',
      roleTitle: '🛍️ ผู้ช่วยร้านค้า',
      pairIdx: 1,
      partnerIdx: 2,
      x: 28.8,
      z: 13.4,
      baseRotY: -2.75,
      classId: 'assassin',
      appearance: { skinTone: '#f5ccb0', hairColor: '#fb7185', hairStyle: 1, accentColor: '#f59e0b' },
      fashionId: 'f0',
      accentHex: '#fbbf24',
      clickLines: [
        '✨ ร้านพี่สาวเอลาร่าย้ายไปอยู่หน้าบ้านฝั่งเหนือแล้วนะคะ~',
        '🎀 พวกเรากำลังเม้าท์มอยเรื่องชุดแฟชั่น T15 สุดอลังการอยู่เลย!',
      ],
    },
    // South-West House (-13, 36)
    {
      id: 'vil_gareth',
      name: 'แกเร็ธ',
      roleTitle: '🛡️ อดีตอัศวิน',
      pairIdx: 2,
      partnerIdx: 5,
      x: -14.3,
      z: 29.2,
      baseRotY: 1.45,
      classId: 'swordsman',
      appearance: { skinTone: '#c88d62', hairColor: '#cbd5e1', hairStyle: 2, accentColor: '#f59e0b' },
      fashionId: 'f0',
      accentHex: '#f59e0b',
      clickLines: [
        '⚔️ ประตูทางใต้ตรงไปคือลานประลอง PVP ระวังตัวด้วยล่ะสหาย!',
        '🔨 อยากตีบวกดาบแกร่งๆ ต้องไปหาช่างตีเหล็กวอลแคนหน้าบ้านทางโน้น!',
      ],
    },
    {
      id: 'vil_lily',
      name: 'ลิลลี่',
      roleTitle: '❄️ ศิษย์จอมเวทย์',
      pairIdx: 2,
      partnerIdx: 4,
      x: -11.5,
      z: 29.1,
      baseRotY: -1.45,
      classId: 'mage',
      appearance: { skinTone: '#f6d2b8', hairColor: '#a78bfa', hairStyle: 1, accentColor: '#38bdf8' },
      fashionId: 'f0',
      accentHex: '#38bdf8',
      clickLines: [
        '❄️ ท่านเคยเห็นสกิลฝนดาวตกอาร์เคนหรือยังคะ? ผนึกดาวน้ำแข็งสวยสุดๆ เลย!',
        '✨ อัพ INT เยอะๆ แล้วร่ายเวทย์รัวๆ สนุกมากเลยนะคะ!',
      ],
    },
    // South-East House (13, 36)
    {
      id: 'vil_pippin',
      name: 'ปิปปิ้น',
      roleTitle: '🐉 คนเลี้ยงมังกร',
      pairIdx: 3,
      partnerIdx: 7,
      x: 11.5,
      z: 29.1,
      baseRotY: 1.45,
      classId: 'assassin',
      appearance: { skinTone: '#e8b892', hairColor: '#34d399', hairStyle: 0, accentColor: '#14b8a6' },
      fashionId: 'f0',
      accentHex: '#2dd4bf',
      clickLines: [
        '🐉 มังกรน้อยของท่านน่ารักไหม? พามันไปเก็บเลเวลถึง Lv.50 เลยนะ!',
        '🍗 เจ้าตัวเล็กมันช่วยวิ่งเก็บไอเทมดร็อปไวสุดๆ ไปเลยใช่ไหมล่ะ!',
      ],
    },
    {
      id: 'vil_felix',
      name: 'เฟลิกซ์',
      roleTitle: '🧭 นักผจญภัย',
      pairIdx: 3,
      partnerIdx: 6,
      x: 14.3,
      z: 29.2,
      baseRotY: -1.45,
      classId: 'swordsman',
      appearance: { skinTone: '#d69d72', hairColor: '#e11d48', hairStyle: 2, accentColor: '#6366f1' },
      fashionId: 'f0',
      accentHex: '#fb7185',
      clickLines: [
        '🧭 วาร์ป 4 มุมเมืองเชื่อมสู่ป่า ดินแดนหิมะ ทะเลทราย และภูเขาไฟเลยนะ!',
        '🔥 ถ้าเลเวล 30 แล้วอย่าลืมไปเปลี่ยนคลาส 2 ที่หน้าปราสาทนะสหาย!',
      ],
    },
  ];

  const villagers: VillagerEntity[] = [];
  villagerSpecs.forEach((vSpec, idx) => {
    const group = new THREE.Group();
    group.position.set(vSpec.x, 0, vSpec.z);
    group.rotation.y = vSpec.baseRotY;

    const rig = createCharacterRig(vSpec.classId, vSpec.appearance, vSpec.fashionId, 0);
    // Keep villagers unarmed & casual so they visibly read as friendly townsfolk
    rig.weaponR.visible = false;
    rig.weaponL.visible = false;
    if (rig.mageHalo) rig.mageHalo.visible = false;
    rig.auraRing.visible = false;
    group.add(rig.root);

    // Warm soft villager ground ring
    const softRing = new THREE.Mesh(
      new THREE.RingGeometry(0.95, 1.15, 24),
      new THREE.MeshBasicMaterial({
        color: vSpec.accentHex,
        transparent: true,
        opacity: 0.34,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
      })
    );
    softRing.rotation.x = -Math.PI / 2;
    softRing.position.y = 0.12;
    group.add(softRing);

    mapG.add(group);

    const wrapEl = document.createElement('div');
    wrapEl.style.cssText =
      'position:fixed;transform:translate(-50%,-100%);pointer-events:auto;cursor:pointer;display:none;z-index:4;text-align:center;user-select:none;';

    const bubbleEl = document.createElement('div');
    bubbleEl.style.cssText = `display:none;margin:0 auto 5px auto;max-width:210px;padding:6px 10px;border-radius:12px;background:rgba(13,19,38,0.94);border:1.5px solid ${vSpec.accentHex};color:#f8fafc;font-size:11px;font-weight:600;line-height:1.35;white-space:normal;box-shadow:0 6px 18px rgba(0,0,0,0.48), 0 0 12px ${vSpec.accentHex}33;transition:transform 0.2s ease, opacity 0.2s ease;`;

    const nameEl = document.createElement('div');
    nameEl.style.cssText = `display:inline-block;background:rgba(9,14,30,0.86);border:1px solid ${vSpec.accentHex}99;color:#e2e8f0;font-size:10px;font-weight:700;padding:2px 8px;border-radius:999px;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.35)`;
    nameEl.innerHTML = `<span style="color:${vSpec.accentHex}">${vSpec.roleTitle}</span> · ${vSpec.name}`;

    wrapEl.appendChild(bubbleEl);
    wrapEl.appendChild(nameEl);
    overlayLayer.appendChild(wrapEl);

    const entity: VillagerEntity = {
      id: vSpec.id,
      name: vSpec.name,
      roleTitle: vSpec.roleTitle,
      pairIdx: vSpec.pairIdx,
      partnerIdx: vSpec.partnerIdx,
      x: vSpec.x,
      z: vSpec.z,
      baseRotY: vSpec.baseRotY,
      accentHex: vSpec.accentHex,
      group,
      rig,
      wrapEl,
      bubbleEl,
      nameEl,
      overrideLine: null,
      overrideTimer: 0,
      clickLines: vSpec.clickLines,
      clickLineIdx: idx % vSpec.clickLines.length,
    };

    wrapEl.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      entity.overrideLine = `💬 ${entity.clickLines[entity.clickLineIdx % entity.clickLines.length]}`;
      entity.clickLineIdx += 1;
      entity.overrideTimer = 4.0;
    });

    villagers.push(entity);
  });

  // 8. Solid Building, Prop & NPC Colliders
  const colliders: TownCollider[] = [
    // Crystal fountain at (0, -7)
    { kind: 'circle', x: 0, z: -7, r: 3.9 },
    // Underground castle keep & front towers at (0, -34)
    { kind: 'box', x: 0, z: -34, hw: 15.8, hd: 10.6 },
    // 6 Houses (respect rotated orientation bounds)
    ...houseSpecs.map(([hx, hz, rot]) => {
      const sideways = Math.abs(Math.abs(rot) - Math.PI / 2) < 0.2;
      return {
        kind: 'box' as const,
        x: hx,
        z: hz,
        hw: sideways ? 4.1 : 4.5,
        hd: sideways ? 4.5 : 4.1,
      };
    }),
    // Relocated Forge & Merchant Stall props in front of West-North & East-North Houses
    { kind: 'circle', x: -29.4, z: -14.8, r: 2.15 },
    { kind: 'circle', x: 29.4, z: -14.8, r: 2.15 },
    // Notice board & cargo props
    { kind: 'circle', x: 6.4, z: 8.8, r: 1.25 },
    { kind: 'circle', x: -31.2, z: -8.2, r: 1.0 },
    { kind: 'circle', x: 31.2, z: -8.2, r: 1.0 },
    { kind: 'circle', x: 30.8, z: 7.6, r: 1.0 },
    { kind: 'circle', x: 8.8, z: 30.8, r: 1.0 },
    // Planters & benches outside walk lanes
    ...planterSpecs.map(([px, pz]) => ({ kind: 'circle' as const, x: px, z: pz, r: 1.05 })),
    ...benchSpecs.map(([bx, bz]) => ({ kind: 'circle' as const, x: bx, z: bz, r: 1.05 })),
    // Interactive Functional NPCs
    { kind: 'circle', x: -28.4, z: -10.8, r: 0.9 },
    { kind: 'circle', x: 28.4, z: -10.8, r: 0.9 },
    { kind: 'circle', x: 0, z: -20.5, r: 0.9 },
    // Villager NPCs
    ...villagers.map((v) => ({ kind: 'circle' as const, x: v.x, z: v.z, r: 0.78 })),
  ];

  const villagerGroups = villagers.map((v) => v.group);

  return {
    npcs,
    colliders,
    villagerGroups,
    onClickVillagerGroup: (obj: THREE.Object3D) => {
      let cur: THREE.Object3D | null = obj;
      while (cur && !villagers.some((v) => v.group === cur)) {
        cur = cur.parent;
      }
      const hit = villagers.find((v) => v.group === cur);
      if (!hit) return false;
      hit.overrideLine = `💬 ${hit.clickLines[hit.clickLineIdx % hit.clickLines.length]}`;
      hit.clickLineIdx += 1;
      hit.overrideTimer = 4.0;
      return true;
    },
    update: (elapsed, dt, playerPos, scrFn) => {
      fCrystal.rotation.y = elapsed * 1.1;
      fCrystal.position.y = 3.85 + Math.sin(elapsed * 2.2) * 0.2;
      fHalo.rotation.z = elapsed * 1.4;
      fWater.rotation.y = elapsed * 0.25;
      skyCrystals.forEach((sc, idx) => {
        sc.rotation.y = elapsed * (0.45 + (idx % 3) * 0.15);
        sc.position.y += Math.sin(elapsed * 1.5 + idx) * 0.0025;
      });

      // Advance each villager pair's conversation timer
      chatPairs.forEach((pair) => {
        pair.timer += dt;
        if (pair.timer >= pair.turnDuration) {
          pair.timer -= pair.turnDuration;
          pair.turnIdx = (pair.turnIdx + 1) % pair.lines.length;
        }
      });

      // Update functional NPCs
      npcs.forEach((npc, idx) => {
        npc.ring.rotation.z = elapsed * (idx === 0 ? 1.1 : -1.1);
        animateCharacterRig(npc.rig, {
          moving: false,
          speedRatio: 0,
          walkPhase: 0,
          attackTimer: 0,
          attackDuration: 0.25,
          comboStep: 0,
          skillTimer: 0,
          skillDuration: 0.3,
          skillAnim: 'guard',
          evading: false,
          hitTimer: 0,
          isDead: false,
          elapsed: elapsed + idx * 1.7,
          dt,
          idleDuration: 3.5 + ((elapsed + idx * 2.1) % 12),
        });
        const dist = Math.hypot(npc.info.x - playerPos.x, npc.info.z - playerPos.z);
        const [sx, sy, ok] = scrFn(new THREE.Vector3(npc.info.x, 3.25, npc.info.z));
        if (ok && dist < 58) {
          npc.tagEl.style.display = 'block';
          npc.tagEl.style.left = `${sx}px`;
          npc.tagEl.style.top = `${sy}px`;
        } else {
          npc.tagEl.style.display = 'none';
        }
      });

      // Update chatting villagers (animations, facing, speech bubbles)
      villagers.forEach((v, idx) => {
        if (v.overrideTimer > 0) {
          v.overrideTimer = Math.max(0, v.overrideTimer - dt);
          if (v.overrideTimer <= 0) v.overrideLine = null;
        }

        const pair = chatPairs[v.pairIdx];
        const line = pair.lines[pair.turnIdx];
        const partner = villagers[v.partnerIdx];
        const isFirstInPair = idx < v.partnerIdx;
        const isSpeakingPairTurn = (isFirstInPair ? 0 : 1) === line.speaker;
        const activeText = v.overrideLine || (isSpeakingPairTurn ? `${line.mood} ${line.text}` : '');

        // Turn gently toward player when greeted, otherwise face partner cleanly
        const playerDist = Math.hypot(v.x - playerPos.x, v.z - playerPos.z);
        let desiredYaw = v.baseRotY;
        if (v.overrideLine && playerDist < 12) {
          desiredYaw = Math.atan2(playerPos.x - v.x, playerPos.z - v.z);
        } else if (partner) {
          desiredYaw = Math.atan2(partner.x - v.x, partner.z - v.z);
        }
        const yawDiff = ((desiredYaw - v.group.rotation.y + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
        v.group.rotation.y += yawDiff * (1 - Math.exp(-8 * dt));

        animateCharacterRig(v.rig, {
          moving: false,
          speedRatio: 0,
          walkPhase: 0,
          attackTimer: 0,
          attackDuration: 0.25,
          comboStep: 0,
          skillTimer: 0,
          skillDuration: 0.3,
          skillAnim: 'guard',
          evading: false,
          hitTimer: 0,
          isDead: false,
          elapsed: elapsed + idx * 1.15,
          dt,
          idleDuration: activeText ? 0 : 3.5 + ((elapsed + idx * 1.7) % 12),
        });

        // Conversational upper-body talking & listening gestures overlaid smoothly on rig
        if (activeText) {
          const talkWave = Math.sin(elapsed * 6.8 + idx);
          v.rig.armR.rotation.x = -0.82 + talkWave * 0.26;
          v.rig.armR.rotation.z = -0.38 - Math.cos(elapsed * 5.2) * 0.14;
          v.rig.forearmR.rotation.x = -0.88 + Math.sin(elapsed * 7.5) * 0.22;
          v.rig.armL.rotation.x = -0.35 + Math.cos(elapsed * 4.5) * 0.14;
          v.rig.head.rotation.x = Math.sin(elapsed * 5.6) * 0.08;
          v.rig.hips.position.y += Math.abs(Math.sin(elapsed * 4.5)) * 0.025;
        } else {
          // Friendly attentive listener nod
          v.rig.armR.rotation.x = -0.15;
          v.rig.armR.rotation.z = -0.16;
          v.rig.armL.rotation.x = -0.15;
          v.rig.armL.rotation.z = 0.16;
          v.rig.head.rotation.x = Math.max(-0.04, Math.sin(elapsed * 2.8 + idx) * 0.09);
        }

        const [sx, sy, ok] = scrFn(new THREE.Vector3(v.x, 3.15, v.z));
        if (ok && playerDist < 48) {
          v.wrapEl.style.display = 'block';
          v.wrapEl.style.left = `${sx}px`;
          v.wrapEl.style.top = `${sy}px`;
          v.wrapEl.style.zIndex = activeText ? '7' : '4';

          if (activeText && playerDist < 36) {
            if (v.bubbleEl.textContent !== activeText) {
              v.bubbleEl.textContent = activeText;
            }
            v.bubbleEl.style.display = 'block';
          } else {
            v.bubbleEl.style.display = 'none';
          }
        } else {
          v.wrapEl.style.display = 'none';
        }
      });
    },
    dispose: () => {
      npcs.forEach((npc) => {
        if (npc.tagEl.parentNode) npc.tagEl.parentNode.removeChild(npc.tagEl);
        npc.rig.dispose();
      });
      villagers.forEach((v) => {
        if (v.wrapEl.parentNode) v.wrapEl.parentNode.removeChild(v.wrapEl);
        v.rig.dispose();
      });
    },
  };
}
