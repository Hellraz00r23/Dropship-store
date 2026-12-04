import * as THREE from 'three';
import { Product } from '@/lib/types';
import { ProceduralTextureSet } from './studioEngine';

export type Product3DArchetype =
  | 'smartwatch'
  | 'desk_lamp'
  | 'audio_pod'
  | 'skincare_vessel'
  | 'apparel_jacket'
  | 'pet_feeder'
  | 'lounge_chair';

export type StudioFinishKey = 'titanium' | 'obsidian' | 'brass' | 'emerald';

export interface FinishPalette {
  label: string;
  swatchHex: string;
  primaryHex: number;
  secondaryHex: number;
  accentHex: number;
  metalness: number;
  roughness: number;
}

export const STUDIO_FINISHES: Record<StudioFinishKey, FinishPalette> = {
  titanium: {
    label: 'Matte Titanium',
    swatchHex: '#a1a1aa',
    primaryHex: 0xa1a1aa,
    secondaryHex: 0x27272a,
    accentHex: 0x10b981,
    metalness: 0.88,
    roughness: 0.24,
  },
  obsidian: {
    label: 'Obsidian Matte',
    swatchHex: '#18181b',
    primaryHex: 0x1e2026,
    secondaryHex: 0x09090b,
    accentHex: 0x34d399,
    metalness: 0.65,
    roughness: 0.32,
  },
  brass: {
    label: 'Brushed Brass',
    swatchHex: '#d4a359',
    primaryHex: 0xc89b54,
    secondaryHex: 0x27221d,
    accentHex: 0xf59e0b,
    metalness: 0.92,
    roughness: 0.2,
  },
  emerald: {
    label: 'Emerald Anodized',
    swatchHex: '#10b981',
    primaryHex: 0x147a58,
    secondaryHex: 0x11181c,
    accentHex: 0x6ee7b7,
    metalness: 0.78,
    roughness: 0.28,
  },
};

export function inferProduct3DArchetype(product?: Partial<Product> | null): Product3DArchetype {
  if (!product) return 'smartwatch';
  const text = `${product.title || ''} ${product.description || ''} ${product.niche || ''}`.toLowerCase();
  if (/jacket|coat|hoodie|shirt|vest|apparel|wear|sleeve|fashion|bag|pack/.test(text)) {
    return 'apparel_jacket';
  }
  if (/chair|sofa|stool|seat|lounge|cushion|ergonomic|furniture|table/.test(text)) {
    return 'lounge_chair';
  }
  if (/lamp|light|led|desk|monitor|stand|dock|home_lifestyle/.test(text)) {
    return 'desk_lamp';
  }
  if (/serum|cream|skin|beauty|bottle|mist|oil|skincare|beauty_skincare|diffuser/.test(text)) {
    return 'skincare_vessel';
  }
  if (/pet|dog|cat|feeder|collar|bowl|pet_innovation/.test(text)) {
    return 'pet_feeder';
  }
  if (/speaker|audio|headphone|earbud|sound|pod|amp/.test(text)) {
    return 'audio_pod';
  }
  return 'smartwatch';
}

