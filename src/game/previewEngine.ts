import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import { animateCharacterRig, CharacterRig, createCharacterRig } from './characterModel';
import { CharacterAppearance, ClassId, SkillAnimKind } from './types';

export type PreviewPoseMode = 'idle' | 'run' | 'attack' | 'skill';

function detectSoftwareGl(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class CharacterPreviewEngine {
  container: HTMLElement;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  isSoftwareGl: boolean;
  rig: CharacterRig | null = null;
  pedestalRing1: THREE.Mesh;
  pedestalRing2: THREE.Mesh;
  poseMode: PreviewPoseMode = 'idle';
  yaw = 0.25;
  autoRotate = true;
  dragging = false;
  lastX = 0;
  attackTimer = 0;
  comboStep = 0;
  skillTimer = 0;
  skillAnim: SkillAnimKind = 'overhead';
  walkPhase = 0;
  idleTimer = 0;
  frameId = 0;
  disposed = false;
  lastTime = performance.now();

  constructor(container: HTMLElement) {
    this.container = container;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x0b0f1c);
    this.scene.fog = new THREE.FogExp2(0x0b0f1c, 0.04);

    const w = Math.max(240, container.clientWidth);
    const h = Math.max(240, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(40, w / h, 0.1, 100);
    this.camera.position.set(0, 1.95, 5.2);
    this.camera.lookAt(0, 1.25, 0);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.18;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.display = 'block';
    container.style.touchAction = 'none';

    container.innerHTML = '';
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener('webglcontextlost', (e) => e.preventDefault());

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();

    // 3-Point Studio Lighting
    const hemi = new THREE.HemisphereLight(0xcbe3ff, 0x1e293b, 0.9);
    const key = new THREE.DirectionalLight(0xfff1dc, 1.85);
    key.position.set(4, 7, 5);
    key.castShadow = !this.isSoftwareGl;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.bias = -0.0005;
    const rim = new THREE.DirectionalLight(0x60a5fa, 1.15);
    rim.position.set(-4, 4, -5);
    this.scene.add(hemi, key, rim);

    // Pedestal
    const ped = new THREE.Mesh(
      new THREE.CylinderGeometry(1.5, 1.8, 0.28, 36),
      new THREE.MeshStandardMaterial({ color: 0x141b2e, metalness: 0.72, roughness: 0.3 })
    );
    ped.position.y = -0.14;
    ped.receiveShadow = true;
    this.scene.add(ped);

    this.pedestalRing1 = new THREE.Mesh(
      new THREE.TorusGeometry(1.52, 0.03, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0xf5b942, transparent: true, opacity: 0.85, blending: THREE.AdditiveBlending })
    );
    this.pedestalRing1.rotation.x = Math.PI / 2;
    this.pedestalRing1.position.y = 0.01;

    this.pedestalRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(1.92, 0.025, 8, 48),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.55, blending: THREE.AdditiveBlending })
    );
    this.pedestalRing2.rotation.x = Math.PI / 2;
    this.pedestalRing2.position.y = -0.12;
    this.scene.add(this.pedestalRing1, this.pedestalRing2);

    this.bindInput();
    this.tick();
  }

  bindInput() {
    const dom = this.renderer.domElement;
    dom.style.cursor = 'grab';
    dom.addEventListener('pointerdown', (e) => {
      this.dragging = true;
      this.autoRotate = false;
      this.lastX = e.clientX;
      dom.style.cursor = 'grabbing';
    });
    window.addEventListener('pointermove', this.onPointerMove);
    window.addEventListener('pointerup', this.onPointerUp);
    window.addEventListener('resize', this.onResize);
  }

  onPointerMove = (e: PointerEvent) => {
    if (!this.dragging) return;
    const dx = e.clientX - this.lastX;
    this.lastX = e.clientX;
    this.yaw += dx * 0.012;
  };

  onPointerUp = () => {
    this.dragging = false;
    this.renderer.domElement.style.cursor = 'grab';
  };

  onResize = () => {
    if (this.disposed || !this.container) return;
    const w = Math.max(240, this.container.clientWidth);
    const h = Math.max(240, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  setCharacter(
    classId: ClassId,
    appearance?: Partial<CharacterAppearance>,
    fashionId = 'f0',
    gearMaxPlus = 0
  ) {
    if (this.rig) {
      this.scene.remove(this.rig.root);
      this.rig.dispose();
    }
    this.rig = createCharacterRig(classId, appearance, fashionId, gearMaxPlus);
    this.rig.root.rotation.y = this.yaw;
    this.scene.add(this.rig.root);

    const ringColor = classId === 'mage' ? 0xa855f7 : classId === 'assassin' ? 0xf43f5e : 0xf5b942;
    (this.pedestalRing1.material as THREE.MeshBasicMaterial).color.setHex(ringColor);
  }

  triggerPose(mode: PreviewPoseMode) {
    this.poseMode = mode;
    if (mode === 'attack') {
      this.attackTimer = 0.42;
      this.comboStep = (this.comboStep + 1) % 3;
      this.skillTimer = 0;
    } else if (mode === 'skill') {
      const anims: SkillAnimKind[] = ['overhead', 'spin', 'cast', 'thrust'];
      this.skillAnim = anims[Math.floor(Math.random() * anims.length)];
      this.skillTimer = 0.72;
      this.attackTimer = 0;
    } else {
      this.attackTimer = 0;
      this.skillTimer = 0;
    }
  }

  tick = () => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min(0.05, (now - this.lastTime) / 1000);
    this.lastTime = now;
    const elapsed = now / 1000;

    if (this.autoRotate && !this.dragging) {
      this.yaw += dt * 0.45;
    }

    this.pedestalRing1.rotation.z = elapsed * 0.55;
    this.pedestalRing2.rotation.z = -elapsed * 0.35;

    if (this.rig) {
      this.rig.root.rotation.y = this.yaw;
      if (this.attackTimer > 0) this.attackTimer = Math.max(0, this.attackTimer - dt);
      if (this.skillTimer > 0) this.skillTimer = Math.max(0, this.skillTimer - dt);

      const isMoving = this.poseMode === 'run' && this.attackTimer <= 0 && this.skillTimer <= 0;
      if (isMoving) this.walkPhase += dt * 10;
      if (isMoving || this.attackTimer > 0 || this.skillTimer > 0) this.idleTimer = 0;
      else this.idleTimer = Math.min(120, this.idleTimer + dt);

      animateCharacterRig(this.rig, {
        moving: isMoving,
        speedRatio: 1,
        walkPhase: this.walkPhase,
        attackTimer: this.attackTimer,
        attackDuration: 0.42,
        comboStep: this.comboStep,
        skillTimer: this.skillTimer,
        skillDuration: 0.72,
        skillAnim: this.skillAnim,
        evading: false,
        hitTimer: 0,
        isDead: false,
        elapsed,
        dt,
        idleDuration: this.idleTimer,
      });
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (this.disposed) return;
        const state = sync && gl.getSyncParameter ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
        if (state === gl.UNSIGNALED) {
          this.frameId = window.setTimeout(poll, 5);
        } else {
          if (sync && gl.deleteSync) gl.deleteSync(sync);
          this.frameId = window.setTimeout(this.tick, 50);
        }
      };
      this.frameId = window.setTimeout(poll, 5);
    } else {
      this.frameId = requestAnimationFrame(this.tick);
    }
  };

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);
    window.removeEventListener('pointermove', this.onPointerMove);
    window.removeEventListener('pointerup', this.onPointerUp);
    window.removeEventListener('resize', this.onResize);
    if (this.rig) this.rig.dispose();
    this.renderer.dispose();
  }
}
