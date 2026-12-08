import { beforeAll, describe, expect, test } from 'vitest';
import {
  DEFAULT_CONFIG,
  audienceShare,
  generateWorld,
  simulate,
  type CampaignConfig,
  type World,
} from '../src/engine';

let world: World;
beforeAll(() => {
  world = generateWorld();
});
const run = (c: Partial<CampaignConfig> = {}) => simulate(world, { ...DEFAULT_CONFIG, ...c });

describe('simulation engine', () => {
  test('is deterministic', () => {
    expect(run()).toEqual(simulate(generateWorld(), DEFAULT_CONFIG));
  });

  test('a higher bid wins more often', () => {
    const budget = { dailyBudget: 1e7 };
    const low = run({ ...budget, bid: 0.6 });
    const mid = run({ ...budget, bid: 1.2 });
    const high = run({ ...budget, bid: 2.4 });
    expect(mid.kpis.winRate).toBeGreaterThan(low.kpis.winRate);
    expect(high.kpis.winRate).toBeGreaterThan(mid.kpis.winRate);
  });

  test('a very low bid loses to rivals or the reserve price', () => {
    const r = run({ bid: 0.2 });
    expect(r.kpis.winRate).toBeLessThan(0.05);
    expect(r.losses.belowReserve + r.losses.outbid).toBeGreaterThan(r.funnel.won * 10);
  });

  test.each(['cpc', 'cpm', 'cpa', 'auto'] as const)('%s never overspends the budget', (bidType) => {
    const bid = { cpc: 3, cpm: 20, cpa: 60, auto: 0 }[bidType];
    for (const pacing of ['standard', 'accelerated'] as const) {
      const r = run({ bidType, bid, pacing, dailyBudget: 3000 });
      expect(r.kpis.spend).toBeLessThanOrEqual(3000 * 1.02);
    }
  });

  test('accelerated pacing with a tight budget runs out early', () => {
    const r = run({ pacing: 'accelerated', dailyBudget: 3000 });
    expect(r.pacing.budgetExhaustedHour).not.toBeNull();
    expect(r.pacing.budgetExhaustedHour!).toBeLessThan(12);
    expect(r.losses.budgetExhausted).toBeGreaterThan(0);
  });

  test('standard pacing spreads the budget over the day', () => {
    const r = run({ dailyBudget: 3000 });
    expect(r.pacing.passRate).toBeLessThan(1);
    expect(r.kpis.spend).toBeGreaterThan(3000 * 0.9);
    const evening = r.hourly.spend.slice(18).reduce((a, b) => a + b, 0);
    expect(evening).toBeGreaterThan(0);
  });

  test('auto bidding spends close to the budget', () => {
    const r = run({ bidType: 'auto', dailyBudget: 8000 });
    expect(r.autoBid).not.toBeNull();
    expect(r.kpis.spend).toBeGreaterThan(8000 * 0.95);
    expect(r.kpis.spend).toBeLessThanOrEqual(8000 * 1.02);
  });

  test('funnel only narrows', () => {
    const f = run().funnel;
    expect(f.inAudience).toBeLessThanOrEqual(f.requests);
    expect(f.passedBudget).toBeLessThanOrEqual(f.inAudience);
    expect(f.underFrequencyCap).toBeLessThanOrEqual(f.passedBudget);
    expect(f.won).toBeLessThanOrEqual(f.underFrequencyCap);
  });

  test('better creative quality lowers the cost per click', () => {
    const big = { dailyBudget: 1e7 };
    expect(run({ ...big, creativeQuality: 9 }).kpis.cpc).toBeLessThan(run({ ...big, creativeQuality: 3 }).kpis.cpc);
  });

  test('the sample auction includes your ad and is sorted by eCPM', () => {
    const a = run().auction!;
    expect(a.candidates.some((c) => c.isYou)).toBe(true);
    for (let i = 1; i < a.candidates.length; i++) expect(a.candidates[i - 1].ecpm).toBeGreaterThanOrEqual(a.candidates[i].ecpm);
  });
});

describe('audience size', () => {
  test('narrower targeting gives a smaller audience', () => {
    const t = DEFAULT_CONFIG.targeting;
    const broad = audienceShare(world.users, { ...t, countries: ['US', 'UK', 'DE', 'JP', 'BR'] });
    const base = audienceShare(world.users, t);
    const narrow = audienceShare(world.users, { ...t, interests: ['Gaming'], devices: ['Desktop'] });
    expect(broad).toBeGreaterThan(base);
    expect(base).toBeGreaterThan(narrow);
    expect(narrow).toBeGreaterThan(0);
  });
});
