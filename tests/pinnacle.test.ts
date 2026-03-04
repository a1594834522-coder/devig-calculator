import { describe, expect, it } from 'vitest';
import { americanToDecimal, buildStructuredPinnacleMarkets, type PinnacleRelatedMatchup, type PinnacleStraightMarket } from '../lib/pinnacle';

describe('pinnacle market structuring', () => {
  it('converts american odds correctly', () => {
    expect(americanToDecimal(-200)).toBeCloseTo(1.5, 6);
    expect(americanToDecimal(150)).toBeCloseTo(2.5, 6);
  });

  it('maps participantId specials and computes devig outputs', () => {
    const related: PinnacleRelatedMatchup[] = [
      {
        id: 100,
        type: 'matchup',
        participants: [
          { id: 1, name: 'Home' },
          { id: 2, name: 'Away' }
        ]
      },
      {
        id: 200,
        parentId: 100,
        type: 'special',
        special: { category: 'Team Props', description: 'Correct Score' },
        participants: [
          { id: 11, name: 'Home 1, Away 0' },
          { id: 12, name: 'Home 2, Away 0' }
        ]
      }
    ];

    const straight: PinnacleStraightMarket[] = [
      {
        matchupId: 100,
        key: 's;0;m',
        type: 'moneyline',
        period: 0,
        prices: [
          { designation: 'home', price: -120 },
          { designation: 'away', price: 110 }
        ]
      },
      {
        matchupId: 200,
        key: 's;0;m',
        type: 'moneyline',
        period: 0,
        prices: [
          { participantId: 11, price: 300 },
          { participantId: 12, price: 500 }
        ]
      }
    ];

    const out = buildStructuredPinnacleMarkets({
      matchupId: 100,
      straightMarkets: straight,
      relatedMatchups: related,
      precision: 6
    });

    expect(out.counts.total).toBe(2);
    expect(out.counts.main).toBe(1);
    expect(out.counts.special).toBe(1);

    const special = out.markets.find((m) => m.scope === 'special');
    expect(special).toBeTruthy();
    expect(special?.title).toMatch(/Correct Score/);
    expect(special?.outcomes[0].label).toBe('Home 1, Away 0');
    expect(special?.outcomes[1].label).toBe('Home 2, Away 0');

    const sumShin = (special?.outcomes ?? []).reduce((acc, cur) => acc + cur.shin_prob, 0);
    const sumPower = (special?.outcomes ?? []).reduce((acc, cur) => acc + cur.power_prob, 0);
    expect(sumShin).toBeCloseTo(1, 5);
    expect(sumPower).toBeCloseTo(1, 5);
  });
});
