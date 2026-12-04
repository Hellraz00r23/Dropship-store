'use client';

import React, { useState } from 'react';
import {
  ShieldCheck,
  Truck,
  CreditCard,
  Search,
  X,
  ArrowRight,
  Package,
  Box,
  Shirt,
  Home,
} from 'lucide-react';
import { Product } from '@/lib/types';
import ThreeProductViewer from './ThreeProductViewer';
import { StudioMode } from './ThreeStudioHub';
import heroShowcaseImg from '@/src/assets/images/storefront_hero_showcase_1796422684340.jpg';
import fallbackStudioImg from '@/src/assets/images/catalog_fallback_studio_1796422684455.jpg';

interface Props {
  products: Product[];
  isLoading: boolean;
  onAddToCart: (product: Product) => void;
  onInstantBuy: (product: Product) => void;
  currency: string;
  setCurrency: (c: string) => void;
  isAdmin: boolean;
  onOpenMerchant: () => void;
  onOpen3DStudio: (mode: StudioMode, product?: Product | null) => void;
}

const CURRENCY_RATES: Record<string, { symbol: string; rate: number }> = {
  USD: { symbol: '$', rate: 1 },
  EUR: { symbol: '€', rate: 0.92 },
  GBP: { symbol: '£', rate: 0.79 },
  CAD: { symbol: 'CA$', rate: 1.38 },
};

