import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest, getAdminDb } from '@/lib/firebase-admin';
import { AdCampaign } from '@/lib/types';

const META_GRAPH_BASE = 'https://graph.facebook.com/v21.0';

export async function POST(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (!authCheck.ok) {
    return NextResponse.json({ success: false, error: authCheck.error }, { status: authCheck.status });
  }

  const accessToken = process.env.META_ACCESS_TOKEN?.trim();
  const adAccountIdRaw = process.env.META_AD_ACCOUNT_ID?.trim();
  const pageId = process.env.META_PAGE_ID?.trim();

  if (!accessToken || !adAccountIdRaw || !pageId) {
    return NextResponse.json(
      {
        success: false,
        needsConfiguration: true,
        error: 'META_ACCESS_TOKEN, META_AD_ACCOUNT_ID, and META_PAGE_ID must be configured in Settings > Secrets.',
      },
      { status: 412 }
    );
  }

  const adAccountId = adAccountIdRaw.startsWith('act_') ? adAccountIdRaw : `act_${adAccountIdRaw}`;

  try {
    const body = await req.json();
    const {
      campaignName,
      productId,
      productTitle,
      platform,
      dailyBudget,
      targetCpa,
      targetAudience,
      hookCopy,
      primaryCopy,
      headline,
      ctaText,
      creativeAssetUrl,
      launchStatus = 'PAUSED', // Safe default unless user explicitly sets ACTIVE
    } = body;

    const appUrl = req.headers.get('origin') || process.env.APP_URL || 'https://apexdrop.store';
    const destinationUrl = `${appUrl}/?product=${encodeURIComponent(String(productId || ''))}`;

    // 1. Create Meta ODAX Campaign
    const campForm = new URLSearchParams({
      name: String(campaignName || `ApexDrop - ${productTitle}`),
      objective: 'OUTCOME_SALES',
      status: launchStatus === 'ACTIVE' ? 'ACTIVE' : 'PAUSED',
      special_ad_categories: JSON.stringify([]),
      access_token: accessToken,
    });

    const campRes = await fetch(`${META_GRAPH_BASE}/${adAccountId}/campaigns`, {
      method: 'POST',
      body: campForm,
    });
    const campJson = await campRes.json();
    if (!campRes.ok || !campJson.id) {
      throw new Error(campJson?.error?.message || 'Meta campaign creation failed.');
    }

    // 2. Create Ad Set (daily budget in cents)
    const dailyBudgetCents = Math.max(500, Math.round(Number(dailyBudget || 50) * 100));
    const adsetForm = new URLSearchParams({
      name: `${campaignName || productTitle} - Broad US AdSet`,
      campaign_id: campJson.id,
      daily_budget: String(dailyBudgetCents),
      billing_event: 'IMPRESSIONS',
      optimization_goal: 'LINK_CLICKS',
      targeting: JSON.stringify({
        geo_locations: { countries: ['US'] },
        age_min: 21,
        age_max: 65,
      }),
      status: launchStatus === 'ACTIVE' ? 'ACTIVE' : 'PAUSED',
      access_token: accessToken,
    });

    const adsetRes = await fetch(`${META_GRAPH_BASE}/${adAccountId}/adsets`, {
      method: 'POST',
      body: adsetForm,
    });
    const adsetJson = await adsetRes.json();
    if (!adsetRes.ok || !adsetJson.id) {
      throw new Error(adsetJson?.error?.message || 'Meta ad set creation failed.');
    }

    // 3. Create Ad Creative
    const creativeForm = new URLSearchParams({
      name: `${productTitle} Creative`,
      object_story_spec: JSON.stringify({
        page_id: pageId,
        link_data: {
          link: destinationUrl,
          message: `${hookCopy || ''}\n\n${primaryCopy || ''}`.trim(),
          name: headline || productTitle,
          picture: creativeAssetUrl && String(creativeAssetUrl).startsWith('http') ? creativeAssetUrl : undefined,
          call_to_action: {
            type: 'SHOP_NOW',
            value: { link: destinationUrl },
          },
        },
      }),
      access_token: accessToken,
    });

    const creativeRes = await fetch(`${META_GRAPH_BASE}/${adAccountId}/adcreatives`, {
      method: 'POST',
      body: creativeForm,
    });
    const creativeJson = await creativeRes.json();
    if (!creativeRes.ok || !creativeJson.id) {
      throw new Error(creativeJson?.error?.message || 'Meta ad creative creation failed.');
    }

    // 4. Create Ad
    const adForm = new URLSearchParams({
      name: `${productTitle} - Primary Ad`,
      adset_id: adsetJson.id,
      creative: JSON.stringify({ creative_id: creativeJson.id }),
      status: launchStatus === 'ACTIVE' ? 'ACTIVE' : 'PAUSED',
      access_token: accessToken,
    });

    const adRes = await fetch(`${META_GRAPH_BASE}/${adAccountId}/ads`, {
      method: 'POST',
      body: adForm,
    });
    const adJson = await adRes.json();
    if (!adRes.ok || !adJson.id) {
      throw new Error(adJson?.error?.message || 'Meta ad creation failed.');
    }

    // Persist real Meta Campaign record to Firestore
    const docId = `meta-${campJson.id}`;
    const newCampaign: AdCampaign = {
      id: docId,
      metaCampaignId: campJson.id,
      metaAdsetId: adsetJson.id,
      metaAdId: adJson.id,
      name: String(campaignName || productTitle),
      platform: platform || 'instagram_reels',
      productId: String(productId || ''),
      productTitle: String(productTitle || ''),
      status: launchStatus === 'ACTIVE' ? 'active' : 'paused',
      dailyBudget: Number(dailyBudget || 50),
      spendTotal: 0,
      revenueTotal: 0,
      roas: 0,
      cpa: 0,
      targetCpa: Number(targetCpa || 18),
      ctr: 0,
      clicks: 0,
      conversions: 0,
      impressions: 0,
      targetAudience: String(targetAudience || 'US 21-65 Broad'),
      hookCopy: String(hookCopy || ''),
      primaryCopy: String(primaryCopy || ''),
      headline: String(headline || ''),
      cta: String(ctaText || 'Shop Now'),
      creativeAssetUrl: String(creativeAssetUrl || ''),
      aiOptimizationNotes: `Deployed to Meta Marketing API v21.0 (Campaign ${campJson.id}).`,
      lastOptimizedAt: new Date().toISOString(),
    };

    const db = getAdminDb();
    await db.collection('campaigns').doc(docId).set(newCampaign);

    return NextResponse.json({ success: true, campaign: newCampaign });
  } catch (err) {
    console.error('Meta campaign deploy error:', err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Meta Ads deployment failed.' },
      { status: 500 }
    );
  }
}
