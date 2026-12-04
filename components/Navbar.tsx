'use client';

import React from 'react';
import { ShoppingBag } from 'lucide-react';

interface Props {
  activeView: 'storefront' | 'studio' | 'merchant';
  setActiveView: (view: 'storefront' | 'studio' | 'merchant') => void;
  cartCount: number;
  openCart: () => void;
  onOpenSupport: () => void;
  isAdmin: boolean;
}

export default function Navbar({
  activeView,
  setActiveView,
  cartCount,
  openCart,
  onOpenSupport,
  isAdmin,
}: Props) {
  return (
    <header className="sticky top-0 z-40 w-full border-b border-zinc-800 bg-zinc-950/95">
      <div className="max-w-7xl mx-auto px-6 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveView('storefront')}
          className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 cursor-pointer hover:text-zinc-200 transition-colors"
        >
          ApexDrop
        </button>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-zinc-400">
          <a
            href="#catalog"
            onClick={() => setActiveView('storefront')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 ${
              activeView === 'storefront' ? 'text-zinc-100' : ''
            }`}
          >
            Catalog
          </a>
          <button
            type="button"
            onClick={() => setActiveView('studio')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'studio' ? 'text-emerald-400 underline underline-offset-4' : ''
            }`}
          >
            3D Studio
          </button>
          <a
            href="#guarantee"
            onClick={() => setActiveView('storefront')}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0"
          >
            Guarantee
          </a>
          <button
            type="button"
            onClick={onOpenSupport}
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Order Help
          </button>
          <button
            type="button"
            onClick={() => setActiveView('merchant')}
            className={`hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeView === 'merchant' ? 'text-emerald-400 underline underline-offset-4' : ''
            }`}
          >
            {isAdmin ? 'Merchant Console' : 'Merchant'}
          </button>
        </nav>

        {/* Zone 3: Primary action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => setActiveView(activeView === 'studio' ? 'storefront' : 'studio')}
            className="md:hidden text-xs font-medium text-emerald-400 hover:text-emerald-300 whitespace-nowrap shrink-0 cursor-pointer px-2 py-2"
          >
            {activeView === 'studio' ? 'Catalog' : '3D Studio'}
          </button>
          <button
            type="button"
            onClick={() => setActiveView(activeView === 'merchant' ? 'storefront' : 'merchant')}
            className="md:hidden text-xs font-medium text-zinc-400 hover:text-white whitespace-nowrap shrink-0 cursor-pointer px-2 py-2"
          >
            {activeView === 'merchant' ? 'Storefront' : 'Merchant'}
          </button>
          <button
            type="button"
            onClick={openCart}
            className="flex items-center gap-2 px-4 py-2 min-h-[40px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            aria-label="Open shopping bag"
          >
            <ShoppingBag className="w-4 h-4" />
            <span className="tabular-nums">Bag ({cartCount})</span>
          </button>
        </div>
      </div>
    </header>
  );
}
