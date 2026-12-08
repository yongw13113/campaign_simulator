import {
  AGES,
  COUNTRIES,
  DEVICES,
  INTERESTS,
  type CampaignConfig,
  type Candidate,
  type SampleAuction,
  type SimResult,
} from './types';
import {
  RESERVE_ECPM,
  SCALE,
  SIM_REQUESTS,
  bidLabel,
  compileTargeting,
  competitorCandidates,
  ecpmFor,
  matches,
  predict,
  type World,
} from './world';

interface PassOptions {
  /** Pacing throttle: share of eligible requests allowed through. */
  passRate: number;
  /** Stop bidding once the budget is spent. */
  enforceBudget: boolean;
  /** For auto bidding: $ value per result the system bids with. */
  autoLambda: number;
}

interface PassStats {
  inAudience: number;
  budgetExhausted: number;
  throttled: number;
  passedBudget: number;
  frequencyCapped: number;
  underFrequencyCap: number;
  belowReserve: number;
  outbid: number;
  won: number;
  spend: number;
  clicks: number;
  conversions: number;
  reach: number;
  exhaustedAt: number | null;
  sampleRequest: number;
  sampleEcpm: number;
  sampleCtr: number;
  hourly: { spend: Float64Array; impressions: Float64Array; clicks: Float64Array; conversions: Float64Array };
}

/** One pass of the delivery pipeline over every request of the simulated day. */
function runPass(world: World, cfg: CampaignConfig, opts: PassOptions): PassStats {
  const { users, requests } = world;
  const ct = compileTargeting(cfg.targeting);
  const interestTargeted = ct.interestMask !== 0;
  const budget = cfg.dailyBudget / SCALE;
  const freq = new Uint8Array(users.country.length);
  const s: PassStats = {
    inAudience: 0, budgetExhausted: 0, throttled: 0, passedBudget: 0, frequencyCapped: 0,
    underFrequencyCap: 0, belowReserve: 0, outbid: 0, won: 0, spend: 0, clicks: 0,
    conversions: 0, reach: 0, exhaustedAt: null, sampleRequest: -1, sampleEcpm: 0, sampleCtr: 0,
    hourly: {
      spend: new Float64Array(24), impressions: new Float64Array(24),
      clicks: new Float64Array(24), conversions: new Float64Array(24),
    },
  };
  let lastEntered = -1;

  for (let r = 0; r < SIM_REQUESTS; r++) {
    const u = requests.user[r];
    const hour = requests.hour[r];

    // 1. Targeting filter
    if (!matches(ct, users, u)) continue;
    s.inAudience++;

    // 2. Budget and pacing
    if (opts.enforceBudget && s.spend >= budget) {
      s.budgetExhausted++;
      if (s.exhaustedAt === null) s.exhaustedAt = hour;
      continue;
    }
    if (requests.uThrottle[r] >= opts.passRate) {
      s.throttled++;
      continue;
    }
    s.passedBudget++;

    // 3. Frequency cap
    if (freq[u] >= cfg.frequencyCap) {
      s.frequencyCapped++;
      continue;
    }
    s.underFrequencyCap++;

    // 4. Prediction
    const { pctr, pcvr } = predict(users, u, cfg.creativeQuality, interestTargeted);

    // 5. Ranking value (eCPM)
    let ecpm: number;
    if (cfg.bidType === 'auto') {
      const value =
        cfg.objective === 'conversions' ? pctr * pcvr * 1000 : cfg.objective === 'clicks' ? pctr * 1000 : 1;
      ecpm = opts.autoLambda * value;
    } else {
      ecpm = ecpmFor(cfg.bidType, cfg.bid, pctr, pcvr);
    }

    if (s.sampleRequest < 0 && hour >= 12) {
      s.sampleRequest = r;
      s.sampleEcpm = ecpm;
      s.sampleCtr = pctr;
    }
    lastEntered = r;

    // 6. Auction: highest eCPM wins, pays max(second price, reserve)
    if (ecpm < RESERVE_ECPM) {
      s.belowReserve++;
      continue;
    }
    const rival = requests.top1[r];
    if (ecpm <= rival) {
      s.outbid++;
      continue;
    }
    const clearing = Math.max(rival, RESERVE_ECPM);

    // 7. Outcome
    s.won++;
    if (freq[u] === 0) s.reach++;
    freq[u]++;
    s.hourly.impressions[hour]++;
    const clicked = requests.uClick[r] < pctr;
    let cost = 0;
    if (cfg.bidType === 'cpc') {
      if (clicked) cost = clearing / 1000 / pctr; // pay per click, same expected cost
    } else {
      cost = clearing / 1000;
    }
    s.spend += cost;
    s.hourly.spend[hour] += cost;
    if (clicked) {
      s.clicks++;
      s.hourly.clicks[hour]++;
      if (requests.uConv[r] < pcvr) {
        s.conversions++;
        s.hourly.conversions[hour]++;
      }
    }
  }

  if (s.sampleRequest < 0 && lastEntered >= 0) {
    s.sampleRequest = lastEntered;
    const u = requests.user[lastEntered];
    const { pctr, pcvr } = predict(users, u, cfg.creativeQuality, interestTargeted);
    s.sampleCtr = pctr;
    s.sampleEcpm =
      cfg.bidType === 'auto'
        ? opts.autoLambda * (cfg.objective === 'conversions' ? pctr * pcvr * 1000 : cfg.objective === 'clicks' ? pctr * 1000 : 1)
        : ecpmFor(cfg.bidType, cfg.bid, pctr, pcvr);
  }
  return s;
}

