import { useMemo } from 'react';
import {
  AGES,
  COUNTRIES,
  DEVICES,
  INTERESTS,
  SCALE,
  SIM_USERS,
  audienceShare,
  generateUsers,
  type BidType,
  type CampaignConfig,
  type Gender,
  type Objective,
  type Targeting,
} from '../engine';
import { fmtCount, fmtMoney } from '../lib/format';
import { useSim } from '../state/store';

// Same seeded users the worker simulates, so the estimate matches delivery.
const users = generateUsers();
const POPULATION = SIM_USERS * SCALE;

const BID_TYPES: { id: BidType; label: string; unit: string; min: number; max: number; step: number; start: number; note: string }[] = [
  { id: 'cpc', label: 'Cost per click (CPC)', unit: 'per click', min: 0.1, max: 5, step: 0.05, start: 1.2,
    note: 'You pay when someone clicks. Ranking value: eCPM = bid × predicted CTR × 1,000.' },
  { id: 'cpm', label: 'Cost per 1,000 impressions (CPM)', unit: 'per 1,000 impressions', min: 1, max: 30, step: 0.5, start: 10,
    note: 'You pay for impressions. Your eCPM is simply your bid, whatever the click rate.' },
  { id: 'cpa', label: 'Cost per action (CPA)', unit: 'per conversion', min: 1, max: 100, step: 1, start: 20,
    note: 'Ranking value: eCPM = bid × predicted CTR × predicted CVR × 1,000. Charged per impression in this demo.' },
  { id: 'auto', label: 'Lowest cost (auto bid)', unit: '', min: 0, max: 0, step: 0, start: 0,
    note: 'The system picks the bid that spends your budget for the most results, and bids more on likely converters.' },
];

type ListKey = 'countries' | 'ages' | 'devices' | 'interests';

function Chips<T extends string>({ options, selected, onToggle, label }: { options: readonly T[]; selected: T[]; onToggle: (v: T) => void; label: string }) {
  return (
    <div className="chips" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o} type="button" className={selected.includes(o) ? 'chip on' : 'chip'} aria-pressed={selected.includes(o)} onClick={() => onToggle(o)}>
          {o}
        </button>
      ))}
    </div>
  );
}

function AudienceEstimate({ targeting }: { targeting: Targeting }) {
  const share = useMemo(() => audienceShare(users, targeting), [targeting]);
  const size = share * POPULATION;
  const [label, cls] = share < 0.05 ? ['Narrow', 'warn'] : share > 0.45 ? ['Broad', 'neutral'] : ['Balanced', 'good'];
  return (
    <div className="audience" aria-live="polite">
      <div className="audience-head">
        <span>Estimated audience</span>
        <span className={`badge ${cls}`}>{label}</span>
      </div>
      <div className="audience-size">
        {size === 0 ? 'No one matches' : `${fmtCount(size)} people`}
        <span className="muted"> · {(share * 100).toFixed(share < 0.01 ? 2 : 1)}% of {fmtCount(POPULATION)}</span>
      </div>
      <div className="meter" aria-hidden>
        <div style={{ width: `${Math.max(share * 100, share > 0 ? 1 : 0)}%` }} />
      </div>
      {share < 0.05 && share > 0 && <p className="hint">Small audiences hit frequency caps fast and leave budget unspent.</p>}
    </div>
  );
}

