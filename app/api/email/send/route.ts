import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest, getAdminDb } from '@/lib/firebase-admin';
import { sendTransactionalEmail } from '@/lib/resend';
import { AbandonedCart } from '@/lib/types';

export async function POST(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (!authCheck.ok) {
    return NextResponse.json({ success: false, error: authCheck.error }, { status: authCheck.status });
  }

  try {
    const { mode, to, subject, bodyHtml, flowId } = await req.json();
    const db = getAdminDb();

    if (mode === 'recover_abandoned_carts') {
      const snap = await db
        .collection('abandonedCarts')
        .where('recoverySent', '==', false)
        .where('recovered', '==', false)
        .limit(25)
        .get();

      if (snap.empty) {
        return NextResponse.json({ success: true, sentCount: 0, message: 'No pending abandoned carts to recover.' });
      }

      let sentCount = 0;
      for (const cartDoc of snap.docs) {
        const cart = cartDoc.data() as AbandonedCart;
        const result = await sendTransactionalEmail({
          to: cart.customerEmail,
          subject: `You left items in your cart — ApexDrop`,
          html: `
            <div style="font-family:sans-serif;background:#09090b;color:#f4f4f5;padding:32px;max-width:560px;margin:0 auto;border:1px solid #27272a;border-radius:12px;">
              <h2 style="margin:0 0 12px;color:#10b981;">Complete Your Order</h2>
              <p style="font-size:14px;color:#d4d4d8;">Hi ${cart.customerName || 'there'}, your cart (${cart.itemsSummary}) totaling <strong>$${cart.cartTotal.toFixed(2)}</strong> is waiting for you.</p>
              <p style="font-size:13px;color:#a1a1aa;">Stock on trending items moves quickly—complete your checkout while your items are still reserved.</p>
            </div>
          `,
        });

        if (result.needsConfiguration) {
          return NextResponse.json(
            { success: false, needsConfiguration: true, error: result.error },
            { status: 412 }
          );
        }

        if (result.sent) {
          await cartDoc.ref.update({ recoverySent: true, updatedAt: new Date().toISOString() });
          sentCount += 1;
        }
      }

      const flowRef = db.collection('emailFlows').doc('flow-abandon-cart');
      const flowSnap = await flowRef.get();
      if (flowSnap.exists) {
        const prev = Number((flowSnap.data() as { sentCount?: number }).sentCount || 0);
        await flowRef.update({ sentCount: prev + sentCount });
      } else {
        await flowRef.set({
          id: 'flow-abandon-cart',
          flowName: 'Abandoned Cart Recovery (Resend)',
          triggerType: 'abandoned_cart',
          delayText: 'On Admin Trigger / Schedule',
          status: 'active',
          openRate: 0,
          clickRate: 0,
          revenueGenerated: 0,
          sentCount,
          subjectTemplate: 'You left items in your cart — ApexDrop',
          bodySnippet: 'Automated recovery notice sent via Resend to unrecovered checkout emails.',
        });
      }

      return NextResponse.json({ success: true, sentCount });
    }

    // Direct email trigger test / send
    if (!to || !subject || !bodyHtml) {
      return NextResponse.json(
        { success: false, error: 'Recipient, subject, and body are required.' },
        { status: 400 }
      );
    }

    const sendRes = await sendTransactionalEmail({ to, subject, html: bodyHtml });
    if (sendRes.needsConfiguration) {
      return NextResponse.json(
        { success: false, needsConfiguration: true, error: sendRes.error },
        { status: 412 }
      );
    }
    if (!sendRes.sent) {
      return NextResponse.json({ success: false, error: sendRes.error }, { status: 500 });
    }

    if (flowId) {
      const flowRef = db.collection('emailFlows').doc(String(flowId));
      const snap = await flowRef.get();
      if (snap.exists) {
        const prev = Number((snap.data() as { sentCount?: number }).sentCount || 0);
        await flowRef.update({ sentCount: prev + 1 });
      }
    }

    return NextResponse.json({ success: true, id: sendRes.id });
  } catch (err) {
    console.error('Resend send route error:', err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Email trigger failed.' },
      { status: 500 }
    );
  }
}
