'use client';

import React, { useState } from 'react';
import { Box, Shirt, Home, ShoppingBag, ArrowLeft } from 'lucide-react';
import { Product } from '@/lib/types';
import ThreeProductViewer from './ThreeProductViewer';
import ThreeDressingRoom from './ThreeDressingRoom';
import ThreeFloorPlanPlanner from './ThreeFloorPlanPlanner';
import { Product3DArchetype } from '@/lib/three/proceduralModels';

export type StudioMode = 'item' | 'dressing' | 'floorplan';

interface Props {
  products: Product[];
  initialMode?: StudioMode;
  initialProduct?: Product | null;
  onAddToCart: (product: Product) => void;
  onBackToStorefront: () => void;
}

const ARCHETYPE_SHOWCASE: { key: Product3DArchetype; label: string }[] = [
  { key: 'smartwatch', label: 'Chrono Smartwatch' },
  { key: 'desk_lamp', label: 'Articulated Task Lamp' },
  { key: 'audio_pod', label: 'Acoustic Speaker Pod' },
  { key: 'apparel_jacket', label: 'Technical Shell Jacket' },
  { key: 'lounge_chair', label: 'Sculpted Lounge Chair' },
  { key: 'skincare_vessel', label: 'Serum Glass Vessel' },
  { key: 'pet_feeder', label: 'Smart Pet Station' },
];

export default function ThreeStudioHub({
  products,
  initialMode = 'item',
  initialProduct = null,
  onAddToCart,
  onBackToStorefront,
}: Props) {
  const [mode, setMode] = useState<StudioMode>(initialMode);
  const activeProducts = products.filter((p) => p.status !== 'delisted');
  const [selectedProductId, setSelectedProductId] = useState<string>(
    initialProduct?.id || activeProducts[0]?.id || ''
  );
  const [archetypeOverride, setArchetypeOverride] = useState<Product3DArchetype | undefined>(
    undefined
  );

  const selectedProduct =
    activeProducts.find((p) => p.id === selectedProductId) || activeProducts[0] || null;

  return (
    <div className="space-y-6 pb-16">
      {/* Studio Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-zinc-800 pb-4">
        <div className="space-y-1">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onBackToStorefront}
              className="text-xs text-zinc-400 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>Back to Catalog</span>
            </button>
          </div>
          <h1 className="text-2xl font-bold text-white tracking-tight">
            Interactive 3D Commerce Studio
          </h1>
          <p className="text-xs text-zinc-400">
            Inspect exploded 3D product assemblies, test apparel &amp; wearables in the virtual dressing room, or arrange items in an architectural floor plan.
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-1.5 bg-zinc-900 p-1 rounded-xl border border-zinc-800">
          <button
            type="button"
            onClick={() => setMode('item')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
              mode === 'item'
                ? 'bg-emerald-500 text-zinc-950 font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Box className="w-4 h-4" />
            <span>3D Item Viewer</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('dressing')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
              mode === 'dressing'
                ? 'bg-emerald-500 text-zinc-950 font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Shirt className="w-4 h-4" />
            <span>3D Dressing Room</span>
          </button>
          <button
            type="button"
            onClick={() => setMode('floorplan')}
            className={`px-3.5 py-2 rounded-lg text-xs font-medium flex items-center gap-1.5 cursor-pointer transition-colors ${
              mode === 'floorplan'
                ? 'bg-emerald-500 text-zinc-950 font-semibold'
                : 'text-zinc-400 hover:text-white'
            }`}
          >
            <Home className="w-4 h-4" />
            <span>3D Floor Plan</span>
          </button>
        </div>
      </div>

      {/* Mode 1: 3D Item Inspection Studio */}
      {mode === 'item' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-zinc-900 border border-zinc-800 rounded-xl p-3.5">
            <div className="flex flex-wrap items-center gap-2.5">
              {activeProducts.length > 0 ? (
                <select
                  value={selectedProduct?.id || ''}
                  onChange={(e) => {
                    setSelectedProductId(e.target.value);
                    setArchetypeOverride(undefined);
                  }}
                  aria-label="Select catalog product for 3D inspection"
                  className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white cursor-pointer"
                >
                  {activeProducts.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.title} (${p.dynamicPrice.toFixed(2)})
                    </option>
                  ))}
                </select>
              ) : (
                <span className="text-xs text-zinc-400">
                  Select a 3D Studio Hardware Archetype (live catalog products bind automatically when imported):
                </span>
              )}

              <select
                value={archetypeOverride || ''}
                onChange={(e) =>
                  setArchetypeOverride(
                    e.target.value ? (e.target.value as Product3DArchetype) : undefined
                  )
                }
                aria-label="3D model form factor"
                className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-200 cursor-pointer"
              >
                <option value="">Auto-Matched Model Form</option>
                {ARCHETYPE_SHOWCASE.map((item) => (
                  <option key={item.key} value={item.key}>
                    Form: {item.label}
                  </option>
                ))}
              </select>
            </div>

            {selectedProduct && (
              <button
                type="button"
                onClick={() => onAddToCart(selectedProduct)}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <ShoppingBag className="w-4 h-4" />
                <span>Add to Bag (${selectedProduct.dynamicPrice.toFixed(2)})</span>
              </button>
            )}
          </div>

          <ThreeProductViewer
            product={selectedProduct}
            archetypeOverride={archetypeOverride}
            heightClassName="h-[540px]"
          />
        </div>
      )}

      {/* Mode 2: 3D Virtual Dressing Room */}
      {mode === 'dressing' && (
        <ThreeDressingRoom products={activeProducts} onAddToCart={onAddToCart} />
      )}

      {/* Mode 3: 3D Floor Plan & Room Environment Visualizer */}
      {mode === 'floorplan' && (
        <ThreeFloorPlanPlanner products={activeProducts} onAddToCart={onAddToCart} />
      )}
    </div>
  );
}
