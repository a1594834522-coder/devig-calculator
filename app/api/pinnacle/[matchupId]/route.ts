import { NextRequest, NextResponse } from 'next/server';
import { fetchStructuredPinnacleMarketsDirect } from '../../../../lib/pinnacle';

export const dynamic = 'force-dynamic';

export async function GET(
  req: NextRequest,
  context: { params: { matchupId: string } }
): Promise<NextResponse> {
  try {
    const rawId = String(context.params?.matchupId ?? '').trim();
    const matchupId = Number(rawId);
    if (!Number.isFinite(matchupId) || matchupId <= 0) {
      return NextResponse.json({ error: 'invalid matchupId' }, { status: 400 });
    }

    const url = new URL(req.url);
    const precisionRaw = url.searchParams.get('precision');
    const precision = precisionRaw ? Number(precisionRaw) : 6;

    const out = await fetchStructuredPinnacleMarketsDirect(matchupId, Number.isFinite(precision) ? precision : 6);
    return NextResponse.json(out, { status: 200 });
  } catch (e) {
    const msg = e instanceof Error ? e.message : 'unexpected server error';
    return NextResponse.json({ error: msg }, { status: 502 });
  }
}
