'use client';

import React, { useState } from 'react';
import {
  X,
  Lock,
  CheckCircle2,
  Truck,
  Trash2,
  Plus,
  Minus,
  ShieldCheck,
  AlertCircle,
} from 'lucide-react';
import { OrderItem, Order } from '@/lib/types';
import { db } from '@/lib/firebase';
import { doc, setDoc } from 'firebase/firestore';
import fallbackStudioImg from '@/src/assets/images/catalog_fallback_studio_1796422684455.jpg';

interface Props {
  isOpen: boolean;
  onClose: () => void;
  cartItems: OrderItem[];
  onUpdateQty: (productId: string, delta: number) => void;
  onRemoveItem: (productId: string) => void;
  verifiedOrder: Order | null;
  onClearVerifiedOrder: () => void;
}

export default function CheckoutDrawer({
  isOpen,
  onClose,
  cartItems,
  onUpdateQty,
  onRemoveItem,
  verifiedOrder,
  onClearVerifiedOrder,
}: Props) {
  const [hasWarranty, setHasWarranty] = useState(false);
  const [hasPriorityDispatch, setHasPriorityDispatch] = useState(false);
  const [hasVipClub, setHasVipClub] = useState(false);

  // Real shopper inputs (no pre-filled mock PII)
  const [customerName, setCustomerName] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [shippingAddress, setShippingAddress] = useState('');
  const [shippingCity, setShippingCity] = useState('');
  const [shippingState, setShippingState] = useState('');
  const [shippingZip, setShippingZip] = useState('');
  const [shippingCountry, setShippingCountry] = useState('US');

  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [appliedPromo, setAppliedPromo] = useState<{ code: string; discountPercent: number } | null>(null);
  const [promoMessage, setPromoMessage] = useState<string | null>(null);

  const [isProcessing, setIsProcessing] = useState<'stripe' | 'paypal' | null>(null);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  if (!isOpen) return null;

  const subtotal = cartItems.reduce((acc, item) => acc + item.price * item.quantity, 0);
  const discountAmount = appliedPromo ? subtotal * (appliedPromo.discountPercent / 100) : 0;
  const warrantyPrice = hasWarranty ? 4.99 : 0;
  const priorityDispatchPrice = hasPriorityDispatch ? 3.49 : 0;
  const vipClubFee = hasVipClub ? 19.0 : 0;
  const baseShipping = hasVipClub || subtotal >= 50 || subtotal === 0 ? 0 : 4.99;
  const finalTotal = Math.max(
    0,
    subtotal - discountAmount + warrantyPrice + priorityDispatchPrice + vipClubFee + baseShipping
  );

  // Capture abandoned cart safely in Firestore when customer enters a valid email
  const handleCaptureAbandonedCart = async () => {
    const email = customerEmail.trim();
    if (!email || !email.includes('@') || cartItems.length === 0) return;

    try {
      const safeId = `cart-${email.toLowerCase().replace(/[^a-z0-9]/g, '_')}`.slice(0, 120);
      await setDoc(doc(db, 'abandonedCarts', safeId), {
        id: safeId,
        customerEmail: email,
        customerName: customerName.trim().slice(0, 140),
        cartTotal: Number(finalTotal.toFixed(2)),
        itemsSummary: cartItems.map((i) => `${i.title} x${i.quantity}`).join(', ').slice(0, 400),
        recoverySent: false,
        recovered: false,
        updatedAt: new Date().toISOString(),
      });
    } catch {
      // Silent capture; never block checkout UI
    }
  };

  const handleApplyPromo = async () => {
    setPromoMessage(null);
    if (!promoCodeInput.trim()) return;
    try {
      const res = await fetch('/api/checkout/validate-promo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: promoCodeInput.trim() }),
      });
      const data = await res.json();
      if (data.valid) {
        setAppliedPromo({ code: data.code, discountPercent: data.discountPercent });
        setPromoMessage(`Applied ${data.code} (${data.discountPercent}% off)`);
      } else {
        setAppliedPromo(null);
        setPromoMessage(data.error || 'Invalid promo code.');
      }
    } catch {
      setPromoMessage('Could not validate promo code.');
    }
  };

  const validateForm = (): boolean => {
    setCheckoutError(null);
    if (cartItems.length === 0) {
      setCheckoutError('Your shopping bag is empty.');
      return false;
    }
    if (!customerName.trim() || !customerEmail.trim() || !shippingAddress.trim() || !shippingCity.trim() || !shippingZip.trim()) {
      setCheckoutError('Please complete your name, email, street address, city, and postal code.');
      return false;
    }
    return true;
  };

  const handleStripeCheckout = async () => {
    if (!validateForm()) return;
    setIsProcessing('stripe');
    setCheckoutError(null);

    try {
      await handleCaptureAbandonedCart();
      const res = await fetch('/api/payments/stripe/create-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          items: cartItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
          customerName: customerName.trim(),
          customerEmail: customerEmail.trim(),
          customerPhone: customerPhone.trim(),
          shippingAddress: shippingAddress.trim(),
          shippingCity: shippingCity.trim(),
          shippingState: shippingState.trim(),
          shippingZip: shippingZip.trim(),
          shippingCountry: shippingCountry.trim(),
          hasWarranty,
          hasPriorityDispatch,
          vipClubEnrolled: hasVipClub,
          promoCode: appliedPromo?.code,
        }),
      });

      const data = await res.json();
      if (!res.ok || !data.url) {
        setCheckoutError(data.error || 'Unable to launch Stripe Checkout.');
        return;
      }

      window.location.assign(data.url);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'Stripe Checkout failed.');
    } finally {
      setIsProcessing(null);
    }
  };

  const handlePayPalCheckout = async () => {
    if (!validateForm()) return;
    setIsProcessing('paypal');
    setCheckoutError(null);

    try {
      await handleCaptureAbandonedCart();
      const payload = {
        items: cartItems.map((i) => ({ productId: i.productId, quantity: i.quantity })),
        customerName: customerName.trim(),
        customerEmail: customerEmail.trim(),
        customerPhone: customerPhone.trim(),
        shippingAddress: shippingAddress.trim(),
        shippingCity: shippingCity.trim(),
        shippingState: shippingState.trim(),
        shippingZip: shippingZip.trim(),
        shippingCountry: shippingCountry.trim(),
        hasWarranty,
        hasPriorityDispatch,
        vipClubEnrolled: hasVipClub,
        promoCode: appliedPromo?.code,
      };

      const res = await fetch('/api/payments/paypal/create-order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json();
      if (!res.ok || !data.approveUrl) {
        setCheckoutError(data.error || 'Unable to launch PayPal Checkout.');
        return;
      }

      // Save non-secret pending order payload temporarily for capture on PayPal return URL
      sessionStorage.setItem(
        'apexdrop_pending_paypal',
        JSON.stringify({ ...payload, orderId: data.orderId, paypalOrderId: data.paypalOrderId })
      );
      window.location.assign(data.approveUrl);
    } catch (err) {
      setCheckoutError(err instanceof Error ? err.message : 'PayPal Checkout failed.');
    } finally {
      setIsProcessing(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/80 backdrop-blur-xs">
      <div className="w-full max-w-lg h-full bg-zinc-950 border-l border-zinc-800 text-zinc-100 flex flex-col shadow-2xl">
        {/* Header */}
        <div className="px-5 py-4 border-b border-zinc-800 flex items-center justify-between bg-zinc-900">
          <div className="flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-emerald-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                {verifiedOrder ? 'Order Confirmed' : 'Protected Checkout'}
              </h3>
              <p className="text-xs text-zinc-400">
                {verifiedOrder ? `Reference ${verifiedOrder.id}` : 'Stripe & PayPal Verified Payments'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              if (verifiedOrder) onClearVerifiedOrder();
              onClose();
            }}
            className="text-zinc-400 hover:text-white p-1.5 rounded-lg hover:bg-zinc-800 transition-colors cursor-pointer"
            aria-label="Close checkout"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-5 text-xs">
          {verifiedOrder ? (
            <div className="space-y-5 py-2">
              <div className="text-center space-y-2">
                <div className="w-12 h-12 mx-auto rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-400 flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <h4 className="text-lg font-bold text-white">Thank You, {verifiedOrder.customerName}</h4>
                <p className="text-zinc-400 text-xs">
                  Payment verified via <strong className="text-white uppercase">{verifiedOrder.paymentProvider}</strong>. A receipt has been sent to <strong className="text-white">{verifiedOrder.customerEmail}</strong>.
                </p>
              </div>

              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-white flex items-center gap-1.5">
                    <Truck className="w-4 h-4 text-emerald-400" />
                    Fulfillment Status
                  </span>
                  <span className="text-xs font-mono text-emerald-400 uppercase">
                    {verifiedOrder.fulfillmentStatus.replace('_', ' ')}
                  </span>
                </div>
                <div className="space-y-1.5 text-zinc-300 pt-2 border-t border-zinc-800">
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Order ID</span>
                    <span className="font-mono text-white">{verifiedOrder.id}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Tracking / Queue Ref</span>
                    <span className="font-mono text-emerald-300">{verifiedOrder.trackingNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-400">Total Paid</span>
                    <span className="font-mono font-semibold text-white tabular-nums">
                      ${verifiedOrder.total.toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => {
                  onClearVerifiedOrder();
                  onClose();
                }}
                className="w-full py-3 min-h-[44px] rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-medium text-xs transition-colors cursor-pointer"
              >
                Continue Shopping
              </button>
            </div>
          ) : (
            <>
              {/* Cart Items */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between text-zinc-400 font-medium">
                  <span>Items ({cartItems.reduce((a, b) => a + b.quantity, 0)})</span>
                  <span>Subtotal</span>
                </div>

                {cartItems.length === 0 ? (
                  <div className="py-8 text-center text-zinc-500 border border-zinc-800 rounded-xl bg-zinc-900">
                    Your bag is empty. Add products from the catalog to check out.
                  </div>
                ) : (
                  cartItems.map((item) => (
                    <div
                      key={item.productId}
                      className="flex items-center justify-between gap-3 bg-zinc-900 border border-zinc-800 rounded-xl p-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        <img
                          src={item.imageUrl || fallbackStudioImg.src}
                          alt={item.title}
                          referrerPolicy="no-referrer"
                          className="w-12 h-12 object-cover rounded-lg border border-zinc-800 shrink-0"
                        />
                        <div className="min-w-0">
                          <h5 className="font-medium text-white truncate">{item.title}</h5>
                          <span className="text-emerald-400 font-mono tabular-nums">
                            ${item.price.toFixed(2)}
                          </span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <div className="flex items-center border border-zinc-700 rounded-lg bg-zinc-950">
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.productId, -1)}
                            className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                            aria-label="Decrease quantity"
                          >
                            <Minus className="w-3 h-3" />
                          </button>
                          <span className="px-2 font-mono tabular-nums text-white">{item.quantity}</span>
                          <button
                            type="button"
                            onClick={() => onUpdateQty(item.productId, 1)}
                            className="p-1.5 text-zinc-400 hover:text-white cursor-pointer"
                            aria-label="Increase quantity"
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        </div>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(item.productId)}
                          className="text-zinc-500 hover:text-rose-400 p-1 cursor-pointer"
                          aria-label="Remove item"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>

              {/* Optional Add-ons */}
              <div className="border border-zinc-800 bg-zinc-900 rounded-xl p-3.5 space-y-2.5">
                <span className="font-semibold text-white block">Optional Protection &amp; Membership</span>
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasWarranty}
                    onChange={(e) => setHasWarranty(e.target.checked)}
                    className="mt-0.5 accent-emerald-500"
                  />
                  <div className="flex-1 flex justify-between">
                    <span className="text-zinc-300">2-Year Accidental Loss &amp; Damage Warranty</span>
                    <span className="font-mono tabular-nums text-zinc-200">+$4.99</span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasPriorityDispatch}
                    onChange={(e) => setHasPriorityDispatch(e.target.checked)}
                    className="mt-0.5 accent-emerald-500"
                  />
                  <div className="flex-1 flex justify-between">
                    <span className="text-zinc-300">Priority Warehouse Queue Dispatch</span>
                    <span className="font-mono tabular-nums text-zinc-200">+$3.49</span>
                  </div>
                </label>

                <label className="flex items-start gap-2.5 pt-2 border-t border-zinc-800 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasVipClub}
                    onChange={(e) => setHasVipClub(e.target.checked)}
                    className="mt-0.5 accent-amber-500"
                  />
                  <div className="flex-1">
                    <div className="flex justify-between font-medium text-amber-300">
                      <span>Apex VIP Buyers Club (Free shipping + 20% rewards)</span>
                      <span className="font-mono tabular-nums">+$19.00/mo</span>
                    </div>
                    <p className="text-[11px] text-zinc-400">Monthly Stripe subscription. Cancel anytime.</p>
                  </div>
                </label>
              </div>

              {/* Shipping Details */}
              <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-3.5 space-y-2.5">
                <span className="font-semibold text-white block">Shipping Information</span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <input
                    type="text"
                    placeholder="Full Name *"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                  />
                  <input
                    type="email"
                    placeholder="Email Address *"
                    value={customerEmail}
                    onChange={(e) => setCustomerEmail(e.target.value)}
                    onBlur={handleCaptureAbandonedCart}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <input
                  type="tel"
                  placeholder="Phone (for carrier SMS updates)"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                />
                <input
                  type="text"
                  placeholder="Street Address *"
                  value={shippingAddress}
                  onChange={(e) => setShippingAddress(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                />
                <div className="grid grid-cols-3 gap-2">
                  <input
                    type="text"
                    placeholder="City *"
                    value={shippingCity}
                    onChange={(e) => setShippingCity(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                  />
                  <input
                    type="text"
                    placeholder="State"
                    value={shippingState}
                    onChange={(e) => setShippingState(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                  />
                  <input
                    type="text"
                    placeholder="Postal Code *"
                    value={shippingZip}
                    onChange={(e) => setShippingZip(e.target.value)}
                    className="bg-zinc-950 border border-zinc-800 rounded-lg px-2.5 py-2 text-xs text-white placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <select
                  value={shippingCountry}
                  onChange={(e) => setShippingCountry(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-zinc-200"
                >
                  <option value="US">United States (US)</option>
                  <option value="CA">Canada (CA)</option>
                  <option value="GB">United Kingdom (GB)</option>
                  <option value="AU">Australia (AU)</option>
                </select>
              </div>

              {/* Promo Code */}
              <div className="space-y-1">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoCodeInput}
                    onChange={(e) => setPromoCodeInput(e.target.value)}
                    placeholder="Promo Code"
                    className="flex-1 bg-zinc-900 border border-zinc-800 rounded-lg px-3 py-2 text-xs text-white uppercase placeholder-zinc-500 focus:outline-none focus:border-emerald-500"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-medium text-xs cursor-pointer"
                  >
                    Apply
                  </button>
                </div>
                {promoMessage && (
                  <p className={`text-[11px] ${appliedPromo ? 'text-emerald-400' : 'text-amber-400'}`}>
                    {promoMessage}
                  </p>
                )}
              </div>

              {/* Order Summary */}
              <div className="p-3.5 bg-zinc-900 border border-zinc-800 rounded-xl space-y-1.5">
                <div className="flex justify-between text-zinc-400">
                  <span>Subtotal</span>
                  <span className="font-mono tabular-nums text-white">${subtotal.toFixed(2)}</span>
                </div>
                {discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-400">
                    <span>Discount ({appliedPromo?.code})</span>
                    <span className="font-mono tabular-nums">-${discountAmount.toFixed(2)}</span>
                  </div>
                )}
                {(hasWarranty || hasPriorityDispatch || hasVipClub) && (
                  <div className="flex justify-between text-zinc-300">
                    <span>Upgrades &amp; VIP Club</span>
                    <span className="font-mono tabular-nums">
                      +${(warrantyPrice + priorityDispatchPrice + vipClubFee).toFixed(2)}
                    </span>
                  </div>
                )}
                <div className="flex justify-between text-zinc-400">
                  <span>Shipping</span>
                  <span className="font-mono tabular-nums text-white">
                    {baseShipping === 0 ? 'FREE' : `$${baseShipping.toFixed(2)}`}
                  </span>
                </div>
                <div className="flex justify-between text-sm font-bold text-white pt-2 border-t border-zinc-800">
                  <span>Total</span>
                  <span className="font-mono tabular-nums text-emerald-400">${finalTotal.toFixed(2)}</span>
                </div>
              </div>

              {checkoutError && (
                <div className="p-3 rounded-lg bg-rose-950/60 border border-rose-500/40 text-rose-200 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
                  <span>{checkoutError}</span>
                </div>
              )}

              {/* Live Payment Buttons */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  onClick={handleStripeCheckout}
                  disabled={isProcessing !== null || cartItems.length === 0}
                  className="w-full py-3 px-4 min-h-[44px] rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isProcessing === 'stripe'
                    ? 'Connecting to Stripe Checkout...'
                    : `Pay $${finalTotal.toFixed(2)} with Stripe (Card · Apple Pay · Google Pay)`}
                </button>

                <button
                  type="button"
                  onClick={handlePayPalCheckout}
                  disabled={isProcessing !== null || cartItems.length === 0 || hasVipClub}
                  className="w-full py-3 px-4 min-h-[44px] rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 font-semibold text-xs transition-colors cursor-pointer disabled:opacity-50"
                >
                  {isProcessing === 'paypal'
                    ? 'Connecting to PayPal...'
                    : hasVipClub
                    ? 'PayPal unavailable for recurring VIP Club (use Stripe above)'
                    : `Pay $${finalTotal.toFixed(2)} with PayPal`}
                </button>
              </div>

              <div className="flex items-center justify-center gap-3 text-[11px] text-zinc-500">
                <span className="flex items-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-400" />
                  Server-verified totals &amp; live inventory check
                </span>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
