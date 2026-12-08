import { SCALE, type SimResult } from '../engine';
import { fmtCount, fmtHour, fmtMoney, fmtPct } from '../lib/format';

/** Fewer than ~10 simulated conversions: rates swing a lot on luck. */
const lowVolume = (r: SimResult) => r.kpis.conversions < 10 * SCALE;
const LOW = 'Too few conversions to be reliable';

interface Kpi {
  label: string;
  value: (r: SimResult) => number;
  format: (n: number) => string;
  sub?: (r: SimResult) => string;
  /** true when a lower value is better (costs) */
  lowerIsBetter?: boolean;
}

const KPIS: Kpi[] = [
  { label: 'Spend', value: (r) => r.kpis.spend, format: fmtMoney, sub: (r) => (r.pacing.budgetExhaustedHour != null ? `Budget ran out at ${fmtHour(r.pacing.budgetExhaustedHour)}` : 'of daily budget') },
  { label: 'Impressions', value: (r) => r.kpis.impressions, format: fmtCount, sub: (r) => `Reach ${fmtCount(r.kpis.reach)} people` },
  { label: 'Win rate', value: (r) => r.kpis.winRate, format: (n) => fmtPct(n, 0), sub: () => 'of auctions entered' },
  { label: 'Clicks', value: (r) => r.kpis.clicks, format: fmtCount, sub: (r) => `CTR ${fmtPct(r.kpis.ctr, 2)}` },
  { label: 'Conversions', value: (r) => r.kpis.conversions, format: fmtCount, sub: (r) => (lowVolume(r) ? LOW : `CVR ${r.kpis.clicks ? fmtPct(r.kpis.conversions / r.kpis.clicks) : '–'}`) },
  { label: 'Cost per conversion', value: (r) => r.kpis.cpa, format: (n) => (n ? fmtMoney(n) : '–'), sub: (r) => (lowVolume(r) ? LOW : `CPC ${r.kpis.cpc ? fmtMoney(r.kpis.cpc) : '–'}`), lowerIsBetter: true },
];

function Delta({ now, before, lowerIsBetter }: { now: number; before: number; lowerIsBetter?: boolean }) {
  if (!before || !now) return null;
  const d = now / before - 1;
  if (Math.abs(d) < 0.005) return <span className="delta flat">= A</span>;
  const good = lowerIsBetter ? d < 0 : d > 0;
  return (
    <span className={`delta ${good ? 'up' : 'down'}`} title="Change vs scenario A">
      {d > 0 ? '▲' : '▼'} {Math.abs(d * 100).toFixed(0)}% vs A
    </span>
  );
}

export function KpiCards({ result, compare, budget }: { result: SimResult; compare: SimResult | null; budget: number }) {
  return (
    <div className="kpis">
      {KPIS.map((k) => (
        <div className="kpi" key={k.label}>
          <div className="kpi-label">{k.label}</div>
          <div className="kpi-value">{k.format(k.value(result))}</div>
          <div className={`kpi-sub ${k.sub?.(result) === LOW ? 'low' : ''}`}>
            {k.label === 'Spend' && result.pacing.budgetExhaustedHour == null ? `${fmtPct(result.kpis.spend / budget, 0)} of daily budget` : k.sub?.(result)}
          </div>
          {compare && <Delta now={k.value(result)} before={k.value(compare)} lowerIsBetter={k.lowerIsBetter} />}
        </div>
      ))}
    </div>
  );
}
