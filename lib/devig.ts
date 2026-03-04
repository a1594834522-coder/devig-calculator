export type ModelName = 'shin' | 'power';

export type OutcomeRow = {
  label: string;
  input_odds: number;
  prob: number;
  fair_odds: number;
};

export type ModelOutput = {
  rows: OutcomeRow[];
  sum_prob: number;
};

export type DevigOutput = {
  input: {
    odds: number[];
    implied_probs: number[];
    overround: number;
  };
  shin: ModelOutput;
  power: ModelOutput;
};

export type BuildInput = {
  odds: number[];
  labels?: string[];
  precision?: number;
};

function roundN(value: number, digits: number): number {
  return Number(value.toFixed(digits));
}

export function toDecimalOdd(value: string | number): number {
  const raw = typeof value === 'number' ? String(value) : String(value ?? '').trim();
  const s = raw.replace(/,/g, '');
  if (!s) {
    throw new Error('empty odd token');
  }

  const numeric = Number(s);
  if (!Number.isFinite(numeric) || numeric === 0) {
    throw new Error(`invalid odd: ${raw}`);
  }

  if (Math.abs(numeric) >= 100) {
    if (numeric > 0) {
      return 1 + numeric / 100;
    }
    return 1 + 100 / Math.abs(numeric);
  }

  if (numeric <= 1) {
    throw new Error(`decimal odd must be > 1, got ${numeric}`);
  }

  return numeric;
}

export function parseOddsInput(text: string): number[] {
  const s = String(text ?? '').trim();
  if (!s) {
    throw new Error('odds input is empty');
  }
  const tokens = s
    .replace(/[;,\t]/g, ' ')
    .split(/\s+/)
    .map((x) => x.trim())
    .filter(Boolean);

  const odds = tokens.map((token) => toDecimalOdd(token));
  if (odds.length < 2) {
    throw new Error('need at least 2 odds');
  }
  return odds;
}

export function impliedProbsFromOdds(odds: number[]): number[] {
  if (!Array.isArray(odds) || odds.length < 2) {
    throw new Error('need at least 2 odds');
  }
  return odds.map((d) => {
    if (!Number.isFinite(d) || d <= 1) {
      throw new Error(`decimal odd must be > 1, got ${d}`);
    }
    return 1 / d;
  });
}

export function devigMultiplicative(q: number[]): number[] {
  const sum = q.reduce((acc, cur) => acc + cur, 0);
  if (!(sum > 0)) {
    throw new Error('invalid implied probs');
  }
  return q.map((x) => x / sum);
}

export function devigPower(q: number[], tol = 1e-10, maxIter = 120): number[] {
  if (q.some((x) => !(x > 0 && x < 1))) {
    throw new Error('implied probs must be in (0,1)');
  }

  const sum = q.reduce((acc, cur) => acc + cur, 0);
  if (sum <= 1 + tol) {
    return devigMultiplicative(q);
  }

  const f = (k: number) => q.reduce((acc, cur) => acc + cur ** k, 0) - 1;

  let lo = 1;
  let hi = 2;
  while (f(hi) > 0 && hi < 64) {
    hi *= 2;
  }

  if (f(hi) > 0) {
    return devigMultiplicative(q);
  }

  for (let i = 0; i < maxIter; i += 1) {
    const mid = (lo + hi) / 2;
    const fm = f(mid);
    if (Math.abs(fm) <= tol) {
      lo = mid;
      hi = mid;
      break;
    }
    if (fm > 0) {
      lo = mid;
    } else {
      hi = mid;
    }
  }

  const k = (lo + hi) / 2;
  const p = q.map((x) => x ** k);
  const pSum = p.reduce((acc, cur) => acc + cur, 0);
  return p.map((x) => x / pSum);
}

export function devigShin(q: number[], tol = 1e-10, maxIter = 200): number[] {
  if (q.some((x) => !(x > 0 && x < 1))) {
    throw new Error('implied probs must be in (0,1)');
  }

  const n = q.length;
  const s = q.reduce((acc, cur) => acc + cur, 0);

  if (s <= 1 + tol) {
    return devigMultiplicative(q);
  }

  if (n === 2) {
    const m = (s - 1) / 2;
    const p = q.map((x) => Math.max(1e-15, x - m));
    const pSum = p.reduce((acc, cur) => acc + cur, 0);
    return p.map((x) => x / pSum);
  }

  let z = 0;
  const denom = n - 2;

  for (let i = 0; i < maxIter; i += 1) {
    let rootSum = 0;
    for (const qi of q) {
      rootSum += Math.sqrt(z * z + (4 * (1 - z) * qi * qi) / s);
    }
    let zNew = (rootSum - 2) / denom;
    zNew = Math.max(0, Math.min(0.999999, zNew));

    if (Math.abs(zNew - z) <= tol) {
      z = zNew;
      break;
    }
    z = zNew;
  }

  if (z >= 1 - 1e-12) {
    return devigMultiplicative(q);
  }

  const p = q.map((qi) => {
    const numer = Math.sqrt(z * z + (4 * (1 - z) * qi * qi) / s) - z;
    return numer / (2 * (1 - z));
  });

  const pSum = p.reduce((acc, cur) => acc + cur, 0);
  if (!(pSum > 0)) {
    return devigMultiplicative(q);
  }
  return p.map((x) => x / pSum);
}

function normalizeLabels(n: number, labels?: string[]): string[] {
  if (!labels || labels.length === 0) {
    return Array.from({ length: n }, (_, i) => `outcome_${i + 1}`);
  }
  if (labels.length !== n) {
    throw new Error(`labels count mismatch: got ${labels.length}, need ${n}`);
  }
  return labels.map((x) => x.trim());
}

function toModelOutput(odds: number[], probs: number[], labels: string[], precision: number): ModelOutput {
  const rows: OutcomeRow[] = probs.map((p, i) => ({
    label: labels[i],
    input_odds: roundN(odds[i], precision),
    prob: roundN(p, precision),
    fair_odds: roundN(1 / p, precision)
  }));
  return {
    rows,
    sum_prob: roundN(probs.reduce((acc, cur) => acc + cur, 0), precision)
  };
}

export function buildDevigResult(input: BuildInput): DevigOutput {
  const precision = Number.isInteger(input.precision) ? Number(input.precision) : 6;
  const odds = input.odds.map((x) => Number(x));
  const labels = normalizeLabels(odds.length, input.labels);
  const implied = impliedProbsFromOdds(odds);

  return {
    input: {
      odds: odds.map((x) => roundN(x, precision)),
      implied_probs: implied.map((x) => roundN(x, precision)),
      overround: roundN(implied.reduce((acc, cur) => acc + cur, 0), precision)
    },
    shin: toModelOutput(odds, devigShin(implied), labels, precision),
    power: toModelOutput(odds, devigPower(implied), labels, precision)
  };
}

export function parseLabelsInput(text: string): string[] {
  const labels = String(text ?? '')
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
  return labels;
}
