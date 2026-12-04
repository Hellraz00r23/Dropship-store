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
    const { productTitle, niche, retailPrice, platform, marketingAngle, targetBudget } = await req.json();

    const prompt = `You are a direct-response media buyer for Meta (Facebook & Instagram) Ads.
Create a ready-to-deploy campaign for:
- Product: "${productTitle}"
- Niche: ${niche}
- Retail Price: $${retailPrice}
- Platform: ${platform || 'instagram_reels'}
- Marketing Angle: ${marketingAngle || 'problem_solver'}
- Daily Budget: $${targetBudget || 50}

Return 3 opening hooks, primary ad copy, headline, CTA text, targeting guidance, target CPA, and a 4-scene 15-second video storyboard.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            campaignName: { type: Type.STRING },
            hooks: { type: Type.ARRAY, items: { type: Type.STRING } },
            primaryCopy: { type: Type.STRING },
            headline: { type: Type.STRING },
            ctaText: { type: Type.STRING },
            targetAudience: { type: Type.STRING },
            projectedRoas: { type: Type.NUMBER },
            targetCpa: { type: Type.NUMBER },
            autopilotRules: {
              type: Type.OBJECT,
              properties: {
                scaleCondition: { type: Type.STRING },
                pauseCondition: { type: Type.STRING },
                creativeFatigueThreshold: { type: Type.STRING },
              },
              required: ['scaleCondition', 'pauseCondition', 'creativeFatigueThreshold'],
            },
            videoStoryboard: {
              type: Type.ARRAY,
              items: {
                type: Type.OBJECT,
                properties: {
                  timestamp: { type: Type.STRING },
                  visual: { type: Type.STRING },
                  audioCaption: { type: Type.STRING },
                },
                required: ['timestamp', 'visual', 'audioCaption'],
              },
            },
          },
          required: [
            'campaignName',
            'hooks',
            'primaryCopy',
            'headline',
            'ctaText',
            'targetAudience',
            'projectedRoas',
            'targetCpa',
            'autopilotRules',
            'videoStoryboard',
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    return NextResponse.json({ success: true, campaign: parsed });
  } catch (error) {
    console.error('Error in ad generator API:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate ad campaign.' },
      { status: 500 }
    );
  }
}
