import { Resend } from 'resend';

function getResendClient(): { client: Resend; from: string } | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  if (!apiKey) return null;
  const from = process.env.RESEND_FROM_EMAIL?.trim() || 'ApexDrop Store <orders@resend.dev>';
  return { client: new Resend(apiKey), from };
}

export async function sendTransactionalEmail(params: {
  to: string;
  subject: string;
  html: string;
}): Promise<{ sent: boolean; id?: string; error?: string; needsConfiguration?: boolean }> {
  const setup = getResendClient();
  if (!setup) {
    return {
      sent: false,
      needsConfiguration: true,
      error: 'RESEND_API_KEY is not configured in Settings > Secrets.',
    };
  }

  try {
    const { data, error } = await setup.client.emails.send({
      from: setup.from,
      to: [params.to],
      subject: params.subject,
      html: params.html,
    });

    if (error) {
      return { sent: false, error: error.message };
    }

    return { sent: true, id: data?.id };
  } catch (err) {
    return {
      sent: false,
      error: err instanceof Error ? err.message : 'Resend email failed',
    };
  }
}

export async function sendOrderConfirmationEmail(params: {
  to: string;
  customerName: string;
  orderId: string;
  total: number;
  items: Array<{ title: string; quantity: number; price: number }>;
  trackingNumber: string;
  vipClubEnrolled: boolean;
}) {
  const rows = params.items
    .map(
      (i) =>
        `<tr><td style="padding:8px 0;border-bottom:1px solid #27272a;">${i.title} &times; ${i.quantity}</td><td style="padding:8px 0;border-bottom:1px solid #27272a;text-align:right;">$${(
          i.price * i.quantity
        ).toFixed(2)}</td></tr>`
    )
    .join('');

  const html = `
    <div style="font-family:sans-serif;background:#09090b;color:#f4f4f5;padding:32px;max-width:600px;margin:0 auto;border:1px solid #27272a;border-radius:12px;">
      <h2 style="margin:0 0 8px;color:#10b981;">Order Confirmed: ${params.orderId}</h2>
      <p style="color:#a1a1aa;font-size:14px;">Hi ${params.customerName}, thank you for your purchase. Your order has been verified and queued for supplier fulfillment.</p>
      <table style="width:100%;border-collapse:collapse;margin:24px 0;font-size:14px;">
        ${rows}
        <tr><td style="padding:12px 0;font-weight:bold;">Total Paid</td><td style="padding:12px 0;text-align:right;font-weight:bold;color:#10b981;">$${params.total.toFixed(
          2
        )}</td></tr>
      </table>
      <p style="font-size:13px;color:#d4d4d8;">Tracking Reference: <strong>${params.trackingNumber}</strong></p>
      ${
        params.vipClubEnrolled
          ? '<p style="font-size:13px;color:#f59e0b;">Your Apex VIP Club membership ($19/mo) is now active with free shipping and 20% cashback perks.</p>'
          : ''
      }
    </div>
  `;

  return sendTransactionalEmail({
    to: params.to,
    subject: `Order Confirmed (${params.orderId}) — ApexDrop`,
    html,
  });
}