function createDialFaceTexture(title: string, accentHex: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = '#07090d';
  ctx.fillRect(0, 0, 512, 512);

  // Subtle radial bezel dial
  ctx.strokeStyle = 'rgba(255,255,255,0.16)';
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.arc(256, 256, 210, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = accentHex;
  ctx.lineWidth = 10;
  ctx.beginPath();
  ctx.arc(256, 256, 178, -Math.PI * 0.7, Math.PI * 0.45);
  ctx.stroke();

  for (let i = 0; i < 60; i++) {
    const angle = (i / 60) * Math.PI * 2;
    const inner = i % 5 === 0 ? 190 : 200;
    const outer = 212;
    ctx.strokeStyle = i % 5 === 0 ? '#e4e4e7' : '#52525b';
    ctx.lineWidth = i % 5 === 0 ? 3 : 1.5;
    ctx.beginPath();
    ctx.moveTo(256 + Math.cos(angle) * inner, 256 + Math.sin(angle) * inner);
    ctx.lineTo(256 + Math.cos(angle) * outer, 256 + Math.sin(angle) * outer);
    ctx.stroke();
  }

  ctx.fillStyle = '#f4f4f5';
  ctx.font = 'bold 58px monospace';
  ctx.textAlign = 'center';
  ctx.fillText('10:09', 256, 245);

  ctx.fillStyle = accentHex;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(title.slice(0, 18).toUpperCase(), 256, 305);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function registerPart(
  group: THREE.Group,
  mesh: THREE.Object3D,
  explodeVec: [number, number, number],
  castShadow = true
) {
  mesh.userData.basePos = mesh.position.clone();
  mesh.userData.explodeOffset = new THREE.Vector3(explodeVec[0], explodeVec[1], explodeVec[2]);
  mesh.traverse((child) => {
    if (child instanceof THREE.Mesh) {
      child.castShadow = castShadow;
      child.receiveShadow = true;
    }
  });
  group.add(mesh);
}

/**
 * Grounds a group so its bounding box minimum Y sits cleanly at y = 0.
 */
function groundGroupBottomCenter(group: THREE.Group) {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  if (!box.isEmpty()) {
    const center = new THREE.Vector3();
    box.getCenter(center);
    group.children.forEach((child) => {
      child.position.x -= center.x;
      child.position.z -= center.z;
      child.position.y -= box.min.y;
      if (child.userData.basePos instanceof THREE.Vector3) {
        child.userData.basePos.copy(child.position);
      }
    });
  }
}

export function applyExplodeFactor(root: THREE.Group, factor: number) {
  root.traverse((obj) => {
    if (obj.userData.basePos instanceof THREE.Vector3 && obj.userData.explodeOffset instanceof THREE.Vector3) {
      obj.position
        .copy(obj.userData.basePos)
        .addScaledVector(obj.userData.explodeOffset, factor);
    }
  });
}

/**
 * Builds a 6–12 part composite procedural 3D product model with realistic PBR material contrast.
 */
export function buildProduct3DGroup(
  archetype: Product3DArchetype,
  finishKey: StudioFinishKey,
  textures: ProceduralTextureSet,
  isSoftwareGl: boolean,
  productTitle = 'Apex Hardware'
): THREE.Group {
  const palette = STUDIO_FINISHES[finishKey];
  const group = new THREE.Group();
  group.name = `product-${archetype}`;

  const primaryMetal = new THREE.MeshPhysicalMaterial({
    color: palette.primaryHex,
    metalness: palette.metalness,
    roughness: palette.roughness,
    anisotropy: 0.75,
    roughnessMap: textures.brushedMetal,
  });

  const mattePolymer = new THREE.MeshStandardMaterial({
    color: palette.secondaryHex,
    metalness: 0.08,
    roughness: 0.78,
  });

  const accentMetal = new THREE.MeshStandardMaterial({
    color: palette.accentHex,
    metalness: 0.5,
    roughness: 0.25,
    emissive: palette.accentHex,
    emissiveIntensity: 0.18,
  });

  const opticalGlass = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    metalness: 0,
    roughness: 0.04,
    ior: 1.56,
    thickness: 0.4,
    clearcoat: 1.0,
    transmission: isSoftwareGl ? 0 : 0.9,
    transparent: true,
    opacity: isSoftwareGl ? 0.35 : 1,
    depthWrite: false,
  });

  if (archetype === 'smartwatch') {
    // 1. Sculpted extruded titanium bezel frame
    const bezelShape = new THREE.Shape();
    const w = 0.28;
    const h = 0.34;
    const r = 0.07;
    bezelShape.moveTo(-w + r, -h);
    bezelShape.lineTo(w - r, -h);
    bezelShape.quadraticCurveTo(w, -h, w, -h + r);
    bezelShape.lineTo(w, h - r);
    bezelShape.quadraticCurveTo(w, h, w - r, h);
    bezelShape.lineTo(-w + r, h);
    bezelShape.quadraticCurveTo(-w, h, -w, h - r);
    bezelShape.lineTo(-w, -h + r);
    bezelShape.quadraticCurveTo(-w, -h, -w + r, -h);

    const chassisGeo = new THREE.ExtrudeGeometry(bezelShape, {
      depth: 0.14,
      bevelEnabled: true,
      bevelSegments: 4,
      steps: 1,
      bevelSize: 0.03,
      bevelThickness: 0.03,
    });
    chassisGeo.center();
    chassisGeo.computeTangents();
    const chassis = new THREE.Mesh(chassisGeo, primaryMetal);
    chassis.position.set(0, 0.56, 0);
    chassis.rotation.x = -0.32;
    registerPart(group, chassis, [0, 0.1, 0.1]);

    // 2. Internal biometric sensor core (revealed when exploded)
    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.18, 0.08, 32), accentMetal);
    core.rotation.x = Math.PI / 2 - 0.32;
    core.position.set(0, 0.56, -0.02);
    registerPart(group, core, [0, 0.05, -0.38]);

    // 3. AMOLED digital dial plate
    const dialTex = createDialFaceTexture(productTitle, palette.swatchHex);
    const dialMat = new THREE.MeshStandardMaterial({
      map: dialTex,
      roughness: 0.18,
      metalness: 0.1,
      emissive: 0xffffff,
      emissiveMap: dialTex,
      emissiveIntensity: 0.35,
    });
    const dial = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.56, 0.02), dialMat);
    dial.position.set(0, 0.58, 0.08);
    dial.rotation.x = -0.32;
    registerPart(group, dial, [0, 0.18, 0.32]);

    // 4. Sapphire crystal lens cover
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.58, 0.025), opticalGlass);
    lens.position.set(0, 0.59, 0.11);
    lens.rotation.x = -0.32;
    lens.renderOrder = 5;
    registerPart(group, lens, [0, 0.25, 0.58], false);

    // 5. Tactile knurled crown + action button
    const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.08, 20), accentMetal);
    crown.rotation.z = Math.PI / 2;
    crown.position.set(0.32, 0.62, 0.02);
    registerPart(group, crown, [0.28, 0.12, 0]);

    const sideBtn = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.14, 0.06), primaryMetal);
    sideBtn.position.set(0.31, 0.44, -0.02);
    sideBtn.rotation.x = -0.32;
    registerPart(group, sideBtn, [0.24, -0.02, 0]);

    // 6-7. Ribbed strap arch + charging stand plinth
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0, 0.24, -0.08),
      new THREE.Vector3(0, 0.16, -0.26),
      new THREE.Vector3(0, 0.5, -0.38),
      new THREE.Vector3(0, 0.85, -0.18),
      new THREE.Vector3(0, 0.88, -0.04),
    ]);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 36, 0.11, 14, false), mattePolymer);
    strap.scale.set(1.5, 1, 0.45);
    registerPart(group, strap, [0, -0.04, -0.32]);

    // 8. Brushed charging cradle dock at base
    const dockPoints = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.42, 0),
      new THREE.Vector2(0.4, 0.07),
      new THREE.Vector2(0.28, 0.1),
      new THREE.Vector2(0, 0.1),
    ];
    const dock = new THREE.Mesh(new THREE.LatheGeometry(dockPoints, 40), mattePolymer);
    registerPart(group, dock, [0, -0.2, 0]);

    const dockRing = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.015, 12, 48), accentMetal);
    dockRing.rotation.x = Math.PI / 2;
    dockRing.position.set(0, 0.095, 0);
    registerPart(group, dockRing, [0, -0.12, 0]);
  } else if (archetype === 'desk_lamp') {
    // 1. Weighted brushed metal base + wireless pad ring
    const basePoints = [
      new THREE.Vector2(0, 0),
      new THREE.Vector2(0.42, 0),
      new THREE.Vector2(0.41, 0.045),
      new THREE.Vector2(0.36, 0.065),
      new THREE.Vector2(0, 0.065),
    ];
    const base = new THREE.Mesh(new THREE.LatheGeometry(basePoints, 48), mattePolymer);
    registerPart(group, base, [0, -0.15, 0]);

    const qiRing = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.012, 12, 36), accentMetal);
    qiRing.rotation.x = Math.PI / 2;
    qiRing.position.set(0.1, 0.068, 0.08);
    registerPart(group, qiRing, [0, 0.02, 0.15]);

    // 2. Lower pivot knuckle
    const pivot1 = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.12, 24), accentMetal);
    pivot1.rotation.z = Math.PI / 2;
    pivot1.position.set(-0.22, 0.12, -0.12);
    registerPart(group, pivot1, [-0.12, 0.05, -0.1]);

    // 3. Dual parallel articulated arms
    const arm1 = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.72, 0.05), primaryMetal);
    arm1.position.set(-0.22, 0.44, -0.22);
    arm1.rotation.x = -0.3;
    registerPart(group, arm1, [-0.18, 0.16, -0.12]);

    // 4. Elbow brass/titanium joint
    const elbow = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.048, 0.1, 24), accentMetal);
    elbow.rotation.z = Math.PI / 2;
    elbow.position.set(-0.22, 0.78, -0.32);
    registerPart(group, elbow, [-0.22, 0.28, -0.15]);

    // 5. Upper cantilevered arm
    const arm2 = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.58, 0.045), primaryMetal);
    arm2.position.set(-0.1, 0.96, -0.1);
    arm2.rotation.x = 0.85;
    arm2.rotation.z = -0.25;
    registerPart(group, arm2, [0, 0.36, 0]);

    // 6. Linear LED bar housing
    const headBody = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.045, 0.12), primaryMetal);
    headBody.position.set(0.04, 1.12, 0.14);
    registerPart(group, headBody, [0, 0.52, 0.1]);

    // 7. Frosted warm LED optical diffuser
    const diffuserMat = new THREE.MeshStandardMaterial({
      color: 0xfff3d6,
      emissive: 0xffdf9e,
      emissiveIntensity: 1.4,
      roughness: 0.35,
      metalness: 0,
    });
    const diffuser = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.015, 0.085), diffuserMat);
    diffuser.position.set(0.04, 1.095, 0.14);
    registerPart(group, diffuser, [0, 0.38, 0.15]);

    // 8. Touch dimmer dial cap
    const dimmer = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.045, 0.035, 24), accentMetal);
    dimmer.position.set(-0.22, 0.08, 0.14);
    registerPart(group, dimmer, [-0.1, 0.12, 0.14]);
  } else if (archetype === 'audio_pod') {
    // 1. Weighted vibration-damping silicone base ring
    const foot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.35, 0.06, 40), mattePolymer);
    foot.position.set(0, 0.03, 0);
    registerPart(group, foot, [0, -0.18, 0]);

    // 2. Lathe-turned acoustic chamber body
    const bodyPts = [
      new THREE.Vector2(0, 0.06),
      new THREE.Vector2(0.34, 0.06),
      new THREE.Vector2(0.39, 0.25),
      new THREE.Vector2(0.38, 0.62),
      new THREE.Vector2(0.31, 0.78),
      new THREE.Vector2(0, 0.78),
    ];
    const outerShell = new THREE.Mesh(new THREE.LatheGeometry(bodyPts, 48), primaryMetal);
    registerPart(group, outerShell, [0, 0.05, 0]);

    // 3. Acoustic fabric wrap band
    const wrapMat = new THREE.MeshPhysicalMaterial({
      color: palette.secondaryHex,
      map: textures.fabricWeave,
      roughness: 0.9,
      metalness: 0.02,
      sheen: 0.8,
      sheenRoughness: 0.6,
    });
    const grilleBand = new THREE.Mesh(new THREE.CylinderGeometry(0.395, 0.395, 0.44, 48, 1, true), wrapMat);
    grilleBand.position.set(0, 0.42, 0);
    registerPart(group, grilleBand, [0, 0.16, 0.28]);

    // 4. Exposed internal copper woofer driver (seen when exploded)
    const driverCone = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.26, 0.16, 36), accentMetal);
    driverCone.position.set(0, 0.44, 0);
    registerPart(group, driverCone, [0, 0.35, -0.25]);

    // 5. Recessed top control cap
    const topCap = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.04, 40), mattePolymer);
    topCap.position.set(0, 0.79, 0);
    registerPart(group, topCap, [0, 0.48, 0]);

    // 6. Status halo light ring
    const haloRing = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.014, 12, 40), accentMetal);
    haloRing.rotation.x = Math.PI / 2;
    haloRing.position.set(0, 0.815, 0);
    registerPart(group, haloRing, [0, 0.62, 0]);
  } else if (archetype === 'skincare_vessel') {
    // 1. Pedestal tray
    const tray = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.42, 0.045, 48), mattePolymer);
    tray.position.set(0, 0.022, 0);
    registerPart(group, tray, [0, -0.18, 0]);

    // 2. Lathe frosted outer glass apothecary bottle
    const bottlePts = [
      new THREE.Vector2(0, 0.05),
      new THREE.Vector2(0.26, 0.05),
      new THREE.Vector2(0.29, 0.14),
      new THREE.Vector2(0.29, 0.62),
      new THREE.Vector2(0.16, 0.76),
      new THREE.Vector2(0.14, 0.86),
      new THREE.Vector2(0, 0.86),
    ];
    const glassVessel = new THREE.Mesh(new THREE.LatheGeometry(bottlePts, 48), opticalGlass);
    glassVessel.renderOrder = 4;
    registerPart(group, glassVessel, [0, 0.1, 0], false);

    // 3. Inner golden/emerald active serum core
    const serumMat = new THREE.MeshPhysicalMaterial({
      color: palette.accentHex,
      roughness: 0.14,
      metalness: 0.15,
      clearcoat: 0.9,
    });
    const innerSerum = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.48, 36), serumMat);
    innerSerum.position.set(0, 0.34, 0);
    registerPart(group, innerSerum, [0, -0.02, 0.28]);

    // 4. Machined metallic collar ring
    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.155, 0.165, 0.11, 36), primaryMetal);
    collar.position.set(0, 0.88, 0);
    registerPart(group, collar, [0, 0.34, 0]);

    // 5. Glass dropper pipette stem
    const pipette = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.015, 0.44, 16), opticalGlass);
    pipette.position.set(0, 0.66, 0);
    registerPart(group, pipette, [0, 0.5, 0], false);

    // 6. Sculpted pump/dropper cap
    const cap = new THREE.Mesh(new THREE.CapsuleGeometry(0.085, 0.12, 8, 24), mattePolymer);
    cap.position.set(0, 1.03, 0);
    registerPart(group, cap, [0, 0.64, 0]);

    // 7. Front metallic emblem badge
    const badge = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.28, 0.018), primaryMetal);
    badge.position.set(0, 0.4, 0.295);
    registerPart(group, badge, [0, 0.1, 0.42]);
  } else if (archetype === 'pet_feeder') {
    // 1. Non-slip curved plinth
    const base = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.12, 0.72), mattePolymer);
    base.position.set(0, 0.06, 0);
    registerPart(group, base, [0, -0.15, 0]);

    // 2. Removable stainless feeding bowl
    const bowlPts = [
      new THREE.Vector2(0, 0.08),
      new THREE.Vector2(0.22, 0.08),
      new THREE.Vector2(0.28, 0.21),
      new THREE.Vector2(0.25, 0.21),
      new THREE.Vector2(0.2, 0.1),
      new THREE.Vector2(0, 0.1),
    ];
    const bowl = new THREE.Mesh(new THREE.LatheGeometry(bowlPts, 40), primaryMetal);
    bowl.position.set(0, 0.03, 0.16);
    registerPart(group, bowl, [0, 0.05, 0.36]);

    // 3. Elevated dispenser tower
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 0.68, 32), primaryMetal);
    tower.position.set(0, 0.46, -0.14);
    registerPart(group, tower, [0, 0.12, -0.14]);

    // 4. Translucent kibble hopper window
    const hopper = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.36, 32), opticalGlass);
    hopper.position.set(0, 0.86, -0.14);
    registerPart(group, hopper, [0, 0.36, -0.14], false);

    // 5. Airtight silicone seal lid
    const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.06, 32), accentMetal);
    lid.position.set(0, 1.07, -0.14);
    registerPart(group, lid, [0, 0.6, -0.14]);

    // 6. Dispensing chute lip
    const chute = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.12, 0.18), mattePolymer);
    chute.position.set(0, 0.34, 0.06);
    chute.rotation.x = 0.4;
    registerPart(group, chute, [0, 0.18, 0.18]);
  } else if (archetype === 'lounge_chair') {
    // 1-4. Four tapered oak/metal splayed legs with brass ferrules
    const woodMat = new THREE.MeshStandardMaterial({
      map: textures.oakWood,
      roughness: 0.55,
      metalness: 0.05,
    });
    const legCoords: [number, number][] = [
      [-0.36, -0.34],
      [0.36, -0.34],
      [-0.38, 0.34],
      [0.38, 0.34],
    ];
    legCoords.forEach(([lx, lz], idx) => {
      const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.022, 0.46, 16), woodMat);
      leg.position.set(lx, 0.23, lz);
      leg.rotation.z = lx < 0 ? -0.12 : 0.12;
      leg.rotation.x = lz < 0 ? 0.1 : -0.1;
      registerPart(group, leg, [lx * 0.45, -0.18, lz * 0.45]);

      const ferrule = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.021, 0.07, 16), accentMetal);
      ferrule.position.set(lx * 1.04, 0.035, lz * 1.04);
      registerPart(group, ferrule, [lx * 0.5, -0.25 + idx * 0.001, lz * 0.5]);
    });

    // 5. Structural cross cradle frame
    const frame = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.05, 0.68), primaryMetal);
    frame.position.set(0, 0.46, 0);
    registerPart(group, frame, [0, 0, 0]);

    // 6. Molded curved backrest shell
    const fabricMat = new THREE.MeshPhysicalMaterial({
      color: palette.primaryHex === 0x1e2026 ? 0x2f333c : 0xd6d2c8,
      map: textures.fabricWeave,
      roughness: 0.88,
      metalness: 0.02,
      sheen: 0.85,
      sheenRoughness: 0.6,
    });
    const seatCushion = new THREE.Mesh(new THREE.BoxGeometry(0.78, 0.14, 0.72), fabricMat);
    seatCushion.position.set(0, 0.56, 0.02);
    registerPart(group, seatCushion, [0, 0.22, 0]);

    // 7. Curved upholstered backrest
    const backRest = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.56, 0.12), fabricMat);
    backRest.position.set(0, 0.86, -0.32);
    backRest.rotation.x = -0.18;
    registerPart(group, backRest, [0, 0.36, -0.26]);

    // 8. Accent lumbar bolster pillow
    const bolster = new THREE.Mesh(new THREE.CapsuleGeometry(0.09, 0.44, 8, 20), accentMetal);
    bolster.rotation.z = Math.PI / 2;
    bolster.position.set(0, 0.71, -0.18);
    registerPart(group, bolster, [0, 0.42, 0.2]);
  } else {
    // 'apparel_jacket' — 8-part tailored technical shell jacket mounted on studio bust form
    const shellMat = new THREE.MeshPhysicalMaterial({
      color: palette.primaryHex,
      map: textures.fabricWeave,
      roughness: 0.76,
      metalness: 0.06,
      sheen: 0.9,
      sheenRoughness: 0.5,
    });
    // 1. Studio display base + chrome pole
    const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.04, 36), mattePolymer);
    standBase.position.set(0, 0.02, 0);
    registerPart(group, standBase, [0, -0.2, 0]);

    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 16), primaryMetal);
    pole.position.set(0, 0.34, 0);
    registerPart(group, pole, [0, -0.12, 0]);

    // 2. Sculpted jacket torso shell
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.21, 0.64, 24), shellMat);
    torso.scale.set(1.22, 1, 0.72);
    torso.position.set(0, 0.86, 0);
    registerPart(group, torso, [0, 0.1, 0]);

    // 3. Tailored collar stand
    const collar = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.13, 0.12, 24, 1, true),
      mattePolymer
    );
    collar.position.set(0, 1.22, 0);
    registerPart(group, collar, [0, 0.38, 0]);

    // 4. Center waterproof zipper placket
    const placket = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.62, 0.03), accentMetal);
    placket.position.set(0, 0.86, 0.165);
    registerPart(group, placket, [0, 0.12, 0.28]);

    // 5-6. Articulated left & right sleeves
    [-1, 1].forEach((side) => {
      const sleeveCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(side * 0.28, 1.12, 0),
        new THREE.Vector3(side * 0.38, 0.88, 0.02),
        new THREE.Vector3(side * 0.4, 0.62, 0.08),
      ]);
      const sleeve = new THREE.Mesh(new THREE.TubeGeometry(sleeveCurve, 20, 0.075, 16, false), shellMat);
      registerPart(group, sleeve, [side * 0.34, 0.12, 0]);

      const cuff = new THREE.Mesh(new THREE.CylinderGeometry(0.078, 0.078, 0.05, 16), mattePolymer);
      cuff.position.set(side * 0.4, 0.61, 0.08);
      registerPart(group, cuff, [side * 0.42, 0.02, 0.08]);
    });

    // 7. Utility chest pocket flap
    const pocket = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.025), mattePolymer);
    pocket.position.set(0.13, 0.96, 0.16);
    registerPart(group, pocket, [0.14, 0.2, 0.28]);
  }

  groundGroupBottomCenter(group);
  return group;
}

