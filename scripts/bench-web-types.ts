/**
 * Result contracts shared by the browser harness and the Node benchmark runner.
 * Keeping these in one module means a field cannot drift between the page that
 * measures it and the report that formats it.
 */
export interface Summary {
  n: number;
  p50: number;
  p95: number;
  max: number;
}

export interface Meta {
  chars: number;
  bytes: number;
  pokemon: number;
  messages: number;
  scans: number;
  parties: number;
  friends: number;
  cupTeams: number;
}

export interface RawResult {
  putSync: Summary;
  txTotal: Summary;
  bytes: number;
}

export interface ActionResult {
  action: string;
  actions: Summary;
  putSync: Summary;
  writes: number;
  bytes: number;
}

export interface BurstResult {
  actions: number;
  writes: number;
  elapsedMs: number;
  putSyncTotalMs: number;
  putSync: Summary;
  bytes: number;
}

export interface LocalRawResult {
  fits: boolean;
  error: string | null;
  chars: number;
  bytes: number;
  stringifyMs: number;
  setItemMs: number;
  storedChars: number;
}

export interface MemoryResult {
  iterations: number;
  beforeBytes: number;
  peakBytes: number;
  afterBytes: number;
  retainedBytes: number;
}

export interface LocalActionResult {
  fits: boolean;
  error: string | null;
  actions: Summary;
  saves: Summary;
  writes: number;
  bytes: number;
}
