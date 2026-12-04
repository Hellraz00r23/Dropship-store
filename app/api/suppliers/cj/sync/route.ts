import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest, getAdminDb } from '@/lib/firebase-admin';
import { queryCjStockByVid, queryCjProductDetail, getCjOrderTracking, CjConfigError } from '@/lib/cj';
import { Order, Product } from '@/lib/types';

export async function POST(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (!authCheck.ok) {
    return NextResponse.json({ success: false, error: authCheck.error }, { status: authCheck.status });
  }

  try {
    const db = getAdminDb();
    const productsSnap = await db.collection('products').get();
    let syncedCount = 0;

    for (const docSnap of productsSnap.docs) {
      const prod = docSnap.data() as Product;
      if (!prod.cjVid) continue;

      const startMs = Date.now();
      let liveStock = prod.stockLevel;
      let liveSupplierCost = prod.supplierCost;

      if (prod.cjPid) {
        try {
          const detail = await queryCjProductDetail(prod.cjPid);
          liveStock = detail.stockLevel;
          if (Number.isFinite(detail.supplierCost) && detail.supplierCost > 0) {
            liveSupplierCost = detail.supplierCost;
          }
        } catch {
          liveStock = await queryCjStockByVid(prod.cjVid);
        }
      } else {
        liveStock = await queryCjStockByVid(prod.cjVid);
      }

      const latency = Date.now() - startMs;
      const nextStatus = liveStock === 0 ? 'delisted' : liveStock <= 10 ? 'low_stock' : 'active';

      // Dynamic Pricing Model: react to supplier cost fluctuations + low-stock scarcity
      const costDelta = Number((liveSupplierCost - prod.supplierCost).toFixed(2));
      const newMinFloor = Number((liveSupplierCost * 2.15).toFixed(2));
      const targetMarkupRatio =
        prod.supplierCost > 0 ? prod.dynamicPrice / prod.supplierCost : 2.85;

      let nextPrice = prod.dynamicPrice;
      let pricingNote = prod.pricingStrategyReason || '';

      if (Math.abs(costDelta) >= 0.25) {
        const adjusted = Number(
          Math.max(newMinFloor, liveSupplierCost * Math.max(targetMarkupRatio, 2.2)).toFixed(2)
        );
        nextPrice = Math.min(adjusted, prod.maxPriceCeiling || adjusted);
        pricingNote = `Auto-repriced for supplier cost shift (${costDelta > 0 ? '+' : ''}$${costDelta.toFixed(2)} COGS -> $${liveSupplierCost.toFixed(2)}).`;
      }

      if (liveStock > 0 && liveStock <= 10 && prod.stockLevel > 10) {
        nextPrice = Number((nextPrice * 1.07).toFixed(2));
        pricingNote = `${pricingNote ? `${pricingNote} ` : ''}Low-stock scarcity surge (+7%).`;
      }

      const nextMarginPercent =
        nextPrice > 0
          ? Number((((nextPrice - liveSupplierCost) / nextPrice) * 100).toFixed(1))
          : prod.marginPercent;

      await docSnap.ref.update({
        stockLevel: liveStock,
        supplierCost: liveSupplierCost,
        minPriceFloor: newMinFloor,
        marginPercent: nextMarginPercent,
        status: nextStatus,
        dynamicPrice: nextPrice,
        pricingStrategyReason: pricingNote,
        'supplier.stockAvailable': liveStock,
        updatedAt: new Date().toISOString(),
      });

      const logId = `sync-${Date.now()}-${prod.id}`;
      await db.collection('syncLogs').doc(logId).set({
        id: logId,
        timestamp: new Date().toLocaleTimeString(),
        sku: prod.sku || prod.id,
        productTitle: prod.title,
        supplierName: prod.supplier?.name || 'CJ Dropshipping Direct',
        previousStock: prod.stockLevel,
        newStock: liveStock,
        channelStatus: nextStatus === 'delisted' ? 'Auto-Delisted (0 Stock)' : 'Synced Live Warehouse',
        syncLatencyMs: latency,
        actionTaken: `CJ VID ${prod.cjVid}: stock ${prod.stockLevel}->${liveStock}, cost $${prod.supplierCost.toFixed(2)}->$${liveSupplierCost.toFixed(2)}, price $${prod.dynamicPrice.toFixed(2)}->$${nextPrice.toFixed(2)}.`,
      });

      syncedCount += 1;
    }

    // Also poll live tracking for orders waiting on carrier tracking numbers
    const ordersSnap = await db
      .collection('orders')
      .where('fulfillmentStatus', '==', 'supplier_dispatched')
      .get();

    let trackingUpdated = 0;
    for (const orderDoc of ordersSnap.docs) {
      const order = orderDoc.data() as Order;
      if (!order.cjOrderId) continue;
      try {
        const tracking = await getCjOrderTracking(order.cjOrderId);
        if (tracking.trackingNumber && tracking.trackingNumber !== order.trackingNumber) {
          await orderDoc.ref.update({
            trackingNumber: tracking.trackingNumber,
            carrier: tracking.carrier,
            fulfillmentStatus: tracking.orderStatus.toLowerCase().includes('deliver')
              ? 'delivered'
              : 'in_transit',
          });
          trackingUpdated += 1;
        }
      } catch {
        // non-fatal per order
      }
    }

    return NextResponse.json({
      success: true,
      syncedProducts: syncedCount,
      trackingUpdated,
    });
  } catch (err) {
    if (err instanceof CjConfigError) {
      return NextResponse.json(
        { success: false, needsConfiguration: true, error: err.message },
        { status: 412 }
      );
    }
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Inventory sync error.' },
      { status: 500 }
    );
  }
}
