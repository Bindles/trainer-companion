import { PERFORMANCE_BUDGETS } from './performance-budgets.js';

const MB = 1_000_000;

export interface NativeBundleBudget {
  hbcMegabytes: number;
  jsMegabytes: number;
}

export interface NativeBundleSizeCheck {
  name: string;
  ok: boolean;
  detail: string;
}

function describe(bytes: number): string {
  return `${bytes.toLocaleString()} bytes (${(bytes / MB).toFixed(2)} MB)`;
}

/** Compare the two exported artifacts against the native budgets. */
export function nativeBundleChecks(
  hbcBytes: number,
  jsBytes: number,
  budget: NativeBundleBudget = PERFORMANCE_BUDGETS.native,
  platform = 'Native',
): NativeBundleSizeCheck[] {
  return [
    {
      name: `${platform} HBC bundle`,
      ok: hbcBytes <= budget.hbcMegabytes * MB,
      detail: `${describe(hbcBytes)} / ${budget.hbcMegabytes} MB budget`,
    },
    {
      name: `${platform} JS bundle`,
      ok: jsBytes <= budget.jsMegabytes * MB,
      detail: `${describe(jsBytes)} / ${budget.jsMegabytes} MB budget`,
    },
  ];
}
