import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { RectAreaLightUniformsLib } from 'three/addons/lights/RectAreaLightUniformsLib.js';

export function detectSoftwareGl(): boolean {
  if (typeof document === 'undefined') return false;
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param) || '');
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return false;
  }
}

export interface StudioRendererBundle {
  renderer: THREE.WebGLRenderer;
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  controls: OrbitControls;
  isSoftwareGl: boolean;
  pmremTexture: THREE.Texture;
}

export function createStudioBundle(
  mountEl: HTMLElement,
  options?: {
    backgroundHex?: number;
    fogDensity?: number;
    fov?: number;
    cameraPos?: [number, number, number];
    targetPos?: [number, number, number];
  }
): StudioRendererBundle {
  const isSoftwareGl = detectSoftwareGl();
  const width = Math.max(mountEl.clientWidth, 320);
  const height = Math.max(mountEl.clientHeight, 260);

  const renderer = new THREE.WebGLRenderer({
    antialias: !isSoftwareGl,
    powerPreference: 'high-performance',
    preserveDrawingBuffer: false,
  });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
  renderer.setSize(width, height);
  renderer.shadowMap.enabled = !isSoftwareGl;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  mountEl.innerHTML = '';
  mountEl.appendChild(renderer.domElement);

  const bgHex = options?.backgroundHex ?? 0x0c0d10;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(bgHex);
  scene.fog = new THREE.FogExp2(bgHex, options?.fogDensity ?? 0.025);

  const pmremGenerator = new THREE.PMREMGenerator(renderer);
  const roomEnv = new RoomEnvironment();
  const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
  scene.environment = envTarget.texture;
  scene.environmentIntensity = 0.85;
  roomEnv.dispose();
  pmremGenerator.dispose();

  const camera = new THREE.PerspectiveCamera(options?.fov ?? 40, width / height, 0.05, 80);
  const [cx, cy, cz] = options?.cameraPos ?? [2.4, 1.8, 3.0];
  camera.position.set(cx, cy, cz);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = !isSoftwareGl;
  controls.dampingFactor = 0.07;
  controls.minDistance = 0.65;
  controls.maxDistance = 18;
  controls.maxPolarAngle = Math.PI * 0.495;
  const [tx, ty, tz] = options?.targetPos ?? [0, 0.55, 0];
  controls.target.set(tx, ty, tz);
  controls.update();

  return {
    renderer,
    scene,
    camera,
    controls,
    isSoftwareGl,
    pmremTexture: envTarget.texture,
  };
}

export interface StudioLightRig {
  keyLight: THREE.DirectionalLight;
  hemiLight: THREE.HemisphereLight;
  rimLight: THREE.DirectionalLight;
  softboxes: THREE.RectAreaLight[];
}

export function addStudioLighting(
  scene: THREE.Scene,
  isSoftwareGl: boolean,
  shadowExtent = 3.5
): StudioLightRig {
  // Warm key light + cool sky/ground HemisphereLight contrast
  const hemiLight = new THREE.HemisphereLight(0xdbeafe, 0x18181b, 0.72);
  hemiLight.position.set(0, 12, 0);
  scene.add(hemiLight);

  const keyLight = new THREE.DirectionalLight(0xfff1dc, 2.25);
  keyLight.position.set(4.5, 7.2, 4.8);
  keyLight.castShadow = !isSoftwareGl;
  keyLight.shadow.mapSize.width = 1024;
  keyLight.shadow.mapSize.height = 1024;
  keyLight.shadow.camera.near = 0.5;
  keyLight.shadow.camera.far = 24;
  keyLight.shadow.camera.left = -shadowExtent;
  keyLight.shadow.camera.right = shadowExtent;
  keyLight.shadow.camera.top = shadowExtent;
  keyLight.shadow.camera.bottom = -shadowExtent;
  keyLight.shadow.bias = -0.0005;
  keyLight.shadow.normalBias = 0.02;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight(0x93c5fd, 1.05);
  rimLight.position.set(-4.5, 4.0, -4.2);
  scene.add(rimLight);

  const softboxes: THREE.RectAreaLight[] = [];
  if (!isSoftwareGl) {
    RectAreaLightUniformsLib.init();
    const overheadSoftbox = new THREE.RectAreaLight(0xffffff, 2.8, 3.2, 1.6);
    overheadSoftbox.position.set(0, 4.2, 1.4);
    overheadSoftbox.lookAt(0, 0.4, 0);
    scene.add(overheadSoftbox);

    const sideSoftbox = new THREE.RectAreaLight(0x34d399, 1.1, 1.4, 2.4);
    sideSoftbox.position.set(-3.2, 2.0, -1.2);
    sideSoftbox.lookAt(0, 0.6, 0);
    scene.add(sideSoftbox);

    softboxes.push(overheadSoftbox, sideSoftbox);
  }

  return { keyLight, hemiLight, rimLight, softboxes };
}

