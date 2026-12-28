import { countAnswers } from './plan.js';
import type { ActivationState, PlanDraft, SealedVersion, Tenant } from './types.js';

export interface HolderSnapshot {
  plan: PlanDraft;
  versions: readonly SealedVersion[];
  activation?: ActivationState;
}

export interface TenantMetrics {
  policies: number;
  enrolled: number;
  started: number;
  sealed: number;
  activationRate: number;
  sealRate: number;
  medianAssets: number;
  activations: number;
}

function median(xs: number[]): number {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
}

export function tenantMetrics(tenant: Tenant, holders: readonly HolderSnapshot[]): TenantMetrics {
  const started = holders.filter((h) => countAnswers(h.plan.answers) > 0 || h.plan.assets.length > 0);
  const sealed = holders.filter((h) => h.versions.length > 0);
  const pct = (a: number, b: number) => (b ? Math.round((a / b) * 1000) / 10 : 0);
  return {
    policies: tenant.policies,
    enrolled: holders.length,
    started: started.length,
    sealed: sealed.length,
    activationRate: pct(started.length, tenant.policies),
    sealRate: pct(sealed.length, started.length),
    medianAssets: median(sealed.map((h) => h.versions.at(-1)!.content.assets.length)),
    activations: holders.filter((h) => h.activation).length,
  };
}

export function annualCost(policies: number, pricePerPolicyCents: number): { totalEuros: number; perPolicyMonthEuros: number } {
  return {
    totalEuros: Math.round((policies * pricePerPolicyCents) / 100),
    perPolicyMonthEuros: Math.round(pricePerPolicyCents / 12) / 100,
  };
}
