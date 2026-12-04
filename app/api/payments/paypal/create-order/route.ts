import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';
import { Product } from '@/lib/types';
import { getPayPalAccessToken, getPayPalBaseUrl } from '@/lib/paypal';

export async function POST(req: NextRequest) {
  try {
    const accessToken = await getPayPalAccessToken();
    if (!accessToken) {
      return NextResponse.json(
        {
          success: false,
          needsConfiguration: true,
          error: 'PAYPAL_CLIENT_ID and PAYPAL_CLIENT_SECRET are not configured in Settings > Secrets.',
        },
        { status: 412 }
      );
    }

    const body = await req.json();
    const {
      items,
      customerName,
      customerEmail,
      shippingAddress,
      hasWarranty,
      hasPriorityDispatch,
      vipClubEnrolled,
      promoCode,
    } = body;

    if (!Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ success: false, error: 'Cart is empty.' }, { status: 400 });
    }

    const db = getAdminDb();
    let subtotal = 0;

    for (const entry of items) {
      const prodSnap = await db.collection('products').doc(String(entry.productId)).get();
      if (!prodSnap.exists) {
        return NextResponse.json({ success: false, error: 'Product unavailable.' }, { status: 400 });
      }
      const prod = prodSnap.data() as Product;
      const qty = Math.max(1, Math.floor(Number(entry.quantity || 1)));
      if (prod.stockLevel < qty || prod.status === 'delisted') {
        return NextResponse.json(
          { success: false, error: `Insufficient stock for ${prod.title}.` },
          { status: 409 }
        );
      }
      subtotal += prod.dynamicPrice * qty;
    }

    let discountAmount = 0;
    if (promoCode && typeof promoCode === 'string') {
      const promoSnap = await db
        .collection('promoCodes')
        .where('code', '==', promoCode.trim().toUpperCase())
        .where('active', '==', true)
        .limit(1)
        .get();
      if (!promoSnap.empty) {
        const promo = promoSnap.docs[0].data() as { discountPercent: number };
        discountAmount = subtotal * (Number(promo.discountPercent) / 100);
      }
    }

    const upsells = (hasWarranty ? 4.99 : 0) + (hasPriorityDispatch ? 3.49 : 0) + (vipClubEnrolled ? 19.0 : 0);
    const shippingFee = vipClubEnrolled || subtotal >= 50 ? 0 : 4.99;
    const total = Math.max(0.5, subtotal - discountAmount + upsells + shippingFee).toFixed(2);

    const origin = req.headers.get('origin') || process.env.APP_URL || 'http://localhost:3000';
    const orderId = `ORD-${Date.now()}`;

    const createRes = await fetch(`${getPayPalBaseUrl()}/v2/checkout/orders`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        intent: 'CAPTURE',
        purchase_units: [
          {
            reference_id: orderId,
            description: `ApexDrop Order (${items.length} item${items.length > 1 ? 's' : ''})`,
            amount: {
              currency_code: 'USD',
              value: total,
            },
          },
        ],
        application_context: {
          brand_name: 'ApexDrop',
          user_action: 'PAY_NOW',
          return_url: `${origin}/?checkout=paypal_return&order_ref=${orderId}`,
          cancel_url: `${origin}/?checkout=cancelled`,
        },
      }),
    });

    const paypalOrder = await createRes.json();
    if (!createRes.ok || !paypalOrder.id) {
      return NextResponse.json(
        { success: false, error: paypalOrder.message || 'PayPal order creation failed.' },
        { status: 500 }
      );
    }

    const approveLink = Array.isArray(paypalOrder.links)
      ? paypalOrder.links.find((l: { rel: string; href: string }) => l.rel === 'approve')?.href
      : undefined;

    return NextResponse.json({
      success: true,
      paypalOrderId: paypalOrder.id,
      orderId,
      approveUrl: approveLink,
      total: Number(total),
      customerName,
      customerEmail,
      shippingAddress,
    });
  } catch (err) {
    console.error('PayPal create-order error:', err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'PayPal order error.' },
      { status: 500 }
    );
  }
}
