import type { SimResult } from '../engine';
import { fmtHour, fmtMoney, fmtPct } from '../lib/format';

export function AuctionInspector({ result }: { result: SimResult }) {
  const a = result.auction;
  if (!a) {
    return (
      <section className="panel">
        <h3>Inside one auction</h3>
        <p className="muted">Your ad did not enter any auction. Check targeting, budget and frequency cap.</p>
      </section>
    );
  }
  const youIdx = a.candidates.findIndex((c) => c.isYou);
  const you = a.candidates[youIdx];
  const belowReserve = you.ecpm < a.reservePrice;
  const won = youIdx === 0 && !belowReserve;
  const winner = a.candidates[0];
  const u = a.user;

  let verdict: string;
  if (won) {
    const pay = a.clearingEcpm;
    verdict = `You win with eCPM ${fmtMoney(you.ecpm)} and pay ${fmtMoney(pay)} per 1,000 impressions: just enough to beat the next ad${pay === a.reservePrice ? ' (the reserve price)' : ''}, not your full bid.`;
  } else if (belowReserve) {
    verdict = `Your eCPM ${fmtMoney(you.ecpm)} is below the reserve price of ${fmtMoney(a.reservePrice)}, so your ad cannot be shown. Raise the bid or improve the creative.`;
  } else {
    const gap = winner.ecpm / you.ecpm - 1;
    verdict = `${winner.name} wins. You would need about ${(gap * 100).toFixed(0)}% more eCPM: a higher bid, or a better predicted CTR from a stronger creative.`;
  }

  return (
    <section className="panel">
      <h3>Inside one auction</h3>
      <p className="muted small">
        Request at {fmtHour(a.hour)} from a {u.gender}, {u.age}, {u.country}, {u.device.toLowerCase()} user
        {u.interests.length ? ` interested in ${u.interests.join(', ')}` : ''}.
      </p>
      <table className="auction">
        <thead>
          <tr>
            <th>Rank</th>
            <th>Ad</th>
            <th>Bid</th>
            <th className="num">pCTR</th>
            <th className="num">eCPM</th>
          </tr>
        </thead>
        <tbody>
          {a.candidates.map((c, i) => (
            <tr key={c.name} className={c.isYou ? 'you' : ''}>
              <td>{i + 1}</td>
              <td>{c.name}{c.isYou && ' ★'}</td>
              <td>{c.bidLabel}</td>
              <td className="num">{fmtPct(c.pctr, 2)}</td>
              <td className="num">{fmtMoney(c.ecpm)}</td>
            </tr>
          ))}
          <tr className="reserve">
            <td />
            <td colSpan={3}>Reserve price (minimum eCPM)</td>
            <td className="num">{fmtMoney(a.reservePrice)}</td>
          </tr>
        </tbody>
      </table>
      <p className={`verdict ${won ? 'good' : 'warn'}`}>{verdict}</p>
      <p className="muted small">eCPM is the expected value of showing an ad 1,000 times. Ads with different bid types compete on this one number.</p>
    </section>
  );
}
