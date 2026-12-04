import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { getAdminDb } from '@/lib/firebase-admin';
import { Product } from '@/lib/types';

function getStripe() {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  if (!key) return null;
  return new Stripe(key);
}

export async function POST(req: NextRequest) {
  try {
    const stripe = getStripe();
    if (!stripe) {
      return NextResponse.json(
        {
          success: false,
          needsConfiguration: true,
          error: 'STRIPE_SECRET_KEY is not configured in Settings > Secrets.',
        },
        { status: 412 }
      );
    }

    const body = await req.json();
    const {
      items,
      customerName,
      customerEmail,
      customerPhone,
      shippingAddress,
      shippingCity,
      shippingState,
      shippingZip,
      shippingCountry,
      hasWarranty,
      hasPriorityDispatch,
      vipClubEnrolled,
      promoCode,
    } = body;

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ success: false, error: 'Cart is empty.' }, { status: 400 });
    }
    if (!customerEmail || !shippingAddress || !customerName) {
      return NextResponse.json(
        { success: false, error: 'Name, email, and shipping address are required.' },
        { status: 400 }
      );
    }

    const db = getAdminDb();

    // Server-authoritative pricing & live stock verification
    const lineItems: Stripe.Checkout.SessionCreateParams.LineItem[] = [];
    let subtotal = 0;
    const compactItems: Array<{ productId: string; quantity: number }> = [];

    for (const entry of items) {
      const productId = String(entry.productId || '');
      const quantity = Math.max(1, Math.floor(Number(entry.quantity || 1)));
      const prodSnap = await db.collection('products').doc(productId).get();
      if (!prodSnap.exists) {
        return NextResponse.json(
          { success: false, error: `Product ${productId} is no longer available.` },
          { status: 400 }
        );
      }

      const prod = prodSnap.data() as Product;
      if (prod.stockLevel < quantity || prod.status === 'delisted') {
        return NextResponse.json(
          { success: false, error: `Insufficient stock for ${prod.title} (${prod.stockLevel} left).` },
          { status: 409 }
        );
      }

      subtotal += prod.dynamicPrice * quantity;
      compactItems.push({ productId: prod.id, quantity });

      lineItems.push({
        price_data: {
          currency: 'usd',
          product_data: {
            name: prod.title,
            images: prod.imageUrl && prod.imageUrl.startsWith('http') ? [prod.imageUrl] : undefined,
          },
          unit_amount: Math.round(prod.dynamicPrice * 100),
        },
        quantity,
      });
    }

    // Optional promo discount via Stripe coupon or server calculation
    let discountPercent = 0;
    let appliedPromo = '';
    if (promoCode && typeof promoCode === 'string') {
      const normalized = promoCode.trim().toUpperCase();
      const promoSnap = await db
        .collection('promoCodes')
        .where('code', '==', normalized)
        .where('active', '==', true)
        .limit(1)
        .get();
      if (!promoSnap.empty) {
        const promoData = promoSnap.docs[0].data() as { code: string; discountPercent: number };
        discountPercent = Number(promoData.discountPercent) || 0;
        appliedPromo = promoData.code;
      }
    }

    if (hasWarranty) {
      lineItems.push({
        price_data: {
          currency: 'usd',
          product_data: { name: '2-Year Accidental Loss & Damage Protection' },
          unit_amount: 499,
        },
        quantity: 1,
      });
    }

    if (hasPriorityDispatch) {
      lineItems.push({
        price_data: {
          currency: 'usd',
          product_data: { name: 'VIP Priority Expedited Dispatch' },
          unit_amount: 349,
        },
        quantity: 1,
      });
    }

    // Shipping: free for VIP Club or orders >= $50
    const shippingFeeCents = vipClubEnrolled || subtotal >= 50 ? 0 : 499;
    if (shippingFeeCents > 0) {
      lineItems.push({
        price_data: {
          currency: 'usd',
          product_data: { name: 'Express Tracked Air Shipping' },
          unit_amount: shippingFeeCents,
        },
        quantity: 1,
      });
    }

    if (vipClubEnrolled) {
      lineItems.push({
        price_data: {
          currency: 'usd',
          product_data: { name: 'Apex VIP Buyers Club Membership' },
          unit_amount: 1900,
          recurring: { interval: 'month' },
        },
        quantity: 1,
      });
    }

    let stripeDiscounts: Stripe.Checkout.SessionCreateParams.Discount[] | undefined;
    if (discountPercent > 0) {
      const coupon = await stripe.coupons.create({
        percent_off: discountPercent,
        duration: 'once',
        name: appliedPromo,
      });
      stripeDiscounts = [{ coupon: coupon.id }];
    }

    const origin =
      req.headers.get('origin') ||
      process.env.APP_URL ||
      'http://localhost:3000';
    const orderId = `ORD-${Date.now()}`;

    const session = await stripe.checkout.sessions.create({
      mode: vipClubEnrolled ? 'subscription' : 'payment',
      customer_email: customerEmail,
      line_items: lineItems,
      discounts: stripeDiscounts,
      success_url: `${origin}/?checkout=success&provider=stripe&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?checkout=cancelled`,
      metadata: {
        orderId,
        customerName: String(customerName).slice(0, 150),
        customerEmail: String(customerEmail).slice(0, 150),
        customerPhone: String(customerPhone || '').slice(0, 40),
        shippingAddress: String(shippingAddress).slice(0, 300),
        shippingCity: String(shippingCity || '').slice(0, 100),
        shippingState: String(shippingState || '').slice(0, 60),
        shippingZip: String(shippingZip || '').slice(0, 20),
        shippingCountry: String(shippingCountry || 'US').slice(0, 10),
        itemsJson: JSON.stringify(compactItems),
        hasWarranty: String(Boolean(hasWarranty)),
        hasPriorityDispatch: String(Boolean(hasPriorityDispatch)),
        vipClubEnrolled: String(Boolean(vipClubEnrolled)),
        promoCode: appliedPromo,
      },
    });

    return NextResponse.json({
      success: true,
      sessionId: session.id,
      url: session.url,
      orderId,
    });
  } catch (err) {
    console.error('Stripe checkout creation error:', err);
    return NextResponse.json(
      {
        success: false,
        error: err instanceof Error ? err.message : 'Failed to initialize Stripe checkout.',
      },
      { status: 500 }
    );
  }
}
