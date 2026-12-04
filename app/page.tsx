'use client';

import React, { useState, useEffect } from 'react';
import confetti from 'canvas-confetti';
import { User } from 'firebase/auth';
import { collection, limit, onSnapshot, query } from 'firebase/firestore';
import Navbar from '@/components/Navbar';
import StorefrontView from '@/components/StorefrontView';
import ThreeStudioHub, { StudioMode } from '@/components/ThreeStudioHub';
import MerchantCommandCenter, { PromoCodeRecord } from '@/components/MerchantCommandCenter';
import CheckoutDrawer from '@/components/CheckoutDrawer';
import CustomerSupportChat from '@/components/CustomerSupportChat';
import {
  Product,
  OrderItem,
  Order,
  AdCampaign,
  InventorySyncLog,
  EmailMarketingTrigger,
  AbandonedCart,
} from '@/lib/types';
import {
  ADMIN_EMAIL,
  db,
  googleSignIn,
  handleFirestoreError,
  initAuth,
  isVerifiedAdminUser,
  logout,
  OperationType,
  testFirestoreConnection,
} from '@/lib/firebase';

export default function HomePage() {
  const [activeView, setActiveView] = useState<'storefront' | 'studio' | 'merchant'>('storefront');
  const [studioMode, setStudioMode] = useState<StudioMode>('item');
  const [studioProduct, setStudioProduct] = useState<Product | null>(null);
  const [currency, setCurrency] = useState<string>('USD');

  // Public Storefront Catalog
  const [products, setProducts] = useState<Product[]>([]);
  const [productsLoading, setProductsLoading] = useState<boolean>(true);

  // Admin-Only Live Firestore Collections
  const [adCampaigns, setAdCampaigns] = useState<AdCampaign[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [syncLogs, setSyncLogs] = useState<InventorySyncLog[]>([]);
  const [emailFlows, setEmailFlows] = useState<EmailMarketingTrigger[]>([]);
  const [abandonedCarts, setAbandonedCarts] = useState<AbandonedCart[]>([]);
  const [promoCodes, setPromoCodes] = useState<PromoCodeRecord[]>([]);

  // Cart & Payment Verification State
  const [cartItems, setCartItems] = useState<OrderItem[]>([]);
  const [isCartOpen, setIsCartOpen] = useState<boolean>(false);
  const [verifiedOrder, setVerifiedOrder] = useState<Order | null>(null);
  const [returnNotice, setReturnNotice] = useState<string | null>(null);

  // Support Drawer State
  const [isSupportOpen, setIsSupportOpen] = useState<boolean>(false);

  // Firebase Auth State
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);

  const isAdmin = isVerifiedAdminUser(user);

  // 1. Initialize Auth & Verify Firestore Connection
  useEffect(() => {
    testFirestoreConnection();
    const unsubscribe = initAuth(
      (currentUser) => {
        setUser(currentUser);
        setAuthReady(true);
      },
      () => {
        setUser(null);
        setAuthReady(true);
      }
    );
    return () => {
      if (typeof unsubscribe === 'function') unsubscribe();
    };
  }, []);

  // 2. Public Products Listener
  useEffect(() => {
    const q = query(collection(db, 'products'), limit(100));
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => ({ ...d.data(), id: d.id } as Product));
        setProducts(list);
        setProductsLoading(false);
      },
      (err) => {
        setProductsLoading(false);
        handleFirestoreError(err, OperationType.LIST, 'products');
      }
    );
    return () => unsub();
  }, []);

  // 3. Admin-Only Listeners (attached strictly when verified admin is signed in)
  useEffect(() => {
    if (!authReady || !isAdmin) {
      return;
    }

    const unsubOrders = onSnapshot(
      query(collection(db, 'orders'), limit(100)),
      (snap) => {
        const list = snap.docs
          .map((d) => ({ ...d.data(), id: d.id } as Order))
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        setOrders(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'orders')
    );

    const unsubCampaigns = onSnapshot(
      query(collection(db, 'campaigns'), limit(100)),
      (snap) => setAdCampaigns(snap.docs.map((d) => ({ ...d.data(), id: d.id } as AdCampaign))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'campaigns')
    );

    const unsubLogs = onSnapshot(
      query(collection(db, 'syncLogs'), limit(100)),
      (snap) => setSyncLogs(snap.docs.map((d) => ({ ...d.data(), id: d.id } as InventorySyncLog)).reverse()),
      (err) => handleFirestoreError(err, OperationType.LIST, 'syncLogs')
    );

    const unsubFlows = onSnapshot(
      query(collection(db, 'emailFlows'), limit(50)),
      (snap) => setEmailFlows(snap.docs.map((d) => ({ ...d.data(), id: d.id } as EmailMarketingTrigger))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'emailFlows')
    );

    const unsubCarts = onSnapshot(
      query(collection(db, 'abandonedCarts'), limit(100)),
      (snap) =>
        setAbandonedCarts(
          snap.docs
            .map((d) => ({ ...d.data(), id: d.id } as AbandonedCart))
            .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''))
        ),
      (err) => handleFirestoreError(err, OperationType.LIST, 'abandonedCarts')
    );

    const unsubPromos = onSnapshot(
      query(collection(db, 'promoCodes'), limit(50)),
      (snap) => setPromoCodes(snap.docs.map((d) => ({ ...d.data(), id: d.id } as PromoCodeRecord))),
      (err) => handleFirestoreError(err, OperationType.LIST, 'promoCodes')
    );

    return () => {
      unsubOrders();
      unsubCampaigns();
      unsubLogs();
      unsubFlows();
      unsubCarts();
      unsubPromos();
    };
  }, [authReady, isAdmin]);

  // 4. Handle Stripe & PayPal Return URL Verification
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const checkoutState = params.get('checkout');
    if (!checkoutState) return;

    const cleanUrl = () => {
      window.history.replaceState({}, '', window.location.pathname);
    };

    if (checkoutState === 'cancelled') {
      queueMicrotask(() =>
        setReturnNotice('Checkout was cancelled before payment completion. Your items remain in your bag.')
      );
      cleanUrl();
      return;
    }

    if (checkoutState === 'success' && params.get('provider') === 'stripe') {
      const sessionId = params.get('session_id');
      if (sessionId) {
        (async () => {
          try {
            const res = await fetch('/api/payments/stripe/verify-session', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId }),
            });
            const data = await res.json();
            if (data.success && data.order) {
              setVerifiedOrder(data.order);
              setCartItems([]);
              setIsCartOpen(true);
              confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } });
            } else {
              setReturnNotice(data.error || 'Could not verify Stripe payment session.');
            }
          } catch {
            setReturnNotice('Network error while confirming your Stripe payment.');
          } finally {
            cleanUrl();
          }
        })();
      }
      return;
    }

    if (checkoutState === 'paypal_return') {
      const paypalOrderId = params.get('token');
      const pendingRaw = window.sessionStorage.getItem('apexdrop_pending_paypal');
      if (paypalOrderId && pendingRaw) {
        (async () => {
          try {
            const pendingPayload = JSON.parse(pendingRaw);
            const res = await fetch('/api/payments/paypal/capture-order', {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                paypalOrderId,
                ...pendingPayload,
              }),
            });
            const data = await res.json();
            if (data.success && data.order) {
              window.sessionStorage.removeItem('apexdrop_pending_paypal');
              setVerifiedOrder(data.order);
              setCartItems([]);
              setIsCartOpen(true);
              confetti({ particleCount: 70, spread: 60, origin: { y: 0.7 } });
            } else {
              setReturnNotice(data.error || 'PayPal capture verification failed.');
            }
          } catch {
            setReturnNotice('Network error while capturing your PayPal order.');
          } finally {
            cleanUrl();
          }
        })();
      }
    }
  }, []);

  // Auth Actions
  const handleAdminSignIn = async () => {
    setAuthError(null);
    try {
      const res = await googleSignIn();
      if (res?.user) {
        setUser(res.user);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed. Check popup permissions.');
    }
  };

  const handleLogout = async () => {
    await logout();
    setUser(null);
    setOrders([]);
    setAdCampaigns([]);
    setSyncLogs([]);
    setEmailFlows([]);
    setAbandonedCarts([]);
    setPromoCodes([]);
  };

  // Cart Operations
  const handleAddToCart = (product: Product) => {
    setCartItems((prev) => {
      const existing = prev.find((item) => item.productId === product.id);
      if (existing) {
        return prev.map((item) =>
          item.productId === product.id ? { ...item, quantity: item.quantity + 1 } : item
        );
      }
      return [
        ...prev,
        {
          productId: product.id,
          cjVid: product.cjVid,
          sku: product.sku,
          title: product.title,
          price: product.dynamicPrice,
          supplierCost: product.supplierCost,
          quantity: 1,
          imageUrl: product.imageUrl,
        },
      ];
    });
    setIsCartOpen(true);
  };

  const handleInstantBuy = (product: Product) => {
    setCartItems([
      {
        productId: product.id,
        cjVid: product.cjVid,
        sku: product.sku,
        title: product.title,
        price: product.dynamicPrice,
        supplierCost: product.supplierCost,
        quantity: 1,
        imageUrl: product.imageUrl,
      },
    ]);
    setIsCartOpen(true);
  };

  const handleUpdateQty = (productId: string, delta: number) => {
    setCartItems((prev) =>
      prev
        .map((item) => {
          if (item.productId === productId) {
            const nextQty = item.quantity + delta;
            return nextQty > 0 ? { ...item, quantity: nextQty } : null;
          }
          return item;
        })
        .filter(Boolean) as OrderItem[]
    );
  };

  const handleRemoveItem = (productId: string) => {
    setCartItems((prev) => prev.filter((item) => item.productId !== productId));
  };

  const handleOpen3DStudio = (mode: StudioMode, product?: Product | null) => {
    setStudioMode(mode);
    setStudioProduct(product || null);
    setActiveView('studio');
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 flex flex-col font-sans selection:bg-emerald-500 selection:text-zinc-950">
      <Navbar
        activeView={activeView}
        setActiveView={setActiveView}
        cartCount={cartItems.reduce((acc, i) => acc + i.quantity, 0)}
        openCart={() => setIsCartOpen(true)}
        onOpenSupport={() => setIsSupportOpen(true)}
        isAdmin={isAdmin}
      />

      {returnNotice && (
        <div className="max-w-7xl w-full mx-auto px-6 pt-4">
          <div className="p-3.5 rounded-xl bg-zinc-900 border border-zinc-800 flex items-center justify-between text-xs text-zinc-200">
            <span>{returnNotice}</span>
            <button
              type="button"
              onClick={() => setReturnNotice(null)}
              className="text-emerald-400 hover:underline cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      <main className="flex-1 max-w-7xl w-full mx-auto px-6 pt-6">
        {activeView === 'storefront' && (
          <StorefrontView
            products={products}
            isLoading={productsLoading}
            onAddToCart={handleAddToCart}
            onInstantBuy={handleInstantBuy}
            currency={currency}
            setCurrency={setCurrency}
            isAdmin={isAdmin}
            onOpenMerchant={() => setActiveView('merchant')}
            onOpen3DStudio={handleOpen3DStudio}
          />
        )}

        {activeView === 'studio' && (
          <ThreeStudioHub
            products={products}
            initialMode={studioMode}
            initialProduct={studioProduct}
            onAddToCart={handleAddToCart}
            onBackToStorefront={() => setActiveView('storefront')}
          />
        )}

        {activeView === 'merchant' && (
          <>
            {!isAdmin ? (
              <div className="max-w-md mx-auto my-16 bg-zinc-900 border border-zinc-800 rounded-xl p-8 text-center space-y-5">
                <div className="space-y-2">
                  <h1 className="text-xl font-bold text-white">Merchant Command Console</h1>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    Sign in with the verified store administrator Google account ({ADMIN_EMAIL}) to manage live CJ Dropshipping imports, Meta Ads, Resend triggers, and financial analytics.
                  </p>
                </div>

                {user && !isAdmin && (
                  <div className="p-3 rounded-lg bg-rose-950/50 border border-rose-500/40 text-xs text-rose-200 space-y-2">
                    <p>
                      Signed in as <strong>{user.email}</strong>, which is not authorized for merchant administration.
                    </p>
                    <button
                      type="button"
                      onClick={handleLogout}
                      className="text-rose-300 underline cursor-pointer"
                    >
                      Sign out and switch account
                    </button>
                  </div>
                )}

                {authError && (
                  <p className="text-xs text-rose-400">{authError}</p>
                )}

                <button
                  type="button"
                  onClick={handleAdminSignIn}
                  className="mx-auto inline-flex items-center gap-3 px-5 py-2.5 rounded-lg bg-white hover:bg-zinc-100 text-zinc-900 font-medium text-sm transition-colors cursor-pointer border border-zinc-300"
                >
                  <svg className="w-4 h-4" viewBox="0 0 48 48" aria-hidden="true">
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                  </svg>
                  <span>Sign in with Google</span>
                </button>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-zinc-400">
                  <span>
                    Authenticated Merchant: <strong className="text-zinc-200">{user?.email}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="text-zinc-400 hover:text-white underline cursor-pointer"
                  >
                    Sign Out
                  </button>
                </div>

                <MerchantCommandCenter
                  products={products}
                  adCampaigns={adCampaigns}
                  orders={orders}
                  syncLogs={syncLogs}
                  emailFlows={emailFlows}
                  abandonedCarts={abandonedCarts}
                  promoCodes={promoCodes}
                  currency={currency}
                />
              </div>
            )}
          </>
        )}
      </main>

      <CheckoutDrawer
        isOpen={isCartOpen}
        onClose={() => setIsCartOpen(false)}
        cartItems={cartItems}
        onUpdateQty={handleUpdateQty}
        onRemoveItem={handleRemoveItem}
        verifiedOrder={verifiedOrder}
        onClearVerifiedOrder={() => setVerifiedOrder(null)}
      />

      <CustomerSupportChat
        isOpen={isSupportOpen}
        setIsOpen={setIsSupportOpen}
        currentCartCount={cartItems.reduce((acc, i) => acc + i.quantity, 0)}
      />

      <footer className="border-t border-zinc-800 bg-zinc-950 py-8 px-6 text-xs text-zinc-500">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-4">
          <span>&copy; {new Date().getFullYear()} ApexDrop. Direct Fulfillment Hardware &amp; Everyday Gear.</span>
          <span>30-Day Money-Back Guarantee &middot; Stripe &amp; PayPal Checkout</span>
        </div>
      </footer>
    </div>
  );
}
