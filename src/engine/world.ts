import { createRng } from './rng';
import {
  AGES,
  COUNTRIES,
  DEVICES,
  INTERESTS,
  type BidType,
  type Candidate,
  type Targeting,
} from './types';

/**
 * The mock marketplace. Everything here is synthetic.
 *
 * We simulate a 2.5% sample: SIM_USERS users and SIM_REQUESTS ad requests per day.
 * Counts and money shown in the UI are multiplied by SCALE.
 */
export const SCALE = 40;
export const SIM_USERS = 50_000;
export const SIM_REQUESTS = 500_000;
export const RESERVE_ECPM = 2; // $ per 1,000 impressions
export const DEFAULT_SEED = 42;

export const COUNTRY_SHARE = [0.4, 0.14, 0.12, 0.18, 0.16];
export const AGE_SHARE = [0.18, 0.24, 0.2, 0.17, 0.21];
export const DEVICE_SHARE = [0.68, 0.32];
export const INTEREST_RATE = [0.3, 0.25, 0.28, 0.22, 0.2];
/** Relative ad traffic per hour of day. */
export const HOURLY_TRAFFIC = [2, 1, 1, 1, 1, 2, 3, 5, 6, 6, 6, 6, 7, 6, 6, 6, 6, 7, 8, 9, 8, 6, 4, 3];

export interface Users {
  country: Uint8Array;
  age: Uint8Array;
  /** 0 = male, 1 = female */
  gender: Uint8Array;
  device: Uint8Array;
  /** Bitmask over INTERESTS */
  interests: Uint8Array;
  /** Baseline click propensity for an average ad */
  ctrBase: Float32Array;
  /** Baseline post-click conversion propensity */
  cvrBase: Float32Array;
}

export interface Competitor {
  name: string;
  bidType: Exclude<BidType, 'auto'>;
  bid: number;
  quality: number; // 1–10
  targeting: Targeting;
}

export interface World {
  users: Users;
  competitors: Competitor[];
  requests: {
    user: Uint32Array;
    hour: Uint8Array;
    /** Best and second-best competitor eCPM for this request (0 if none). */
    top1: Float32Array;
    top2: Float32Array;
    /** Pre-drawn uniforms so every config sees the same luck. */
    uClick: Float32Array;
    uConv: Float32Array;
    uThrottle: Float32Array;
  };
}

export const qualityCtrFactor = (q: number) => 0.5 + q / 8;
export const qualityCvrFactor = (q: number) => 0.7 + q / 20;
export const INTEREST_CTR_BOOST = 1.3;
export const INTEREST_CVR_BOOST = 1.2;

export function generateUsers(seed = DEFAULT_SEED): Users {
  const rng = createRng(seed);
  const n = SIM_USERS;
  const u: Users = {
    country: new Uint8Array(n),
    age: new Uint8Array(n),
    gender: new Uint8Array(n),
    device: new Uint8Array(n),
    interests: new Uint8Array(n),
    ctrBase: new Float32Array(n),
    cvrBase: new Float32Array(n),
  };
  for (let i = 0; i < n; i++) {
    u.country[i] = rng.weighted(COUNTRY_SHARE);
    u.age[i] = rng.weighted(AGE_SHARE);
    u.gender[i] = rng.next() < 0.49 ? 0 : 1;
    u.device[i] = rng.weighted(DEVICE_SHARE);
    let mask = 0;
    for (let k = 0; k < INTERESTS.length; k++) if (rng.next() < INTEREST_RATE[k]) mask |= 1 << k;
    u.interests[i] = mask;
    const mobile = u.device[i] === 0;
    const youth = u.age[i] <= 1 ? 1.15 : 0.95;
    u.ctrBase[i] = 0.008 * rng.logNormal(0.5) * (mobile ? 1.1 : 0.85) * youth;
    u.cvrBase[i] = 0.1 * rng.logNormal(0.5) * (mobile ? 0.9 : 1.3);
  }
  return u;
}

