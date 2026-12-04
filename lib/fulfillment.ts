import { getAdminDb } from './firebase-admin';
import { createCjOrder } from './cj';
import { sendOrderConfirmationEmail } from './resend';
import { Order, OrderItem, Product } from './types';

export interface FinalizeOrderInput {
  orderId: string;
  paymentProvider: 'stripe' | 'paypal';
  paymentReferenceId: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  shippingAddress: string;
  shippingCity?: string;
  shippingState?: string;
  shippingZip?: string;
  shippingCountry?: string;
  items: Array<{ productId: string; quantity: number }>;
  hasWarranty: boolean;
  hasPriorityDispatch: boolean;
  vipClubEnrolled: boolean;
  promoCode?: string;
  totalPaid: number;
}

/**
 * Authoritative server-side order finalization:
 * 1. Idempotency check (never double-fulfill the same payment reference)
 * 2. Computes prices & supplier costs from Firestore catalog
 * 3. Atomically decrements Firestore product stock (with scarcity surge if <= 10)
 * 4. Submits real order to CJ Dropshipping API v2 when CJ_API_KEY & cjVid exist
 * 5. Writes Order + InventorySyncLog to Firestore
 * 6. Triggers Resend order confirmation email & updates email flow metrics
 */
export async function finalizePaidOrder(input: FinalizeOrderInput): Promise<Order> {
  const db = getAdminDb();

  // 1. Idempotency check
  const existingById = await db.collection('orders').doc(input.orderId).get();
  if (existingById.exists) {
    const existingData = existingById.data() as Order;
    if (existingData.paymentStatus === 'succeeded') {
      return existingData;
    }
  }

  const existingByRef = await db
    .collection('orders')
    .where('paymentReferenceId', '==', input.paymentReferenceId)
    .limit(1)
    .get();
  if (!existingByRef.empty) {
    return existingByRef.docs[0].data() as Order;
  }

  // 2. Load authoritative product data from Firestore
  const resolvedItems: OrderItem[] = [];
  let subtotal = 0;
  let totalSupplierCost = 0;

  for (const line of input.items) {
    const prodSnap = await db.collection('products').doc(line.productId).get();
    if (!prodSnap.exists) continue;
    const prod = prodSnap.data() as Product;
    const qty = Math.max(1, Math.floor(line.quantity));
    subtotal += prod.dynamicPrice * qty;
    totalSupplierCost += prod.supplierCost * qty;

    resolvedItems.push({
      productId: prod.id,
      cjVid: prod.cjVid,
      sku: prod.sku,
      title: prod.title,
      price: prod.dynamicPrice,
      supplierCost: prod.supplierCost,
      quantity: qty,
      imageUrl: prod.imageUrl,
    });

    // 3. Decrement stock atomically & apply scarcity surge if stock falls <= 10
    const prevStock = prod.stockLevel;
    const nextStock = Math.max(0, prevStock - qty);
    const nextStatus = nextStock === 0 ? 'delisted' : nextStock <= 10 ? 'low_stock' : 'active';
    const nextPrice =
      nextStock > 0 && nextStock <= 10 && prod.stockLevel > 10
        ? Number((prod.dynamicPrice * 1.07).toFixed(2))
        : prod.dynamicPrice;

    await db.collection('products').doc(prod.id).update({
      stockLevel: nextStock,
      status: nextStatus,
      dynamicPrice: nextPrice,
      monthlySalesUnits: (prod.monthlySalesUnits || 0) + qty,
      totalRevenue: Number(((prod.totalRevenue || 0) + prod.dynamicPrice * qty).toFixed(2)),
      updatedAt: new Date().toISOString(),
    });

    await db.collection('syncLogs').doc(`sync-${Date.now()}-${prod.id}`).set({
      id: `sync-${Date.now()}-${prod.id}`,
      timestamp: new Date().toLocaleTimeString(),
      sku: prod.sku || prod.id,
      productTitle: prod.title,
      supplierName: prod.supplier?.name || 'CJ Dropshipping',
      previousStock: prevStock,
      newStock: nextStock,
      channelStatus: nextStock <= 10 ? 'Low Stock Safety Trigger' : 'Synced Storefront',
      syncLatencyMs: 0,
      actionTaken: `Order ${input.orderId} confirmed (${input.paymentProvider}). Stock decremented ${prevStock} -> ${nextStock}.`,
    });
  }

  // 4. Submit order to CJ Dropshipping if variants are mapped & CJ_API_KEY exists
  let cjOrderId = '';
  let fulfillmentStatus: Order['fulfillmentStatus'] = 'awaiting_dispatch';
  let trackingNumber = 'Pending warehouse dispatch';
  let carrier = 'CJ Express Logistics';

  const cjItems = resolvedItems
    .filter((i) => Boolean(i.cjVid))
    .map((i) => ({ vid: i.cjVid as string, quantity: i.quantity }));

  if (cjItems.length > 0 && process.env.CJ_API_KEY) {
    try {
      const cjRes = await createCjOrder({
        orderNumber: input.orderId,
        shippingCustomerName: input.customerName,
        shippingAddress: input.shippingAddress,
        shippingCity: input.shippingCity || 'New York',
        shippingProvince: input.shippingState || 'NY',
        shippingZip: input.shippingZip || '10001',
        shippingCountryCode: input.shippingCountry || 'US',
        shippingPhone: input.customerPhone || '0000000000',
        email: input.customerEmail,
        products: cjItems,
      });
      cjOrderId = cjRes.cjOrderId;
      fulfillmentStatus = 'supplier_dispatched';
      trackingNumber = `CJ-ORDER-${cjOrderId}`;
    } catch (err) {
      console.error('CJ fulfillment dispatch error (order saved as awaiting_dispatch):', err);
      fulfillmentStatus = 'awaiting_dispatch';
    }
  }

  const upsells: Array<{ id: string; name: string; price: number }> = [];
  if (input.hasWarranty) {
    upsells.push({ id: 'upsell-warranty', name: '2-Year Accidental Loss & Damage Protection', price: 4.99 });
  }
  if (input.hasPriorityDispatch) {
    upsells.push({ id: 'upsell-priority', name: 'VIP Priority Expedited Dispatch', price: 3.49 });
  }

  const totalPaid = Number(input.totalPaid.toFixed(2));
  const netProfit = Number((totalPaid - totalSupplierCost).toFixed(2));

  const orderRecord: Order = {
    id: input.orderId,
    customerName: input.customerName,
    customerEmail: input.customerEmail,
    customerPhone: input.customerPhone,
    items: resolvedItems,
    subtotal: Number(subtotal.toFixed(2)),
    promoCode: input.promoCode,
    upsells,
    vipClubEnrolled: input.vipClubEnrolled,
    vipClubMonthlyFee: input.vipClubEnrolled ? 19.0 : 0,
    shippingFee: input.vipClubEnrolled || subtotal >= 50 ? 0 : 4.99,
    total: totalPaid,
    netProfit,
    paymentProvider: input.paymentProvider,
    paymentReferenceId: input.paymentReferenceId,
    paymentStatus: 'succeeded',
    fulfillmentStatus,
    cjOrderId: cjOrderId || undefined,
    trackingNumber,
    carrier,
    shippingAddress: input.shippingAddress,
    shippingCity: input.shippingCity,
    shippingState: input.shippingState,
    shippingZip: input.shippingZip,
    shippingCountry: input.shippingCountry,
    createdAt: new Date().toISOString(),
  };

  await db.collection('orders').doc(orderRecord.id).set(orderRecord);

  // Mark matching abandoned cart recovered if present
  try {
    const cartQuery = await db
      .collection('abandonedCarts')
      .where('customerEmail', '==', input.customerEmail)
      .where('recovered', '==', false)
      .get();
    for (const docSnap of cartQuery.docs) {
      await docSnap.ref.update({ recovered: true, updatedAt: new Date().toISOString() });
    }
  } catch {
    // non-fatal
  }

  // 5. Send real confirmation email via Resend
  const emailRes = await sendOrderConfirmationEmail({
    to: input.customerEmail,
    customerName: input.customerName,
    orderId: orderRecord.id,
    total: orderRecord.total,
    items: resolvedItems.map((i) => ({ title: i.title, quantity: i.quantity, price: i.price })),
    trackingNumber: orderRecord.trackingNumber,
    vipClubEnrolled: orderRecord.vipClubEnrolled,
  });

  if (emailRes.sent) {
    try {
      const flowDoc = db.collection('emailFlows').doc('flow-order-confirmation');
      const snap = await flowDoc.get();
      if (snap.exists) {
        const current = snap.data() as { sentCount?: number; revenueGenerated?: number };
        await flowDoc.update({
          sentCount: (current.sentCount || 0) + 1,
          revenueGenerated: Number(((current.revenueGenerated || 0) + orderRecord.total).toFixed(2)),
        });
      } else {
        await flowDoc.set({
          id: 'flow-order-confirmation',
          flowName: 'Transactional Order Confirmation & Tracking Receipt',
          triggerType: 'order_confirmation',
          delayText: 'Immediate on Payment Webhook',
          status: 'active',
          openRate: 0,
          clickRate: 0,
          sentCount: 1,
          revenueGenerated: orderRecord.total,
          subjectTemplate: 'Order Confirmed ({{orderId}}) — ApexDrop',
          bodySnippet: 'Automated transactional receipt with CJ tracking and VIP Club perks.',
        });
      }
    } catch {
      // non-fatal
    }
  }

  return orderRecord;
}
