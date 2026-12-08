import { AuctionInspector } from './components/AuctionInspector';
import { ConfigPanel } from './components/ConfigPanel';
import { Funnel } from './components/Funnel';
import { Header } from './components/Header';
import { HourlyChart } from './components/HourlyChart';
import { KpiCards } from './components/KpiCards';
import { useSim } from './state/store';

export default function App() {
  const result = useSim((s) => s.result);
  const config = useSim((s) => s.config);
  const compareA = useSim((s) => s.compareA);
  const running = useSim((s) => s.running);

  return (
    <div className="app">
      <Header />
      <main className="layout">
        <ConfigPanel />
        <div className={`results ${running && result ? 'stale' : ''}`}>
          {!result ? (
            <div className="panel loading">Building the simulated marketplace…</div>
          ) : (
            <>
              {compareA && <p className="compare-banner">Deltas compare the current settings with scenario A.</p>}
              <KpiCards result={result} compare={compareA?.result ?? null} budget={config.dailyBudget} />
              <div className="grid-2">
                <Funnel result={result} />
                <div className="stack">
                  <HourlyChart result={result} compare={compareA?.result ?? null} budget={config.dailyBudget} />
                  <AuctionInspector result={result} />
                </div>
              </div>
            </>
          )}
        </div>
      </main>
      <footer className="footer muted small">
        Synthetic marketplace: 2M simulated people, 20M ad requests per day and 8 rival advertisers. Numbers illustrate how delivery works. They do not predict real results.
      </footer>
    </div>
  );
}
