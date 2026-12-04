import { NextRequest, NextResponse } from 'next/server';
import { getPayPalAccessToken, getPayPalBaseUrl } from '@/lib/paypal';
import { finalizePaidOrder } from '@/lib/fulfillment';

export async function POST(req: NextRequest) {
  try {
    const accessToken = await getPayPalAccessToken();
    if (!accessToken) {
      return NextResponse.json(
        { success: false, needsConfiguration: true, error: 'PayPal credentials not configured.' },
        { status: 412 }
      );
    }

    const {
      paypalOrderId,
      orderId,
      customerName,
      customerEmail,
      customerPhone,
      shippingAddress,
      shippingCity,
      shippingState,
      shippingZip,
      shippingCountry,
      items,
      hasWarranty,
      hasPriorityDispatch,
      vipClubEnrolled,
      promoCode,
    } = await req.json();

    if (!paypalOrderId) {
      return NextResponse.json({ success: false, error: 'Missing paypalOrderId.' }, { status: 400 });
    }

    const captureRes = await fetch(
      `${getPayPalBaseUrl()}/v2/checkout/orders/${encodeURIComponent(paypalOrderId)}/capture`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
      }
    );

    const captureData = await captureRes.json();
    if (!captureRes.ok || captureData.status !== 'COMPLETED') {
      return NextResponse.json(
        {
          success: false,
          error: captureData.message || 'PayPal payment capture was not completed.',
        },
        { status: 402 }
      );
    }

    const capturedAmount = Number(
      captureData?.purchase_units?.[0]?.payments?.captures?.[0]?.amount?.value || 0
    );

    const order = await finalizePaidOrder({
      orderId: orderId || `ORD-${Date.now()}`,
      paymentProvider: 'paypal',
      paymentReferenceId: paypalOrderId,
      customerName: customerName || 'PayPal Customer',
      customerEmail: customerEmail || captureData?.payer?.email_address || '',
      customerPhone,
      shippingAddress: shippingAddress || '',
      shippingCity,
      shippingState,
      shippingZip,
      shippingCountry,
      items: Array.isArray(items) ? items : [],
      hasWarranty: Boolean(hasWarranty),
      hasPriorityDispatch: Boolean(hasPriorityDispatch),
      vipClubEnrolled: Boolean(vipClubEnrolled),
      promoCode,
      totalPaid: capturedAmount,
    });

    return NextResponse.json({ success: true, order });
  } catch (err) {
    console.error('PayPal capture-order error:', err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'PayPal capture failed.' },
      { status: 500 }
    );
  }
}
