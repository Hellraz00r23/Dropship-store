import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { finalizePaidOrder } from '@/lib/fulfillment';

export async function POST(req: NextRequest) {
  try {
    const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
    if (!secretKey) {
      return NextResponse.json({ success: false, error: 'Stripe not configured.' }, { status: 412 });
    }

    const { sessionId } = await req.json();
    if (!sessionId || typeof sessionId !== 'string') {
      return NextResponse.json({ success: false, error: 'Missing sessionId.' }, { status: 400 });
    }

    const stripe = new Stripe(secretKey);
    const session = await stripe.checkout.sessions.retrieve(sessionId);

    if (session.payment_status !== 'paid') {
      return NextResponse.json(
        { success: false, error: 'Stripe payment has not settled yet.' },
        { status: 402 }
      );
    }

    const meta = session.metadata || {};
    const parsedItems = JSON.parse(meta.itemsJson || '[]');

    const order = await finalizePaidOrder({
      orderId: meta.orderId || `ORD-${Date.now()}`,
      paymentProvider: 'stripe',
      paymentReferenceId: session.id,
      customerName: meta.customerName || 'Customer',
      customerEmail: meta.customerEmail || session.customer_email || '',
      customerPhone: meta.customerPhone,
      shippingAddress: meta.shippingAddress || '',
      shippingCity: meta.shippingCity,
      shippingState: meta.shippingState,
      shippingZip: meta.shippingZip,
      shippingCountry: meta.shippingCountry,
      items: parsedItems,
      hasWarranty: meta.hasWarranty === 'true',
      hasPriorityDispatch: meta.hasPriorityDispatch === 'true',
      vipClubEnrolled: meta.vipClubEnrolled === 'true',
      promoCode: meta.promoCode || undefined,
      totalPaid: (session.amount_total || 0) / 100,
    });

    return NextResponse.json({ success: true, order });
  } catch (err) {
    console.error('Stripe session verification error:', err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Verification failed.' },
      { status: 500 }
    );
  }
}
