import type { SimResult } from '../engine';
import { fmtCount } from '../lib/format';

interface Stage {
  label: string;
  value: number;
  help: string;
  /** Requests dropped between the previous stage and this one, with reasons. */
  losses?: { label: string; value: number }[];
}

function stages(r: SimResult): Stage[] {
  const L = r.losses;
  return [
    { label: 'Ad requests', value: r.funnel.requests, help: 'Every time a person opens a page or app with an ad slot.' },
    { label: 'Match targeting', value: r.funnel.inAudience, help: 'Requests from people your targeting includes.', losses: [{ label: 'not in audience', value: L.notInAudience }] },
    { label: 'Pass budget & pacing', value: r.funnel.passedBudget, help: 'The pacing controller decides whether to bid at all.', losses: [{ label: 'held back by pacing', value: L.throttled }, { label: 'budget spent', value: L.budgetExhausted }] },
    { label: 'Under frequency cap', value: r.funnel.underFrequencyCap, help: 'People who have not yet seen the ad too often today.', losses: [{ label: 'frequency capped', value: L.frequencyCapped }] },
    { label: 'Won auction', value: r.funnel.won, help: 'Highest eCPM wins. Each win is an impression.', losses: [{ label: 'outbid by rivals', value: L.outbid }, { label: 'below reserve price', value: L.belowReserve }] },
    { label: 'Clicks', value: r.kpis.clicks, help: 'Depends on the predicted click rate of the people reached.' },
    { label: 'Conversions', value: r.kpis.conversions, help: 'Clicks that turned into a purchase or sign-up.' },
  ];
}

export function Funnel({ result }: { result: SimResult }) {
  const list = stages(result);
  // Square-root scale: the funnel spans many orders of magnitude.
  const max = Math.sqrt(list[0].value);
  return (
    <section className="panel">
      <h3>Delivery funnel</h3>
      <p className="muted small">Where your potential impressions go. Bars use a square-root scale.</p>
      <ol className="funnel">
        {list.map((s) => {
          const shown = s.losses?.filter((l) => l.value > 0) ?? [];
          return (
            <li key={s.label}>
              {shown.length > 0 && (
                <div className="loss">
                  {shown.map((l) => (
                    <span key={l.label}>
                      <span className="loss-dot" aria-hidden />−{fmtCount(l.value)} {l.label}
                    </span>
                  ))}
                </div>
              )}
              <div className="stage" title={s.help}>
                <span className="stage-label">{s.label}</span>
                <span className="stage-bar">
                  <span style={{ width: `${max ? Math.max((Math.sqrt(s.value) / max) * 100, s.value > 0 ? 0.6 : 0) : 0}%` }} />
                </span>
                <span className="stage-value">{fmtCount(s.value)}</span>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
