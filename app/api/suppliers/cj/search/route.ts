import { NextRequest, NextResponse } from 'next/server';
import { verifyAdminRequest } from '@/lib/firebase-admin';
import { searchCjProducts, CjConfigError } from '@/lib/cj';

export async function POST(req: NextRequest) {
  const authCheck = await verifyAdminRequest(req);
  if (!authCheck.ok) {
    return NextResponse.json({ success: false, error: authCheck.error }, { status: authCheck.status });
  }

  try {
    const { keyword, page, size, maxPrice } = await req.json();
    const products = await searchCjProducts({
      keyword: typeof keyword === 'string' ? keyword : undefined,
      page: Number(page) || 1,
      size: Number(size) || 12,
      maxPrice: maxPrice ? Number(maxPrice) : undefined,
    });

    return NextResponse.json({ success: true, products });
  } catch (err) {
    if (err instanceof CjConfigError) {
      return NextResponse.json(
        { success: false, needsConfiguration: true, error: err.message },
        { status: 412 }
      );
    }
    return NextResponse.json(
      { success: false, error: err instanceof Error ? err.message : 'CJ search error.' },
      { status: 500 }
    );
  }
}
