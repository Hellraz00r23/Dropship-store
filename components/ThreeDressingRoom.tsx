'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronDown, ChevronUp, Shirt, ShoppingBag } from 'lucide-react';
import { Product } from '@/lib/types';
import {
  addStudioLighting,
  createProceduralTextures,
  createRenderController,
  createStudioBundle,
  disposeObject3D,
  ProceduralTextureSet,
  RenderController,
  StudioRendererBundle,
} from '@/lib/three/studioEngine';
import {
  buildDressingMannequin,
  GarmentFitSize,
  WearableSlotItem,
} from '@/lib/three/proceduralModels';

interface Props {
  products: Product[];
  onAddToCart: (product: Product) => void;
}

const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();

type FittingCameraPreset = 'full' | 'torso' | 'wrist' | 'back';

const FITTING_CAMERAS: Record<
  FittingCameraPreset,
  { pos: [number, number, number]; target: [number, number, number]; label: string }
> = {
  full: { pos: [0.35, 1.35, 3.1], target: [0, 0.92, 0], label: 'Full Fit' },
  torso: { pos: [0.25, 1.38, 1.45], target: [0, 1.24, 0], label: 'Torso' },
  wrist: { pos: [-0.85, 1.05, 0.95], target: [-0.28, 0.95, 0.06], label: 'Wrist' },
  back: { pos: [-0.95, 1.45, -2.5], target: [0, 0.95, 0], label: 'Back 3/4' },
};

const GARMENT_COLORS = [
  { id: 'obsidian', label: 'Obsidian', hex: 0x1e2028, swatch: '#1e2028' },
  { id: 'olive', label: 'Field Olive', hex: 0x3b4939, swatch: '#3b4939' },
  { id: 'sand', label: 'Sandstone', hex: 0xc5b8a5, swatch: '#c5b8a5' },
  { id: 'navy', label: 'Midnight', hex: 0x1d2d44, swatch: '#1d2d44' },
  { id: 'emerald', label: 'Pine Green', hex: 0x14533e, swatch: '#14533e' },
];

const WEARABLE_SLOTS: { id: WearableSlotItem; label: string }[] = [
  { id: 'jacket', label: 'Shell Jacket' },
  { id: 'vest', label: 'Utility Vest' },
  { id: 'watch', label: 'Titanium Watch' },
  { id: 'headphones', label: 'Studio Audio' },
  { id: 'crossbody', label: 'Carry Sling' },
];

