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
  if (!accessToken || !adAccountIdRaw) {
    return NextResponse.json(
      {
        success: false,
        needsConfiguration: true,
        error: 'META_ACCESS_TOKEN and META_AD_ACCOUNT_ID are not configured in Settings > Secrets.',
      },
      { status: 412 }
    );
  }

  const adAccountId = adAccountIdRaw.startsWith('act_') ? adAccountIdRaw : `act_${adAccountIdRaw}`;

  try {
    const qs = new URLSearchParams({
      level: 'campaign',
      fields: 'campaign_id,campaign_name,impressions,clicks,spend,ctr,actions,action_values',
      date_preset: 'last_7d',
      access_token: accessToken,
    });

    const res = await fetch(`${META_GRAPH_BASE}/${adAccountId}/insights?${qs.toString()}`);
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json?.error?.message || 'Meta insights pull failed.');
    }

    const rows = Array.isArray(json.data) ? json.data : [];
    const db = getAdminDb();
    let updatedCount = 0;

    for (const row of rows) {
      const metaCampaignId = String(row.campaign_id || '');
      if (!metaCampaignId) continue;

      const spend = Number(row.spend || 0);
      const impressions = Number(row.impressions || 0);
      const clicks = Number(row.clicks || 0);
      const ctr = Number(row.ctr || 0);

      const purchaseAction = Array.isArray(row.actions)
        ? row.actions.find((a: { action_type: string; value: string }) => a.action_type === 'purchase')
        : null;
      const purchaseValue = Array.isArray(row.action_values)
        ? row.action_values.find((a: { action_type: string; value: string }) => a.action_type === 'purchase')
        : null;

      const conversions = Number(purchaseAction?.value || 0);
      const revenueTotal = Number(purchaseValue?.value || 0);
      const roas = spend > 0 ? Number((revenueTotal / spend).toFixed(2)) : 0;
      const cpa = conversions > 0 ? Number((spend / conversions).toFixed(2)) : 0;

      const snap = await db
        .collection('campaigns')
        .where('metaCampaignId', '==', metaCampaignId)
        .limit(1)
        .get();

      if (!snap.empty) {
        const docRef = snap.docs[0].ref;
        const camp = snap.docs[0].data() as AdCampaign;
        let notes = `Synced live Meta Insights (${impressions} impr, $${spend.toFixed(2)} spend).`;
        let nextStatus = camp.status;
        let nextBudget = camp.dailyBudget;

        // Autopilot optimization against real spend/ROAS
        if (roas >= 3.5 && spend >= 20 && camp.metaAdsetId) {
          nextBudget = Number((camp.dailyBudget * 1.2).toFixed(2));
          const scaleForm = new URLSearchParams({
            daily_budget: String(Math.round(nextBudget * 100)),
            access_token: accessToken,
          });
          await fetch(`${META_GRAPH_BASE}/${camp.metaAdsetId}`, { method: 'POST', body: scaleForm });
          nextStatus = 'scaling';
          notes = `Autopilot scaled AdSet budget +20% to $${nextBudget}/day (ROAS ${roas}x).`;
        } else if (spend > camp.targetCpa * 2 && conversions === 0 && camp.metaCampaignId) {
          const pauseForm = new URLSearchParams({
            status: 'PAUSED',
            access_token: accessToken,
          });
          await fetch(`${META_GRAPH_BASE}/${camp.metaCampaignId}`, { method: 'POST', body: pauseForm });
          nextStatus = 'paused';
          notes = `Autopilot paused campaign: spent $${spend.toFixed(2)} with 0 conversions.`;
        }

        await docRef.update({
          spendTotal: spend,
          revenueTotal,
          roas,
          cpa,
          ctr,
          clicks,
          conversions,
          impressions,
          status: nextStatus,
          dailyBudget: nextBudget,
          aiOptimizationNotes: notes,
          lastOptimizedAt: new Date().toISOString(),
        });
        updatedCount += 1;
      }
    }

    return NextResponse.json({
      success: true,
      syncedCampaigns: updatedCount,
      insightsRows: rows.length,
    });
  } catch (err) {
    console.error('Meta insights sync error:', err);
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'Meta insights sync failed.' },
      { status: 500 }
    );
  }
}
