import { DEFAULT_CONFIG, type CampaignConfig } from '../engine';

export interface Preset {
  id: string;
  label: string;
  description: string;
  config: CampaignConfig;
}

const base = DEFAULT_CONFIG;

export const PRESETS: Preset[] = [
  {
    id: 'balanced',
    label: 'Balanced setup',
    description: 'A reasonable bid, a broad-enough audience and standard pacing.',
    config: base,
  },
  {
    id: 'bid-too-low',
    label: 'Bid too low',
    description: 'The ad rarely beats rivals or the reserve price, so most of the budget is left unspent.',
    config: { ...base, bid: 0.4 },
  },
  {
    id: 'too-narrow',
    label: 'Targeting too narrow',
    description: 'So few people match that the campaign cannot spend its budget, even when it wins.',
    config: {
      ...base,
      targeting: { countries: ['JP'], ages: ['18–24'], gender: 'female', devices: ['Desktop'], interests: ['Gaming'] },
    },
  },
  {
    id: 'gone-by-noon',
    label: 'Budget gone by noon',
    description: 'Accelerated pacing with a small budget spends everything in the morning.',
    config: { ...base, pacing: 'accelerated', dailyBudget: 7000 },
  },
];