export type GarmentFitSize = 'S' | 'M' | 'L' | 'XL';
export type WearableSlotItem = 'jacket' | 'vest' | 'watch' | 'headphones' | 'crossbody';

export interface DressingRoomOptions {
  fitSize: GarmentFitSize;
  heightScale: number;
  shoulderScale: number;
  garmentColorHex: number;
  accentHex: number;
  activeItems: WearableSlotItem[];
}

const SIZE_SCALES: Record<GarmentFitSize, { torso: number; chest: number; waist: number }> = {
  S: { torso: 0.92, chest: 0.92, waist: 0.88 },
  M: { torso: 1.0, chest: 1.0, waist: 0.98 },
  L: { torso: 1.08, chest: 1.1, waist: 1.07 },
  XL: { torso: 1.16, chest: 1.2, waist: 1.18 },
};

/**
 * Builds an articulated 3D studio mannequin wearing live configurable products/garments.
 */
export function buildDressingMannequin(
  opts: DressingRoomOptions,
  textures: ProceduralTextureSet
): THREE.Group {
  const root = new THREE.Group();
  root.name = 'dressing-mannequin';

  const fit = SIZE_SCALES[opts.fitSize];
  const shoulderW = 0.24 * fit.chest * opts.shoulderScale;

  const mannequinBodyMat = new THREE.MeshPhysicalMaterial({
    color: 0xd4d4d8,
    roughness: 0.42,
    metalness: 0.08,
    clearcoat: 0.25,
  });

  const jointMat = new THREE.MeshStandardMaterial({
    color: 0x3f3f46,
    metalness: 0.85,
    roughness: 0.25,
  });

  const fabricMat = new THREE.MeshPhysicalMaterial({
    color: opts.garmentColorHex,
    map: textures.fabricWeave,
    roughness: 0.78,
    metalness: 0.04,
    sheen: 0.85,
    sheenRoughness: 0.55,
  });

  const accentMat = new THREE.MeshStandardMaterial({
    color: opts.accentHex,
    metalness: 0.72,
    roughness: 0.24,
  });

  // 1. Brushed weighted display base + vertical stand rod
  const standBase = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.38, 0.04, 48), jointMat);
  standBase.position.set(0, 0.02, 0);
  standBase.castShadow = true;
  standBase.receiveShadow = true;
  root.add(standBase);

  const figure = new THREE.Group();
  figure.scale.set(1, opts.heightScale, 1);

  // 2. Sculpted legs & shoes
  [-0.11, 0.11].forEach((lx) => {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.046, 0.84, 20), mannequinBodyMat);
    leg.position.set(lx, 0.46, 0);
    leg.castShadow = true;
    figure.add(leg);

    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.065, 0.22), jointMat);
    shoe.position.set(lx, 0.065, 0.04);
    shoe.castShadow = true;
    figure.add(shoe);
  });

  // 3. Pelvis & waist
  const pelvis = new THREE.Mesh(
    new THREE.CylinderGeometry(0.15 * fit.waist, 0.145 * fit.waist, 0.22, 24),
    mannequinBodyMat
  );
  pelvis.scale.set(1.18, 1, 0.78);
  pelvis.position.set(0, 0.94, 0);
  pelvis.castShadow = true;
  figure.add(pelvis);

  // 4. Torso form
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * fit.chest, 0.14 * fit.waist, 0.48, 28),
    mannequinBodyMat
  );
  torso.scale.set(1.25 * opts.shoulderScale, 1, 0.76);
  torso.position.set(0, 1.28, 0);
  torso.castShadow = true;
  figure.add(torso);

  // 5. Neck & sculpted head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.06, 0.12, 20), mannequinBodyMat);
  neck.position.set(0, 1.56, 0);
  figure.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.115, 28, 24), mannequinBodyMat);
  head.scale.set(0.88, 1.12, 0.95);
  head.position.set(0, 1.72, 0);
  head.castShadow = true;
  figure.add(head);

  // 6. Articulated arms & wrists
  [-1, 1].forEach((side) => {
    const shoulder = new THREE.Mesh(new THREE.SphereGeometry(0.056, 16, 16), jointMat);
    shoulder.position.set(side * shoulderW, 1.46, 0);
    figure.add(shoulder);

    const upperArm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.3, 18), mannequinBodyMat);
    upperArm.position.set(side * (shoulderW + 0.03), 1.3, 0);
    upperArm.rotation.z = side * 0.14;
    upperArm.castShadow = true;
    figure.add(upperArm);

    const forearm = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.032, 0.28, 18), mannequinBodyMat);
    forearm.position.set(side * (shoulderW + 0.07), 1.04, 0.04);
    forearm.rotation.x = -0.22;
    forearm.rotation.z = side * 0.06;
    forearm.castShadow = true;
    figure.add(forearm);
  });

  // --- Equipped 3D Apparel & Gear Layers ---

  // A. Tailored Technical Jacket
  if (opts.activeItems.includes('jacket')) {
    const jacketTorso = new THREE.Mesh(
      new THREE.CylinderGeometry(0.205 * fit.chest, 0.17 * fit.waist, 0.56, 28),
      fabricMat
    );
    jacketTorso.scale.set(1.26 * opts.shoulderScale, 1, 0.8);
    jacketTorso.position.set(0, 1.24, 0);
    jacketTorso.castShadow = true;
    figure.add(jacketTorso);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.088, 0.105, 0.09, 24, 1, true), accentMat);
    collar.position.set(0, 1.54, 0);
    figure.add(collar);

    const zip = new THREE.Mesh(new THREE.BoxGeometry(0.022, 0.54, 0.02), accentMat);
    zip.position.set(0, 1.24, 0.145 * fit.chest);
    figure.add(zip);

    [-1, 1].forEach((side) => {
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.046, 0.54, 18), fabricMat);
      sleeve.position.set(side * (shoulderW + 0.045), 1.21, 0.015);
      sleeve.rotation.z = side * 0.12;
      sleeve.rotation.x = -0.1;
      sleeve.castShadow = true;
      figure.add(sleeve);
    });
  }

  // B. Tactical Utility Vest
  if (opts.activeItems.includes('vest')) {
    const vestBody = new THREE.Mesh(
      new THREE.CylinderGeometry(0.215 * fit.chest, 0.185 * fit.waist, 0.44, 24),
      jointMat
    );
    vestBody.scale.set(1.22 * opts.shoulderScale, 1, 0.86);
    vestBody.position.set(0, 1.26, 0);
    vestBody.castShadow = true;
    figure.add(vestBody);

    [-0.08, 0.08].forEach((px) => {
      const pouch = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.12, 0.035), accentMat);
      pouch.position.set(px, 1.18, 0.155 * fit.chest);
      figure.add(pouch);
    });
  }

  // C. Chrono Titanium Smartwatch on Left Wrist
  if (opts.activeItems.includes('watch')) {
    const wristX = -(shoulderW + 0.075);
    const wristBand = new THREE.Mesh(new THREE.TorusGeometry(0.04, 0.014, 10, 24), jointMat);
    wristBand.rotation.x = Math.PI / 2 - 0.22;
    wristBand.position.set(wristX, 0.94, 0.065);
    figure.add(wristBand);

    const watchFace = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.016, 20), accentMat);
    watchFace.rotation.z = Math.PI / 2;
    watchFace.position.set(wristX - 0.036, 0.94, 0.065);
    figure.add(watchFace);
  }

  // D. Studio Over-Ear Acoustic Headphones
  if (opts.activeItems.includes('headphones')) {
    const headband = new THREE.Mesh(
      new THREE.TorusGeometry(0.118, 0.016, 12, 32, Math.PI),
      jointMat
    );
    headband.position.set(0, 1.73, 0);
    figure.add(headband);

    [-1, 1].forEach((side) => {
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.046, 0.046, 0.036, 24), accentMat);
      cup.rotation.z = Math.PI / 2;
      cup.position.set(side * 0.115, 1.71, 0);
      cup.castShadow = true;
      figure.add(cup);
    });
  }

  // E. Crossbody Everyday Carry Pack
  if (opts.activeItems.includes('crossbody')) {
    const strapCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(0.14 * fit.chest, 1.48, 0.11),
      new THREE.Vector3(-0.08 * fit.waist, 1.15, 0.145 * fit.chest),
      new THREE.Vector3(-0.18 * fit.waist, 1.0, -0.02),
      new THREE.Vector3(0.12 * fit.chest, 1.44, -0.11),
    ]);
    const strap = new THREE.Mesh(new THREE.TubeGeometry(strapCurve, 32, 0.016, 10, true), jointMat);
    figure.add(strap);

    const slingBag = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.22, 0.075), accentMat);
    slingBag.position.set(-0.09, 1.14, 0.155 * fit.chest);
    slingBag.rotation.z = 0.28;
    slingBag.castShadow = true;
    figure.add(slingBag);
  }

  root.add(figure);
  return root;
}

