export const COUNTRIES = ['US', 'UK', 'DE', 'JP', 'BR'] as const;
export const AGES = ['18–24', '25–34', '35–44', '45–54', '55+'] as const;
export const DEVICES = ['Mobile', 'Desktop'] as const;
export const INTERESTS = ['Sports', 'Travel', 'Tech', 'Fashion', 'Gaming'] as const;

export type Country = (typeof COUNTRIES)[number];
export type AgeBucket = (typeof AGES)[number];
export type Device = (typeof DEVICES)[number];
export type Interest = (typeof INTERESTS)[number];
export type Gender = 'all' | 'male' | 'female';

export type Objective = 'conversions' | 'clicks' | 'awareness';
export type BidType = 'cpc' | 'cpm' | 'cpa' | 'auto';
export type Pacing = 'standard' | 'accelerated';

export interface Targeting {
  countries: Country[];
  ages: AgeBucket[];
  gender: Gender;
  devices: Device[];
  /** Empty means "no interest targeting" (all users). */
  interests: Interest[];
}

export interface CampaignConfig {
  objective: Objective;
  targeting: Targeting;
  bidType: BidType;
  /** Bid in the unit of bidType: $ per click, $ per 1,000 impressions, or $ per conversion. Ignored for 'auto'. */
  bid: number;
  dailyBudget: number;
  pacing: Pacing;
  /** 1–10, stands in for ad relevance / creative quality. */
  creativeQuality: number;
  /** Max impressions per user per day. */
  frequencyCap: number;
}

export interface Candidate {
  name: string;
  bidLabel: string;
  pctr: number;
  ecpm: number;
  isYou: boolean;
}

export interface SampleAuction {
  requestId: number;
  hour: number;
  user: { country: Country; age: AgeBucket; gender: 'male' | 'female'; device: Device; interests: Interest[] };
  candidates: Candidate[]; // sorted by eCPM, highest first
  reservePrice: number;
  /** eCPM the winner pays (second price or reserve). */
  clearingEcpm: number;
}

export interface HourlySeries {
  spend: number[];
  impressions: number[];
  clicks: number[];
  conversions: number[];
}

export interface SimResult {
  funnel: {
    requests: number;
    inAudience: number;
    passedBudget: number;
    underFrequencyCap: number;
    won: number;
  };
  losses: {
    notInAudience: number;
    budgetExhausted: number;
    throttled: number;
    frequencyCapped: number;
    belowReserve: number;
    outbid: number;
  };
  kpis: {
    spend: number;
    impressions: number;
    clicks: number;
    conversions: number;
    reach: number;
    ctr: number;
    cpc: number;
    cpa: number;
    cpm: number;
    winRate: number;
  };
  hourly: HourlySeries;
  pacing: {
    mode: Pacing;
    /** Share of eligible requests the pacing controller let through (1 = no throttling). */
    passRate: number;
    /** Hour the budget ran out, or null if it lasted the day. */
    budgetExhaustedHour: number | null;
  };
  /** For auto bidding: the bid the system chose, in $ per result. */
  autoBid: number | null;
  auction: SampleAuction | null;
}
