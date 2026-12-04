import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/firebase-admin';

export async function GET(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (!authCheck.ok) {
    return NextResponse.json({ success: false, error: authCheck.error }, { status: authCheck.status });
  }

  return NextResponse.json({
    success: true,
    integrations: {
      gemini: Boolean(process.env.GEMINI_API_KEY?.trim()),
      stripe: Boolean(process.env.STRIPE_SECRET_KEY?.trim()),
      stripeWebhook: Boolean(process.env.STRIPE_WEBHOOK_SECRET?.trim()),
      paypal: Boolean(process.env.PAYPAL_CLIENT_ID?.trim() && process.env.PAYPAL_CLIENT_SECRET?.trim()),
      cjDropshipping: Boolean(process.env.CJ_API_KEY?.trim()),
      metaAds: Boolean(
        process.env.META_ACCESS_TOKEN?.trim() &&
          process.env.META_AD_ACCOUNT_ID?.trim() &&
          process.env.META_PAGE_ID?.trim()
      ),
      resend: Boolean(process.env.RESEND_API_KEY?.trim()),
    },
  });
}
