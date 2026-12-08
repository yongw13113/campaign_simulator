/// <reference lib="webworker" />
import { generateWorld, simulate, type CampaignConfig, type SimResult } from '../engine';

export interface SimRequest {
  id: number;
  config: CampaignConfig;
}
export interface SimResponse {
  id: number;
  result: SimResult;
  ms: number;
}

// The synthetic marketplace is built once; every config replays the same day.
const world = generateWorld();

self.onmessage = (e: MessageEvent<SimRequest>) => {
  const t0 = performance.now();
  const result = simulate(world, e.data.config);
  const msg: SimResponse = { id: e.data.id, result, ms: performance.now() - t0 };
  (self as unknown as DedicatedWorkerGlobalScope).postMessage(msg);
};
