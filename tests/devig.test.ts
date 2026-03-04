import { describe, expect, it } from 'vitest';
import { parseOddsInput, buildDevigResult } from '../lib/devig';

describe('devig calculator core', () => {
  it('parses mixed separators and computes overround', () => {
    const odds = parseOddsInput('2.10, 3.40 3.60');
    const out = buildDevigResult({ odds, labels: ['home', 'draw', 'away'], precision: 6 });
    expect(out.input.overround).toBeCloseTo(1.048086, 6);
    expect(out.shin.sum_prob).toBe(1);
    expect(out.power.sum_prob).toBe(1);
  });

  it('supports two-way market and returns stable sample for 3.333 / 1.321', () => {
    const out = buildDevigResult({ odds: [3.333, 1.321], labels: ['home', 'away'], precision: 6 });
    expect(out.shin.rows[0].prob).toBeGreaterThan(0.25);
    expect(out.shin.rows[1].prob).toBeLessThan(0.75);
    expect(out.power.rows[0].prob + out.power.rows[1].prob).toBeCloseTo(1, 6);
  });

  it('throws when odds <= 1', () => {
    expect(() => parseOddsInput('1.00 1.95')).toThrow(/> 1/);
  });
});