export default function StorefrontView({
  products,
  isLoading,
  onAddToCart,
  onInstantBuy,
  currency,
  setCurrency,
  isAdmin,
  onOpenMerchant,
  onOpen3DStudio,
}: Props) {
  const [selectedNiche, setSelectedNiche] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [detailProduct, setDetailProduct] = useState<Product | null>(null);
  const [detailViewMode, setDetailViewMode] = useState<'3d' | 'photo'>('3d');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  const activeProducts = products.filter((p) => p.status !== 'delisted');
  const filteredProducts = activeProducts.filter((p) => {
    const matchesNiche = selectedNiche === 'all' || p.niche === selectedNiche;
    const matchesQuery =
      !searchQuery.trim() ||
      p.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      p.description.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesNiche && matchesQuery;
  });

  const curr = CURRENCY_RATES[currency] || CURRENCY_RATES.USD;
  const formatPrice = (usd: number) => `${curr.symbol}${(usd * curr.rate).toFixed(2)}`;

  const openDetailModal = (p: Product, mode: '3d' | 'photo' = '3d') => {
    setDetailProduct(p);
    setDetailViewMode(mode);
  };

  return (
    <div className="space-y-16 pb-20">
      {/* 1. Split Editorial Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch pt-4">
        <div className="lg:col-span-6 flex flex-col justify-between bg-zinc-900 border border-zinc-800 rounded-xl p-8 sm:p-10">
          <div className="space-y-5">
            <p className="text-xs font-medium tracking-wider uppercase text-zinc-400">
              Direct Fulfillment &middot; Tracked Delivery &middot; 3D Try-On &amp; Room Fit
            </p>
            <h1 className="text-[clamp(2.25rem,4vw,3.5rem)] font-bold text-white leading-[1.08] tracking-tight">
              Precision daily hardware, shipped direct.
            </h1>
            <p className="text-zinc-300 text-base leading-relaxed max-w-xl">
              Curated electronics, desk essentials, and everyday carry instruments sourced directly from verified fulfillment hubs—complete with interactive 3D item inspection, dressing room sizing, and floor plan placement.
            </p>
          </div>

          <div className="pt-8 flex flex-wrap items-center gap-3">
            <a
              href="#catalog"
              className="inline-flex items-center gap-2 px-6 py-3 min-h-[44px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-sm transition-colors whitespace-nowrap"
            >
              <span>Browse Catalog</span>
              <ArrowRight className="w-4 h-4" />
            </a>
            <button
              type="button"
              onClick={() => onOpen3DStudio('item')}
              className="inline-flex items-center gap-2 px-4 py-3 min-h-[44px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium text-sm transition-colors whitespace-nowrap cursor-pointer border border-zinc-700"
            >
              <Box className="w-4 h-4 text-emerald-400" />
              <span>3D Studio</span>
            </button>
            <span className="text-xs text-zinc-400 tabular-nums">
              Free tracked shipping over {formatPrice(50)}
            </span>
          </div>
        </div>

        <div className="lg:col-span-6 relative rounded-xl overflow-hidden border border-zinc-800 bg-zinc-900 min-h-[280px]">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            src={heroShowcaseImg.src}
            alt="Precision matte titanium wearable and wireless charging hardware on dark basalt"
            referrerPolicy="no-referrer"
            className="w-full h-full lg:h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent pointer-events-none" />
          <div className="absolute bottom-5 left-6 right-6 flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-200">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpen3DStudio('dressing')}
                className="px-3 py-1.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-900 border border-zinc-700 text-zinc-100 flex items-center gap-1.5 cursor-pointer"
              >
                <Shirt className="w-3.5 h-3.5 text-emerald-400" />
                <span>3D Dressing Room</span>
              </button>
              <button
                type="button"
                onClick={() => onOpen3DStudio('floorplan')}
                className="px-3 py-1.5 rounded-lg bg-zinc-950/90 hover:bg-zinc-900 border border-zinc-700 text-zinc-100 flex items-center gap-1.5 cursor-pointer"
              >
                <Home className="w-3.5 h-3.5 text-emerald-400" />
                <span>3D Floor Plan</span>
              </button>
            </div>
            <span className="font-mono tabular-nums text-zinc-300">Stripe &amp; PayPal Protected</span>
          </div>
        </div>
      </section>

      {/* 2. Catalog Section */}
      <section id="catalog" className="space-y-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-4 border-b border-zinc-800">
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {[
              { id: 'all', label: 'All Products' },
              { id: 'tech_gadgets', label: 'Tech & Gadgets' },
              { id: 'health_wellness', label: 'Health & Wellness' },
              { id: 'beauty_skincare', label: 'Beauty' },
              { id: 'home_lifestyle', label: 'Home & Desk' },
              { id: 'pet_innovation', label: 'Pets' },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => setSelectedNiche(cat.id)}
                className={`px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  selectedNiche === cat.id
                    ? 'bg-zinc-100 text-zinc-950'
                    : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
                }`}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-3">
            <div className="relative flex-1 sm:w-56">
              <Search className="w-4 h-4 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search catalog..."
                aria-label="Search catalog"
                className="w-full bg-zinc-900 border border-zinc-800 rounded-lg pl-9 pr-3 py-2 min-h-[40px] text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
              />
            </div>

            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              aria-label="Display currency"
              className="bg-zinc-900 border border-zinc-800 text-zinc-300 text-xs rounded-lg px-3 py-2 min-h-[40px] focus:outline-none focus:border-emerald-500 cursor-pointer"
            >
              <option value="USD">USD ($)</option>
              <option value="EUR">EUR (€)</option>
              <option value="GBP">GBP (£)</option>
              <option value="CAD">CAD (CA$)</option>
            </select>
          </div>
        </div>

        {/* Loading Skeleton */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {[1, 2, 3].map((n) => (
              <div key={n} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden animate-pulse">
                <div className="aspect-[4/3] bg-zinc-800" />
                <div className="p-5 space-y-3">
                  <div className="h-3 bg-zinc-800 rounded w-1/3" />
                  <div className="h-5 bg-zinc-800 rounded w-3/4" />
                  <div className="h-4 bg-zinc-800 rounded w-1/2" />
                </div>
              </div>
            ))}
          </div>
        ) : filteredProducts.length === 0 ? (
          /* Honest Empty Storefront State */
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-12 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-zinc-800 border border-zinc-700 mx-auto flex items-center justify-center text-zinc-400">
              <Package className="w-6 h-6" />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h2 className="text-lg font-semibold text-white">
                {activeProducts.length === 0
                  ? 'Store Catalog Pending First Supplier Import'
                  : 'No Matching Products Found'}
              </h2>
              <p className="text-sm text-zinc-400 leading-relaxed">
                {activeProducts.length === 0
                  ? 'Live products imported from CJ Dropshipping will appear here automatically with verified stock levels. Meanwhile, explore the 3D Studio.'
                  : 'Try clearing your search filter or selecting another category.'}
              </p>
            </div>
            {activeProducts.length === 0 && (
              <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={onOpenMerchant}
                  className="px-5 py-2.5 min-h-[40px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs transition-colors cursor-pointer"
                >
                  {isAdmin ? 'Import Products in Merchant Console' : 'Merchant Sign In to Import Catalog'}
                </button>
                <button
                  type="button"
                  onClick={() => onOpen3DStudio('item')}
                  className="px-5 py-2.5 min-h-[40px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium text-xs transition-colors cursor-pointer border border-zinc-700"
                >
                  Open 3D Product &amp; Room Studio
                </button>
              </div>
            )}
          </div>
        ) : (
          /* Uniform 3-Column Product Grid */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredProducts.map((p) => {
              const useFallback = !p.imageUrl || failedImages[p.id];
              return (
                <article
                  key={p.id}
                  className="bg-zinc-900 border border-zinc-800 hover:border-zinc-700 rounded-xl overflow-hidden flex flex-col transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950">
                    <button
                      type="button"
                      onClick={() => openDetailModal(p, '3d')}
                      className="w-full h-full cursor-pointer block text-left"
                    >
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={useFallback ? fallbackStudioImg.src : p.imageUrl}
                        alt={p.title}
                        referrerPolicy="no-referrer"
                        onError={() => setFailedImages((prev) => ({ ...prev, [p.id]: true }))}
                        className="w-full h-full object-cover"
                      />
                    </button>
                    <button
                      type="button"
                      onClick={() => openDetailModal(p, '3d')}
                      className="absolute bottom-2.5 right-2.5 px-2.5 py-1 rounded-md bg-zinc-950/90 hover:bg-zinc-900 border border-zinc-700 text-[11px] font-medium text-emerald-400 flex items-center gap-1 cursor-pointer"
                    >
                      <Box className="w-3 h-3" />
                      <span>3D View</span>
                    </button>
                  </div>

                  <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2 text-xs text-zinc-400">
                        <span className="uppercase tracking-wider">{p.nicheLabel}</span>
                        <span aria-hidden="true">&middot;</span>
                        <span className={`tabular-nums ${p.stockLevel <= 10 ? 'text-amber-400' : 'text-zinc-400'}`}>
                          {p.stockLevel <= 10 ? `Low stock (${p.stockLevel} left)` : `${p.stockLevel} in stock`}
                        </span>
                      </div>

                      <button
                        type="button"
                        onClick={() => openDetailModal(p, '3d')}
                        className="text-left block w-full cursor-pointer"
                      >
                        <h3 className="text-base font-semibold text-white leading-snug line-clamp-1 hover:text-emerald-400 transition-colors">
                          {p.title}
                        </h3>
                      </button>

                      <p className="text-sm text-zinc-400 line-clamp-2 leading-relaxed">
                        {p.description}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-zinc-800 space-y-3">
                      <div className="flex items-baseline justify-between">
                        <div className="flex items-baseline gap-2">
                          <span className="text-lg font-bold text-white font-mono tabular-nums">
                            {formatPrice(p.dynamicPrice)}
                          </span>
                          {p.retailPrice > p.dynamicPrice && (
                            <span className="text-xs text-zinc-500 line-through font-mono tabular-nums">
                              {formatPrice(p.retailPrice)}
                            </span>
                          )}
                        </div>
                        <span className="text-xs text-zinc-400">{p.supplier.shippingDays}</span>
                      </div>

                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          onClick={() => onAddToCart(p)}
                          disabled={p.stockLevel <= 0}
                          className="py-2.5 px-4 min-h-[40px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 font-medium text-xs transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                        >
                          Add to Bag
                        </button>
                        <button
                          type="button"
                          onClick={() => onInstantBuy(p)}
                          disabled={p.stockLevel <= 0}
                          className="py-2.5 px-4 min-h-[40px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-40 whitespace-nowrap"
                        >
                          Buy Now
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Fulfillment Guarantee & Trust Strip */}
      <section id="guarantee" className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-6 border-t border-zinc-800">
        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-2">
          <Truck className="w-5 h-5 text-emerald-400" />
          <h3 className="text-base font-semibold text-white">Direct Warehouse Dispatch</h3>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Every order verifies live supplier inventory before checkout and dispatches directly with carrier tracking.
          </p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-2">
          <CreditCard className="w-5 h-5 text-emerald-400" />
          <h3 className="text-base font-semibold text-white">Stripe &amp; PayPal Checkout</h3>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Encrypted payment processing supporting major cards, Apple Pay, Google Pay, and PayPal Buyer Protection.
          </p>
        </div>

        <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-6 space-y-2">
          <ShieldCheck className="w-5 h-5 text-emerald-400" />
          <h3 className="text-base font-semibold text-white">30-Day Money-Back Guarantee</h3>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Full 30-day return coverage and instant AI-assisted order tracking verification around the clock.
          </p>
        </div>
      </section>

      {/* Product Detail Modal with Integrated 3D Model Viewer */}
      {detailProduct && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl max-w-4xl w-full overflow-hidden grid grid-cols-1 md:grid-cols-12 shadow-2xl">
            <div className="md:col-span-7 bg-zinc-950 p-3 flex flex-col justify-between gap-2">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setDetailViewMode('3d')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer flex items-center gap-1.5 ${
                      detailViewMode === '3d'
                        ? 'bg-emerald-500 text-zinc-950 font-semibold'
                        : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
                    }`}
                  >
                    <Box className="w-3.5 h-3.5" />
                    <span>Interactive 3D</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDetailViewMode('photo')}
                    className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                      detailViewMode === 'photo'
                        ? 'bg-emerald-500 text-zinc-950 font-semibold'
                        : 'bg-zinc-900 text-zinc-300 border border-zinc-800'
                    }`}
                  >
                    Product Photo
                  </button>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const prod = detailProduct;
                      setDetailProduct(null);
                      onOpen3DStudio('dressing', prod);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Shirt className="w-3 h-3 text-emerald-400" />
                    <span>Try On</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const prod = detailProduct;
                      setDetailProduct(null);
                      onOpen3DStudio('floorplan', prod);
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-[11px] text-zinc-200 flex items-center gap-1 cursor-pointer"
                  >
                    <Home className="w-3 h-3 text-emerald-400" />
                    <span>Room Plan</span>
                  </button>
                </div>
              </div>

              {detailViewMode === '3d' ? (
                <ThreeProductViewer
                  product={detailProduct}
                  heightClassName="h-[380px]"
                  compact
                />
              ) : (
                <div className="h-[380px] rounded-xl overflow-hidden bg-zinc-950 border border-zinc-800">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={
                      !detailProduct.imageUrl || failedImages[detailProduct.id]
                        ? fallbackStudioImg.src
                        : detailProduct.imageUrl
                    }
                    alt={detailProduct.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
            </div>

            <div className="md:col-span-5 p-6 flex flex-col justify-between space-y-5">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <span className="text-xs uppercase tracking-wider text-zinc-400">
                    {detailProduct.nicheLabel} &middot; {detailProduct.stockLevel} available
                  </span>
                  <button
                    type="button"
                    onClick={() => setDetailProduct(null)}
                    className="text-zinc-400 hover:text-white p-1 cursor-pointer"
                    aria-label="Close product details"
                  >
                    <X className="w-5 h-5" />
                  </button>
                </div>

                <h2 className="text-xl font-bold text-white leading-snug">{detailProduct.title}</h2>
                <div className="flex items-baseline gap-2.5">
                  <span className="text-2xl font-bold text-emerald-400 font-mono tabular-nums">
                    {formatPrice(detailProduct.dynamicPrice)}
                  </span>
                  {detailProduct.retailPrice > detailProduct.dynamicPrice && (
                    <span className="text-sm text-zinc-500 line-through font-mono tabular-nums">
                      {formatPrice(detailProduct.retailPrice)}
                    </span>
                  )}
                </div>

                <p className="text-sm text-zinc-300 leading-relaxed">{detailProduct.description}</p>

                {detailProduct.features.length > 0 && (
                  <ul className="space-y-1.5 pt-2 border-t border-zinc-800 text-xs text-zinc-400">
                    {detailProduct.features.map((feat, idx) => (
                      <li key={idx}>&bull; {feat}</li>
                    ))}
                  </ul>
                )}
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onAddToCart(detailProduct);
                    setDetailProduct(null);
                  }}
                  disabled={detailProduct.stockLevel <= 0}
                  className="py-2.5 px-4 min-h-[44px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-medium text-xs cursor-pointer"
                >
                  Add to Bag
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onInstantBuy(detailProduct);
                    setDetailProduct(null);
                  }}
                  disabled={detailProduct.stockLevel <= 0}
                  className="py-2.5 px-4 min-h-[44px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs cursor-pointer"
                >
                  Checkout Now
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
