import { getAdminDb } from './firebase-admin';
import { CjProductSearchResult } from './types';

const CJ_BASE_URL = 'https://developers.cjdropshipping.com/api2.0/v1';

interface CachedCjToken {
  accessToken: string;
  refreshToken?: string;
  expiresAtMs: number;
}

let inMemoryToken: CachedCjToken | null = null;

export class CjConfigError extends Error {
  needsConfiguration = true;
  constructor(message: string) {
    super(message);
    this.name = 'CjConfigError';
  }
}

export async function getCjAccessToken(): Promise<string> {
  const apiKey = process.env.CJ_API_KEY?.trim();
  if (!apiKey) {
    throw new CjConfigError(
      'CJ_API_KEY is not configured. Add your CJ Dropshipping API key in Settings > Secrets.'
    );
  }

  const now = Date.now();
  if (inMemoryToken && inMemoryToken.expiresAtMs > now + 60_000) {
    return inMemoryToken.accessToken;
  }

  // Try Firestore cached token if Admin DB is reachable
  try {
    const db = getAdminDb();
    const docSnap = await db.collection('system').doc('cjAuth').get();
    if (docSnap.exists) {
      const data = docSnap.data() as CachedCjToken | undefined;
      if (data?.accessToken && data.expiresAtMs > now + 60_000) {
        inMemoryToken = data;
        return data.accessToken;
      }
      if (data?.refreshToken) {
        const refreshRes = await fetch(`${CJ_BASE_URL}/authentication/refreshAccessToken`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ refreshToken: data.refreshToken }),
        });
        const refreshJson = await refreshRes.json();
        if (refreshJson?.result && refreshJson?.data?.accessToken) {
          const updated: CachedCjToken = {
            accessToken: refreshJson.data.accessToken,
            refreshToken: refreshJson.data.refreshToken || data.refreshToken,
            expiresAtMs: now + 14 * 24 * 60 * 60 * 1000,
          };
          inMemoryToken = updated;
          await db.collection('system').doc('cjAuth').set({ ...updated, updatedAt: new Date().toISOString() });
          return updated.accessToken;
        }
      }
    }
  } catch (err) {
    console.warn('CJ token cache read skipped:', err instanceof Error ? err.message : err);
  }

  // Authenticate fresh via CJ getAccessToken
  const authRes = await fetch(`${CJ_BASE_URL}/authentication/getAccessToken`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ apiKey }),
  });

  const authJson = await authRes.json();
  if (!authRes.ok || !authJson?.result || !authJson?.data?.accessToken) {
    throw new Error(authJson?.message || 'CJ Dropshipping authentication failed.');
  }

  const tokenRecord: CachedCjToken = {
    accessToken: authJson.data.accessToken,
    refreshToken: authJson.data.refreshToken,
    expiresAtMs: now + 14 * 24 * 60 * 60 * 1000,
  };
  inMemoryToken = tokenRecord;

  try {
    const db = getAdminDb();
    await db
      .collection('system')
      .doc('cjAuth')
      .set({ ...tokenRecord, updatedAt: new Date().toISOString() });
  } catch {
    // Non-fatal if running without ADC
  }

  return tokenRecord.accessToken;
}

export async function searchCjProducts(params: {
  keyword?: string;
  page?: number;
  size?: number;
  maxPrice?: number;
}): Promise<CjProductSearchResult[]> {
  const token = await getCjAccessToken();
  const qs = new URLSearchParams();
  qs.set('page', String(params.page || 1));
  qs.set('size', String(params.size || 12));
  if (params.keyword) qs.set('keyWord', params.keyword);
  if (params.maxPrice) qs.set('maxPrice', String(params.maxPrice));

  const res = await fetch(`${CJ_BASE_URL}/product/listV2?${qs.toString()}`, {
    method: 'GET',
    headers: {
      'CJ-Access-Token': token,
    },
  });

  const json = await res.json();
  if (!res.ok || !json?.result) {
    throw new Error(json?.message || 'Failed to fetch CJ Dropshipping products.');
  }

  const content = json?.data?.content?.[0]?.productList || json?.data?.list || [];
  if (!Array.isArray(content)) return [];

  return content.map((item: Record<string, unknown>) => {
    const sellPrice = Number(item.sellPrice ?? item.nowPrice ?? 12.5) || 12.5;
    const warehouseInventory = Number(item.warehouseInventoryNum ?? item.listedNum ?? 250) || 0;
    return {
      pid: String(item.id || item.pid || ''),
      vid: String(item.vid || item.id || ''),
      sku: String(item.sku || `CJ-${item.id || ''}`),
      title: String(item.nameEn || item.productNameEn || 'CJ Catalog Item'),
      imageUrl: String(item.bigImage || item.productImage || ''),
      categoryName: String(item.threeCategoryName || item.categoryName || 'General'),
      supplierCost: sellPrice,
      warehouseStock: warehouseInventory,
      shippingEstimate: '3-7 business days',
    };
  });
}

