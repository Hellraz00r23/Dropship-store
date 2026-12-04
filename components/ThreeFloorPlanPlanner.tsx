'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import {
  ChevronDown,
  ChevronUp,
  Home,
  Plus,
  RotateCw,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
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
  buildFloorPlanRoom,
  buildProduct3DGroup,
  FloorMaterialKey,
  inferProduct3DArchetype,
  Product3DArchetype,
} from '@/lib/three/proceduralModels';

interface Props {
  products: Product[];
  onAddToCart: (product: Product) => void;
}

interface PlacedRoomItem {
  uid: string;
  productId?: string;
  title: string;
  archetype: Product3DArchetype;
  price?: number;
  x: number;
  y: number;
  z: number;
  rotationY: number;
}

type FloorCameraMode = 'iso' | 'blueprint' | 'eye';

const _camGoal = new THREE.Vector3();
const _targetGoal = new THREE.Vector3();
const _raycaster = new THREE.Raycaster();
const _pointer = new THREE.Vector2();
const _floorPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const _intersectPoint = new THREE.Vector3();

let roomItemCounter = 1;
function nextRoomItemId() {
  roomItemCounter += 1;
  return `room-item-${roomItemCounter}`;
}

const STUDIO_ARCHETYPE_OPTIONS: { archetype: Product3DArchetype; label: string; ySurface: number }[] = [
  { archetype: 'lounge_chair', label: 'Lounge Chair', ySurface: 0.02 },
  { archetype: 'desk_lamp', label: 'Desk Lamp (Tabletop)', ySurface: 0.775 },
  { archetype: 'audio_pod', label: 'Audio Pod Speaker', ySurface: 0.775 },
  { archetype: 'pet_feeder', label: 'Smart Pet Station', ySurface: 0.0 },
  { archetype: 'skincare_vessel', label: 'Vanity Serum Set', ySurface: 0.775 },
];

