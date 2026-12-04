'use client';

import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { ChevronDown, ChevronUp, RotateCw, Layers } from 'lucide-react';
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
  applyExplodeFactor,
  buildProduct3DGroup,
  inferProduct3DArchetype,
  Product3DArchetype,
  STUDIO_FINISHES,
  StudioFinishKey,
} from '@/lib/three/proceduralModels';

interface Props {
  product?: Partial<Product> | null;
  archetypeOverride?: Product3DArchetype;
  heightClassName?: string;
  compact?: boolean;
}

const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();

type CameraPreset = 'hero' | 'top' | 'side' | 'detail';

const CAMERA_PRESETS: Record<CameraPreset, { pos: [number, number, number]; target: [number, number, number]; label: string }> = {
  hero: { pos: [1.55, 1.15, 1.85], target: [0, 0.45, 0], label: '3/4 Hero' },
  top: { pos: [0.02, 2.35, 0.45], target: [0, 0.35, 0], label: 'Top' },
  side: { pos: [2.1, 0.65, 0.05], target: [0, 0.45, 0], label: 'Profile' },
  detail: { pos: [0.65, 0.72, 1.05], target: [0, 0.52, 0], label: 'Macro' },
};

export default function ThreeProductViewer({
  product,
  archetypeOverride,
  heightClassName = 'h-[420px]',
  compact = false,
}: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [finish, setFinish] = useState<StudioFinishKey>('titanium');
  const [explodeTarget, setExplodeTarget] = useState<number>(0);
  const [turntable, setTurntable] = useState<boolean>(false);
  const [cameraPreset, setCameraPreset] = useState<CameraPreset>('hero');
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(false);

  const archetype: Product3DArchetype =
    archetypeOverride || inferProduct3DArchetype(product);

  // Refs bridging React controls into the stable WebGL scene
  const bundleRef = useRef<StudioRendererBundle | null>(null);
  const texturesRef = useRef<ProceduralTextureSet | null>(null);
  const controllerRef = useRef<RenderController | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const explodeCurrentRef = useRef<number>(0);
  const explodeTargetRef = useRef<number>(0);
  const turntableRef = useRef<boolean>(false);
  const cameraAnimatingRef = useRef<boolean>(false);

  // Sync mutable refs and request coalesced render
  useEffect(() => {
    explodeTargetRef.current = explodeTarget;
    controllerRef.current?.requestRender();
  }, [explodeTarget]);

  useEffect(() => {
    turntableRef.current = turntable;
    controllerRef.current?.requestRender();
  }, [turntable]);

  useEffect(() => {
    const preset = CAMERA_PRESETS[cameraPreset];
    _camGoal.set(...preset.pos);
    _targetGoal.set(...preset.target);
    cameraAnimatingRef.current = true;
    controllerRef.current?.requestRender();
  }, [cameraPreset]);

  // Initialize WebGL scene once
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioBundle(container, {
      backgroundHex: 0x0b0c10,
      fogDensity: 0.03,
      fov: 38,
      cameraPos: CAMERA_PRESETS.hero.pos,
      targetPos: CAMERA_PRESETS.hero.target,
    });
    bundleRef.current = bundle;

    const textures = createProceduralTextures(bundle.renderer);
    texturesRef.current = textures;

    addStudioLighting(bundle.scene, bundle.isSoftwareGl, 2.5);

    // Studio matte pedestal + soft radial contact shadow
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.05, 0.06, 48),
      new THREE.MeshStandardMaterial({
        color: 0x18181b,
        roughness: 0.55,
        metalness: 0.28,
      })
    );
    plinth.position.y = -0.03;
    plinth.receiveShadow = true;
    bundle.scene.add(plinth);

    const shadowPlane = new THREE.Mesh(
      new THREE.PlaneGeometry(1.75, 1.75),
      new THREE.MeshBasicMaterial({
        map: textures.contactShadow,
        transparent: true,
        depthWrite: false,
        opacity: 0.65,
      })
    );
    shadowPlane.rotation.x = -Math.PI / 2;
    shadowPlane.position.y = 0.002;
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
      let dirty = false;

      if (modelGroupRef.current) {
        const diff = Math.abs(explodeCurrentRef.current - explodeTargetRef.current);
        if (diff > 0.002) {
          explodeCurrentRef.current = THREE.MathUtils.damp(
            explodeCurrentRef.current,
            explodeTargetRef.current,
            8,
            delta
          );
          applyExplodeFactor(modelGroupRef.current, explodeCurrentRef.current);
          dirty = true;
        } else if (explodeCurrentRef.current !== explodeTargetRef.current) {
          explodeCurrentRef.current = explodeTargetRef.current;
          applyExplodeFactor(modelGroupRef.current, explodeCurrentRef.current);
        }

        if (turntableRef.current && !bundle.isSoftwareGl) {
          modelGroupRef.current.rotation.y += delta * 0.55;
          dirty = true;
        }
      }

      if (cameraAnimatingRef.current) {
        const lambda = 7;
        bundle.camera.position.x = THREE.MathUtils.damp(bundle.camera.position.x, _camGoal.x, lambda, delta);
        bundle.camera.position.y = THREE.MathUtils.damp(bundle.camera.position.y, _camGoal.y, lambda, delta);
        bundle.camera.position.z = THREE.MathUtils.damp(bundle.camera.position.z, _camGoal.z, lambda, delta);
        bundle.controls.target.x = THREE.MathUtils.damp(bundle.controls.target.x, _targetGoal.x, lambda, delta);
        bundle.controls.target.y = THREE.MathUtils.damp(bundle.controls.target.y, _targetGoal.y, lambda, delta);
        bundle.controls.target.z = THREE.MathUtils.damp(bundle.controls.target.z, _targetGoal.z, lambda, delta);

        if (bundle.camera.position.distanceTo(_camGoal) < 0.02) {
          cameraAnimatingRef.current = false;
        } else {
          dirty = true;
        }
      }

      return dirty;
    });

    const handleControlStart = () => {
      cameraAnimatingRef.current = false;
      controller.requestRender();
    };
    const handleControlChange = () => {
      controller.requestRender();
    };
    bundle.controls.addEventListener('start', handleControlStart);
    bundle.controls.addEventListener('change', handleControlChange);

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 300);
      const h = Math.max(container.clientHeight, 240);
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
      bundle.controls.removeEventListener('start', handleControlStart);
      bundle.controls.removeEventListener('change', handleControlChange);
      bundle.controls.dispose();
      controller.dispose();
      disposeObject3D(bundle.scene);
      textures.dispose();
      bundle.pmremTexture.dispose();
      bundle.renderer.dispose();
      bundleRef.current = null;
      texturesRef.current = null;
      controllerRef.current = null;
      modelGroupRef.current = null;
    };
  }, []);

  // Rebuild composite 3D product assembly whenever product archetype or material finish changes
  useEffect(() => {
    const bundle = bundleRef.current;
    const textures = texturesRef.current;
    const controller = controllerRef.current;
    if (!bundle || !textures || !controller) return;

    if (modelGroupRef.current) {
      bundle.scene.remove(modelGroupRef.current);
      disposeObject3D(modelGroupRef.current);
      modelGroupRef.current = null;
    }

    const group = buildProduct3DGroup(
      archetype,
      finish,
      textures,
      bundle.isSoftwareGl,
      product?.title || 'ApexDrop Studio'
    );
    applyExplodeFactor(group, explodeCurrentRef.current);
    bundle.scene.add(group);
    modelGroupRef.current = group;

    controller.requestRender();
  }, [archetype, finish, product?.title]);

  return (
    <div className={`relative w-full ${heightClassName} bg-zinc-950 rounded-xl overflow-hidden border border-zinc-800 select-none`}>
      {/* Dedicated WebGL Mount Container */}
      <div ref={mountRef} className="w-full h-full" />

      {/* Top-Left Minimal Spec Label (Zero Viewport Occlusion) */}
      <div className="absolute top-3 left-3 pointer-events-none px-3 py-1.5 rounded-lg bg-zinc-950/90 border border-zinc-800 text-[11px] text-zinc-200 flex items-center gap-2">
        <span className="font-semibold text-white">{product?.title || 'Interactive 3D Model'}</span>
        <span className="text-zinc-500">&middot;</span>
        <span className="text-zinc-400 capitalize">{archetype.replace('_', ' ')}</span>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[94%] max-w-2xl flex flex-col items-center">
        <button
          type="button"
          onClick={() => setControlsCollapsed((prev) => !prev)}
          className="px-3 py-1 rounded-t-lg bg-zinc-950/95 border border-b-0 border-zinc-800 text-[11px] font-medium text-zinc-300 hover:text-white flex items-center gap-1 cursor-pointer"
        >
          {controlsCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Controls</span>
            </>
          ) : (
            <>
              <ChevronDown className="w-3.5 h-3.5" />
              <span>Hide Controls</span>
            </>
          )}
        </button>

        {!controlsCollapsed && (
          <div className="w-full rounded-xl bg-zinc-950/95 border border-zinc-800 p-2.5 sm:p-3 flex flex-wrap items-center justify-between gap-2.5 text-xs">
            {/* Finish Swatches */}
            <div className="flex items-center gap-1.5" title="Material Finish">
              {(Object.keys(STUDIO_FINISHES) as StudioFinishKey[]).map((key) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFinish(key)}
                  aria-label={STUDIO_FINISHES[key].label}
                  title={STUDIO_FINISHES[key].label}
                  className={`w-6 h-6 rounded-full border-2 cursor-pointer transition-transform ${
                    finish === key ? 'border-emerald-400 scale-110' : 'border-zinc-700 hover:border-zinc-500'
                  }`}
                  style={{ backgroundColor: STUDIO_FINISHES[key].swatchHex }}
                />
              ))}
            </div>

            {/* Exploded View Slider */}
            <label className="flex items-center gap-2 text-[11px] text-zinc-300 flex-1 min-w-[140px] max-w-[200px]">
              <Layers className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
              <span className="whitespace-nowrap">Explode</span>
              <input
                type="range"
                min={0}
                max={1}
                step={0.01}
                value={explodeTarget}
                onChange={(e) => setExplodeTarget(Number(e.target.value))}
                className="w-full accent-emerald-400 cursor-pointer"
              />
            </label>

            {/* Camera Angle Presets */}
            {!compact && (
              <div className="flex items-center gap-1">
                {(Object.keys(CAMERA_PRESETS) as CameraPreset[]).map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setCameraPreset(key)}
                    className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer transition-colors ${
                      cameraPreset === key
                        ? 'bg-emerald-500 text-zinc-950 font-semibold'
                        : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 border border-zinc-800'
                    }`}
                  >
                    {CAMERA_PRESETS[key].label}
                  </button>
                ))}
              </div>
            )}

            {/* Turntable Toggle */}
            <button
              type="button"
              onClick={() => setTurntable((t) => !t)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium flex items-center gap-1 cursor-pointer border ${
                turntable
                  ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/40'
                  : 'bg-zinc-900 text-zinc-300 border-zinc-800 hover:text-white'
              }`}
            >
              <RotateCw className="w-3 h-3" />
              <span>Spin</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
