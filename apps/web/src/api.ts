import type {
  ActivationState,
  Holder,
  PlanDraft,
  Release,
  TenantKind,
  TrustedPerson,
  IntegrationMode,
} from '@perdura/domain';
import type { Progress, PlanWarning, TenantMetrics } from '@perdura/domain';

export interface Brand {
  displayName: string;
  accent: string;
}

export interface HolderView {
  holder: Holder;
  brand: Brand;
  plan: PlanDraft;
  versions: { version: number; sealedAt: string; hash: string }[];
  activation: ActivationState | null;
  progress: Progress;
  warnings: PlanWarning[];
  unsealedChanges: boolean;
}

export interface HeirView {
  holderName: string;
  brand: Brand;
  person: TrustedPerson;
  sealedAt: string;
  activation: ActivationState | null;
  release: Release | null;
}

export interface PanelView {
  tenant: { id: string; kind: TenantKind; brand: Brand; integration: IntegrationMode; canVerifyDeaths: boolean };
  metrics: TenantMetrics;
  cost: { totalEuros: number; perPolicyMonthEuros: number };
  cases: {
    holderId: string;
    holderName: string;
    policyRef: string;
    requester: { name: string; role: TrustedPerson['role'] } | null;
    assets: number;
    activation: ActivationState;
    canVerify: boolean;
  }[];
  holders: { id: string; name: string; sealed: boolean }[];
}

export interface TenantSummary {
  id: string;
  kind: TenantKind;
  brand: Brand;
  canVerifyDeaths: boolean;
}

export class ApiError extends Error {}

export async function api<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const json = await res.json();
  if (!res.ok) throw new ApiError(json.message ?? json.error ?? `Error ${res.status}`);
  return json as T;
}
