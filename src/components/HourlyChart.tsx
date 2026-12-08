import { useState } from 'react';
import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { HourlySeries, SimResult } from '../engine';
import { fmtCount, fmtHour, fmtMoney } from '../lib/format';

const METRICS: { id: keyof HourlySeries; label: string; format: (n: number) => string }[] = [
  { id: 'spend', label: 'Spend', format: fmtMoney },
  { id: 'impressions', label: 'Impressions', format: fmtCount },
  { id: 'clicks', label: 'Clicks', format: fmtCount },
  { id: 'conversions', label: 'Conversions', format: fmtCount },
];

function pacingNote(r: SimResult, budget: number) {
  if (r.pacing.budgetExhaustedHour != null)
    return `Budget ran out at ${fmtHour(r.pacing.budgetExhaustedHour)}. Nothing is shown for the rest of the day.`;
  if (r.autoBid != null && r.kpis.spend >= budget * 0.95)
    return 'Auto bidding chose a bid low enough that the budget lasts the whole day, so pacing did not need to hold back.';
  if (r.pacing.mode === 'standard' && r.pacing.passRate < 0.999)
    return `Standard pacing entered ${(r.pacing.passRate * 100).toFixed(0)}% of eligible auctions so the budget lasts all day.`;
  return 'The campaign could not spend its whole budget, so pacing did not need to hold back.';
}

export function HourlyChart({ result, compare, budget }: { result: SimResult; compare: SimResult | null; budget: number }) {
  const [metric, setMetric] = useState<keyof HourlySeries>('spend');
  const m = METRICS.find((x) => x.id === metric)!;
  const data = result.hourly[metric].map((v, h) => ({ hour: h, now: v, a: compare?.hourly[metric][h] }));

  return (
    <section className="panel">
      <div className="panel-head">
        <h3>
          <select className="title-select" value={metric} onChange={(e) => setMetric(e.target.value as keyof HourlySeries)} aria-label="Metric">
            {METRICS.map((x) => (
              <option key={x.id} value={x.id}>{x.label} by hour</option>
            ))}
          </select>
        </h3>
      </div>
      <div className="chart">
        <ResponsiveContainer width="100%" height={220}>
          <LineChart data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid stroke="var(--grid)" vertical={false} />
            <XAxis dataKey="hour" tickFormatter={(h: number) => `${h}h`} interval={2} tick={{ fill: 'var(--text-2)', fontSize: 12 }} axisLine={{ stroke: 'var(--grid)' }} tickLine={false} />
            <YAxis tickFormatter={(v: number) => m.format(v)} width={56} tick={{ fill: 'var(--text-2)', fontSize: 12 }} axisLine={false} tickLine={false} />
            <Tooltip
              formatter={(v, name) => [m.format(Number(v)), name === 'a' ? 'Scenario A' : 'Current']}
              labelFormatter={(h) => fmtHour(Number(h))}
              contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, color: 'var(--text-1)' }}
              cursor={{ stroke: 'var(--text-2)', strokeDasharray: '3 3' }}
            />
            {compare && <Legend formatter={(v) => (v === 'a' ? 'Scenario A' : 'Current')} wrapperStyle={{ fontSize: 12, color: 'var(--text-2)' }} />}
            {compare && <Line type="monotone" dataKey="a" stroke="var(--series-2)" strokeWidth={2} strokeDasharray="5 4" dot={false} isAnimationActive={false} />}
            <Line type="monotone" dataKey="now" stroke="var(--series-1)" strokeWidth={2} dot={false} activeDot={{ r: 4 }} isAnimationActive={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <p className="note">{pacingNote(result, budget)}</p>
    </section>
  );
}
