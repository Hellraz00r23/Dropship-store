import { NextRequest, NextResponse } from 'next/server';
import { ai } from '@/lib/gemini';
import { Type } from '@google/genai';
import { verifyAdminRequest } from '@/lib/firebase-admin';

export async function POST(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (!authCheck.ok) {
    return NextResponse.json({ success: false, error: authCheck.error }, { status: authCheck.status });
  }

  try {
    const { flowType, productTitle, discountPercent } = await req.json();

    const prompt = `Write a direct-response transactional/lifecycle email for ApexDrop:
- Flow Type: ${flowType || 'abandoned_cart'}
- Product: ${productTitle || 'Featured Store Item'}
- Discount Offered: ${discountPercent || 0}%

Provide a clean subject line, preview text, headline, HTML body content, and CTA button label.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            subjectLine: { type: Type.STRING },
            previewText: { type: Type.STRING },
            headline: { type: Type.STRING },
            bodyHtmlText: { type: Type.STRING },
            ctaButtonText: { type: Type.STRING },
            urgencyPsText: { type: Type.STRING },
          },
          required: [
            'subjectLine',
            'previewText',
            'headline',
            'bodyHtmlText',
            'ctaButtonText',
            'urgencyPsText',
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    return NextResponse.json({ success: true, email: parsed });
  } catch (error) {
    console.error('Error in email trigger API:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate email trigger.' },
      { status: 500 }
    );
  }
}
