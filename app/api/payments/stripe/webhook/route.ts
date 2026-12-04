import { NextRequest, NextResponse } from 'next/server';
import Stripe from 'stripe';
import { finalizePaidOrder } from '@/lib/fulfillment';

export async function POST(req: NextRequest) {
  const secretKey = process.env.STRIPE_SECRET_KEY?.trim();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!secretKey || !webhookSecret) {
    return NextResponse.json(
      { error: 'Stripe webhook credentials are not configured.' },
      { status: 412 }
    );
  }

  const stripe = new Stripe(secretKey);
  const sig = req.headers.get('stripe-signature');
  if (!sig) {
    return NextResponse.json({ error: 'Missing stripe-signature header.' }, { status: 400 });
  }

  const rawBody = await req.text();
  let event: Stripe.Event;

  try {
    event = stripe.webhooks.constructEvent(rawBody, sig, webhookSecret);
  } catch (err) {
    console.error('Stripe webhook signature verification failed:', err);
    return NextResponse.json({ error: 'Invalid webhook signature.' }, { status: 400 });
  }

  if (event.type === 'checkout.session.completed') {
    const session = event.data.object as Stripe.Checkout.Session;
    if (session.payment_status === 'paid' && session.metadata) {
      try {
        const meta = session.metadata;
        const parsedItems = JSON.parse(meta.itemsJson || '[]');
        await finalizePaidOrder({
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
      } catch (err) {
        console.error('Stripe webhook fulfillment error:', err);
        return NextResponse.json({ error: 'Fulfillment processing failed.' }, { status: 500 });
      }
    }
  }

  return NextResponse.json({ received: true });
}
