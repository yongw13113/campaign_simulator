export * from './types';
export { simulate } from './simulate';
export {
  SCALE,
  SIM_USERS,
  RESERVE_ECPM,
  DEFAULT_SEED,
  generateWorld,
  generateUsers,
  audienceShare,
  type World,
  type Users,
} from './world';

import type { CampaignConfig } from './types';

export const DEFAULT_CONFIG: CampaignConfig = {
  objective: 'conversions',
  targeting: {
    countries: ['US', 'UK'],
    ages: ['18–24', '25–34', '35–44'],
    gender: 'all',
    devices: ['Mobile', 'Desktop'],
    interests: [],
  },
  bidType: 'cpc',
  bid: 1.2,
  dailyBudget: 10_000,
  pacing: 'standard',
  creativeQuality: 6,
  frequencyCap: 3,
};