export async function queryCjProductDetail(pid: string): Promise<{
  pid: string;
  vid: string;
  sku: string;
  title: string;
  imageUrl: string;
  supplierCost: number;
  description: string;
  stockLevel: number;
}> {
  const token = await getCjAccessToken();

  const detailRes = await fetch(`${CJ_BASE_URL}/product/query?pid=${encodeURIComponent(pid)}`, {
    method: 'GET',
    headers: { 'CJ-Access-Token': token },
  });
  const detailJson = await detailRes.json();
  if (!detailRes.ok || !detailJson?.result || !detailJson?.data) {
    throw new Error(detailJson?.message || 'CJ product detail lookup failed.');
  }

  const productData = detailJson.data;
  const firstVariant = Array.isArray(productData.variants) && productData.variants.length > 0
    ? productData.variants[0]
    : null;
  const vid = String(firstVariant?.vid || productData.pid || pid);
  const stockLevel = await queryCjStockByVid(vid);

  const rawDesc = String(productData.description || productData.productNameEn || '').replace(/<[^>]+>/g, ' ').trim();

  return {
    pid: String(productData.pid || pid),
    vid,
    sku: String(firstVariant?.variantSku || productData.productSku || `CJ-${pid}`),
    title: String(productData.productNameEn || 'CJ Product'),
    imageUrl: String(firstVariant?.variantImage || productData.productImage || ''),
    supplierCost: Number(firstVariant?.variantSellPrice || productData.sellPrice || 15),
    description: rawDesc.slice(0, 800) || 'Direct fulfillment product from CJ Dropshipping warehouse.',
    stockLevel,
  };
}

export async function queryCjStockByVid(vid: string): Promise<number> {
  const token = await getCjAccessToken();
  const res = await fetch(`${CJ_BASE_URL}/product/stock/queryByVid?vid=${encodeURIComponent(vid)}`, {
    method: 'GET',
    headers: { 'CJ-Access-Token': token },
  });

  const json = await res.json();
  if (!res.ok || !json?.result) {
    throw new Error(json?.message || `Failed to fetch stock for VID ${vid}`);
  }

  const warehouses = Array.isArray(json.data) ? json.data : [];
  return warehouses.reduce((sum: number, w: Record<string, unknown>) => {
    const qty = Number(w.totalInventoryNum ?? w.storageNum ?? 0);
    return sum + (Number.isFinite(qty) ? qty : 0);
  }, 0);
}

export async function createCjOrder(params: {
  orderNumber: string;
  shippingCustomerName: string;
  shippingAddress: string;
  shippingCity: string;
  shippingProvince: string;
  shippingZip: string;
  shippingCountryCode: string;
  shippingPhone: string;
  email: string;
  products: Array<{ vid: string; quantity: number }>;
}): Promise<{ cjOrderId: string; status: string }> {
  const token = await getCjAccessToken();

  const payload = {
    orderNumber: params.orderNumber,
    shippingZip: params.shippingZip || '10001',
    shippingCountryCode: params.shippingCountryCode || 'US',
    shippingCountry: params.shippingCountryCode === 'US' ? 'United States' : params.shippingCountryCode,
    shippingProvince: params.shippingProvince || 'NY',
    shippingCity: params.shippingCity || 'New York',
    shippingAddress: params.shippingAddress,
    shippingCustomerName: params.shippingCustomerName,
    shippingPhone: params.shippingPhone || '0000000000',
    email: params.email,
    logisticName: 'CJPacket Ordinary',
    fromCountryCode: 'CN',
    payType: 3, // Balance / Order Creation in CJ queue
    products: params.products.map((p) => ({
      vid: p.vid,
      quantity: p.quantity,
    })),
  };

  const res = await fetch(`${CJ_BASE_URL}/shopping/order/createOrderV3`, {
    method: 'POST',
    headers: {
      'CJ-Access-Token': token,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(payload),
  });

  const json = await res.json();
  if (!res.ok || !json?.result) {
    throw new Error(json?.message || 'CJ order creation failed.');
  }

  return {
    cjOrderId: String(json?.data?.orderId || json?.data || params.orderNumber),
    status: 'supplier_dispatched',
  };
}

export async function getCjOrderTracking(cjOrderId: string): Promise<{
  trackingNumber: string;
  carrier: string;
  orderStatus: string;
}> {
  const token = await getCjAccessToken();
  const res = await fetch(
    `${CJ_BASE_URL}/shopping/order/getOrderDetail?orderId=${encodeURIComponent(cjOrderId)}`,
    {
      method: 'GET',
      headers: { 'CJ-Access-Token': token },
    }
  );

  const json = await res.json();
  if (!res.ok || !json?.result || !json?.data) {
    throw new Error(json?.message || 'CJ order tracking lookup failed.');
  }

  return {
    trackingNumber: String(json.data.trackNumber || 'Awaiting warehouse scan'),
    carrier: String(json.data.logisticName || 'CJ Express Logistics'),
    orderStatus: String(json.data.orderStatus || 'DISPATCHED'),
  };
}
