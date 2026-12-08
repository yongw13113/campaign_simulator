import { create } from 'zustand';
import { DEFAULT_CONFIG, type CampaignConfig, type SimResult } from '../engine';
import type { SimRequest, SimResponse } from '../worker/sim.worker';
import { PRESETS } from './presets';

export interface Snapshot {
  config: CampaignConfig;
  result: SimResult;
}

interface State {
  config: CampaignConfig;
  presetId: string | null;
  result: SimResult | null;
  running: boolean;
  lastRunMs: number | null;
  compareA: Snapshot | null;
  setConfig: (patch: Partial<CampaignConfig>) => void;
  applyPreset: (id: string) => void;
  saveA: () => void;
  clearA: () => void;
}

const worker = new Worker(new URL('../worker/sim.worker.ts', import.meta.url), { type: 'module' });
let lastId = 0;
let timer: ReturnType<typeof setTimeout> | undefined;

export const useSim = create<State>((set, get) => {
  worker.onmessage = (e: MessageEvent<SimResponse>) => {
    // Ignore stale answers; only the latest request matters.
    if (e.data.id !== lastId) return;
    set({ result: e.data.result, running: false, lastRunMs: e.data.ms });
  };

  /** Debounce: sliders fire many changes, simulate once they settle. */
  const schedule = () => {
    set({ running: true });
    clearTimeout(timer);
    timer = setTimeout(() => {
      const msg: SimRequest = { id: ++lastId, config: get().config };
      worker.postMessage(msg);
    }, 120);
  };
  queueMicrotask(schedule);

  return {
    config: DEFAULT_CONFIG,
    presetId: 'balanced',
    result: null,
    running: true,
    lastRunMs: null,
    compareA: null,
    setConfig: (patch) => {
      set({ config: { ...get().config, ...patch }, presetId: null });
      schedule();
    },
    applyPreset: (id) => {
      const p = PRESETS.find((x) => x.id === id);
      if (!p) return;
      set({ config: p.config, presetId: id });
      schedule();
    },
    saveA: () => {
      const { config, result } = get();
      if (result) set({ compareA: { config, result } });
    },
    clearA: () => set({ compareA: null }),
  };
});