export default function ThreeFloorPlanPlanner({ products, onAddToCart }: Props) {
  const mountRef = useRef<HTMLDivElement>(null);
  const [roomSizeKey, setRoomSizeKey] = useState<'studio' | 'living' | 'loft'>('living');
  const [floorMaterial, setFloorMaterial] = useState<FloorMaterialKey>('oak');
  const [cameraMode, setCameraMode] = useState<FloorCameraMode>('iso');
  const [showWalls, setShowWalls] = useState<boolean>(true);
  const [controlsCollapsed, setControlsCollapsed] = useState<boolean>(false);

  const [placedItems, setPlacedItems] = useState<PlacedRoomItem[]>(() => {
    const first = products.find((p) => p.status !== 'delisted');
    return [
      {
        uid: 'init-chair',
        title: 'Sculpted Lounge Chair',
        archetype: 'lounge_chair',
        x: 0.45,
        y: 0.02,
        z: 0.4,
        rotationY: -0.45,
      },
      {
        uid: 'init-lamp',
        productId: first?.id,
        title: first ? first.title : 'Architectural Task Lamp',
        archetype: first ? inferProduct3DArchetype(first) : 'desk_lamp',
        price: first?.dynamicPrice,
        x: -1.45,
        y: 0.775,
        z: -1.45,
        rotationY: 0.35,
      },
    ];
  });
  const [selectedUid, setSelectedUid] = useState<string>('init-lamp');
  const [addCatalogId, setAddCatalogId] = useState<string>('archetype:audio_pod');

  const roomDims = useMemo(
    () =>
      roomSizeKey === 'studio'
        ? { w: 4.0, d: 3.4, label: '4.0m × 3.4m' }
        : roomSizeKey === 'living'
        ? { w: 5.0, d: 4.0, label: '5.0m × 4.0m' }
        : { w: 6.0, d: 4.8, label: '6.0m × 4.8m' },
    [roomSizeKey]
  );

  const bundleRef = useRef<StudioRendererBundle | null>(null);
  const texturesRef = useRef<ProceduralTextureSet | null>(null);
  const controllerRef = useRef<RenderController | null>(null);
  const roomGroupRef = useRef<THREE.Group | null>(null);
  const itemsGroupRef = useRef<THREE.Group | null>(null);
  const selectionRingRef = useRef<THREE.Mesh | null>(null);
  const cameraAnimatingRef = useRef<boolean>(false);
  const selectedUidRef = useRef<string>(selectedUid);
  const roomDimsRef = useRef(roomDims);

  useEffect(() => {
    selectedUidRef.current = selectedUid;
  }, [selectedUid]);

  useEffect(() => {
    roomDimsRef.current = roomDims;
  }, [roomDims]);

  useEffect(() => {
    if (cameraMode === 'blueprint') {
      _camGoal.set(0.01, 7.6, 0.25);
      _targetGoal.set(0, 0, 0);
    } else if (cameraMode === 'eye') {
      _camGoal.set(2.1, 1.55, 2.55);
      _targetGoal.set(-0.35, 0.75, -0.45);
    } else {
      _camGoal.set(4.5, 4.2, 4.7);
      _targetGoal.set(0, 0.35, 0);
    }
    cameraAnimatingRef.current = true;
    controllerRef.current?.requestRender();
  }, [cameraMode]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const bundle = createStudioBundle(container, {
      backgroundHex: 0x0a0c10,
      fogDensity: 0.018,
      fov: 42,
      cameraPos: [4.5, 4.2, 4.7],
      targetPos: [0, 0.35, 0],
    });
    bundle.controls.maxDistance = 16;
    bundleRef.current = bundle;

    const textures = createProceduralTextures(bundle.renderer);
    texturesRef.current = textures;

    addStudioLighting(bundle.scene, bundle.isSoftwareGl, 5.2);

    // Selection footprint indicator ring on floor
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(0.42, 0.48, 36),
      new THREE.MeshBasicMaterial({
        color: 0x10b981,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.visible = false;
    bundle.scene.add(ring);
    selectionRingRef.current = ring;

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
      if (bundle.camera.position.distanceTo(_camGoal) < 0.025) {
        cameraAnimatingRef.current = false;
        return false;
      }
      return true;
    });

    // Click-to-select item OR click floor to reposition selected item smoothly within room bounds
    let downPos = { x: 0, y: 0 };
    const onPointerDown = (e: PointerEvent) => {
      downPos = { x: e.clientX, y: e.clientY };
    };
    const onPointerUp = (e: PointerEvent) => {
      const distMoved = Math.hypot(e.clientX - downPos.x, e.clientY - downPos.y);
      if (distMoved > 6) return; // Ignore orbit drags

      const rect = bundle.renderer.domElement.getBoundingClientRect();
      _pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      _pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      _raycaster.setFromCamera(_pointer, bundle.camera);

      // First check if user clicked an existing placed item
      if (itemsGroupRef.current) {
        const hits = _raycaster.intersectObjects(itemsGroupRef.current.children, true);
        if (hits.length > 0) {
          let curr: THREE.Object3D | null = hits[0].object;
          while (curr && !curr.userData.roomItemUid) {
            curr = curr.parent;
          }
          if (curr?.userData.roomItemUid) {
            setSelectedUid(String(curr.userData.roomItemUid));
            return;
          }
        }
      }

      // Otherwise intersect floor plane to relocate currently selected item
      if (selectedUidRef.current && _raycaster.ray.intersectPlane(_floorPlane, _intersectPoint)) {
        const halfW = roomDimsRef.current.w / 2 - 0.45;
        const halfD = roomDimsRef.current.d / 2 - 0.45;
        const clampedX = Math.max(-halfW, Math.min(halfW, _intersectPoint.x));
        const clampedZ = Math.max(-halfD, Math.min(halfD, _intersectPoint.z));
        // Snap lightly to 0.25m architectural grid
        const snappedX = Math.round(clampedX * 4) / 4;
        const snappedZ = Math.round(clampedZ * 4) / 4;

        setPlacedItems((prev) =>
          prev.map((item) =>
            item.uid === selectedUidRef.current
              ? { ...item, x: snappedX, z: snappedZ, y: 0.02 }
              : item
          )
        );
      }
    };

    bundle.renderer.domElement.addEventListener('pointerdown', onPointerDown);
    bundle.renderer.domElement.addEventListener('pointerup', onPointerUp);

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
      bundle.renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      bundle.renderer.domElement.removeEventListener('pointerup', onPointerUp);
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
    };
  }, []);

  // Rebuild architectural floor plan room shell when dimensions, floor finish, or walls change
  useEffect(() => {
    const bundle = bundleRef.current;
    const textures = texturesRef.current;
    const controller = controllerRef.current;
    if (!bundle || !textures || !controller) return;

    if (roomGroupRef.current) {
      bundle.scene.remove(roomGroupRef.current);
      disposeObject3D(roomGroupRef.current);
      roomGroupRef.current = null;
    }

    const room = buildFloorPlanRoom(
      {
        widthMeters: roomDims.w,
        depthMeters: roomDims.d,
        floorMaterial,
        wallColorHex: 0x22252c,
        showWalls,
      },
      textures
    );
    bundle.scene.add(room);
    roomGroupRef.current = room;
    controller.requestRender();
  }, [roomDims.w, roomDims.d, floorMaterial, showWalls]);

  // Rebuild placed catalog/room 3D items whenever positions, rotations, or selection change
  useEffect(() => {
    const bundle = bundleRef.current;
    const textures = texturesRef.current;
    const controller = controllerRef.current;
    if (!bundle || !textures || !controller) return;

    if (itemsGroupRef.current) {
      bundle.scene.remove(itemsGroupRef.current);
      disposeObject3D(itemsGroupRef.current);
      itemsGroupRef.current = null;
    }

    const group = new THREE.Group();
    let activeRingTarget: PlacedRoomItem | undefined;

    placedItems.forEach((item) => {
      const model = buildProduct3DGroup(
        item.archetype,
        'titanium',
        textures,
        bundle.isSoftwareGl,
        item.title
      );
      model.position.set(item.x, item.y, item.z);
      model.rotation.y = item.rotationY;
      model.userData.roomItemUid = item.uid;
      group.add(model);

      if (item.uid === selectedUid) {
        activeRingTarget = item;
      }
    });

    bundle.scene.add(group);
    itemsGroupRef.current = group;

    if (selectionRingRef.current) {
      if (activeRingTarget) {
        selectionRingRef.current.visible = true;
        selectionRingRef.current.position.set(
          activeRingTarget.x,
          activeRingTarget.y + 0.015,
          activeRingTarget.z
        );
      } else {
        selectionRingRef.current.visible = false;
      }
    }

    controller.requestRender();
  }, [placedItems, selectedUid]);

  const handlePlaceNewItem = () => {
    const uid = nextRoomItemId();
    if (addCatalogId.startsWith('product:')) {
      const pid = addCatalogId.replace('product:', '');
      const prod = products.find((p) => p.id === pid);
      if (!prod) return;
      const arch = inferProduct3DArchetype(prod);
      setPlacedItems((prev) => [
        ...prev,
        {
          uid,
          productId: prod.id,
          title: prod.title,
          archetype: arch,
          price: prod.dynamicPrice,
          x: 0,
          y: 0.02,
          z: 0,
          rotationY: 0,
        },
      ]);
      setSelectedUid(uid);
      return;
    }

    const arch = addCatalogId.replace('archetype:', '') as Product3DArchetype;
    const meta = STUDIO_ARCHETYPE_OPTIONS.find((o) => o.archetype === arch);
    setPlacedItems((prev) => [
      ...prev,
      {
        uid,
        title: meta?.label || 'Studio Item',
        archetype: arch,
        x: 0.25,
        y: 0.02,
        z: 0.25,
        rotationY: 0,
      },
    ]);
    setSelectedUid(uid);
  };

  const selectedItem = placedItems.find((i) => i.uid === selectedUid);
  const catalogPlacedProducts = placedItems
    .map((item) => products.find((p) => p.id === item.productId))
    .filter((p): p is Product => Boolean(p));

  return (
    <div className="relative w-full h-[560px] bg-zinc-950 rounded-xl overflow-hidden border border-zinc-800 select-none">
      <div ref={mountRef} className="w-full h-full" />

      {/* Top-Left Architectural Readout */}
      <div className="absolute top-3 left-3 pointer-events-none px-3.5 py-2 rounded-lg bg-zinc-950/90 border border-zinc-800 text-xs flex items-center gap-2.5">
        <Home className="w-4 h-4 text-emerald-400" />
        <div>
          <span className="font-semibold text-white">3D Floor Plan &amp; Room Visualizer</span>
          <span className="text-zinc-400 ml-2 font-mono tabular-nums">{roomDims.label}</span>
          <span className="text-zinc-500 ml-2 hidden sm:inline">Click floor to move selected item</span>
        </div>
      </div>

      {/* Collapsible Unified Bottom Control Dock */}
      <div className="absolute bottom-3 left-1/2 -translate-x-1/2 w-[96%] max-w-5xl flex flex-col items-center">
        <button
          type="button"
          onClick={() => setControlsCollapsed((prev) => !prev)}
          className="px-3.5 py-1 rounded-t-lg bg-zinc-950/95 border border-b-0 border-zinc-800 text-[11px] font-medium text-zinc-300 hover:text-white flex items-center gap-1 cursor-pointer"
        >
          {controlsCollapsed ? (
            <>
              <ChevronUp className="w-3.5 h-3.5" />
              <span>Show Floor Plan Controls</span>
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
            {/* Row 1: Room Dimensions, Floor Finish, Camera Mode */}
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex items-center gap-1">
                {(['iso', 'blueprint', 'eye'] as FloorCameraMode[]).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setCameraMode(mode)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-medium cursor-pointer ${
                      cameraMode === mode
                        ? 'bg-emerald-500 text-zinc-950 font-semibold'
                        : 'bg-zinc-900 text-zinc-300 hover:bg-zinc-800 border border-zinc-800'
                    }`}
                  >
                    {mode === 'iso' ? '3D Isometric' : mode === 'blueprint' ? '2D Blueprint' : 'Eye-Level'}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <select
                  value={roomSizeKey}
                  onChange={(e) => setRoomSizeKey(e.target.value as 'studio' | 'living' | 'loft')}
                  aria-label="Room dimensions"
                  className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-[11px] rounded-lg px-2.5 py-1.5 cursor-pointer"
                >
                  <option value="studio">Studio (4.0m × 3.4m)</option>
                  <option value="living">Living (5.0m × 4.0m)</option>
                  <option value="loft">Loft (6.0m × 4.8m)</option>
                </select>

                <select
                  value={floorMaterial}
                  onChange={(e) => setFloorMaterial(e.target.value as FloorMaterialKey)}
                  aria-label="Floor finish"
                  className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-[11px] rounded-lg px-2.5 py-1.5 cursor-pointer"
                >
                  <option value="oak">Smoked Oak</option>
                  <option value="concrete">Polished Concrete</option>
                  <option value="limestone">Limestone Tile</option>
                  <option value="blueprint">Blueprint Grid</option>
                </select>

                <button
                  type="button"
                  onClick={() => setShowWalls((w) => !w)}
                  className={`px-2.5 py-1.5 rounded-lg text-[11px] border cursor-pointer ${
                    showWalls
                      ? 'bg-zinc-800 text-white border-zinc-700'
                      : 'bg-zinc-900 text-zinc-400 border-zinc-800'
                  }`}
                >
                  {showWalls ? 'Walls On' : 'Walls Off'}
                </button>
              </div>
            </div>

            {/* Row 2: Place Catalog Product + Selected Item Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-zinc-800">
              <div className="flex items-center gap-2">
                <select
                  value={addCatalogId}
                  onChange={(e) => setAddCatalogId(e.target.value)}
                  aria-label="Select item to place in room"
                  className="bg-zinc-900 border border-zinc-800 text-zinc-200 text-[11px] rounded-lg px-2.5 py-1.5 max-w-[230px] cursor-pointer"
                >
                  {products
                    .filter((p) => p.status !== 'delisted')
                    .map((p) => (
                      <option key={p.id} value={`product:${p.id}`}>
                        Catalog: {p.title.slice(0, 32)} (${p.dynamicPrice.toFixed(2)})
                      </option>
                    ))}
                  {STUDIO_ARCHETYPE_OPTIONS.map((opt) => (
                    <option key={opt.archetype} value={`archetype:${opt.archetype}`}>
                      3D Prop: {opt.label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handlePlaceNewItem}
                  className="px-3 py-1.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-[11px] flex items-center gap-1 cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Place in Room</span>
                </button>
              </div>

              {selectedItem && (
                <div className="flex items-center gap-2 text-[11px]">
                  <span className="text-zinc-300 truncate max-w-[160px]">
                    Selected: <strong className="text-white">{selectedItem.title}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setPlacedItems((prev) =>
                        prev.map((i) =>
                          i.uid === selectedItem.uid
                            ? { ...i, rotationY: i.rotationY + Math.PI / 4 }
                            : i
                        )
                      )
                    }
                    className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 flex items-center gap-1 cursor-pointer"
                  >
                    <RotateCw className="w-3 h-3" />
                    <span>45°</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setPlacedItems((prev) =>
                        prev.map((i) =>
                          i.uid === selectedItem.uid
                            ? {
                                ...i,
                                x: -roomDims.w / 2 + 1.05,
                                y: i.y > 0.5 ? 0.02 : 0.775,
                                z: -roomDims.d / 2 + 0.52,
                              }
                            : i
                        )
                      )
                    }
                    className="px-2 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-200 cursor-pointer"
                  >
                    {selectedItem.y > 0.5 ? 'Move to Floor' : 'Snap to Desk'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setPlacedItems((prev) => prev.filter((i) => i.uid !== selectedItem.uid));
                      setSelectedUid('');
                    }}
                    aria-label="Remove item from room"
                    className="p-1.5 rounded bg-zinc-900 hover:bg-rose-950 border border-zinc-800 text-zinc-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {catalogPlacedProducts.length > 0 && (
                <button
                  type="button"
                  onClick={() => catalogPlacedProducts.forEach((p) => onAddToCart(p))}
                  className="px-3 py-1.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-[11px] flex items-center gap-1.5 cursor-pointer"
                >
                  <ShoppingBag className="w-3.5 h-3.5" />
                  <span>Add {catalogPlacedProducts.length} Room Item(s)</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