/** Compiled targeting: lookup tables for a fast per-user check. */
export interface CompiledTargeting {
  country: boolean[];
  age: boolean[];
  gender: boolean[];
  device: boolean[];
  interestMask: number; // 0 = no interest targeting
}

export function compileTargeting(t: Targeting): CompiledTargeting {
  let interestMask = 0;
  t.interests.forEach((i) => (interestMask |= 1 << INTERESTS.indexOf(i)));
  return {
    country: COUNTRIES.map((c) => t.countries.includes(c)),
    age: AGES.map((a) => t.ages.includes(a)),
    gender: [t.gender !== 'female', t.gender !== 'male'],
    device: DEVICES.map((d) => t.devices.includes(d)),
    interestMask,
  };
}

export function matches(ct: CompiledTargeting, users: Users, i: number): boolean {
  return (
    ct.country[users.country[i]] &&
    ct.age[users.age[i]] &&
    ct.gender[users.gender[i]] &&
    ct.device[users.device[i]] &&
    (ct.interestMask === 0 || (users.interests[i] & ct.interestMask) !== 0)
  );
}

/** Predicted CTR / CVR for an ad on a user. The mock "model" is also the ground truth. */
export function predict(users: Users, i: number, quality: number, interestTargeted: boolean) {
  const boostCtr = interestTargeted ? INTEREST_CTR_BOOST : 1;
  const boostCvr = interestTargeted ? INTEREST_CVR_BOOST : 1;
  return {
    pctr: Math.min(0.5, users.ctrBase[i] * qualityCtrFactor(quality) * boostCtr),
    pcvr: Math.min(0.9, users.cvrBase[i] * qualityCvrFactor(quality) * boostCvr),
  };
}

/** eCPM = expected value of one impression × 1,000. */
export function ecpmFor(bidType: Exclude<BidType, 'auto'>, bid: number, pctr: number, pcvr: number) {
  switch (bidType) {
    case 'cpm':
      return bid;
    case 'cpc':
      return bid * pctr * 1000;
    case 'cpa':
      return bid * pctr * pcvr * 1000;
  }
}

export function bidLabel(bidType: BidType, bid: number) {
  if (bidType === 'auto') return 'Auto';
  const unit = { cpc: 'CPC', cpm: 'CPM', cpa: 'CPA' }[bidType];
  return `$${bid.toFixed(bidType === 'cpa' ? 0 : 2)} ${unit}`;
}

const all = {
  countries: [...COUNTRIES],
  ages: [...AGES],
  devices: [...DEVICES],
};

export const COMPETITORS: Competitor[] = [
  { name: 'Shoes brand', bidType: 'cpc', bid: 0.8, quality: 6, targeting: { ...all, gender: 'all', interests: ['Sports', 'Fashion'] } },
  { name: 'Travel site', bidType: 'cpm', bid: 5, quality: 5, targeting: { ...all, countries: ['US', 'UK', 'DE'], gender: 'all', interests: [] } },
  { name: 'Mobile game', bidType: 'cpc', bid: 0.9, quality: 4, targeting: { ...all, devices: ['Mobile'], ages: ['18–24', '25–34'], gender: 'all', interests: [] } },
  { name: 'Neo bank', bidType: 'cpa', bid: 9, quality: 7, targeting: { ...all, ages: ['25–34', '35–44', '45–54'], gender: 'all', interests: [] } },
  { name: 'Electronics store', bidType: 'cpc', bid: 0.7, quality: 7, targeting: { ...all, gender: 'all', interests: ['Tech', 'Gaming'] } },
  { name: 'Fashion retailer', bidType: 'cpm', bid: 4, quality: 6, targeting: { ...all, gender: 'female', interests: [] } },
  { name: 'Car maker', bidType: 'cpm', bid: 6, quality: 5, targeting: { ...all, countries: ['US', 'DE', 'JP'], ages: ['35–44', '45–54', '55+'], gender: 'all', interests: [] } },
  { name: 'Food delivery', bidType: 'cpa', bid: 7, quality: 6, targeting: { ...all, countries: ['US', 'UK', 'BR'], gender: 'all', interests: [] } },
];