export default function ThreeDressingRoom({ products, onAddToCart }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [fitSize, setFitSize] = useState<GarmentFitSize>('M');
  const [heightScale, setHeightScale] = useState<number>(1.0);
  const [shoulderScale, setShoulderScale] = useState<number>(1.0);
  const [colorIdx, setColorIdx] = useState<number>(0);
  const [activeItems, setActiveItems] = useState<WearableSlotItem[]>(['jacket', 'watch', 'crossbody']);
  const [cameraPreset, setCameraPreset] = useState<FittingCameraPreset>('full');
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(false);

  const bundleRef = useRef<StudioRendererBundle | null>(null);
  const texturesRef = useRef<ProceduralTextureSet | null>(null);
  const controllerRef = useRef<RenderController | null>(null);
  const mannequinRef = useRef<THREE.Group | null>(null);
  const cameraAnimatingRef = useRef<boolean>(false);

  // Match wearable catalog products if imported
  const wearableProducts = products.filter(
    (p) =>
      p.status !== 'delisted' &&
      /watch|wear|jacket|coat|headphone|audio|bag|sling|vest|apparel|tech/i.test(
        `${p.title} ${p.niche} ${p.description}`
      )
  );

  useEffect(() => {
    const preset = FITTING_CAMERAS[cameraPreset];
    _camGoal.set(...preset.pos);
    _targetGoal.set(...preset.target);
    cameraAnimatingRef.current = true;
    controllerRef.current?.requestRender();
  }, [cameraPreset]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioBundle(container, {
      backgroundHex: 0x0c0e13,
      fogDensity: 0.024,
      fov: 40,
      cameraPos: FITTING_CAMERAS.full.pos,
      targetPos: FITTING_CAMERAS.full.target,
    });
    bundleRef.current = bundle;

    const textures = createProceduralTextures(bundle.renderer);
    texturesRef.current = textures;

    addStudioLighting(bundle.scene, bundle.isSoftwareGl, 3.2);

    // Dressing room architectural floor & circular brushed plinth
    const studioFloor = new THREE.Mesh(
      new THREE.CircleGeometry(4.5, 64),
      new THREE.MeshStandardMaterial({
        map: textures.limestone,
        roughness: 0.72,
        metalness: 0.05,
      })
    );
    studioFloor.rotation.x = -Math.PI / 2;
    studioFloor.receiveShadow = true;
    bundle.scene.add(studioFloor);

    // Architectural dressing mirror backdrop frame behind mannequin
    const mirrorGroup = new THREE.Group();
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0x27272a,
      metalness: 0.85,
      roughness: 0.25,
    });
    const mirrorBacking = new THREE.Mesh(new THREE.BoxGeometry(1.45, 2.25, 0.05), frameMat);
    mirrorBacking.position.set(-1.15, 1.15, -1.25);
    mirrorBacking.rotation.y = 0.42;
    mirrorBacking.castShadow = true;
    mirrorGroup.add(mirrorBacking);

    const mirrorGlass = new THREE.Mesh(
      new THREE.PlaneGeometry(1.32, 2.12),
      new THREE.MeshPhysicalMaterial({
        color: 0x94a3b8,
        metalness: 0.92,
        roughness: 0.08,
        clearcoat: 1.0,
      })
    );
    mirrorGlass.position.set(-1.13, 1.15, -1.22);
    mirrorGlass.rotation.y = 0.42;
    mirrorGroup.add(mirrorGlass);
    bundle.scene.add(mirrorGroup);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.4, 1.4),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.58,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.042;
    bundle.scene.add(shadowPlane);

    const controller = createRenderController(
      bundle.renderer,
      bundle.scene,
      bundle.camera,
      bundle.controls,
      bundle.isSoftwareGl
    );
    controllerRef.current = controller;

    controller.setFrameTick((delta) => {
      if (!cameraAnimatingRef.current) return false;
      const lambda = 7;
      bundle.camera.position.x = THREE.MathUtils.damp(bundle.camera.position.x, _camGoal.x, lambda, delta);
      bundle.camera.position.y = THREE.MathUtils.damp(bundle.camera.position.y, _camGoal.y, lambda, delta);
      bundle.camera.position.z = THREE.MathUtils.damp(bundle.camera.position.z, _camGoal.z, lambda, delta);
      bundle.controls.target.x = THREE.MathUtils.damp(bundle.controls.target.x, _targetGoal.x, lambda, delta);
      bundle.controls.target.y = THREE.MathUtils.damp(bundle.controls.target.y, _targetGoal.y, lambda, delta);
      bundle.controls.target.z = THREE.MathUtils.damp(bundle.controls.target.z, _targetGoal.z, lambda, delta);
      if (bundle.camera.position.distanceTo(_camGoal) < 0.02) {
        cameraAnimatingRef.current = false;
        return false;
      }
      return true;
    });

    const onStart = () => {
      cameraAnimatingRef.current = false;
      controller.requestRender();
    };
    const onChange = () => controller.requestRender();
    bundle.controls.addEventListener('start', onStart);
    bundle.controls.addEventListener('change', onChange);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 320);
      const h = Math.max(container.clientHeight, 300);
      bundle.camera.aspect = w / h;
      bundle.camera.updateProjectionMatrix();
      bundle.renderer.setSize(w, h);
      controller.requestRender();
    });
    resizeObserver.observe(container);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'h' || e.key === 'H') {
        const tag = (e.target as HTMLElement)?.tagName;
        if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') {
          setControlsCollapsed((prev) => !prev);
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);

    if (!bundle.isSoftwareGl) {
      bundle.renderer.compile(bundle.scene, bundle.camera);
    }
    controller.requestRender();

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      resizeObserver.disconnect();
      bundle.controls.removeEventListener('start', onStart);
      bundle.controls.removeEventListener('change', onChange);
      bundle.controls.dispose();
      controller.dispose();
      disposeObject3D(bundle.scene);
      textures.dispose();
      bundle.pmremTexture.dispose();
      bundle.renderer.dispose();
      bundleRef.current = null;
      texturesRef.current = null;
      controllerRef.current = null;
      mannequinRef.current = null;
    };
  }, []);

  // Rebuild mannequin when fit, proportions, garment colorway, or equipped items change
  useEffect(() => {
    const bundle = bundleRef.current;
    const textures = texturesRef.current;
    const controller = controllerRef.current;
    if (!bundle || !textures || !controller) return;

    if (mannequinRef.current) {
      bundle.scene.remove(mannequinRef.current);
      disposeObject3D(mannequinRef.current);
      mannequinRef.current = null;
    }

    const garmentColor = GARMENT_COLORS[colorIdx] || GARMENT_COLORS[0];
    const mannequin = buildDressingMannequin(
      {
        fitSize,
        heightScale,
        shoulderScale,
        garmentColorHex: garmentColor.hex,
        accentHex: 0x10b981,
        activeItems,
      },
      textures
    );
    bundle.scene.add(mannequin);
    mannequinRef.current = mannequin;
    controller.requestRender();
  }, [fitSize, heightScale, shoulderScale, colorIdx, activeItems]);

  const toggleItem = (slot: WearableSlotItem) => {
    setActiveItems((prev) =>
      prev.includes(slot) ? prev.filter((item) => item !== slot) : [...prev, slot]
    );
  };

  return (
    <div className="relative w-full h-[560px] bg-zinc-950 rounded-xl overflow-hidden border border-zinc-800 select-none">
      <div ref={mountRef} className="w-full h-full" />

      {/* Top-Left Spec Badge */}
      <div className="absolute top-3 left-3 pointer-events-none px-3.5 py-2 rounded-lg bg-zinc-950/90 border border-zinc-800 text-xs flex items-center gap-2.5">
        <Shirt className="w-4 h-4 text-emerald-400" />
        <div>
          <span className="font-semibold text-white">3D Virtual Dressing Room</span>
          <span className="text-zinc-400 ml-2 tabular-nums">
            Size {fitSize} &middot; {activeItems.length} equipped
          </span>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[96%] max-w-4xl flex flex-col items-center">
        <button
          type="button"
          onClick={() => setControlsCollapsed((prev) => !prev)}
          className="px-3.5 py-1 rounded-t-lg bg-zinc-950/95 border border-b-0 border-zinc-800 text-[11px] font-medium text-zinc-300 hover:text-white flex items-center gap-1 cursor-pointer"
        >
          {controlsCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Dressing Room Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!controlsCollapsed && (
          <div className="w-full rounded-xl bg-zinc-950/95 border border-zinc-800 p-3 space-y-2.5 text-xs">
            {/* Row 1: Wearable Garment & Gear Slots + Live Catalog Add-to-Bag */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1.5">
                {WEARABLE_SLOTS.map((slot) => {
                  const active = activeItems.includes(slot.id);
                  return (
                    <button
                      key={slot.id}
                      type="button"
                      onClick={() => toggleItem(slot.id)}
                      className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer transition-colors ${
                        active
                          ? 'bg-emerald-500 text-zinc-950 font-semibold'
                          : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 border border-zinc-800'
                      }`}
                    >
                      {active ? `✓ ${slot.label}` : `+ ${slot.label}`}
                    </button>
                  );
                })}
              </div>

              {wearableProducts.length > 0 && (
                <button
                  type="button"
                  onClick={() => onAddToCart(wearableProducts[0])}
                  className="px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-[11px] flex items-center gap-1.5 cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Add {wearableProducts[0].title.slice(0, 22)} (${wearableProducts[0].dynamicPrice.toFixed(2)})</span>
                </button>
              )}
            </div>

            {/* Row 2: Fit Size, Proportions, Color Swatches & Camera Views */}
            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
              {/* Size S/M/L/XL */}
              <div className="flex items-center gap-1">
                <span className="text-[11px] text-zinc-400 mr-1">Fit:</span>
                {(['S', 'M', 'L', 'XL'] as GarmentFitSize[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    onClick={() => setFitSize(sz)}
                    className={`w-7 h-7 rounded-md text-[11px] font-semibold cursor-pointer ${
                      fitSize === sz
                        ? 'bg-zinc-100 text-zinc-950'
                        : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                    }`}
                  >
                    {sz}
                  </button>
                ))}
              </div>

              {/* Height & Shoulder Sliders */}
              <div className="flex items-center gap-3 text-[11px] text-zinc-300">
                <label className="flex items-center gap-1.5">
                  <span className="text-zinc-400">Height</span>
                  <input
                    type="range"
                    min={0.9}
                    max={1.12}
                    step={0.02}
                    value={heightScale}
                    onChange={(e) => setHeightScale(Number(e.target.value))}
                    className="w-20 accent-emerald-400 cursor-pointer"
                  />
                </label>
                <label className="flex items-center gap-1.5">
                  <span className="text-zinc-400">Build</span>
                  <input
                    type="range"
                    min={0.9}
                    max={1.16}
                    step={0.02}
                    value={shoulderScale}
                    onChange={(e) => setShoulderScale(Number(e.target.value))}
                    className="w-20 accent-emerald-400 cursor-pointer"
                  />
                </label>
              </div>

              {/* Garment Color Swatches */}
              <div className="flex items-center gap-1.5">
                {GARMENT_COLORS.map((c, idx) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setColorIdx(idx)}
                    title={c.label}
                    aria-label={c.label}
                    className={`w-5 h-5 rounded-full border-2 cursor-pointer ${
                      colorIdx === idx ? 'border-emerald-400 scale-110' : 'border-zinc-700'
                    }`}
                    style={{ backgroundColor: c.swatch }}
                  />
                ))}
              </div>

              {/* Camera Presets */}
              <div className="flex items-center gap-1">
                {(Object.keys(FITTING_CAMERAS) as FittingCameraPreset[]).map((camKey) => (
                  <button
                    key={camKey}
                    type="button"
                    onClick={() => setCameraPreset(camKey)}
                    className={`px-2 py-1 rounded-md text-[11px] cursor-pointer ${
                      cameraPreset === camKey
                        ? 'bg-emerald-500 text-zinc-950 font-semibold'
                        : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 border border-zinc-800'
                    }`}
                  >
                    {FITTING_CAMERAS[camKey].label}
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
