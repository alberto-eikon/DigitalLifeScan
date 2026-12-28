import { categoryOf, serviceOf } from './catalog.js';
import {
  DomainError,
  type Asset,
  type AssetId,
  type CategoryId,
  type HolderId,
  type Instruction,
  type PersonId,
  type PlanDraft,
  type ScanAnswers,
  type SealedVersion,
  type TrustedPerson,
} from './types.js';

export const MAX_WAITING_DAYS = 30;

export function emptyPlan(holderId: HolderId): PlanDraft {
  return { holderId, answers: {}, assets: [], people: [], waitingDays: 15 };
}

export function scanAssetId(serviceId: string): AssetId {
  return `scan:${serviceId}` as AssetId;
}

export function countAnswers(answers: ScanAnswers): number {
  return Object.values(answers).reduce((n, list) => n + (list?.length ?? 0), 0);
}

export function scanToAssets(answers: ScanAnswers, previous: readonly Asset[]): Asset[] {
  const kept = new Map(previous.map((a) => [a.id, a]));
  const fromScan: Asset[] = [];
  for (const [category, ids] of Object.entries(answers) as [CategoryId, readonly string[]][]) {
    for (const serviceId of ids ?? []) {
      const service = serviceOf(serviceId);
      if (!service || service.category !== category) continue;
      const id = scanAssetId(serviceId);
      fromScan.push(kept.get(id) ?? { id, category, label: service.label, serviceId, source: 'escaneo' });
    }
  }
  return [...fromScan, ...previous.filter((a) => a.source === 'manual')];
}

export function applyScan(plan: PlanDraft, answers: ScanAnswers): PlanDraft {
  return { ...plan, answers, assets: scanToAssets(answers, plan.assets) };
}

export function addManualAsset(plan: PlanDraft, id: AssetId, label: string, category: CategoryId): PlanDraft {
  const name = label.trim();
  if (!name) return plan;
  const asset: Asset = { id, category, label: name, source: 'manual', instruction: categoryOf(category).defaultInstruction };
  return { ...plan, assets: [...plan.assets, asset] };
}

export function updateAsset(
  plan: PlanDraft,
  id: AssetId,
  patch: { instruction?: Instruction | null; responsibleId?: PersonId | null },
): PlanDraft {
  if (patch.responsibleId && !plan.people.some((p) => p.id === patch.responsibleId)) {
    throw new DomainError('no_es_persona_del_plan', 'El responsable debe ser una persona designada en el plan');
  }
  return {
    ...plan,
    assets: plan.assets.map((a) => {
      if (a.id !== id) return a;
      const next: Asset = { ...a };
      if (patch.instruction !== undefined) {
        if (patch.instruction === null) delete next.instruction;
        else next.instruction = patch.instruction;
      }
      if (patch.responsibleId !== undefined) {
        if (patch.responsibleId === null) delete next.responsibleId;
        else next.responsibleId = patch.responsibleId;
      }
      return next;
    }),
  };
}

export function removeAsset(plan: PlanDraft, id: AssetId): PlanDraft {
  const asset = plan.assets.find((a) => a.id === id);
  if (!asset) return plan;
  const answers =
    asset.serviceId === undefined
      ? plan.answers
      : { ...plan.answers, [asset.category]: (plan.answers[asset.category] ?? []).filter((s) => s !== asset.serviceId) };
  return { ...plan, answers, assets: plan.assets.filter((a) => a.id !== id) };
}

export function addPerson(plan: PlanDraft, person: TrustedPerson): PlanDraft {
  if (!person.name.trim()) return plan;
  return { ...plan, people: [...plan.people, { ...person, name: person.name.trim(), contact: person.contact.trim() }] };
}

export function removePerson(plan: PlanDraft, id: PersonId): PlanDraft {
  return {
    ...plan,
    people: plan.people.filter((p) => p.id !== id),
    assets: plan.assets.map((a) => {
      if (a.responsibleId !== id) return a;
      const { responsibleId: _gone, ...rest } = a;
      return rest;
    }),
  };
}

export function setWaitingDays(plan: PlanDraft, days: number): PlanDraft {
  if (!Number.isInteger(days) || days < 0 || days > MAX_WAITING_DAYS) {
    throw new DomainError('espera_fuera_de_rango', `El periodo de espera debe estar entre 0 y ${MAX_WAITING_DAYS} días`);
  }
  return { ...plan, waitingDays: days };
}

export interface Progress {
  total: number;
  withInstruction: number;
  pct: number;
}

export function planProgress(plan: PlanDraft): Progress {
  const total = plan.assets.length;
  const withInstruction = plan.assets.filter((a) => a.instruction).length;
  return { total, withInstruction, pct: total ? Math.round((withInstruction / total) * 100) : 0 };
}

export type PlanWarning = 'sin_activos' | 'sin_personas' | 'sin_heredero_digital';

export function planWarnings(plan: PlanDraft): PlanWarning[] {
  const w: PlanWarning[] = [];
  if (plan.assets.length === 0) w.push('sin_activos');
  if (plan.people.length === 0) w.push('sin_personas');
  const unassigned = plan.assets.some((a) => !a.responsibleId);
  if (unassigned && !plan.people.some((p) => p.role === 'heredero_digital')) w.push('sin_heredero_digital');
  return w;
}

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonical(v)}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

export function sealPlan(
  plan: PlanDraft,
  previous: readonly SealedVersion[],
  now: Date,
  hash: (text: string) => string,
): SealedVersion {
  const last = previous.at(-1);
  return {
    version: (last?.version ?? 0) + 1,
    sealedAt: now.toISOString(),
    hash: hash(canonical(plan)),
    content: structuredClone(plan),
  };
}

export function hasUnsealedChanges(plan: PlanDraft, versions: readonly SealedVersion[]): boolean {
  const last = versions.at(-1);
  return !last || canonical(last.content) !== canonical(plan);
}
