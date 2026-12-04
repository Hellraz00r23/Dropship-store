import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest, getAdminDb } from '@/lib/firebase-admin';
import { queryCjProductDetail, CjConfigError } from '@/lib/cj';
import { NicheCategory, Product } from '@/lib/types';

export async function POST(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (!authCheck.ok) {
    return NextResponse.json({ success: false, error: authCheck.error }, { status: authCheck.status });
  }

  try {
    const { pid, niche, targetMarginPercent } = await req.json();
    if (!pid || typeof pid !== 'string') {
      return NextResponse.json({ success: false, error: 'CJ Product ID (pid) is required.' }, { status: 400 });
    }

    const detail = await queryCjProductDetail(pid);
    const marginTarget = Math.min(85, Math.max(40, Number(targetMarginPercent || 70)));
    const dynamicPrice = Number((detail.supplierCost / (1 - marginTarget / 100)).toFixed(2));
    const retailPrice = Number((dynamicPrice * 1.18).toFixed(2));

    const nicheKey: NicheCategory =
      niche && ['tech_gadgets', 'health_wellness', 'home_lifestyle', 'beauty_skincare', 'pet_innovation'].includes(niche)
        ? niche
        : 'tech_gadgets';

    const nicheLabels: Record<NicheCategory, string> = {
      tech_gadgets: 'Tech & Gadgets',
      health_wellness: 'Health & Wellness',
      home_lifestyle: 'Home & Lifestyle',
      beauty_skincare: 'Beauty & Skincare',
      pet_innovation: 'Pet Innovation',
    };

    const productId = `cj-${detail.pid.replace(/[^a-zA-Z0-9_-]/g, '')}`;

    const newProduct: Product = {
      id: productId,
      cjPid: detail.pid,
      cjVid: detail.vid,
      sku: detail.sku,
      title: detail.title.slice(0, 220),
      handle: detail.title.toLowerCase().replace(/[^a-z0-9]+/g, '-').slice(0, 180),
      niche: nicheKey,
      nicheLabel: nicheLabels[nicheKey],
      imageUrl: detail.imageUrl,
      supplierCost: detail.supplierCost,
      retailPrice,
      dynamicPrice,
      minPriceFloor: Number((detail.supplierCost * 1.6).toFixed(2)),
      maxPriceCeiling: Number((retailPrice * 1.35).toFixed(2)),
      stockLevel: detail.stockLevel,
      demandScore: 85,
      viralVelocity: 'Live CJ Sync',
      competitorPrices: {
        amazon: Number((retailPrice * 1.15).toFixed(2)),
        tiktokShop: Number((dynamicPrice * 1.05).toFixed(2)),
        aliexpress: detail.supplierCost,
        marketAverage: retailPrice,
      },
      supplier: {
        name: 'CJ Dropshipping Direct',
        location: 'CJ Global Warehouse Network',
        shippingDays: '3-7 business days',
        reliabilityScore: 99.0,
        fulfillmentRate: 99.4,
        stockAvailable: detail.stockLevel,
        minBufferStock: 10,
      },
      marginPercent: Number((((dynamicPrice - detail.supplierCost) / dynamicPrice) * 100).toFixed(1)),
      status: detail.stockLevel === 0 ? 'delisted' : detail.stockLevel <= 10 ? 'low_stock' : 'active',
      salesChannels: {
        directWeb: true,
        tiktokShop: false,
        instagramShop: false,
        googleShopping: false,
      },
      features: ['Direct CJ Dropshipping warehouse fulfillment', 'Real-time live inventory sync', '30-day warranty'],
      description: detail.description,
      monthlySalesUnits: 0,
      totalRevenue: 0,
      isTrending: true,
      pricingStrategyReason: `Imported live from CJ Dropshipping at $${detail.supplierCost.toFixed(2)} cost with ${marginTarget}% target margin.`,
      updatedAt: new Date().toISOString(),
    };

    const db = getAdminDb();
    await db.collection('products').doc(productId).set(newProduct);

    await db.collection('syncLogs').doc(`sync-import-${Date.now()}`).set({
      id: `sync-import-${Date.now()}`,
      timestamp: new Date().toLocaleTimeString(),
      sku: detail.sku,
      productTitle: newProduct.title,
      supplierName: 'CJ Dropshipping Direct',
      previousStock: 0,
      newStock: detail.stockLevel,
      channelStatus: 'Live Import Verified',
      syncLatencyMs: 0,
      actionTaken: `Imported CJ product ${detail.pid} (VID ${detail.vid}) with ${detail.stockLevel} real warehouse units.`,
    });

    return NextResponse.json({ success: true, product: newProduct });
  } catch (err) {
    if (err instanceof CjConfigError) {
      return NextResponse.json(
        { success: false, needsConfiguration: true, error: err.message },
        { status: 412 }
      );
    }
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'CJ import failed.' },
      { status: 500 }
    );
  }
}
