import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import type { ActivationState, Holder, HolderId, PlanDraft, SealedVersion, Tenant, TenantId } from '@perdura/domain';

export interface AuditEntry {
  at: string;
  holderId: HolderId;
  actor: string;
  action: string;
}

export interface OutboxMessage {
  at: string;
  to: string;
  subject: string;
  body: string;
}

export interface HolderRecord {
  holder: Holder;
  plan: PlanDraft;
  versions: SealedVersion[];
  activation?: ActivationState;
}

export type TenantRecord = Tenant & { webhookSecret?: string; insurerId?: TenantId };

export interface Data {
  tenants: Record<string, TenantRecord>;
  holders: Record<string, HolderRecord>;
  audit: AuditEntry[];
  outbox: OutboxMessage[];
  clockOffsetMs: number;
  seq: number;
}

export interface Store {
  data: Data;
  save(): void;
}

export function memoryStore(data: Data): Store {
  return { data, save() {} };
}

export function fileStore(path: string, seed: () => Data): Store {
  const data: Data = existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : seed();
  const store = {
    data,
    save() {
      mkdirSync(dirname(path), { recursive: true });
      writeFileSync(path, JSON.stringify(store.data, null, 2));
    },
  };
  store.save();
  return store;
}

export function tenantOf(data: Data, id: string): TenantRecord | undefined {
  return data.tenants[id as TenantId];
}
