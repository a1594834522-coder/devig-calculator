import { buildDevigResult } from './devig';

const PINNACLE_BASE = 'https://guest.api.arcadia.pinnacle.com/0.1';

export type PinnaclePrice = {
  designation?: string;
  participantId?: number;
  points?: number;
  price: number;
};

export type PinnacleStraightMarket = {
  matchupId: number;
  key: string;
  type: string;
  period: number;
  cutoffAt?: string;
  isAlternate?: boolean | null;
  side?: string;
  prices: PinnaclePrice[];
};

export type PinnacleParticipant = {
  id: number;
  name: string;
};

export type PinnacleRelatedMatchup = {
  id: number;
  parentId?: number | null;
  type?: string;
  units?: string;
  league?: {
    id?: number;
    name?: string;
  };
  special?: {
    category?: string;
    description?: string;
  };
  participants?: PinnacleParticipant[];
};

export type StructuredOutcome = {
  label: string;
  american: number;
  decimal: number;
  shin_prob: number;
  power_prob: number;
  shin_fair_odds: number;
  power_fair_odds: number;
};

export type StructuredMarket = {
  id: string;
  matchupId: number;
  period: number;
  key: string;
  type: string;
  scope: 'main' | 'related' | 'special';
  isAlternate: boolean;
  cutoffAt: string | null;
  title: string;
  overround: number;
  outcomes: StructuredOutcome[];
};

export type StructuredPinnacleResponse = {
  matchupId: number;
  fetchedAt: string;
  counts: {
    total: number;
    main: number;
    related: number;
    special: number;
    byType: Record<string, number>;
  };
  markets: StructuredMarket[];
};

const ARC_HEADERS: Record<string, string> = {
  Accept: 'application/json, text/plain, */*',
  'User-Agent': 'Mozilla/5.0 (compatible; DevigCalculator/1.0; +https://vercel.com)'
};

export function americanToDecimal(american: number): number {
  if (!Number.isFinite(american) || american === 0) {
    throw new Error(`invalid american odd: ${american}`);
  }
  if (american > 0) {
    return 1 + american / 100;
  }
  return 1 + 100 / Math.abs(american);
}

function dedupeLabels(labels: string[]): string[] {
  const seen = new Map<string, number>();
  return labels.map((label) => {
    const base = label.trim() || 'outcome';
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    if (n === 1) {
      return base;
    }
    return `${base} #${n}`;
  });
}

function buildParticipantNameMap(related: PinnacleRelatedMatchup[]): Map<number, string> {
  const out = new Map<number, string>();
  for (const m of related) {
    for (const p of m.participants ?? []) {
      if (Number.isFinite(p.id) && p.name) {
        out.set(p.id, p.name);
      }
    }
  }
  return out;
}

function marketTitle(m: PinnacleStraightMarket, relatedMeta: PinnacleRelatedMatchup | undefined): string {
  if (relatedMeta?.special?.description) {
    const cat = relatedMeta.special.category ? `${relatedMeta.special.category}: ` : 'Special: ';
    return `${cat}${relatedMeta.special.description}`;
  }
  if (m.type === 'moneyline') {
    return m.period === 0 ? 'Moneyline (Full Time)' : 'Moneyline (1st Half)';
  }
  if (m.type === 'spread') {
    return m.period === 0 ? 'Spread (Full Time)' : 'Spread (1st Half)';
  }
  if (m.type === 'total') {
    return m.period === 0 ? 'Total (Full Time)' : 'Total (1st Half)';
  }
  if (m.type === 'team_total') {
    const side = m.side ? ` ${m.side}` : '';
    return `Team Total${side}`;
  }
  return `${m.type} (period ${m.period})`;
}

function inferScope(matchupId: number, rootMatchupId: number, relatedMeta: PinnacleRelatedMatchup | undefined): 'main' | 'related' | 'special' {
  if (matchupId === rootMatchupId) {
    return 'main';
  }
  if ((relatedMeta?.type || '').toLowerCase() === 'special') {
    return 'special';
  }
  return 'related';
}

function priceLabel(m: PinnacleStraightMarket, p: PinnaclePrice, participantMap: Map<number, string>): string {
  if (Number.isFinite(p.participantId)) {
    return participantMap.get(Number(p.participantId)) ?? `participant_${p.participantId}`;
  }

  const designation = String(p.designation ?? 'outcome').trim();
  const hasPoints = Number.isFinite(p.points);

  if (m.type === 'team_total') {
    const team = String(m.side ?? 'team').trim();
    return hasPoints ? `${team} ${designation} ${p.points}` : `${team} ${designation}`;
  }

  return hasPoints ? `${designation} ${p.points}` : designation;
}

function toStructuredMarket(
  m: PinnacleStraightMarket,
  rootMatchupId: number,
  relatedMeta: PinnacleRelatedMatchup | undefined,
  participantMap: Map<number, string>,
  precision: number
): StructuredMarket | null {
  const validPrices = (m.prices ?? []).filter((x) => Number.isFinite(x?.price));
  if (validPrices.length < 2) {
    return null;
  }

  const labels = dedupeLabels(validPrices.map((p) => priceLabel(m, p, participantMap)));
  const decimalOdds = validPrices.map((p) => americanToDecimal(Number(p.price)));
  const devig = buildDevigResult({ odds: decimalOdds, labels, precision });

  const outcomes: StructuredOutcome[] = validPrices.map((p, idx) => ({
    label: labels[idx],
    american: Number(p.price),
    decimal: devig.input.odds[idx],
    shin_prob: devig.shin.rows[idx].prob,
    power_prob: devig.power.rows[idx].prob,
    shin_fair_odds: devig.shin.rows[idx].fair_odds,
    power_fair_odds: devig.power.rows[idx].fair_odds
  }));

  return {
    id: `${m.matchupId}|${m.key}|${m.period}|${m.type}`,
    matchupId: m.matchupId,
    period: m.period,
    key: m.key,
    type: m.type,
    scope: inferScope(m.matchupId, rootMatchupId, relatedMeta),
    isAlternate: Boolean(m.isAlternate),
    cutoffAt: m.cutoffAt ?? null,
    title: marketTitle(m, relatedMeta),
    overround: devig.input.overround,
    outcomes
  };
}