interface CompiledCompetitor extends Competitor {
  ct: CompiledTargeting;
}

function compileCompetitors(cs: Competitor[]): CompiledCompetitor[] {
  return cs.map((c) => ({ ...c, ct: compileTargeting(c.targeting) }));
}

/**
 * Rivals value each user a little differently (their own data, retargeting lists, ...).
 * A deterministic per-(request, rival) log-normal factor models that, so the inspector
 * can rebuild exactly the same auction later.
 */
const RIVAL_NOISE_SIGMA = 0.35;
function rivalNoise(requestId: number, rival: number) {
  const rng = createRng((requestId * 31 + rival * 7919 + 0x51ed27) >>> 0);
  return rng.logNormal(RIVAL_NOISE_SIGMA);
}

function competitorEcpm(c: CompiledCompetitor, idx: number, users: Users, u: number, requestId: number) {
  const { pctr, pcvr } = predict(users, u, c.quality, c.ct.interestMask !== 0);
  return { pctr, ecpm: ecpmFor(c.bidType, c.bid, pctr, pcvr) * rivalNoise(requestId, idx) };
}

export function generateWorld(seed = DEFAULT_SEED): World {
  const users = generateUsers(seed);
  const rng = createRng(seed ^ 0x9e3779b9);
  const comps = compileCompetitors(COMPETITORS);
  const n = SIM_REQUESTS;
  const req: World['requests'] = {
    user: new Uint32Array(n),
    hour: new Uint8Array(n),
    top1: new Float32Array(n),
    top2: new Float32Array(n),
    uClick: new Float32Array(n),
    uConv: new Float32Array(n),
    uThrottle: new Float32Array(n),
  };
  const totalTraffic = HOURLY_TRAFFIC.reduce((s, x) => s + x, 0);
  // Requests are in time order: hour 0 first.
  let idx = 0;
  for (let h = 0; h < 24; h++) {
    const count = h === 23 ? n - idx : Math.round((n * HOURLY_TRAFFIC[h]) / totalTraffic);
    for (let k = 0; k < count && idx < n; k++, idx++) {
      const u = Math.floor(rng.next() * SIM_USERS);
      req.user[idx] = u;
      req.hour[idx] = h;
      let t1 = 0;
      let t2 = 0;
      for (let ci = 0; ci < comps.length; ci++) {
        const c = comps[ci];
        if (!matches(c.ct, users, u)) continue;
        const { ecpm } = competitorEcpm(c, ci, users, u, idx);
        if (ecpm > t1) {
          t2 = t1;
          t1 = ecpm;
        } else if (ecpm > t2) t2 = ecpm;
      }
      req.top1[idx] = t1;
      req.top2[idx] = t2;
      req.uClick[idx] = rng.next();
      req.uConv[idx] = rng.next();
      req.uThrottle[idx] = rng.next();
    }
  }
  return { users, competitors: COMPETITORS, requests: req };
}

/** Full candidate list for one request, for the auction inspector. */
export function competitorCandidates(world: World, requestId: number): Candidate[] {
  const u = world.requests.user[requestId];
  const out: Candidate[] = [];
  const comps = compileCompetitors(world.competitors);
  for (let ci = 0; ci < comps.length; ci++) {
    const c = comps[ci];
    if (!matches(c.ct, world.users, u)) continue;
    const { pctr, ecpm } = competitorEcpm(c, ci, world.users, u, requestId);
    out.push({ name: c.name, bidLabel: bidLabel(c.bidType, c.bid), pctr, ecpm, isYou: false });
  }
  return out;
}

/** Share of the population matching the targeting (computed on the simulated users). */
export function audienceShare(users: Users, t: Targeting): number {
  const ct = compileTargeting(t);
  let count = 0;
  for (let i = 0; i < SIM_USERS; i++) if (matches(ct, users, i)) count++;
  return count / SIM_USERS;
}