export interface ProceduralTextureSet {
  contactShadow: THREE.CanvasTexture;
  studioGrid: THREE.CanvasTexture;
  oakWood: THREE.CanvasTexture;
  concrete: THREE.CanvasTexture;
  limestone: THREE.CanvasTexture;
  brushedMetal: THREE.CanvasTexture;
  fabricWeave: THREE.CanvasTexture;
  dispose: () => void;
}

export function createProceduralTextures(renderer: THREE.WebGLRenderer): ProceduralTextureSet {
  const maxAniso = Math.min(renderer.capabilities.getMaxAnisotropy() || 1, 8);

  // 1. Soft radial contact shadow
  const shadowCanvas = document.createElement('canvas');
  shadowCanvas.width = 256;
  shadowCanvas.height = 256;
  const sCtx = shadowCanvas.getContext('2d')!;
  const grad = sCtx.createRadialGradient(128, 128, 10, 128, 128, 126);
  grad.addColorStop(0, 'rgba(0,0,0,0.68)');
  grad.addColorStop(0.55, 'rgba(0,0,0,0.28)');
  grad.addColorStop(1, 'rgba(0,0,0,0)');
  sCtx.fillStyle = grad;
  sCtx.fillRect(0, 0, 256, 256);
  const contactShadow = new THREE.CanvasTexture(shadowCanvas);
  contactShadow.colorSpace = THREE.SRGBColorSpace;

  // 2. Architectural studio blueprint grid
  const gridCanvas = document.createElement('canvas');
  gridCanvas.width = 512;
  gridCanvas.height = 512;
  const gCtx = gridCanvas.getContext('2d')!;
  gCtx.fillStyle = '#111318';
  gCtx.fillRect(0, 0, 512, 512);
  gCtx.strokeStyle = 'rgba(255,255,255,0.05)';
  gCtx.lineWidth = 1;
  for (let i = 0; i <= 512; i += 32) {
    gCtx.beginPath();
    gCtx.moveTo(i, 0);
    gCtx.lineTo(i, 512);
    gCtx.stroke();
    gCtx.beginPath();
    gCtx.moveTo(0, i);
    gCtx.lineTo(512, i);
    gCtx.stroke();
  }
  gCtx.strokeStyle = 'rgba(16,185,129,0.18)';
  gCtx.lineWidth = 2;
  gCtx.strokeRect(0, 0, 512, 512);
  const studioGrid = new THREE.CanvasTexture(gridCanvas);
  studioGrid.colorSpace = THREE.SRGBColorSpace;
  studioGrid.wrapS = THREE.RepeatWrapping;
  studioGrid.wrapT = THREE.RepeatWrapping;
  studioGrid.anisotropy = maxAniso;

  // 3. Warm smoked oak wood planks
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 512;
  woodCanvas.height = 512;
  const wCtx = woodCanvas.getContext('2d')!;
  wCtx.fillStyle = '#5c4330';
  wCtx.fillRect(0, 0, 512, 512);
  const plankH = 64;
  for (let y = 0; y < 512; y += plankH) {
    const shade = ((y / plankH) % 3) * 8 - 8;
    wCtx.fillStyle = `rgb(${94 + shade}, ${69 + shade}, ${49 + shade})`;
    wCtx.fillRect(0, y, 512, plankH - 2);
    wCtx.fillStyle = 'rgba(24, 15, 9, 0.45)';
    wCtx.fillRect(0, y + plankH - 2, 512, 2);
    for (let k = 0; k < 28; k++) {
      wCtx.strokeStyle = k % 2 === 0 ? 'rgba(35,20,12,0.16)' : 'rgba(140,104,76,0.12)';
      wCtx.lineWidth = 1.2;
      const gy = y + 4 + ((k * 17) % (plankH - 8));
      wCtx.beginPath();
      wCtx.moveTo(0, gy);
      wCtx.bezierCurveTo(170, gy + ((k % 3) - 1) * 4, 340, gy - ((k % 3) - 1) * 3, 512, gy);
      wCtx.stroke();
    }
  }
  const oakWood = new THREE.CanvasTexture(woodCanvas);
  oakWood.colorSpace = THREE.SRGBColorSpace;
  oakWood.wrapS = THREE.RepeatWrapping;
  oakWood.wrapT = THREE.RepeatWrapping;
  oakWood.anisotropy = maxAniso;

  // 4. Polished concrete
  const concCanvas = document.createElement('canvas');
  concCanvas.width = 512;
  concCanvas.height = 512;
  const cCtx = concCanvas.getContext('2d')!;
  cCtx.fillStyle = '#2d3036';
  cCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % 512;
    const y = (i * 137) % 512;
    const r = 1 + (i % 4);
    cCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.055)';
    cCtx.fillRect(x, y, r, r);
  }
  cCtx.strokeStyle = 'rgba(0,0,0,0.22)';
  cCtx.lineWidth = 1.5;
  cCtx.strokeRect(0, 0, 512, 512);
  const concrete = new THREE.CanvasTexture(concCanvas);
  concrete.colorSpace = THREE.SRGBColorSpace;
  concrete.wrapS = THREE.RepeatWrapping;
  concrete.wrapT = THREE.RepeatWrapping;
  concrete.anisotropy = maxAniso;

  // 5. Warm limestone tile
  const limeCanvas = document.createElement('canvas');
  limeCanvas.width = 512;
  limeCanvas.height = 512;
  const lCtx = limeCanvas.getContext('2d')!;
  lCtx.fillStyle = '#b9b2a4';
  lCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 900; i++) {
    const x = (i * 89) % 512;
    const y = (i * 193) % 512;
    lCtx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.05)' : 'rgba(60,52,40,0.04)';
    lCtx.fillRect(x, y, 3, 2);
  }
  lCtx.strokeStyle = 'rgba(70,64,54,0.3)';
  lCtx.lineWidth = 2;
  lCtx.strokeRect(0, 0, 256, 256);
  lCtx.strokeRect(256, 0, 256, 256);
  lCtx.strokeRect(0, 256, 256, 256);
  lCtx.strokeRect(256, 256, 256, 256);
  const limestone = new THREE.CanvasTexture(limeCanvas);
  limestone.colorSpace = THREE.SRGBColorSpace;
  limestone.wrapS = THREE.RepeatWrapping;
  limestone.wrapT = THREE.RepeatWrapping;
  limestone.anisotropy = maxAniso;

  // 6. Brushed metal linear roughness/albedo grain (linear data)
  const metalCanvas = document.createElement('canvas');
  metalCanvas.width = 256;
  metalCanvas.height = 256;
  const mCtx = metalCanvas.getContext('2d')!;
  mCtx.fillStyle = '#9a9a9a';
  mCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 135 + ((y * 29) % 45);
    mCtx.fillStyle = `rgb(${v},${v},${v})`;
    mCtx.fillRect(0, y, 256, 1);
  }
  const brushedMetal = new THREE.CanvasTexture(metalCanvas);
  brushedMetal.wrapS = THREE.RepeatWrapping;
  brushedMetal.wrapT = THREE.RepeatWrapping;
  brushedMetal.anisotropy = maxAniso;

  // 7. Textile / woven bouclé pattern
  const fabCanvas = document.createElement('canvas');
  fabCanvas.width = 256;
  fabCanvas.height = 256;
  const fCtx = fabCanvas.getContext('2d')!;
  fCtx.fillStyle = '#dad6ce';
  fCtx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 4) {
    for (let x = 0; x < 256; x += 4) {
      fCtx.fillStyle = (x + y) % 8 === 0 ? 'rgba(0,0,0,0.06)' : 'rgba(255,255,255,0.06)';
      fCtx.fillRect(x, y, 2, 2);
    }
  }
  const fabricWeave = new THREE.CanvasTexture(fabCanvas);
  fabricWeave.colorSpace = THREE.SRGBColorSpace;
  fabricWeave.wrapS = THREE.RepeatWrapping;
  fabricWeave.wrapT = THREE.RepeatWrapping;
  fabricWeave.repeat.set(3, 3);
  fabricWeave.anisotropy = maxAniso;

  return {
    contactShadow,
    studioGrid,
    oakWood,
    concrete,
    limestone,
    brushedMetal,
    fabricWeave,
    dispose: () => {
      contactShadow.dispose();
      studioGrid.dispose();
      oakWood.dispose();
      concrete.dispose();
      limestone.dispose();
      brushedMetal.dispose();
      fabricWeave.dispose();
    },
  };
}

