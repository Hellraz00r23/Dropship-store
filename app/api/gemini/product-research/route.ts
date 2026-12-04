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
    const { niche, minMargin, maxSupplierCost, searchKeyword } = await req.json();

    const prompt = `You are an e-commerce dropshipping analyst.
Criteria:
- Niche: ${niche || 'All trending niches'}
- Minimum Target Margin: ${minMargin || '65%'}
- Maximum Supplier Cost: $${maxSupplierCost || '35'}
- Search keyword: ${searchKeyword || 'high-utility consumer electronics & lifestyle'}

Suggest 3 specific product concepts to search and source on CJ Dropshipping with realistic supplier cost ranges, target retail pricing, competitor benchmark context, and direct-response video hooks.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              title: { type: Type.STRING },
              niche: { type: Type.STRING },
              supplierCost: { type: Type.NUMBER },
              projectedRetailPrice: { type: Type.NUMBER },
              projectedMargin: { type: Type.NUMBER },
              demandScore: { type: Type.INTEGER },
              searchTrendGrowth: { type: Type.STRING },
              tiktokViews: { type: Type.STRING },
              competitionLevel: { type: Type.STRING },
              supplierReliability: { type: Type.NUMBER },
              breakoutScore: { type: Type.INTEGER },
              suggestedAngle: { type: Type.STRING },
              keyHooks: {
                type: Type.ARRAY,
                items: { type: Type.STRING },
              },
            },
            required: [
              'title',
              'niche',
              'supplierCost',
              'projectedRetailPrice',
              'projectedMargin',
              'demandScore',
              'searchTrendGrowth',
              'tiktokViews',
              'competitionLevel',
              'supplierReliability',
              'breakoutScore',
              'suggestedAngle',
              'keyHooks',
            ],
          },
        },
      },
    });

    const parsed = JSON.parse(response.text || '[]');
    return NextResponse.json({ success: true, products: parsed });
  } catch (error) {
    console.error('Error in product research API:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to generate product research.' },
      { status: 500 }
    );
  }
}