export function buildStructuredPinnacleMarkets(args: {
  matchupId: number;
  straightMarkets: PinnacleStraightMarket[];
  relatedMatchups: PinnacleRelatedMatchup[];
  precision?: number;
}): StructuredPinnacleResponse {
  const precision = Number.isInteger(args.precision) ? Number(args.precision) : 6;
  const relatedMap = new Map<number, PinnacleRelatedMatchup>(
    (args.relatedMatchups ?? []).map((x) => [Number(x.id), x])
  );
  const participantMap = buildParticipantNameMap(args.relatedMatchups ?? []);

  const markets = (args.straightMarkets ?? [])
    .map((m) =>
      toStructuredMarket(
        m,
        args.matchupId,
        relatedMap.get(Number(m.matchupId)),
        participantMap,
        precision
      )
    )
    .filter((m): m is StructuredMarket => m !== null)
    .sort((a, b) => {
      const scopeRank = { main: 0, related: 1, special: 2 };
      const dr = scopeRank[a.scope] - scopeRank[b.scope];
      if (dr !== 0) return dr;
      if (a.period !== b.period) return a.period - b.period;
      if (a.type !== b.type) return a.type.localeCompare(b.type);
      return a.title.localeCompare(b.title);
    });

  const counts = {
    total: markets.length,
    main: markets.filter((m) => m.scope === 'main').length,
    related: markets.filter((m) => m.scope === 'related').length,
    special: markets.filter((m) => m.scope === 'special').length,
    byType: markets.reduce<Record<string, number>>((acc, cur) => {
      acc[cur.type] = (acc[cur.type] ?? 0) + 1;
      return acc;
    }, {})
  };

  return {
    matchupId: args.matchupId,
    fetchedAt: new Date().toISOString(),
    counts,
    markets
  };
}

async function fetchArcadiaJson(url: string): Promise<{ ok: boolean; status: number; data: unknown }> {
  const res = await fetch(url, {
    method: 'GET',
    cache: 'no-store',
    headers: ARC_HEADERS
  });
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  return { ok: res.ok, status: res.status, data };
}

export async function fetchStructuredPinnacleMarketsDirect(matchupId: number, precision = 6): Promise<StructuredPinnacleResponse> {
  if (!Number.isFinite(matchupId) || matchupId <= 0) {
    throw new Error('matchupId must be a positive number');
  }

  const straightUrl = `${PINNACLE_BASE}/matchups/${matchupId}/markets/related/straight`;
  const relatedUrl = `${PINNACLE_BASE}/matchups/${matchupId}/related`;

  const [straightRes, relatedRes] = await Promise.all([
    fetchArcadiaJson(straightUrl),
    fetchArcadiaJson(relatedUrl)
  ]);

  if (!relatedRes.ok || !Array.isArray(relatedRes.data)) {
    throw new Error(`related fetch failed: ${relatedRes.status}`);
  }
  const relatedJson = relatedRes.data as PinnacleRelatedMatchup[];

  let straightJson: PinnacleStraightMarket[] | null = null;
  if (straightRes.ok && Array.isArray(straightRes.data)) {
    straightJson = straightRes.data as PinnacleStraightMarket[];
  }

  // Fallback for environments where matchup-level related/straight returns 401.
  if (!straightJson && straightRes.status === 401) {
    const mainMeta = relatedJson.find((x) => Number(x.id) === matchupId);
    const leagueId = Number(mainMeta?.league?.id);
    if (Number.isFinite(leagueId) && leagueId > 0) {
      const leagueStraightUrl = `${PINNACLE_BASE}/leagues/${leagueId}/markets/straight`;
      const leagueRes = await fetchArcadiaJson(leagueStraightUrl);
      if (leagueRes.ok && Array.isArray(leagueRes.data)) {
        const filtered = (leagueRes.data as PinnacleStraightMarket[]).filter(
          (m) => Number(m.matchupId) === matchupId
        );
        if (filtered.length > 0) {
          straightJson = filtered;
        }
      }
    }
  }

  if (!straightJson) {
    throw new Error(`straight fetch failed: ${straightRes.status}`);
  }

  return buildStructuredPinnacleMarkets({
    matchupId,
    straightMarkets: straightJson,
    relatedMatchups: relatedJson,
    precision
  });
}

export async function fetchStructuredPinnacleMarkets(matchupId: number, precision = 6): Promise<StructuredPinnacleResponse> {
  if (!Number.isFinite(matchupId) || matchupId <= 0) {
    throw new Error('matchupId must be a positive number');
  }
  const url = `/api/pinnacle/${Math.trunc(matchupId)}?precision=${encodeURIComponent(String(precision))}`;
  const res = await fetch(url, { method: 'GET', cache: 'no-store' });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = typeof data?.error === 'string' ? data.error : `api fetch failed: ${res.status}`;
    throw new Error(msg);
  }
  return data as StructuredPinnacleResponse;
}
