import { NextRequest, NextResponse } from 'next/server';
import { ai } from '@/lib/gemini';
import { Type } from '@google/genai';
import { getAdminDb } from '@/lib/firebase-admin';
import { Order, Product } from '@/lib/types';

export async function POST(req: NextRequest) {
  try {
    const { userMessage, history, currentCart, customerEmailLookup } = await req.json();

    if (!userMessage || typeof userMessage !== 'string') {
      return NextResponse.json({ success: false, error: 'Message is required.' }, { status: 400 });
    }

    const db = getAdminDb();

    // Extract order ID pattern (e.g. ORD-1733350000000)
    const orderMatch = userMessage.match(/ORD-[A-Za-z0-9_-]+/i);
    let verifiedOrder: Order | null = null;
    let needsEmailVerification = false;

    if (orderMatch) {
      const orderId = orderMatch[0].toUpperCase();
      try {
        const snap = await db.collection('orders').doc(orderId).get();
        if (snap.exists) {
          const orderData = snap.data() as Order;
          // Require matching email verification before exposing PII/tracking
          const emailInText = userMessage.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/)?.[0];
          const suppliedEmail = (customerEmailLookup || emailInText || '').trim().toLowerCase();

          if (suppliedEmail && suppliedEmail === orderData.customerEmail.toLowerCase()) {
            verifiedOrder = orderData;
          } else {
            needsEmailVerification = true;
          }
        }
      } catch {
        // Fallback cleanly if Firestore unavailable
      }
    }

    // Load live catalog summary & active promo codes for grounded product answers
    let catalogSummary = 'Live store catalog.';
    let activePromoInfo = 'No active public promo codes.';

    try {
      const prodSnap = await db.collection('products').where('status', 'in', ['active', 'low_stock']).limit(10).get();
      if (!prodSnap.empty) {
        catalogSummary = prodSnap.docs
          .map((d) => {
            const p = d.data() as Product;
            return `${p.title} ($${p.dynamicPrice.toFixed(2)}, ${p.stockLevel} in stock)`;
          })
          .join('; ');
      }
      const promoSnap = await db.collection('promoCodes').where('active', '==', true).limit(1).get();
      if (!promoSnap.empty) {
        const promo = promoSnap.docs[0].data() as { code: string; discountPercent: number };
        activePromoInfo = `Active discount code: "${promo.code}" for ${promo.discountPercent}% off.`;
      }
    } catch {
      // Non-fatal
    }

    const orderContext = verifiedOrder
      ? `Verified Order Found: ID ${verifiedOrder.id}, Payment: ${verifiedOrder.paymentStatus}, Fulfillment: ${verifiedOrder.fulfillmentStatus}, Carrier: ${verifiedOrder.carrier}, Tracking: ${verifiedOrder.trackingNumber}.`
      : needsEmailVerification
      ? 'Customer mentioned an Order ID, but has NOT provided their matching checkout email address yet. Ask them politely to include the email address used at checkout to verify identity before sharing tracking details.'
      : 'No verified order matched. If asking about an order, ask for both their Order ID (ORD-...) and checkout email.';

    const prompt = `You are "ApexBot", the 24/7 AI Customer Support Concierge for ApexDrop.
Store Policies:
- 30-Day Money Back Guarantee on all items.
- Free Express Shipping on orders $50+ or for VIP Club members.
- Real-time Catalog: ${catalogSummary}
- ${activePromoInfo}
- Order Verification Context: ${orderContext}
- Customer Cart Item Count: ${currentCart?.count || 0}

Customer Message: "${userMessage.slice(0, 800)}"
Recent Conversation: ${JSON.stringify((history || []).slice(-4))}

Respond accurately, concisely, and helpfully using only verified facts above. Never invent tracking numbers or order details.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            reply: { type: Type.STRING },
            intentDetected: { type: Type.STRING },
            discountCodeOffered: { type: Type.STRING },
            suggestedQuickReplies: {
              type: Type.ARRAY,
              items: { type: Type.STRING },
            },
          },
          required: ['reply', 'intentDetected', 'suggestedQuickReplies'],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    return NextResponse.json({
      success: true,
      ...parsed,
      orderCard: verifiedOrder
        ? {
            orderId: verifiedOrder.id,
            status: verifiedOrder.fulfillmentStatus,
            trackingNumber: verifiedOrder.trackingNumber,
            carrier: verifiedOrder.carrier,
            eta: 'Tracked via CJ Express Logistics',
          }
        : undefined,
    });
  } catch (error) {
    console.error('Error in customer support API:', error);
    return NextResponse.json(
      { success: false, error: 'Support service is temporarily busy. Please try again.' },
      { status: 500 }
    );
  }
}
