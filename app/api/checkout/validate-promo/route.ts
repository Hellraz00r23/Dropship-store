import { NextRequest, NextResponse } from 'next/server';
import { getAdminDb } from '@/lib/firebase-admin';

export async function POST(req: NextRequest) {
  try {
    const { code } = await req.json();
    if (!code || typeof code !== 'string') {
      return NextResponse.json({ valid: false, error: 'Promo code is required.' }, { status: 400 });
    }

    const normalized = code.trim().toUpperCase().slice(0, 32);
    const db = getAdminDb();
    const snap = await db
      .collection('promoCodes')
      .where('code', '==', normalized)
      .where('active', '==', true)
      .limit(1)
      .get();

    if (snap.empty) {
      return NextResponse.json({ valid: false, error: 'Promo code is invalid or expired.' });
    }

    const promo = snap.docs[0].data() as { code: string; discountPercent: number };
    return NextResponse.json({
      valid: true,
      code: promo.code,
      discountPercent: Number(promo.discountPercent) || 0,
    });
  } catch (err) {
    console.error('Promo validation error:', err);
    return NextResponse.json(
      { valid: false, error: 'Unable to validate promo code right now.' },
      { status: 500 }
    );
  }
}