export interface RenderController {
  requestRender: () => void;
  setFrameTick: (fn: (delta: number) => boolean) => void;
  dispose: () => void;
}

/**
 * Coalesced, on-demand + transition-aware render controller.
 * Respects software WebGL pacing via gl.fenceSync + 80ms cooldown.
 */
export function createRenderController(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  controls: OrbitControls,
  isSoftwareGl: boolean
): RenderController {
  let frameId = 0;
  let renderBusy = false;
  let renderDirty = false;
  let disposed = false;
  let lastTime = performance.now();
  let frameTick: ((delta: number) => boolean) | null = null;

  function afterDraw(cb: () => void) {
    if (disposed) return;
    const gl = renderer.getContext() as WebGL2RenderingContext;
    if (!gl || typeof gl.fenceSync !== 'function') {
      frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const state = sync ? gl.getSyncParameter(sync, gl.SYNC_STATUS) : gl.SIGNALED;
      if (state === gl.UNSIGNALED) {
        frameId = window.setTimeout(poll, 5);
      } else {
        if (sync) gl.deleteSync(sync);
        frameId = window.setTimeout(cb, 80);
      }
    };
    frameId = window.setTimeout(poll, 5);
  }

  function requestRender() {
    if (disposed) return;
    if (renderBusy) {
      renderDirty = true;
      return;
    }
    renderBusy = true;
    frameId = requestAnimationFrame(() => {
      if (disposed) return;
      renderDirty = false;
      const now = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;

      let keepAnimating = false;
      if (frameTick) {
        keepAnimating = frameTick(delta);
      }
      const controlsUpdated = controls.update();
      if (controlsUpdated && !isSoftwareGl) {
        keepAnimating = true;
      }

      renderer.render(scene, camera);

      const done = () => {
        renderBusy = false;
        if (!disposed && (renderDirty || keepAnimating)) {
          requestRender();
        }
      };

      if (isSoftwareGl) {
        afterDraw(done);
      } else {
        done();
      }
    });
  }

  return {
    requestRender,
    setFrameTick: (fn) => {
      frameTick = fn;
    },
    dispose: () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
    },
  };
}

export function disposeObject3D(root: THREE.Object3D) {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh || obj instanceof THREE.Line || obj instanceof THREE.Points) {
      obj.geometry?.dispose();
      const mat = obj.material;
      if (Array.isArray(mat)) {
        mat.forEach((m) => m.dispose());
      } else if (mat) {
        mat.dispose();
      }
    }
  });
}