export function ConfigPanel() {
  const config = useSim((s) => s.config);
  const setConfig = useSim((s) => s.setConfig);
  const compareA = useSim((s) => s.compareA);
  const saveA = useSim((s) => s.saveA);
  const clearA = useSim((s) => s.clearA);
  const result = useSim((s) => s.result);
  const t = config.targeting;
  const bt = BID_TYPES.find((b) => b.id === config.bidType)!;

  const toggle = <K extends ListKey>(key: K, v: Targeting[K][number]) => {
    const list = t[key] as string[];
    const next = list.includes(v) ? list.filter((x) => x !== v) : [...list, v];
    // Interests may be empty (= everyone); other dimensions need at least one value.
    if (next.length === 0 && key !== 'interests') return;
    setConfig({ targeting: { ...t, [key]: next } });
  };
  const set = <K extends keyof CampaignConfig>(k: K, v: CampaignConfig[K]) => setConfig({ [k]: v } as Partial<CampaignConfig>);

  return (
    <aside className="panel config">
      <h2>Campaign settings</h2>

      <label className="field">
        <span>Objective</span>
        <select value={config.objective} onChange={(e) => set('objective', e.target.value as Objective)}>
          <option value="conversions">Conversions</option>
          <option value="clicks">Clicks</option>
          <option value="awareness">Awareness (impressions)</option>
        </select>
      </label>

      <fieldset>
        <legend>User targeting</legend>
        <div className="sub">Country</div>
        <Chips label="Country" options={COUNTRIES} selected={t.countries} onToggle={(v) => toggle('countries', v)} />
        <div className="sub">Age</div>
        <Chips label="Age" options={AGES} selected={t.ages} onToggle={(v) => toggle('ages', v)} />
        <div className="row">
          <label className="field inline">
            <span>Gender</span>
            <select value={t.gender} onChange={(e) => setConfig({ targeting: { ...t, gender: e.target.value as Gender } })}>
              <option value="all">All</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
            </select>
          </label>
          <div>
            <div className="sub">Device</div>
            <Chips label="Device" options={DEVICES} selected={t.devices} onToggle={(v) => toggle('devices', v)} />
          </div>
        </div>
        <div className="sub">Interests <span className="muted">(none = everyone)</span></div>
        <Chips label="Interests" options={INTERESTS} selected={t.interests} onToggle={(v) => toggle('interests', v)} />
        <AudienceEstimate targeting={t} />
      </fieldset>

      <fieldset>
        <legend>Bidding</legend>
        <label className="field">
          <span>Bid type</span>
          <select
            value={config.bidType}
            onChange={(e) => {
              const next = BID_TYPES.find((b) => b.id === e.target.value)!;
              setConfig({ bidType: next.id, bid: next.start });
            }}
          >
            {BID_TYPES.map((b) => (
              <option key={b.id} value={b.id}>{b.label}</option>
            ))}
          </select>
        </label>
        {config.bidType !== 'auto' ? (
          <label className="field">
            <span>
              Bid <strong>{fmtMoney(config.bid)}</strong> <span className="muted">{bt.unit}</span>
            </span>
            <input type="range" min={bt.min} max={bt.max} step={bt.step} value={config.bid} onChange={(e) => set('bid', Number(e.target.value))} />
          </label>
        ) : (
          result?.autoBid != null && (
            <p className="auto-bid">
              System bid: <strong>{fmtMoney(result.autoBid)}</strong> per{' '}
              {config.objective === 'awareness' ? '1,000 impressions' : config.objective === 'clicks' ? 'click' : 'conversion'}
              <span className="muted"> (set by objective: {config.objective})</span>
            </p>
          )
        )}
        <p className="note">{bt.note}</p>
      </fieldset>

      <fieldset>
        <legend>Budget and delivery</legend>
        <label className="field">
          <span>Daily budget <strong>{fmtMoney(config.dailyBudget)}</strong></span>
          <input type="range" min={500} max={30000} step={500} value={config.dailyBudget} onChange={(e) => set('dailyBudget', Number(e.target.value))} />
        </label>
        <div className="field">
          <span>Pacing</span>
          <div className="segmented" role="radiogroup" aria-label="Pacing">
            {(['standard', 'accelerated'] as const).map((p) => (
              <button key={p} type="button" role="radio" aria-checked={config.pacing === p} className={config.pacing === p ? 'on' : ''} onClick={() => set('pacing', p)}>
                {p === 'standard' ? 'Standard' : 'Accelerated'}
              </button>
            ))}
          </div>
        </div>
        <label className="field">
          <span>Creative quality <strong>{config.creativeQuality}/10</strong></span>
          <input type="range" min={1} max={10} step={1} value={config.creativeQuality} onChange={(e) => set('creativeQuality', Number(e.target.value))} />
        </label>
        <label className="field">
          <span>Frequency cap <strong>{config.frequencyCap}</strong> <span className="muted">impressions per person per day</span></span>
          <input type="range" min={1} max={10} step={1} value={config.frequencyCap} onChange={(e) => set('frequencyCap', Number(e.target.value))} />
        </label>
      </fieldset>

      <div className="compare">
        <button type="button" className="primary" onClick={saveA} disabled={!result}>
          {compareA ? 'Replace scenario A' : 'Save as scenario A'}
        </button>
        {compareA && (
          <button type="button" onClick={clearA}>Clear A</button>
        )}
      </div>
      <p className="muted small">Save a scenario, change settings, and compare the results side by side.</p>
    </aside>
  );
}
