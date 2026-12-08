import { PRESETS } from '../state/presets';
import { useSim } from '../state/store';

export function Header() {
  const presetId = useSim((s) => s.presetId);
  const applyPreset = useSim((s) => s.applyPreset);
  const running = useSim((s) => s.running);
  const preset = PRESETS.find((p) => p.id === presetId);

  return (
    <header className="header">
      <div className="brand">
        <h1>Campaign simulator</h1>
        <span className="badge demo">Demo model, not real data</span>
        <span className={`status ${running ? 'busy' : ''}`} aria-live="polite">{running ? 'Simulating…' : 'Up to date'}</span>
      </div>
      <label className="preset">
        <span>Scenario</span>
        <select value={presetId ?? ''} onChange={(e) => applyPreset(e.target.value)}>
          {!presetId && <option value="">Custom settings</option>}
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>{p.label}</option>
          ))}
        </select>
      </label>
      {preset && <p className="preset-desc">{preset.description}</p>}
    </header>
  );
}