const AUTO_LAMBDA_MAX = { conversions: 1000, clicks: 50, awareness: 100 } as const;

/** Lowest cost bidding: find the bid ($ per result) whose unconstrained spend matches the budget. */
function findAutoLambda(world: World, cfg: CampaignConfig): number {
  const budget = cfg.dailyBudget / SCALE;
  let lo = 0;
  let hi: number = AUTO_LAMBDA_MAX[cfg.objective];
  const spendAt = (l: number) => runPass(world, cfg, { passRate: 1, enforceBudget: false, autoLambda: l }).spend;
  if (spendAt(hi) <= budget) return hi;
  for (let i = 0; i < 22; i++) {
    const mid = (lo + hi) / 2;
    if (spendAt(mid) > budget) hi = mid;
    else lo = mid;
  }
  return lo;
}

/** Standard pacing: pick a throttle rate so the budget lasts the whole day. */
function findPassRate(world: World, cfg: CampaignConfig, autoLambda: number): number {
  const budget = cfg.dailyBudget / SCALE;
  let rate = 1;
  for (let i = 0; i < 6; i++) {
    const spend = runPass(world, cfg, { passRate: rate, enforceBudget: false, autoLambda }).spend;
    if (spend <= budget) break;
    rate = Math.min(1, rate * (budget / spend) * 0.98);
  }
  return rate;
}

function buildSampleAuction(world: World, cfg: CampaignConfig, s: PassStats, autoLambda: number): SampleAuction | null {
  if (s.sampleRequest < 0) return null;
  const r = s.sampleRequest;
  const u = world.requests.user[r];
  const { users } = world;
  const you: Candidate = {
    name: 'Your ad',
    bidLabel: cfg.bidType === 'auto' ? `Auto ($${autoLambda.toFixed(2)})` : bidLabel(cfg.bidType, cfg.bid),
    pctr: s.sampleCtr,
    ecpm: s.sampleEcpm,
    isYou: true,
  };
  const candidates = [...competitorCandidates(world, r), you].sort((a, b) => b.ecpm - a.ecpm);
  const second = candidates[1]?.ecpm ?? 0;
  const interests = INTERESTS.filter((_, k) => (users.interests[u] & (1 << k)) !== 0);
  return {
    requestId: r,
    hour: world.requests.hour[r],
    user: {
      country: COUNTRIES[users.country[u]],
      age: AGES[users.age[u]],
      gender: users.gender[u] === 0 ? 'male' : 'female',
      device: DEVICES[users.device[u]],
      interests,
    },
    candidates,
    reservePrice: RESERVE_ECPM,
    clearingEcpm: candidates[0].ecpm >= RESERVE_ECPM ? Math.max(second, RESERVE_ECPM) : 0,
  };
}

export function simulate(world: World, cfg: CampaignConfig): SimResult {
  const autoLambda = cfg.bidType === 'auto' ? findAutoLambda(world, cfg) : 0;
  const passRate = cfg.pacing === 'standard' ? findPassRate(world, cfg, autoLambda) : 1;
  const s = runPass(world, cfg, { passRate, enforceBudget: true, autoLambda });

  const scaleArr = (a: Float64Array) => Array.from(a, (v) => v * SCALE);
  const spend = s.spend * SCALE;
  const impressions = s.won * SCALE;
  const clicks = s.clicks * SCALE;
  const conversions = s.conversions * SCALE;
  const lastsAllDay = s.exhaustedAt === null || s.exhaustedAt >= 23;

  return {
    funnel: {
      requests: SIM_REQUESTS * SCALE,
      inAudience: s.inAudience * SCALE,
      passedBudget: s.passedBudget * SCALE,
      underFrequencyCap: s.underFrequencyCap * SCALE,
      won: impressions,
    },
    losses: {
      notInAudience: (SIM_REQUESTS - s.inAudience) * SCALE,
      budgetExhausted: s.budgetExhausted * SCALE,
      throttled: s.throttled * SCALE,
      frequencyCapped: s.frequencyCapped * SCALE,
      belowReserve: s.belowReserve * SCALE,
      outbid: s.outbid * SCALE,
    },
    kpis: {
      spend,
      impressions,
      clicks,
      conversions,
      reach: s.reach * SCALE,
      ctr: impressions ? clicks / impressions : 0,
      cpc: clicks ? spend / clicks : 0,
      cpa: conversions ? spend / conversions : 0,
      cpm: impressions ? (spend / impressions) * 1000 : 0,
      winRate: s.underFrequencyCap ? s.won / s.underFrequencyCap : 0,
    },
    hourly: {
      spend: scaleArr(s.hourly.spend),
      impressions: scaleArr(s.hourly.impressions),
      clicks: scaleArr(s.hourly.clicks),
      conversions: scaleArr(s.hourly.conversions),
    },
    pacing: {
      mode: cfg.pacing,
      passRate,
      budgetExhaustedHour: lastsAllDay ? null : s.exhaustedAt,
    },
    autoBid: cfg.bidType === 'auto' ? autoLambda : null,
    auction: buildSampleAuction(world, cfg, s, autoLambda),
  };
}
