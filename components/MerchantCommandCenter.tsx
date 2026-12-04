'use client';

import React, { useEffect, useState } from 'react';
import {
  DollarSign,
  Package,
  Sparkles,
  BarChart3,
  Mail,
  FileSpreadsheet,
  Calendar,
  FileText,
  RefreshCw,
  Sliders,
  CheckCircle2,
  AlertCircle,
  Play,
  ExternalLink,
  Search,
  Send,
  Plus,
  Trash2,
  GitBranch,
  Tag,
  ShieldCheck,
} from 'lucide-react';
import { doc, setDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import {
  Product,
  AdCampaign,
  ResearchedProductSuggestion,
  Order,
  EmailMarketingTrigger,
  InventorySyncLog,
  AbandonedCart,
  CjProductSearchResult,
  NicheCategory,
} from '@/lib/types';
import { db, getFirebaseIdToken, handleFirestoreError, OperationType } from '@/lib/firebase';
import WorkspaceConfirmationModal from './WorkspaceConfirmationModal';
import {
  createDropshipProfitSheet,
  sendGmailMessage,
  createCalendarOperationEvent,
  createGoogleDocPlaybook,
} from '@/lib/workspace';

export interface PromoCodeRecord {
  id: string;
  code: string;
  discountPercent: number;
  active: boolean;
  createdAt?: string;
}

interface IntegrationsStatus {
  gemini: boolean;
  stripe: boolean;
  stripeWebhook: boolean;
  paypal: boolean;
  cjDropshipping: boolean;
  metaAds: boolean;
  resend: boolean;
}

interface Props {
  products: Product[];
  adCampaigns: AdCampaign[];
  orders: Order[];
  syncLogs: InventorySyncLog[];
  emailFlows: EmailMarketingTrigger[];
  abandonedCarts: AbandonedCart[];
  promoCodes: PromoCodeRecord[];
  currency: string;
}

let clientCounter = 100;
function getClientId(prefix: string) {
  clientCounter += 1;
  return `${prefix}-${clientCounter}`;
}

function getOffsetIsoHours(hours: number) {
  return new Date(Date.now() + hours * 3600000).toISOString();
}

export default function MerchantCommandCenter({
  products,
  adCampaigns,
  orders,
  syncLogs,
  emailFlows,
  abandonedCarts,
  promoCodes,
}: Props) {
  const [activeTab, setActiveTab] = useState<
    'sourcing' | 'pricing' | 'inventory' | 'ads' | 'analytics' | 'emails' | 'blueprint'
  >('sourcing');

  // Toast / Status Banner
  const [banner, setBanner] = useState<{ type: 'success' | 'error' | 'info'; text: string; url?: string } | null>(
    null
  );

  // Tab 1: CJ Sourcing & AI Trend Scout
  const [cjKeyword, setCjKeyword] = useState<string>('smart watch');
  const [cjMaxCost, setCjMaxCost] = useState<number>(35);
  const [cjTargetMargin, setCjTargetMargin] = useState<number>(70);
  const [cjNiche, setCjNiche] = useState<NicheCategory>('tech_gadgets');
  const [cjResults, setCjResults] = useState<CjProductSearchResult[]>([]);
  const [isSearchingCj, setIsSearchingCj] = useState<boolean>(false);
  const [importingPid, setImportingPid] = useState<string | null>(null);

  const [researchNiche, setResearchNiche] = useState<string>('all');
  const [aiSuggestions, setAiSuggestions] = useState<ResearchedProductSuggestion[]>([]);
  const [isScoutingAi, setIsScoutingAi] = useState<boolean>(false);

  // Tab 2: Dynamic Pricing & Promo Codes
  const [selectedProdId, setSelectedProdId] = useState<string>('');
  const selectedProduct = products.find((p) => p.id === selectedProdId) || products[0] || null;
  const [isRepricingAI, setIsRepricingAI] = useState<boolean>(false);
  const [aiPricingResult, setAiPricingResult] = useState<{
    recommendedPrice: number;
    priceAdjustmentDelta: number;
    projectedMarginPercent: number;
    strategyReasoning: string;
    demandElasticityCategory: string;
    estimatedDailyProfitIncrease: string;
    bundlePriceRecommendation: string;
  } | null>(null);

  const [newPromoCode, setNewPromoCode] = useState<string>('');
  const [newPromoPercent, setNewPromoPercent] = useState<number>(15);
  const [savingPromo, setSavingPromo] = useState<boolean>(false);

  // Tab 3: CJ Inventory & Order Sync
  const [isSyncingCj, setIsSyncingCj] = useState<boolean>(false);

  // Tab 4: Meta Marketing API Ads Engine
  const [isSyncingMeta, setIsSyncingMeta] = useState<boolean>(false);
  const [adProdId, setAdProdId] = useState<string>('');
  const adProductSelected = products.find((p) => p.id === adProdId) || products[0] || null;
  const [adPlatformSelected, setAdPlatformSelected] = useState<
    'instagram_reels' | 'meta_facebook'
  >('instagram_reels');
  const [adAngleSelected, setAdAngleSelected] = useState<string>('problem_solver');
  const [adBudgetSelected, setAdBudgetSelected] = useState<number>(50);
  const [launchStatus, setLaunchStatus] = useState<'PAUSED' | 'ACTIVE'>('PAUSED');
  const [isGeneratingAd, setIsGeneratingAd] = useState<boolean>(false);
  const [isDeployingMeta, setIsDeployingMeta] = useState<boolean>(false);
  const [generatedAdResult, setGeneratedAdResult] = useState<{
    campaignName: string;
    hooks: string[];
    primaryCopy: string;
    headline: string;
    ctaText: string;
    targetAudience: string;
    projectedRoas: number;
    targetCpa: number;
    autopilotRules: {
      scaleCondition: string;
      pauseCondition: string;
      creativeFatigueThreshold: string;
    };
    videoStoryboard: { timestamp: string; visual: string; audioCaption: string }[];
  } | null>(null);

  // Tab 5: Scale Scenario Calculator (explicitly labeled as calculator)
  const [simTraffic, setSimTraffic] = useState<number>(25000);
  const [simConvRate, setSimConvRate] = useState<number>(2.8);
  const [simAov, setSimAov] = useState<number>(64.0);
  const [simAdSpendPercent, setSimAdSpendPercent] = useState<number>(25);

  // Tab 6: Resend Email Automation
  const [isSendingRecovery, setIsSendingRecovery] = useState<boolean>(false);
  const [testEmailTo, setTestEmailTo] = useState<string>('murnermitchell@gmail.com');
  const [testEmailSubject, setTestEmailSubject] = useState<string>('Exclusive VIP Offer — ApexDrop');
  const [testEmailBody, setTestEmailBody] = useState<string>(
    '<p>Thanks for visiting ApexDrop. Use code <strong>WELCOME10</strong> at checkout for 10% off verified catalog gear.</p>'
  );
  const [isGeneratingEmail, setIsGeneratingEmail] = useState<boolean>(false);
  const [isSendingTestEmail, setIsSendingTestEmail] = useState<boolean>(false);

  // Tab 7: Integration Readiness & Google Workspace
  const [integrationsStatus, setIntegrationsStatus] = useState<IntegrationsStatus | null>(null);
  const [workspaceModalOpen, setWorkspaceModalOpen] = useState<boolean>(false);
  const [workspaceActionType, setWorkspaceActionType] = useState<
    'sheets_export' | 'gmail_po' | 'calendar_audit' | 'docs_playbook' | null
  >(null);
  const [workspaceProcessing, setWorkspaceProcessing] = useState<boolean>(false);

  async function authedFetch(url: string, init?: RequestInit) {
    const token = await getFirebaseIdToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init?.headers as Record<string, string>),
    };
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }
    return fetch(url, { ...init, headers });
  }

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await authedFetch('/api/admin/integrations-status');
        const data = await res.json();
        if (active && data.success) {
          setIntegrationsStatus(data.integrations);
        }
      } catch {
        // non-blocking
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  // --- Handlers ---

  const handleSearchCj = async (overrideKeyword?: string) => {
    const kw = (overrideKeyword ?? cjKeyword).trim();
    setIsSearchingCj(true);
    setBanner(null);
    try {
      const res = await authedFetch('/api/suppliers/cj/search', {
        method: 'POST',
        body: JSON.stringify({ keyword: kw || 'trending gadget', maxPrice: cjMaxCost, size: 12 }),
      });
      const data = await res.json();
      if (data.needsConfiguration) {
        setBanner({ type: 'error', text: `${data.error} Add CJ_API_KEY under Settings > Secrets.` });
        return;
      }
      if (!data.success) {
        setBanner({ type: 'error', text: data.error || 'CJ search failed.' });
        return;
      }
      setCjResults(data.products || []);
      setBanner({
        type: 'success',
        text: `Loaded ${(data.products || []).length} live supplier items from CJ Dropshipping.`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'CJ search error.' });
    } finally {
      setIsSearchingCj(false);
    }
  };

  const handleImportCjProduct = async (pid: string) => {
    setImportingPid(pid);
    setBanner(null);
    try {
      const res = await authedFetch('/api/suppliers/cj/import', {
        method: 'POST',
        body: JSON.stringify({
          pid,
          niche: cjNiche,
          targetMarginPercent: cjTargetMargin,
        }),
      });
      const data = await res.json();
      if (!data.success) {
        setBanner({ type: 'error', text: data.error || 'Failed to import CJ product.' });
        return;
      }
      setBanner({
        type: 'success',
        text: `Imported "${data.product.title}" live to Firestore Storefront ($${data.product.dynamicPrice.toFixed(2)}, ${data.product.stockLevel} stock).`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Import error.' });
    } finally {
      setImportingPid(null);
    }
  };

  const handleScoutAiTrends = async () => {
    setIsScoutingAi(true);
    setBanner(null);
    try {
      const res = await authedFetch('/api/gemini/product-research', {
        method: 'POST',
        body: JSON.stringify({
          niche: researchNiche === 'all' ? undefined : researchNiche,
          minMargin: `${cjTargetMargin}%`,
          maxSupplierCost: cjMaxCost,
          searchKeyword: cjKeyword.trim() || undefined,
        }),
      });
      const data = await res.json();
      if (data.success && Array.isArray(data.products)) {
        const mapped = data.products.map((item: ResearchedProductSuggestion) => ({
          ...item,
          id: getClientId('scout'),
        }));
        setAiSuggestions(mapped);
        setBanner({
          type: 'info',
          text: 'AI Trend Scout generated niche angles. Click "Find on CJ Dropshipping" on any concept to source real SKUs.',
        });
      } else {
        setBanner({ type: 'error', text: data.error || 'AI Scout failed.' });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'AI Scout error.' });
    } finally {
      setIsScoutingAi(false);
    }
  };

  const handleRunAiPricingAudit = async () => {
    if (!selectedProduct) return;
    setIsRepricingAI(true);
    setBanner(null);
    try {
      const res = await authedFetch('/api/gemini/dynamic-pricing', {
        method: 'POST',
        body: JSON.stringify({
          productTitle: selectedProduct.title,
          supplierCost: selectedProduct.supplierCost,
          currentPrice: selectedProduct.dynamicPrice,
          competitorPrices: selectedProduct.competitorPrices,
          stockLevel: selectedProduct.stockLevel,
          demandScore: selectedProduct.demandScore,
          strategyMode: 'aggressive_profit',
        }),
      });
      const data = await res.json();
      if (data.success && data.pricing) {
        setAiPricingResult(data.pricing);
      } else {
        setBanner({ type: 'error', text: data.error || 'Pricing audit failed.' });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Pricing audit error.' });
    } finally {
      setIsRepricingAI(false);
    }
  };

  const handleApplyAiPriceToFirestore = async () => {
    if (!selectedProduct || !aiPricingResult) return;
    try {
      await updateDoc(doc(db, 'products', selectedProduct.id), {
        dynamicPrice: aiPricingResult.recommendedPrice,
        marginPercent: aiPricingResult.projectedMarginPercent,
        pricingStrategyReason: aiPricingResult.strategyReasoning,
        updatedAt: new Date().toISOString(),
      });
      setBanner({
        type: 'success',
        text: `Saved dynamic price $${aiPricingResult.recommendedPrice.toFixed(2)} for "${selectedProduct.title}" in Firestore.`,
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${selectedProduct.id}`);
    }
  };

  const handleToggleProductStatus = async (prod: Product) => {
    const nextStatus = prod.status === 'delisted' ? 'active' : 'delisted';
    try {
      await updateDoc(doc(db, 'products', prod.id), {
        status: nextStatus,
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `products/${prod.id}`);
    }
  };

  const handleCreatePromoCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = newPromoCode.trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    if (!cleaned || newPromoPercent <= 0 || newPromoPercent > 90) {
      setBanner({ type: 'error', text: 'Enter an alphanumeric promo code and discount between 1% and 90%.' });
      return;
    }
    setSavingPromo(true);
    try {
      await setDoc(doc(db, 'promoCodes', cleaned), {
        id: cleaned,
        code: cleaned,
        discountPercent: Number(newPromoPercent),
        active: true,
        createdAt: new Date().toISOString(),
      });
      setNewPromoCode('');
      setBanner({ type: 'success', text: `Created live promo code ${cleaned} (${newPromoPercent}% off).` });
    } catch (err) {
      handleFirestoreError(err, OperationType.CREATE, `promoCodes/${cleaned}`);
    } finally {
      setSavingPromo(false);
    }
  };

  const handleTogglePromo = async (promo: PromoCodeRecord) => {
    try {
      await updateDoc(doc(db, 'promoCodes', promo.id), { active: !promo.active });
    } catch (err) {
      handleFirestoreError(err, OperationType.UPDATE, `promoCodes/${promo.id}`);
    }
  };

  const handleDeletePromo = async (promoId: string) => {
    try {
      await deleteDoc(doc(db, 'promoCodes', promoId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `promoCodes/${promoId}`);
    }
  };

  const handleSyncCjInventoryAndCosts = async () => {
    setIsSyncingCj(true);
    setBanner(null);
    try {
      const res = await authedFetch('/api/suppliers/cj/sync', { method: 'POST' });
      const data = await res.json();
      if (data.needsConfiguration) {
        setBanner({ type: 'error', text: `${data.error} Add CJ_API_KEY under Settings > Secrets.` });
        return;
      }
      if (!data.success) {
        setBanner({ type: 'error', text: data.error || 'CJ warehouse sync failed.' });
        return;
      }
      setBanner({
        type: 'success',
        text: `Synced ${data.syncedProducts} products (stock, COGS & dynamic price) and updated ${data.trackingUpdated} order tracking records.`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'CJ sync error.' });
    } finally {
      setIsSyncingCj(false);
    }
  };

  const handleGenerateAdCopy = async () => {
    if (!adProductSelected) return;
    setIsGeneratingAd(true);
    setBanner(null);
    try {
      const res = await authedFetch('/api/gemini/ad-generator', {
        method: 'POST',
        body: JSON.stringify({
          productTitle: adProductSelected.title,
          niche: adProductSelected.nicheLabel,
          retailPrice: adProductSelected.dynamicPrice,
          platform: adPlatformSelected,
          marketingAngle: adAngleSelected,
          targetBudget: adBudgetSelected,
        }),
      });
      const data = await res.json();
      if (data.success && data.campaign) {
        setGeneratedAdResult(data.campaign);
      } else {
        setBanner({ type: 'error', text: data.error || 'Failed to draft campaign.' });
      }
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Ad generator error.' });
    } finally {
      setIsGeneratingAd(false);
    }
  };

  const handleDeployToMeta = async () => {
    if (!generatedAdResult || !adProductSelected) return;
    setIsDeployingMeta(true);
    setBanner(null);
    try {
      const res = await authedFetch('/api/ads/meta/deploy', {
        method: 'POST',
        body: JSON.stringify({
          campaignName: generatedAdResult.campaignName,
          productId: adProductSelected.id,
          productTitle: adProductSelected.title,
          platform: adPlatformSelected,
          dailyBudget: adBudgetSelected,
          targetCpa: generatedAdResult.targetCpa,
          targetAudience: generatedAdResult.targetAudience,
          hookCopy: generatedAdResult.hooks[0] || '',
          primaryCopy: generatedAdResult.primaryCopy,
          headline: generatedAdResult.headline,
          ctaText: generatedAdResult.ctaText,
          creativeAssetUrl: adProductSelected.imageUrl,
          launchStatus,
        }),
      });
      const data = await res.json();
      if (data.needsConfiguration) {
        setBanner({
          type: 'error',
          text: `${data.error} Add META_ACCESS_TOKEN, META_AD_ACCOUNT_ID, and META_PAGE_ID in Settings > Secrets.`,
        });
        return;
      }
      if (!data.success) {
        setBanner({ type: 'error', text: data.error || 'Meta deployment failed.' });
        return;
      }
      setBanner({
        type: 'success',
        text: `Deployed campaign "${data.campaign.name}" to Meta Marketing API v21.0 (${data.campaign.status.toUpperCase()}).`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Meta deploy error.' });
    } finally {
      setIsDeployingMeta(false);
    }
  };

  const handleSyncMetaInsights = async () => {
    setIsSyncingMeta(true);
    setBanner(null);
    try {
      const res = await authedFetch('/api/ads/meta/sync', { method: 'POST' });
      const data = await res.json();
      if (data.needsConfiguration) {
        setBanner({ type: 'error', text: `${data.error} Configure Meta API secrets in Settings > Secrets.` });
        return;
      }
      if (!data.success) {
        setBanner({ type: 'error', text: data.error || 'Meta insights sync failed.' });
        return;
      }
      setBanner({
        type: 'success',
        text: `Synced ${data.syncedCampaigns} Meta campaigns (${data.autopilotActions?.length || 0} autopilot adjustments).`,
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Meta insights sync error.' });
    } finally {
      setIsSyncingMeta(false);
    }
  };

  const handleRecoverAbandonedCarts = async () => {
    setIsSendingRecovery(true);
    setBanner(null);
    try {
      const res = await authedFetch('/api/email/send', {
        method: 'POST',
        body: JSON.stringify({ mode: 'recover_abandoned_carts' }),
      });
      const data = await res.json();
      if (data.needsConfiguration) {
        setBanner({ type: 'error', text: `${data.error} Configure RESEND_API_KEY in Settings > Secrets.` });
        return;
      }
      if (!data.success) {
        setBanner({ type: 'error', text: data.error || 'Recovery send failed.' });
        return;
      }
      setBanner({
        type: 'success',
        text: data.sentCount > 0
          ? `Dispatched ${data.sentCount} abandoned cart recovery emails via Resend.`
          : data.message || 'No pending abandoned carts.',
      });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Resend error.' });
    } finally {
      setIsSendingRecovery(false);
    }
  };

  const handleGenerateEmailCopy = async () => {
    setIsGeneratingEmail(true);
    try {
      const res = await authedFetch('/api/gemini/email-trigger', {
        method: 'POST',
        body: JSON.stringify({
          eventType: 'abandoned_cart',
          productTitle: products[0]?.title || 'Featured Catalog Gear',
          customerName: 'Valued Customer',
        }),
      });
      const data = await res.json();
      if (data.success && data.email) {
        setTestEmailSubject(data.email.subject || testEmailSubject);
        setTestEmailBody(`<p>${String(data.email.body || '').replace(/\n/g, '<br/>')}</p>`);
      }
    } catch {
      setBanner({ type: 'error', text: 'Failed to draft email copy.' });
    } finally {
      setIsGeneratingEmail(false);
    }
  };

  const handleSendTestEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSendingTestEmail(true);
    setBanner(null);
    try {
      const res = await authedFetch('/api/email/send', {
        method: 'POST',
        body: JSON.stringify({
          to: testEmailTo.trim(),
          subject: testEmailSubject.trim(),
          bodyHtml: `<div style="font-family:sans-serif;background:#09090b;color:#f4f4f5;padding:24px;border-radius:10px;">${testEmailBody}</div>`,
        }),
      });
      const data = await res.json();
      if (data.needsConfiguration) {
        setBanner({ type: 'error', text: `${data.error} Add RESEND_API_KEY in Settings > Secrets.` });
        return;
      }
      if (!data.success) {
        setBanner({ type: 'error', text: data.error || 'Failed to send test email.' });
        return;
      }
      setBanner({ type: 'success', text: `Email sent via Resend (ID: ${data.id}).` });
    } catch (err) {
      setBanner({ type: 'error', text: err instanceof Error ? err.message : 'Test send failed.' });
    } finally {
      setIsSendingTestEmail(false);
    }
  };

  // Google Workspace Actions
  const promptWorkspaceAction = (
    type: 'sheets_export' | 'gmail_po' | 'calendar_audit' | 'docs_playbook'
  ) => {
    setWorkspaceActionType(type);
    setWorkspaceModalOpen(true);
  };

  const executeWorkspaceConfirmedAction = async () => {
    setWorkspaceProcessing(true);
    setBanner(null);
    try {
      if (workspaceActionType === 'sheets_export') {
        const result = await createDropshipProfitSheet(
          `ApexDrop Live Orders & Profit Log - ${new Date().toLocaleDateString()}`,
          orders.map((o) => ({
            id: o.id,
            customer: o.customerName,
            total: o.total,
            profit: o.netProfit,
            payment: `${o.paymentProvider} (${o.paymentReferenceId})`,
            status: o.fulfillmentStatus,
            tracking: o.trackingNumber,
          }))
        );
        setBanner({
          type: 'success',
          text: `Exported ${orders.length} live orders to Google Sheets.`,
          url: result.url,
        });
      } else if (workspaceActionType === 'gmail_po') {
        await sendGmailMessage({
          to: 'murnermitchell@gmail.com',
          subject: `[ApexDrop] Fulfillment Summary (${orders.length} Orders)`,
          bodyText: `Live Fulfillment Batch Summary:\n\nTotal Orders: ${orders.length}\nAwaiting/In Transit: ${orders.filter((o) => o.fulfillmentStatus !== 'delivered').length}\nGross Revenue: $${totalGmv.toFixed(2)}\nNet Profit: $${totalNetProfit.toFixed(2)}`,
        });
        setBanner({ type: 'success', text: 'Fulfillment digest dispatched via Gmail.' });
      } else if (workspaceActionType === 'calendar_audit') {
        const startTime = getOffsetIsoHours(1);
        const endTime = getOffsetIsoHours(2);
        const cal = await createCalendarOperationEvent({
          summary: 'ApexDrop Meta ROAS & CJ Inventory Margin Audit',
          description: `Review live ROAS (${blendedRoas.toFixed(2)}x), CPC ($${avgCpc.toFixed(2)}), and CJ supplier cost fluctuations.`,
          startTimeIso: startTime,
          endTimeIso: endTime,
        });
        setBanner({
          type: 'success',
          text: 'Operations audit scheduled on Google Calendar.',
          url: cal.htmlLink,
        });
      } else if (workspaceActionType === 'docs_playbook') {
        const docResult = await createGoogleDocPlaybook(
          `ApexDrop Live Technical & Ops Playbook - ${new Date().toLocaleDateString()}`,
          `# APEXDROP LIVE COMMERCE ARCHITECTURE\n\n## 1. Supplier Sync & Dynamic Repricing\n- Live CJ Dropshipping API v2 token cached in /system/cjAuth\n- Cost fluctuation guard: minPriceFloor = supplierCost * 2.15\n- Low-stock scarcity surge (+7%) when warehouse units <= 10\n\n## 2. Order Processing State Machine\n- Verified Stripe Webhook / PayPal Orders v2 capture\n- Idempotent Firestore decrement -> CJ createOrderV3 -> Resend confirmation\n\n## 3. Marketing Pipeline\n- Active Campaigns: ${adCampaigns.length}\n- Blended ROAS: ${blendedRoas.toFixed(2)}x | Avg CPC: $${avgCpc.toFixed(2)}`
        );
        setBanner({
          type: 'success',
          text: 'Architecture & Ops Playbook created in Google Docs.',
          url: docResult.url,
        });
      }
      setWorkspaceModalOpen(false);
    } catch (err) {
      setBanner({
        type: 'error',
        text: err instanceof Error ? err.message : 'Workspace operation failed. Re-sign in with Google to grant Workspace token.',
      });
    } finally {
      setWorkspaceProcessing(false);
    }
  };

  // --- Strictly Real-Data KPI & Pipeline Aggregations ---
  const paidOrders = orders.filter((o) => o.paymentStatus === 'succeeded');
  const totalGmv = paidOrders.reduce((acc, o) => acc + (o.total || 0), 0);
  const totalNetProfit = paidOrders.reduce((acc, o) => acc + (o.netProfit || 0), 0);
  const blendedMargin = totalGmv > 0 ? (totalNetProfit / totalGmv) * 100 : 0;
  const avgOrderValue = paidOrders.length > 0 ? totalGmv / paidOrders.length : 0;
  const vipClubSubscribers = paidOrders.filter((o) => o.vipClubEnrolled).length;
  const vipClubMrr = vipClubSubscribers * 19;

  const totalAdSpend = adCampaigns.reduce((acc, c) => acc + (c.spendTotal || 0), 0);
  const totalAdRevenue = adCampaigns.reduce((acc, c) => acc + (c.revenueTotal || 0), 0);
  const totalClicks = adCampaigns.reduce((acc, c) => acc + (c.clicks || 0), 0);
  const totalImpressions = adCampaigns.reduce((acc, c) => acc + (c.impressions || 0), 0);
  const totalConversions = adCampaigns.reduce((acc, c) => acc + (c.conversions || 0), 0);
  const blendedRoas = totalAdSpend > 0 ? totalAdRevenue / totalAdSpend : 0;
  const avgCpc = totalClicks > 0 ? totalAdSpend / totalClicks : 0;
  const avgCtr = totalImpressions > 0 ? (totalClicks / totalImpressions) * 100 : 0;
  const avgCpa = totalConversions > 0 ? totalAdSpend / totalConversions : 0;

  // Scenario Calculator math
  const simOrders = Math.round(simTraffic * (simConvRate / 100));
  const simGross = simOrders * simAov;
  const simCogs = simGross * 0.3;
  const simAdCost = simGross * (simAdSpendPercent / 100);
  const simProjectedNet = simGross - simCogs - simAdCost;

  return (
    <div className="space-y-6 text-zinc-100 pb-20">
      {/* Status Banner */}
      {banner && (
        <div
          className={`p-3.5 rounded-xl border flex flex-wrap items-center justify-between gap-2 text-xs ${
            banner.type === 'success'
              ? 'bg-emerald-950/50 border-emerald-500/40 text-emerald-200'
              : banner.type === 'error'
              ? 'bg-rose-950/50 border-rose-500/40 text-rose-200'
              : 'bg-zinc-900 border-zinc-700 text-zinc-200'
          }`}
        >
          <div className="flex items-center gap-2">
            {banner.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            )}
            <span>{banner.text}</span>
          </div>
          <div className="flex items-center gap-3">
            {banner.url && (
              <a
                href={banner.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1 underline font-medium text-emerald-300"
              >
                <span>Open File</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            )}
            <button
              type="button"
              onClick={() => setBanner(null)}
              className="text-zinc-400 hover:text-white cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* Merchant Navigation Tabs */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-2 border-b border-zinc-800">
        {[
          { id: 'sourcing', label: 'CJ Sourcing & AI Scout', icon: Search },
          { id: 'pricing', label: 'Dynamic Pricing & Promos', icon: DollarSign },
          { id: 'inventory', label: 'Inventory & Orders', icon: Package },
          { id: 'ads', label: 'Meta Ads Engine', icon: Sparkles },
          { id: 'analytics', label: 'Analytics & Pipeline', icon: BarChart3 },
          { id: 'emails', label: 'Resend Email Triggers', icon: Mail },
          { id: 'blueprint', label: 'System Blueprint & Workspace', icon: GitBranch },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id as typeof activeTab)}
              className={`flex items-center gap-2 px-3.5 py-2 min-h-[40px] rounded-lg text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                active
                  ? 'bg-emerald-500 text-zinc-950 font-semibold'
                  : 'bg-zinc-900 text-zinc-400 hover:text-white border border-zinc-800'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CJ SOURCING & AI SCOUT */}
      {activeTab === 'sourcing' && (
        <div className="space-y-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-bold text-white">Live CJ Dropshipping Product Sourcing</h2>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Query real CJ Dropshipping SKUs, inspect live warehouse stock, and import directly to your Firestore storefront.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleScoutAiTrends}
                  disabled={isScoutingAi}
                  className="px-3.5 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-100 text-xs font-medium border border-zinc-700 cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 text-emerald-400" />
                  <span>{isScoutingAi ? 'Scouting...' : 'AI Trend Ideas'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleSearchCj()}
                  disabled={isSearchingCj}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                >
                  <Search className="w-3.5 h-3.5" />
                  <span>{isSearchingCj ? 'Querying CJ API...' : 'Search Live CJ Catalog'}</span>
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-zinc-800 text-xs">
              <div>
                <label className="text-zinc-400 block mb-1">Supplier Keyword</label>
                <input
                  type="text"
                  value={cjKeyword}
                  onChange={(e) => setCjKeyword(e.target.value)}
                  placeholder="e.g. desk lamp, watch, serum"
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">Import Category</label>
                <select
                  value={cjNiche}
                  onChange={(e) => setCjNiche(e.target.value as NicheCategory)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-white"
                >
                  <option value="tech_gadgets">Tech &amp; Gadgets</option>
                  <option value="health_wellness">Health &amp; Wellness</option>
                  <option value="home_lifestyle">Home &amp; Lifestyle</option>
                  <option value="beauty_skincare">Beauty &amp; Skincare</option>
                  <option value="pet_innovation">Pet Innovation</option>
                </select>
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">
                  Max Supplier Cost: <span className="font-mono text-white">${cjMaxCost}</span>
                </label>
                <input
                  type="range"
                  min={5}
                  max={120}
                  value={cjMaxCost}
                  onChange={(e) => setCjMaxCost(Number(e.target.value))}
                  className="w-full accent-emerald-400 mt-2 cursor-pointer"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">
                  Target Margin: <span className="font-mono text-emerald-400">{cjTargetMargin}%</span>
                </label>
                <input
                  type="range"
                  min={45}
                  max={85}
                  step={5}
                  value={cjTargetMargin}
                  onChange={(e) => setCjTargetMargin(Number(e.target.value))}
                  className="w-full accent-emerald-400 mt-2 cursor-pointer"
                />
              </div>
            </div>
          </div>

          {/* AI Trend Scout Concepts (leads directly to CJ search) */}
          {aiSuggestions.length > 0 && (
            <div className="space-y-3">
              <h3 className="text-sm font-semibold text-white">Gemini Trend Concepts (Click to Source Real SKU)</h3>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {aiSuggestions.map((s) => (
                  <div key={s.id} className="bg-zinc-900 border border-zinc-800 rounded-xl p-4 space-y-3 flex flex-col justify-between">
                    <div className="space-y-1.5">
                      <span className="text-[11px] text-zinc-400 uppercase tracking-wider">{s.niche.replace('_', ' ')}</span>
                      <h4 className="text-sm font-semibold text-white">{s.title}</h4>
                      <p className="text-xs text-zinc-400 line-clamp-2">{s.suggestedAngle}</p>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setCjKeyword(s.title);
                        handleSearchCj(s.title);
                      }}
                      className="w-full py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-xs font-medium text-emerald-400 cursor-pointer"
                    >
                      Find Real SKU on CJ Dropshipping
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Live CJ Dropshipping Results */}
          {cjResults.length > 0 ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
              {cjResults.map((item) => {
                const projectedPrice = Number((item.supplierCost / (1 - cjTargetMargin / 100)).toFixed(2));
                const alreadyImported = products.some((p) => p.cjPid === item.pid);
                return (
                  <div key={item.pid} className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden flex flex-col justify-between">
                    <div>
                      <div className="aspect-[4/3] bg-zinc-950 overflow-hidden">
                        {item.imageUrl && (
                          /* eslint-disable-next-line @next/next/no-img-element */
                          <img
                            src={item.imageUrl}
                            alt={item.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        )}
                      </div>
                      <div className="p-4 space-y-2">
                        <div className="flex items-center justify-between text-[11px] text-zinc-400">
                          <span className="font-mono">{item.sku}</span>
                          <span className="tabular-nums">{item.warehouseStock} warehouse units</span>
                        </div>
                        <h4 className="text-sm font-semibold text-white line-clamp-2">{item.title}</h4>
                        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-zinc-800 text-xs font-mono tabular-nums">
                          <div>
                            <span className="text-zinc-500 block text-[10px] font-sans">CJ Cost</span>
                            <span className="text-zinc-200">${item.supplierCost.toFixed(2)}</span>
                          </div>
                          <div>
                            <span className="text-zinc-500 block text-[10px] font-sans">Auto Retail ({cjTargetMargin}%)</span>
                            <span className="text-emerald-400 font-semibold">${projectedPrice.toFixed(2)}</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 pt-0">
                      <button
                        type="button"
                        disabled={importingPid === item.pid}
                        onClick={() => handleImportCjProduct(item.pid)}
                        className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs cursor-pointer disabled:opacity-50"
                      >
                        {importingPid === item.pid
                          ? 'Importing to Firestore...'
                          : alreadyImported
                          ? 'Re-Sync Product to Storefront'
                          : 'Import to Live Storefront'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-10 text-center space-y-2">
              <p className="text-sm font-medium text-white">No CJ Search Results Loaded</p>
              <p className="text-xs text-zinc-400">
                Enter a keyword above and click &ldquo;Search Live CJ Catalog&rdquo; to browse real-time supplier products.
              </p>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: DYNAMIC PRICING & PROMO CODES */}
      {activeTab === 'pricing' && (
        <div className="space-y-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-white">Live Catalog Dynamic Pricing Matrix ({products.length} SKUs)</h3>
              <span className="text-xs text-zinc-400">Floor = 2.15× COGS &middot; Low-Stock Surge = +7%</span>
            </div>

            {products.length === 0 ? (
              <div className="p-10 text-center text-xs text-zinc-400">
                Import products from CJ Dropshipping first to manage dynamic pricing and margins.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="bg-zinc-950 text-zinc-400 uppercase text-[10px]">
                    <tr>
                      <th className="p-3.5">Product</th>
                      <th className="p-3.5">Supplier Cost</th>
                      <th className="p-3.5">Min Floor</th>
                      <th className="p-3.5">Live Price</th>
                      <th className="p-3.5">Net Margin</th>
                      <th className="p-3.5">Stock / Status</th>
                      <th className="p-3.5 text-right">Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {products.map((prod) => (
                      <tr
                        key={prod.id}
                        onClick={() => setSelectedProdId(prod.id)}
                        className={`cursor-pointer hover:bg-zinc-800/40 ${
                          selectedProduct?.id === prod.id ? 'bg-zinc-800/70' : ''
                        }`}
                      >
                        <td className="p-3.5 font-medium text-white max-w-[220px] truncate">{prod.title}</td>
                        <td className="p-3.5 font-mono text-zinc-300">${prod.supplierCost.toFixed(2)}</td>
                        <td className="p-3.5 font-mono text-zinc-400">${prod.minPriceFloor.toFixed(2)}</td>
                        <td className="p-3.5 font-mono font-semibold text-emerald-400">${prod.dynamicPrice.toFixed(2)}</td>
                        <td className="p-3.5 font-mono text-white">{prod.marginPercent.toFixed(1)}%</td>
                        <td className="p-3.5 text-zinc-300">
                          {prod.stockLevel} units ({prod.status})
                        </td>
                        <td className="p-3.5 text-right space-x-2">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedProdId(prod.id);
                              handleRunAiPricingAudit();
                            }}
                            className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-zinc-200 cursor-pointer"
                          >
                            AI Audit
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleToggleProductStatus(prod);
                            }}
                            className="px-2.5 py-1 rounded bg-zinc-900 hover:bg-zinc-800 border border-zinc-800 text-zinc-400 cursor-pointer"
                          >
                            {prod.status === 'delisted' ? 'Re-List' : 'Delist'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {selectedProduct && (
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <span className="text-[11px] uppercase text-zinc-400">Selected SKU Repricing Audit</span>
                  <h4 className="text-sm font-bold text-white">{selectedProduct.title}</h4>
                  {selectedProduct.pricingStrategyReason && (
                    <p className="text-xs text-zinc-400 mt-0.5">{selectedProduct.pricingStrategyReason}</p>
                  )}
                </div>
                <button
                  type="button"
                  disabled={isRepricingAI}
                  onClick={handleRunAiPricingAudit}
                  className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs cursor-pointer disabled:opacity-50"
                >
                  {isRepricingAI ? 'Computing Elasticity...' : 'Run Gemini Repricing Model'}
                </button>
              </div>

              {aiPricingResult && (
                <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs tabular-nums">
                    <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
                      <span className="text-zinc-400 block">Recommended Price</span>
                      <span className="text-xl font-bold font-mono text-emerald-400">
                        ${aiPricingResult.recommendedPrice.toFixed(2)}
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
                      <span className="text-zinc-400 block">Projected Margin</span>
                      <span className="text-xl font-bold font-mono text-white">
                        {aiPricingResult.projectedMarginPercent.toFixed(1)}%
                      </span>
                    </div>
                    <div className="p-3 rounded-lg bg-zinc-900 border border-zinc-800">
                      <span className="text-zinc-400 block">Elasticity Tier</span>
                      <span className="text-sm font-semibold text-zinc-200">{aiPricingResult.demandElasticityCategory}</span>
                    </div>
                  </div>
                  <p className="text-xs text-zinc-300">{aiPricingResult.strategyReasoning}</p>
                  <button
                    type="button"
                    onClick={handleApplyAiPriceToFirestore}
                    className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs cursor-pointer"
                  >
                    Save Recommended Price (${aiPricingResult.recommendedPrice.toFixed(2)}) to Firestore
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Promo Code Manager */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Tag className="w-4 h-4 text-emerald-400" />
              <h3 className="text-sm font-bold text-white">Checkout Promo Codes (Validated Server-Side)</h3>
            </div>
            <form onSubmit={handleCreatePromoCode} className="flex flex-wrap items-end gap-3 text-xs">
              <div>
                <label className="text-zinc-400 block mb-1">Code</label>
                <input
                  type="text"
                  value={newPromoCode}
                  onChange={(e) => setNewPromoCode(e.target.value)}
                  placeholder="LAUNCH20"
                  className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-white font-mono uppercase"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">Discount %</label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  value={newPromoPercent}
                  onChange={(e) => setNewPromoPercent(Number(e.target.value))}
                  className="bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-white font-mono w-24"
                />
              </div>
              <button
                type="submit"
                disabled={savingPromo}
                className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer flex items-center gap-1.5"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Create Code</span>
              </button>
            </form>

            {promoCodes.length > 0 && (
              <div className="divide-y divide-zinc-800 border border-zinc-800 rounded-lg bg-zinc-950 text-xs">
                {promoCodes.map((pc) => (
                  <div key={pc.id} className="p-3 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <span className="font-mono font-bold text-white">{pc.code}</span>
                      <span className="text-emerald-400 font-mono">{pc.discountPercent}% OFF</span>
                      <span className={pc.active ? 'text-zinc-300' : 'text-zinc-500'}>
                        {pc.active ? 'Active' : 'Disabled'}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleTogglePromo(pc)}
                        className="px-2.5 py-1 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 cursor-pointer"
                      >
                        {pc.active ? 'Disable' : 'Enable'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeletePromo(pc.id)}
                        className="p-1.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-400 hover:text-rose-400 cursor-pointer"
                        aria-label={`Delete promo ${pc.code}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: REAL-TIME INVENTORY & ORDERS */}
      {activeTab === 'inventory' && (
        <div className="space-y-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-white">CJ Warehouse Stock, Cost Fluctuations &amp; Order Tracking</h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Polls live CJ stock (`queryByVid`), detects supplier cost changes (`queryCjProductDetail`), and updates carrier tracking on dispatched orders.
              </p>
            </div>
            <button
              type="button"
              disabled={isSyncingCj}
              onClick={handleSyncCjInventoryAndCosts}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs cursor-pointer flex items-center gap-2 disabled:opacity-50"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncingCj ? 'animate-spin' : ''}`} />
              <span>{isSyncingCj ? 'Syncing CJ API...' : 'Sync Live CJ Inventory & Tracking'}</span>
            </button>
          </div>

          {/* Orders Fulfillment Table */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Verified Customer Orders ({orders.length})</h4>
            </div>
            {orders.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">
                No verified paid orders yet. Completed Stripe &amp; PayPal checkouts appear here automatically.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="bg-zinc-950 text-zinc-400 uppercase text-[10px]">
                    <tr>
                      <th className="p-3.5">Order ID</th>
                      <th className="p-3.5">Customer</th>
                      <th className="p-3.5">Payment</th>
                      <th className="p-3.5">CJ Order / Tracking</th>
                      <th className="p-3.5">Total</th>
                      <th className="p-3.5">Net Profit</th>
                      <th className="p-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {orders.map((ord) => (
                      <tr key={ord.id} className="hover:bg-zinc-800/40">
                        <td className="p-3.5 font-mono text-white">{ord.id}</td>
                        <td className="p-3.5">
                          <div className="text-white font-medium">{ord.customerName}</div>
                          <div className="text-zinc-400 text-[11px]">{ord.customerEmail}</div>
                        </td>
                        <td className="p-3.5">
                          <div className="uppercase font-mono text-zinc-200">{ord.paymentProvider}</div>
                          <div className="text-[10px] text-zinc-500 font-mono max-w-[140px] truncate">
                            {ord.paymentReferenceId}
                          </div>
                        </td>
                        <td className="p-3.5 font-mono text-zinc-300">
                          <div>{ord.cjOrderId || 'Pending CJ Queue'}</div>
                          <div className="text-[11px] text-emerald-400">{ord.trackingNumber}</div>
                        </td>
                        <td className="p-3.5 font-mono text-white">${ord.total.toFixed(2)}</td>
                        <td className="p-3.5 font-mono text-emerald-400 font-semibold">${ord.netProfit.toFixed(2)}</td>
                        <td className="p-3.5 text-zinc-200 capitalize">{ord.fulfillmentStatus.replace('_', ' ')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Sync Audit Log */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-zinc-800">
              <h4 className="text-sm font-bold text-white">Inventory &amp; Cost Sync Audit Feed</h4>
            </div>
            {syncLogs.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">
                No sync logs recorded yet. Import or sync CJ products to capture live warehouse logs.
              </div>
            ) : (
              <div className="divide-y divide-zinc-800 text-xs">
                {syncLogs.slice(0, 20).map((log) => (
                  <div key={log.id} className="p-3.5 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-emerald-400">{log.timestamp}</span>
                        <span className="font-semibold text-white">{log.productTitle}</span>
                        <span className="font-mono text-zinc-500">({log.sku})</span>
                      </div>
                      <p className="text-zinc-400 mt-0.5">{log.actionTaken}</p>
                    </div>
                    <span className="font-mono text-zinc-300 tabular-nums">
                      {log.previousStock} &rarr; {log.newStock} ({log.syncLatencyMs}ms)
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 4: META MARKETING API ENGINE */}
      {activeTab === 'ads' && (
        <div className="space-y-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-white">Meta Marketing API v21.0 (ODAX Sales Engine)</h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Deploy live Facebook &amp; Instagram campaigns and pull real Insights (`spend`, `CPC`, `CTR`, `ROAS`, `CPA`) with automated scaling guardrails.
              </p>
            </div>
            <button
              type="button"
              disabled={isSyncingMeta}
              onClick={handleSyncMetaInsights}
              className="px-4 py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-xs font-medium text-white cursor-pointer flex items-center gap-2 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 text-emerald-400 ${isSyncingMeta ? 'animate-spin' : ''}`} />
              <span>{isSyncingMeta ? 'Syncing Insights...' : 'Sync Meta Insights & Autopilot'}</span>
            </button>
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-xl overflow-hidden">
            <div className="p-4 border-b border-zinc-800 flex items-center justify-between">
              <h4 className="text-sm font-bold text-white">Live Ad Campaigns ({adCampaigns.length})</h4>
              <span className="text-xs font-mono text-zinc-400 tabular-nums">
                Spend: ${totalAdSpend.toFixed(2)} &middot; Attributed Revenue: ${totalAdRevenue.toFixed(2)}
              </span>
            </div>
            {adCampaigns.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-400">
                No live Meta campaigns deployed yet. Draft and deploy a campaign below.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tabular-nums">
                  <thead className="bg-zinc-950 text-zinc-400 uppercase text-[10px]">
                    <tr>
                      <th className="p-3.5">Campaign</th>
                      <th className="p-3.5">Budget/Day</th>
                      <th className="p-3.5">Spend</th>
                      <th className="p-3.5">Revenue</th>
                      <th className="p-3.5">CPC</th>
                      <th className="p-3.5">CTR</th>
                      <th className="p-3.5">ROAS</th>
                      <th className="p-3.5">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800">
                    {adCampaigns.map((c) => {
                      const cpc = c.clicks > 0 ? c.spendTotal / c.clicks : 0;
                      return (
                        <tr key={c.id} className="hover:bg-zinc-800/40">
                          <td className="p-3.5 font-medium text-white">{c.name}</td>
                          <td className="p-3.5 font-mono">${c.dailyBudget.toFixed(2)}</td>
                          <td className="p-3.5 font-mono">${c.spendTotal.toFixed(2)}</td>
                          <td className="p-3.5 font-mono text-emerald-400">${c.revenueTotal.toFixed(2)}</td>
                          <td className="p-3.5 font-mono">${cpc.toFixed(2)}</td>
                          <td className="p-3.5 font-mono">{c.ctr.toFixed(2)}%</td>
                          <td className="p-3.5 font-mono font-semibold text-white">{c.roas.toFixed(2)}x</td>
                          <td className="p-3.5 uppercase text-zinc-300">{c.status}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
            <h4 className="text-sm font-bold text-white">Draft &amp; Deploy Meta Ad Campaign</h4>
            {products.length === 0 ? (
              <p className="text-xs text-zinc-400">Import at least one product first to generate and deploy an ad campaign.</p>
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-5 gap-3 text-xs">
                  <div className="sm:col-span-2">
                    <label className="text-zinc-400 block mb-1">Target Product</label>
                    <select
                      value={adProductSelected?.id || ''}
                      onChange={(e) => setAdProdId(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-white"
                    >
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.title} (${p.dynamicPrice.toFixed(2)})
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="text-zinc-400 block mb-1">Placement</label>
                    <select
                      value={adPlatformSelected}
                      onChange={(e) => setAdPlatformSelected(e.target.value as typeof adPlatformSelected)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-white"
                    >
                      <option value="instagram_reels">Instagram Reels</option>
                      <option value="meta_facebook">Facebook Feed</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-zinc-400 block mb-1">Angle</label>
                    <select
                      value={adAngleSelected}
                      onChange={(e) => setAdAngleSelected(e.target.value)}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-white"
                    >
                      <option value="problem_solver">Problem-Agitate-Solve</option>
                      <option value="aesthetic_lifestyle">Aesthetic Lifestyle</option>
                      <option value="direct_value">Direct Value &amp; Spec</option>
                    </select>
                  </div>
                  <div>
                    <label className="text-zinc-400 block mb-1">Daily Budget ($)</label>
                    <input
                      type="number"
                      min={5}
                      value={adBudgetSelected}
                      onChange={(e) => setAdBudgetSelected(Number(e.target.value))}
                      className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-white font-mono"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  disabled={isGeneratingAd}
                  onClick={handleGenerateAdCopy}
                  className="w-full py-2.5 rounded-lg bg-zinc-800 hover:bg-zinc-700 border border-zinc-700 text-white font-semibold text-xs cursor-pointer"
                >
                  {isGeneratingAd ? 'Drafting Ad Copy & Storyboard...' : 'Generate Ad Copy & Storyboard with Gemini'}
                </button>

                {generatedAdResult && (
                  <div className="bg-zinc-950 border border-zinc-800 rounded-xl p-4 space-y-4 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-2">
                      <span className="font-bold text-white">{generatedAdResult.campaignName}</span>
                      <span className="font-mono text-zinc-400">Target CPA: ${generatedAdResult.targetCpa.toFixed(2)}</span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                      <div className="space-y-2">
                        <span className="text-zinc-400 uppercase text-[10px]">Opening Hooks</span>
                        {generatedAdResult.hooks.map((h, i) => (
                          <div key={i} className="p-2 rounded bg-zinc-900 border border-zinc-800 text-zinc-200">
                            {h}
                          </div>
                        ))}
                        <span className="text-zinc-400 uppercase text-[10px] block pt-1">Primary Copy</span>
                        <p className="p-2.5 rounded bg-zinc-900 border border-zinc-800 text-zinc-300 leading-relaxed">
                          {generatedAdResult.primaryCopy}
                        </p>
                      </div>
                      <div className="space-y-2">
                        <span className="text-zinc-400 uppercase text-[10px]">Video Storyboard</span>
                        {generatedAdResult.videoStoryboard.map((sc, i) => (
                          <div key={i} className="p-2 rounded bg-zinc-900 border border-zinc-800 text-zinc-300">
                            <span className="font-mono text-emerald-400 mr-1.5">[{sc.timestamp}]</span>
                            <strong className="text-white">{sc.visual}:</strong> {sc.audioCaption}
                          </div>
                        ))}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-zinc-800">
                      <div className="flex items-center gap-2">
                        <span className="text-zinc-400">Launch State:</span>
                        <select
                          value={launchStatus}
                          onChange={(e) => setLaunchStatus(e.target.value as 'PAUSED' | 'ACTIVE')}
                          className="bg-zinc-900 border border-zinc-800 rounded-lg px-2.5 py-1.5 text-white"
                        >
                          <option value="PAUSED">PAUSED (Safe Review)</option>
                          <option value="ACTIVE">ACTIVE (Live Spend)</option>
                        </select>
                      </div>
                      <button
                        type="button"
                        disabled={isDeployingMeta}
                        onClick={handleDeployToMeta}
                        className="px-5 py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
                      >
                        <Play className="w-3.5 h-3.5" />
                        <span>{isDeployingMeta ? 'Deploying to Meta API...' : 'Deploy Campaign to Meta v21.0'}</span>
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: ANALYTICS & MARKETING DATA PIPELINE */}
      {activeTab === 'analytics' && (
        <div className="space-y-6">
          {/* Live Telemetry KPIs */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
              <span className="text-[11px] text-zinc-400">Gross Merchandise Value</span>
              <div className="text-2xl font-bold font-mono text-white">${totalGmv.toFixed(2)}</div>
              <span className="text-[11px] text-zinc-400">
                {paidOrders.length} verified orders &middot; AOV ${avgOrderValue.toFixed(2)}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
              <span className="text-[11px] text-emerald-400">Net Realized Profit</span>
              <div className="text-2xl font-bold font-mono text-emerald-400">${totalNetProfit.toFixed(2)}</div>
              <span className="text-[11px] text-zinc-400">{blendedMargin.toFixed(1)}% blended margin</span>
            </div>
            <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
              <span className="text-[11px] text-zinc-400">Blended ROAS &amp; CPC</span>
              <div className="text-2xl font-bold font-mono text-white">{blendedRoas.toFixed(2)}x</div>
              <span className="text-[11px] text-zinc-400">
                CPC ${avgCpc.toFixed(2)} &middot; CTR {avgCtr.toFixed(2)}% &middot; CPA ${avgCpa.toFixed(2)}
              </span>
            </div>
            <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 space-y-1">
              <span className="text-[11px] text-zinc-400">VIP Club Recurring MRR</span>
              <div className="text-2xl font-bold font-mono text-white">${vipClubMrr.toFixed(2)}/mo</div>
              <span className="text-[11px] text-zinc-400">{vipClubSubscribers} active Stripe subscriptions</span>
            </div>
          </div>

          {/* Marketing Performance Visualization */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex items-center justify-between border-b border-zinc-800 pb-3">
              <div>
                <h3 className="text-sm font-bold text-white">Marketing Performance Pipeline (Campaign Spend vs. Revenue)</h3>
                <p className="text-xs text-zinc-400">Computed directly from synced Meta Insights &amp; verified checkout revenue.</p>
              </div>
              <span className="text-xs font-mono text-zinc-400 tabular-nums">
                {totalImpressions.toLocaleString()} Impr &middot; {totalClicks.toLocaleString()} Clicks
              </span>
            </div>

            {adCampaigns.length === 0 ? (
              <div className="py-8 text-center text-xs text-zinc-400">
                Deploy and sync Meta ad campaigns to visualize live ROAS, CPC, and revenue attribution bars.
              </div>
            ) : (
              <div className="space-y-3">
                {adCampaigns.map((camp) => {
                  const maxVal = Math.max(...adCampaigns.map((c) => Math.max(c.revenueTotal, c.spendTotal, 100)));
                  const spendPct = Math.min(100, (camp.spendTotal / maxVal) * 100);
                  const revPct = Math.min(100, (camp.revenueTotal / maxVal) * 100);
                  const cpc = camp.clicks > 0 ? camp.spendTotal / camp.clicks : 0;
                  return (
                    <div key={camp.id} className="space-y-1.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-medium text-white">{camp.name}</span>
                        <span className="font-mono text-zinc-400 tabular-nums">
                          Spend ${camp.spendTotal.toFixed(2)} &middot; Rev ${camp.revenueTotal.toFixed(2)} &middot; CPC ${cpc.toFixed(2)} &middot; ROAS {camp.roas.toFixed(2)}x
                        </span>
                      </div>
                      <div className="space-y-1">
                        <div className="h-2 rounded bg-zinc-950 overflow-hidden">
                          <div className="h-full bg-emerald-500" style={{ width: `${revPct}%` }} />
                        </div>
                        <div className="h-1.5 rounded bg-zinc-950 overflow-hidden">
                          <div className="h-full bg-zinc-500" style={{ width: `${spendPct}%` }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Budget & Scale Scenario Calculator */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-800 pb-3">
              <div>
                <h4 className="text-sm font-bold text-white flex items-center gap-2">
                  <Sliders className="w-4 h-4 text-emerald-400" />
                  <span>Budget &amp; Scale Scenario Calculator (Planning Estimate Only)</span>
                </h4>
                <p className="text-xs text-zinc-400">Forecast monthly net margin under custom traffic and ad-spend assumptions.</p>
              </div>
              <div className="text-right tabular-nums">
                <span className="text-[11px] text-zinc-400 block">Scenario Net Profit</span>
                <span className="text-xl font-bold font-mono text-emerald-400">
                  ${Math.round(simProjectedNet).toLocaleString()}/mo
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-4 text-xs tabular-nums">
              <label className="space-y-1 block">
                <span className="text-zinc-400 flex justify-between">
                  <span>Monthly Visitors</span>
                  <strong className="font-mono text-white">{simTraffic.toLocaleString()}</strong>
                </span>
                <input
                  type="range"
                  min={2000}
                  max={200000}
                  step={2000}
                  value={simTraffic}
                  onChange={(e) => setSimTraffic(Number(e.target.value))}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-zinc-400 flex justify-between">
                  <span>Conv. Rate</span>
                  <strong className="font-mono text-white">{simConvRate}%</strong>
                </span>
                <input
                  type="range"
                  min={0.5}
                  max={6.0}
                  step={0.1}
                  value={simConvRate}
                  onChange={(e) => setSimConvRate(Number(e.target.value))}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-zinc-400 flex justify-between">
                  <span>Target AOV</span>
                  <strong className="font-mono text-white">${simAov.toFixed(0)}</strong>
                </span>
                <input
                  type="range"
                  min={25}
                  max={150}
                  step={2}
                  value={simAov}
                  onChange={(e) => setSimAov(Number(e.target.value))}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </label>
              <label className="space-y-1 block">
                <span className="text-zinc-400 flex justify-between">
                  <span>Ad Spend % Rev</span>
                  <strong className="font-mono text-white">{simAdSpendPercent}%</strong>
                </span>
                <input
                  type="range"
                  min={10}
                  max={45}
                  step={1}
                  value={simAdSpendPercent}
                  onChange={(e) => setSimAdSpendPercent(Number(e.target.value))}
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </label>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: RESEND EMAIL AUTOMATION TRIGGERS */}
      {activeTab === 'emails' && (
        <div className="space-y-6">
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-base font-bold text-white">Event-Driven Email Marketing Triggers (Resend)</h3>
              <p className="text-xs text-zinc-400 mt-0.5">
                Order confirmations fire automatically upon Stripe/PayPal payment capture. Trigger abandoned-cart recovery emails below.
              </p>
            </div>
            <button
              type="button"
              disabled={isSendingRecovery}
              onClick={handleRecoverAbandonedCarts}
              className="px-4 py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs cursor-pointer flex items-center gap-1.5 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>{isSendingRecovery ? 'Dispatching...' : 'Send Abandoned Cart Recovery'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Abandoned Carts Queue */}
            <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3">
              <h4 className="text-sm font-bold text-white">Captured Checkout Carts ({abandonedCarts.length})</h4>
              {abandonedCarts.length === 0 ? (
                <p className="text-xs text-zinc-400">No abandoned carts captured yet.</p>
              ) : (
                <div className="divide-y divide-zinc-800 text-xs">
                  {abandonedCarts.slice(0, 10).map((cart) => (
                    <div key={cart.id} className="py-2.5 flex items-center justify-between gap-2">
                      <div>
                        <div className="font-medium text-white">{cart.customerEmail}</div>
                        <div className="text-zinc-400 text-[11px]">{cart.itemsSummary}</div>
                      </div>
                      <div className="text-right font-mono tabular-nums">
                        <div className="text-white">${cart.cartTotal.toFixed(2)}</div>
                        <div className={cart.recovered ? 'text-emerald-400' : cart.recoverySent ? 'text-zinc-300' : 'text-amber-400'}>
                          {cart.recovered ? 'Recovered' : cart.recoverySent ? 'Email Sent' : 'Pending'}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              {emailFlows.length > 0 && (
                <div className="pt-3 border-t border-zinc-800 space-y-2">
                  <span className="text-[11px] uppercase text-zinc-400 block">Lifecycle Flow Stats</span>
                  {emailFlows.map((flow) => (
                    <div key={flow.id} className="p-2.5 rounded-lg bg-zinc-950 border border-zinc-800 flex items-center justify-between text-xs">
                      <span className="text-white font-medium">{flow.flowName}</span>
                      <span className="font-mono text-emerald-400 tabular-nums">{flow.sentCount} sent</span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Resend Composer */}
            <form onSubmit={handleSendTestEmail} className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-3 text-xs">
              <div className="flex items-center justify-between">
                <h4 className="text-sm font-bold text-white">Send Campaign / Test Email via Resend</h4>
                <button
                  type="button"
                  disabled={isGeneratingEmail}
                  onClick={handleGenerateEmailCopy}
                  className="px-2.5 py-1 rounded bg-zinc-800 hover:bg-zinc-700 text-emerald-400 cursor-pointer"
                >
                  {isGeneratingEmail ? 'Drafting...' : 'AI Draft Copy'}
                </button>
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">Recipient Email</label>
                <input
                  type="email"
                  required
                  value={testEmailTo}
                  onChange={(e) => setTestEmailTo(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">Subject</label>
                <input
                  type="text"
                  required
                  value={testEmailSubject}
                  onChange={(e) => setTestEmailSubject(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-white"
                />
              </div>
              <div>
                <label className="text-zinc-400 block mb-1">HTML Content</label>
                <textarea
                  rows={4}
                  required
                  value={testEmailBody}
                  onChange={(e) => setTestEmailBody(e.target.value)}
                  className="w-full bg-zinc-950 border border-zinc-800 rounded-lg px-3 py-2 text-white font-mono"
                />
              </div>
              <button
                type="submit"
                disabled={isSendingTestEmail}
                className="w-full py-2.5 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold cursor-pointer disabled:opacity-50"
              >
                {isSendingTestEmail ? 'Sending via Resend...' : 'Send Transactional Email'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* TAB 7: SYSTEM ARCHITECTURE BLUEPRINT & WORKSPACE HUB */}
      {activeTab === 'blueprint' && (
        <div className="space-y-6">
          {/* Integration Readiness Matrix */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-white flex items-center gap-2">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" />
                  <span>Production Environment &amp; Secrets Readiness</span>
                </h3>
                <p className="text-xs text-zinc-400 mt-0.5">
                  Configure missing server keys under AI Studio <strong>Settings &gt; Secrets</strong>. Secrets are never stored in browser code.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5 text-xs">
              {[
                { key: 'gemini', label: 'Gemini AI', ready: integrationsStatus?.gemini },
                { key: 'stripe', label: 'Stripe API', ready: integrationsStatus?.stripe },
                { key: 'stripeWebhook', label: 'Stripe Webhook', ready: integrationsStatus?.stripeWebhook },
                { key: 'paypal', label: 'PayPal v2', ready: integrationsStatus?.paypal },
                { key: 'cjDropshipping', label: 'CJ Dropshipping', ready: integrationsStatus?.cjDropshipping },
                { key: 'metaAds', label: 'Meta Ads v21', ready: integrationsStatus?.metaAds },
                { key: 'resend', label: 'Resend Email', ready: integrationsStatus?.resend },
              ].map((item) => (
                <div key={item.key} className="p-3 rounded-lg bg-zinc-950 border border-zinc-800 space-y-1">
                  <div className="font-medium text-white truncate">{item.label}</div>
                  <div className={item.ready ? 'text-emerald-400 font-mono text-[11px]' : 'text-amber-400 font-mono text-[11px]'}>
                    {item.ready ? 'Configured' : 'Needs Secret'}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Technical Architecture Blueprint */}
          <div className="bg-zinc-900 border border-zinc-800 rounded-xl p-5 space-y-4">
            <h3 className="text-base font-bold text-white">Automated Dropshipping Technical Architecture Blueprint</h3>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
              <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                <span className="font-mono text-emerald-400 text-[11px]">01 &middot; SUPPLIER SYNC &amp; COST PRICING</span>
                <h4 className="font-semibold text-white text-sm">Real-Time Stock &amp; COGS Elasticity</h4>
                <ul className="space-y-1.5 text-zinc-400 leading-relaxed">
                  <li>&bull; Auth token cached in `/system/cjAuth` (`CJ_API_KEY`).</li>
                  <li>&bull; `/api/suppliers/cj/sync` polls `queryCjProductDetail` &amp; `queryByVid` for live stock and COGS changes.</li>
                  <li>&bull; Enforces `minPriceFloor = COGS × 2.15`, re-adjusts retail price on cost delta &ge; $0.25, and applies +7% scarcity bump when stock &le; 10.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                <span className="font-mono text-emerald-400 text-[11px]">02 &middot; ORDER STATE MACHINE</span>
                <h4 className="font-semibold text-white text-sm">Verified Checkout &rarr; Fulfillment</h4>
                <ul className="space-y-1.5 text-zinc-400 leading-relaxed">
                  <li>&bull; Server computes cart totals &amp; promo discounts against Firestore `products` &amp; `promoCodes`.</li>
                  <li>&bull; Stripe webhook (`constructEvent`) or PayPal v2 server capture triggers `finalizePaidOrder`.</li>
                  <li>&bull; Atomic Firestore transaction decrements stock, dispatches CJ `createOrderV3`, marks cart recovered, and fires Resend receipt.</li>
                </ul>
              </div>

              <div className="p-4 rounded-xl bg-zinc-950 border border-zinc-800 space-y-2">
                <span className="font-mono text-emerald-400 text-[11px]">03 &middot; MARKETING &amp; EMAIL PIPELINE</span>
                <h4 className="font-semibold text-white text-sm">ROAS/CPC Telemetry &amp; Lifecycle Loops</h4>
                <ul className="space-y-1.5 text-zinc-400 leading-relaxed">
                  <li>&bull; Meta ODAX v21 (`OUTCOME_SALES`) campaigns report `spend`, `clicks`, `CPC`, `CTR`, and `ROAS` to Firestore `campaigns`.</li>
                  <li>&bull; Autopilot scales daily budget +20% when ROAS &ge; 3.5x and pauses adsets if CPA &gt; target CPA.</li>
                  <li>&bull; Checkout blur snapshots `abandonedCarts` for Resend recovery triggers.</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Google Workspace Operations */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 space-y-3 flex flex-col justify-between">
              <div className="space-y-1">
                <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
                <h4 className="text-sm font-semibold text-white">Google Sheets Ledger</h4>
                <p className="text-xs text-zinc-400">Export verified orders, net profit, and tracking IDs.</p>
              </div>
              <button
                type="button"
                onClick={() => promptWorkspaceAction('sheets_export')}
                className="w-full py-2 rounded-lg bg-emerald-500 hover:bg-emerald-400 text-zinc-950 font-semibold text-xs cursor-pointer"
              >
                Export to Sheets
              </button>
            </div>

            <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 space-y-3 flex flex-col justify-between">
              <div className="space-y-1">
                <Mail className="w-5 h-5 text-emerald-400" />
                <h4 className="text-sm font-semibold text-white">Gmail Dispatch Digest</h4>
                <p className="text-xs text-zinc-400">Send fulfillment batch summary via connected Gmail.</p>
              </div>
              <button
                type="button"
                onClick={() => promptWorkspaceAction('gmail_po')}
                className="w-full py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-medium text-xs cursor-pointer border border-zinc-700"
              >
                Send Digest via Gmail
              </button>
            </div>

            <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 space-y-3 flex flex-col justify-between">
              <div className="space-y-1">
                <Calendar className="w-5 h-5 text-emerald-400" />
                <h4 className="text-sm font-semibold text-white">Calendar ROAS Audit</h4>
                <p className="text-xs text-zinc-400">Schedule an operations scaling review reminder.</p>
              </div>
              <button
                type="button"
                onClick={() => promptWorkspaceAction('calendar_audit')}
                className="w-full py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-medium text-xs cursor-pointer border border-zinc-700"
              >
                Schedule on Calendar
              </button>
            </div>

            <div className="p-4 rounded-xl bg-zinc-900 border border-zinc-800 space-y-3 flex flex-col justify-between">
              <div className="space-y-1">
                <FileText className="w-5 h-5 text-emerald-400" />
                <h4 className="text-sm font-semibold text-white">Google Docs Blueprint</h4>
                <p className="text-xs text-zinc-400">Generate architecture &amp; SOP doc in Google Drive.</p>
              </div>
              <button
                type="button"
                onClick={() => promptWorkspaceAction('docs_playbook')}
                className="w-full py-2 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-white font-medium text-xs cursor-pointer border border-zinc-700"
              >
                Create Doc Playbook
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mandatory User Confirmation Modal for Google Workspace Actions */}
      <WorkspaceConfirmationModal
        isOpen={workspaceModalOpen}
        title={
          workspaceActionType === 'sheets_export'
            ? 'Export Live Orders to Google Sheets?'
            : workspaceActionType === 'gmail_po'
            ? 'Send Fulfillment Digest via Gmail?'
            : workspaceActionType === 'calendar_audit'
            ? 'Schedule Operations Audit on Google Calendar?'
            : 'Create Architecture Playbook in Google Docs?'
        }
        description={
          workspaceActionType === 'sheets_export'
            ? 'Creates a new Google Sheet in your Drive with verified order rows, Stripe/PayPal references, and net profit.'
            : workspaceActionType === 'gmail_po'
            ? 'Sends an operations summary email through your connected Gmail account (murnermitchell@gmail.com).'
            : workspaceActionType === 'calendar_audit'
            ? 'Adds an operations review event to your primary Google Calendar scheduled 1 hour from now.'
            : 'Creates an editable Google Doc containing your live system architecture and pricing rules.'
        }
        details={[
          'Authorized with Google Workspace OAuth Bearer Token',
          'Direct encrypted transfer between browser and Google Workspace APIs',
          'You retain full ownership in your Google Drive',
        ]}
        actionLabel="Confirm & Execute"
        onConfirm={executeWorkspaceConfirmedAction}
        onCancel={() => setWorkspaceModalOpen(false)}
        isProcessing={workspaceProcessing}
      />
    </div>
  );
}
