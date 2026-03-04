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

export async function fetchStructuredPinnacleMarkets(matchupId: number, precision = 6): Promise<StructuredPinnacleResponse> {
  if (!Number.isFinite(matchupId) || matchupId <= 0) {
    throw new Error('matchupId must be a positive number');
  }

  const straightUrl = `${PINNACLE_BASE}/matchups/${matchupId}/markets/related/straight`;
  const relatedUrl = `${PINNACLE_BASE}/matchups/${matchupId}/related`;

  const [straightRes, relatedRes] = await Promise.all([
    fetch(straightUrl, { method: 'GET', cache: 'no-store' }),
    fetch(relatedUrl, { method: 'GET', cache: 'no-store' })
  ]);

  if (!straightRes.ok) {
    throw new Error(`straight fetch failed: ${straightRes.status}`);
  }
  if (!relatedRes.ok) {
    throw new Error(`related fetch failed: ${relatedRes.status}`);
  }

  const straightJson = await straightRes.json();
  const relatedJson = await relatedRes.json();

  if (!Array.isArray(straightJson)) {
    throw new Error('straight response is not an array');
  }
  if (!Array.isArray(relatedJson)) {
    throw new Error('related response is not an array');
  }

  return buildStructuredPinnacleMarkets({
    matchupId,
    straightMarkets: straightJson as PinnacleStraightMarket[],
    relatedMatchups: relatedJson as PinnacleRelatedMatchup[],
    precision
  });
}