export type FloorMaterialKey = 'oak' | 'concrete' | 'limestone' | 'blueprint';

export interface FloorPlanRoomConfig {
  widthMeters: number;
  depthMeters: number;
  floorMaterial: FloorMaterialKey;
  wallColorHex: number;
  showWalls: boolean;
}

/**
 * Builds the architectural room & floor plan environment with blueprint grid,
 * baseboards, cutaway walls, window light frame, and reference furniture.
 */
export function buildFloorPlanRoom(
  config: FloorPlanRoomConfig,
  textures: ProceduralTextureSet
): THREE.Group {
  const room = new THREE.Group();
  room.name = 'floor-plan-room';

  const w = config.widthMeters;
  const d = config.depthMeters;
  const wallH = 2.65;
  const wallThick = 0.12;

  const floorTex =
    config.floorMaterial === 'oak'
      ? textures.oakWood
      : config.floorMaterial === 'concrete'
      ? textures.concrete
      : config.floorMaterial === 'limestone'
      ? textures.limestone
      : textures.studioGrid;

  floorTex.repeat.set(Math.max(1, Math.round(w * 0.85)), Math.max(1, Math.round(d * 0.85)));

  const floorMat = new THREE.MeshStandardMaterial({
    map: floorTex,
    roughness: config.floorMaterial === 'concrete' ? 0.45 : config.floorMaterial === 'oak' ? 0.62 : 0.72,
    metalness: 0.04,
  });

  const floorSlab = new THREE.Mesh(new THREE.BoxGeometry(w, 0.08, d), floorMat);
  floorSlab.position.set(0, -0.04, 0);
  floorSlab.receiveShadow = true;
  room.add(floorSlab);

  // Subtle architectural grid overlay for blueprint precision (offset Y >= 0.004 + polygonOffset)
  const gridHelper = new THREE.GridHelper(Math.max(w, d), Math.round(Math.max(w, d) * 2), 0x10b981, 0x27272a);
  gridHelper.position.y = 0.004;
  (gridHelper.material as THREE.Material).transparent = true;
  (gridHelper.material as THREE.Material).opacity = config.floorMaterial === 'blueprint' ? 0.65 : 0.2;
  room.add(gridHelper);

  if (config.showWalls) {
    const wallMat = new THREE.MeshStandardMaterial({
      color: config.wallColorHex,
      roughness: 0.86,
      metalness: 0.02,
    });
    const trimMat = new THREE.MeshStandardMaterial({
      color: 0x18181b,
      roughness: 0.55,
      metalness: 0.25,
    });

    // North back wall
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(w + wallThick * 2, wallH, wallThick), wallMat);
    backWall.position.set(0, wallH / 2, -d / 2 - wallThick / 2);
    backWall.receiveShadow = true;
    backWall.castShadow = true;
    room.add(backWall);

    // West left wall
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(wallThick, wallH, d), wallMat);
    leftWall.position.set(-w / 2 - wallThick / 2, wallH / 2, 0);
    leftWall.receiveShadow = true;
    leftWall.castShadow = true;
    room.add(leftWall);

    // Architectural window bay on back wall
    const winFrame = new THREE.Mesh(new THREE.BoxGeometry(1.65, 1.25, 0.06), trimMat);
    winFrame.position.set(0.4, 1.45, -d / 2 + 0.01);
    room.add(winFrame);

    const winPane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.5, 1.1),
      new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.28 })
    );
    winPane.position.set(0.4, 1.45, -d / 2 + 0.045);
    room.add(winPane);

    // Baseboards
    const backTrim = new THREE.Mesh(new THREE.BoxGeometry(w, 0.1, 0.03), trimMat);
    backTrim.position.set(0, 0.05, -d / 2 + 0.015);
    room.add(backTrim);

    const leftTrim = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.1, d), trimMat);
    leftTrim.position.set(-w / 2 + 0.015, 0.05, 0);
    room.add(leftTrim);
  }

  // Reference architectural rug (offset +0.02 on Y to prevent Z-fighting)
  const rugMat = new THREE.MeshPhysicalMaterial({
    color: 0x3f3f46,
    map: textures.fabricWeave,
    roughness: 0.94,
    metalness: 0,
    sheen: 0.65,
  });
  const rug = new THREE.Mesh(new THREE.BoxGeometry(Math.min(w * 0.56, 2.8), 0.02, Math.min(d * 0.48, 2.0)), rugMat);
  rug.position.set(0.25, 0.01, 0.35);
  rug.receiveShadow = true;
  room.add(rug);

  // Reference Studio Desk along back-left wall so tabletop products look realistic in situ
  const deskGroup = new THREE.Group();
  const deskWoodMat = new THREE.MeshStandardMaterial({
    map: textures.oakWood,
    roughness: 0.52,
    metalness: 0.06,
  });
  const deskLegMat = new THREE.MeshStandardMaterial({
    color: 0x18181b,
    roughness: 0.35,
    metalness: 0.8,
  });
  const deskTop = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.05, 0.78), deskWoodMat);
  deskTop.position.set(0, 0.75, 0);
  deskTop.castShadow = true;
  deskTop.receiveShadow = true;
  deskGroup.add(deskTop);

  [
    [-0.72, -0.32],
    [0.72, -0.32],
    [-0.72, 0.32],
    [0.72, 0.32],
  ].forEach(([dx, dz]) => {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.74, 0.045), deskLegMat);
    leg.position.set(dx, 0.37, dz);
    leg.castShadow = true;
    deskGroup.add(leg);
  });

  deskGroup.position.set(-w / 2 + 1.05, 0, -d / 2 + 0.52);
  room.add(deskGroup);

  return room;
}
