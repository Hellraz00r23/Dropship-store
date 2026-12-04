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
    const {
      productTitle,
      supplierCost,
      currentPrice,
      competitorPrices,
      stockLevel,
      demandScore,
      strategyMode,
    } = await req.json();

    const prompt = `You are a real-time dynamic pricing engine for an e-commerce store.
Product: "${productTitle}"
- Supplier Cost: $${supplierCost}
- Current Listed Price: $${currentPrice}
- Competitor Prices: Amazon $${competitorPrices?.amazon || 0}, TikTok Shop $${competitorPrices?.tiktokShop || 0}
- On-Hand Stock Level: ${stockLevel} units
- Demand Score: ${demandScore}/100
- Strategy Mode: ${strategyMode || 'aggressive_profit'}

Compute the optimal price maximizing gross profit dollars while remaining competitive and ensuring at least a 55% margin above supplier cost.`;

    const response = await ai.models.generateContent({
      model: 'gemini-3.8-flash',
      contents: prompt,
      config: {
        responseMimeType: 'application/json',
        responseSchema: {
          type: Type.OBJECT,
          properties: {
            recommendedPrice: { type: Type.NUMBER },
            priceAdjustmentDelta: { type: Type.NUMBER },
            projectedMarginPercent: { type: Type.NUMBER },
            strategyReasoning: { type: Type.STRING },
            demandElasticityCategory: { type: Type.STRING },
            estimatedDailyProfitIncrease: { type: Type.STRING },
            bundlePriceRecommendation: { type: Type.STRING },
          },
          required: [
            'recommendedPrice',
            'priceAdjustmentDelta',
            'projectedMarginPercent',
            'strategyReasoning',
            'demandElasticityCategory',
            'estimatedDailyProfitIncrease',
            'bundlePriceRecommendation',
          ],
        },
      },
    });

    const parsed = JSON.parse(response.text || '{}');
    return NextResponse.json({ success: true, pricing: parsed });
  } catch (error) {
    console.error('Error in dynamic pricing API:', error);
    return NextResponse.json(
      { success: false, error: 'Failed to run dynamic repricing model.' },
      { status: 500 }
    );
  }
}
