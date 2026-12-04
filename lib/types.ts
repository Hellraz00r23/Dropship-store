export type NicheCategory =
  | 'tech_gadgets'
  | 'health_wellness'
  | 'home_lifestyle'
  | 'beauty_skincare'
  | 'pet_innovation';

export interface CompetitorPriceMap {
  amazon: number;
  tiktokShop: number;
  aliexpress: number;
  marketAverage: number;
}

export interface SupplierInfo {
  name: string;
  location: string;
  shippingDays: string;
  reliabilityScore: number;
  fulfillmentRate: number;
  stockAvailable: number;
  minBufferStock: number;
}

export interface Product {
  id: string;
  cjPid?: string;
  cjVid?: string;
  sku?: string;
  title: string;
  handle: string;
  niche: NicheCategory;
  nicheLabel: string;
  imageUrl: string;
  supplierCost: number;
  retailPrice: number;
  dynamicPrice: number;
  minPriceFloor: number;
  maxPriceCeiling: number;
  stockLevel: number;
  demandScore: number;
  viralVelocity: string;
  competitorPrices: CompetitorPriceMap;
  supplier: SupplierInfo;
  marginPercent: number;
  status: 'active' | 'low_stock' | 'syncing' | 'delisted';
  salesChannels: {
    directWeb: boolean;
    tiktokShop: boolean;
    instagramShop: boolean;
    googleShopping: boolean;
  };
  features: string[];
  description: string;
  monthlySalesUnits: number;
  totalRevenue: number;
  isTrending: boolean;
  pricingStrategyReason?: string;
  updatedAt?: string;
}

export interface CjProductSearchResult {
  pid: string;
  vid: string;
  sku: string;
  title: string;
  imageUrl: string;
  categoryName: string;
  supplierCost: number;
  warehouseStock: number;
  shippingEstimate: string;
}

export interface ResearchedProductSuggestion {
  id: string;
  cjPid?: string;
  cjVid?: string;
  sku?: string;
  title: string;
  niche: NicheCategory;
  supplierCost: number;
  projectedRetailPrice: number;
  projectedMargin: number;
  demandScore: number;
  searchTrendGrowth: string;
  tiktokViews: string;
  competitionLevel: 'Low' | 'Medium' | 'High';
  supplierReliability: number;
  breakoutScore: number;
  suggestedAngle: string;
  imageUrl: string;
  keyHooks: string[];
}

export interface AdCampaign {
  id: string;
  metaCampaignId?: string;
  metaAdsetId?: string;
  metaAdId?: string;
  name: string;
  platform: 'meta_facebook' | 'instagram_reels' | 'tiktok_ads' | 'google_shopping';
  productId: string;
  productTitle: string;
  status: 'active' | 'paused' | 'scaling' | 'optimizing';
  dailyBudget: number;
  spendTotal: number;
  revenueTotal: number;
  roas: number;
  cpa: number;
  targetCpa: number;
  ctr: number;
  clicks: number;
  conversions: number;
  impressions: number;
  targetAudience: string;
  hookCopy: string;
  primaryCopy: string;
  headline: string;
  cta: string;
  creativeAssetUrl: string;
  aiOptimizationNotes: string;
  lastOptimizedAt: string;
}

export interface OrderItem {
  productId: string;
  cjVid?: string;
  sku?: string;
  title: string;
  price: number;
  supplierCost?: number;
  quantity: number;
  imageUrl: string;
}

export interface Order {
  id: string;
  customerName: string;
  customerEmail: string;
  customerPhone?: string;
  items: OrderItem[];
  subtotal: number;
  discountAmount?: number;
  promoCode?: string;
  upsells: { id: string; name: string; price: number }[];
  vipClubEnrolled: boolean;
  vipClubMonthlyFee: number;
  shippingFee: number;
  total: number;
  netProfit: number;
  paymentProvider: 'stripe' | 'paypal';
  paymentReferenceId: string;
  paymentStatus: 'pending' | 'succeeded' | 'refunded' | 'failed';
  fulfillmentStatus: 'awaiting_dispatch' | 'supplier_dispatched' | 'in_transit' | 'delivered' | 'failed';
  cjOrderId?: string;
  trackingNumber: string;
  carrier: string;
  shippingAddress: string;
  shippingCity?: string;
  shippingState?: string;
  shippingZip?: string;
  shippingCountry?: string;
  createdAt: string;
}

export interface InventorySyncLog {
  id: string;
  timestamp: string;
  sku: string;
  productTitle: string;
  supplierName: string;
  previousStock: number;
  newStock: number;
  channelStatus: string;
  syncLatencyMs: number;
  actionTaken: string;
}

export interface EmailMarketingTrigger {
  id: string;
  flowName: string;
  triggerType: 'order_confirmation' | 'shipping_update' | 'abandoned_cart' | 'vip_welcome';
  delayText: string;
  status: 'active' | 'paused';
  openRate: number;
  clickRate: number;
  revenueGenerated: number;
  sentCount: number;
  subjectTemplate: string;
  bodySnippet: string;
}

export interface AbandonedCart {
  id: string;
  customerEmail: string;
  customerName?: string;
  cartTotal: number;
  itemsSummary: string;
  recoverySent: boolean;
  recovered: boolean;
  updatedAt: string;
}

export interface SupportMessage {
  id: string;
  sender: 'user' | 'ai';
  text: string;
  timestamp: string;
  orderCard?: {
    orderId: string;
    status: string;
    trackingNumber: string;
    carrier?: string;
    eta: string;
  };
}
