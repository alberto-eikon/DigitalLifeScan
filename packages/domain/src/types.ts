declare const brand: unique symbol;
export type Brand<T, B extends string> = T & { readonly [brand]: B };

export type TenantId = Brand<string, 'TenantId'>;
export type HolderId = Brand<string, 'HolderId'>;
export type PersonId = Brand<string, 'PersonId'>;
export type AssetId = Brand<string, 'AssetId'>;

export type TenantKind = 'correduria' | 'mutua' | 'aseguradora' | 'asistencia';
export type IntegrationMode = 'enlace_marca' | 'area_cliente' | 'siniestro_api';

export interface Tenant {
  id: TenantId;
  kind: TenantKind;
  brand: { displayName: string; accent: string };
  integration: IntegrationMode;
  canVerifyDeaths: boolean;
  pricePerPolicyCents: number;
  policies: number;
}

export interface Holder {
  id: HolderId;
  tenantId: TenantId;
  insurerId: TenantId;
  name: string;
  email: string;
  policyRef: string;
}

export type CategoryId =
  | 'archivos'
  | 'identidad'
  | 'suscripciones'
  | 'correo'
  | 'patrimonio'
  | 'dinero'
  | 'documentos'
  | 'dispositivos';

export type ScanAnswers = Partial<Record<CategoryId, readonly string[]>>;

export type Instruction =
  | 'conservar'
  | 'cancelar'
  | 'transferir'
  | 'entregar'
  | 'borrar'
  | 'solicitar_acceso'
  | 'conmemorativa';

export type PersonRole =
  | 'heredero_digital'
  | 'pareja'
  | 'hijo'
  | 'hermano'
  | 'abogado'
  | 'gestor'
  | 'amigo';

export interface Asset {
  id: AssetId;
  category: CategoryId;
  label: string;
  serviceId?: string;
  instruction?: Instruction;
  responsibleId?: PersonId;
  source: 'escaneo' | 'manual';
}

export interface TrustedPerson {
  id: PersonId;
  name: string;
  contact: string;
  role: PersonRole;
}

export interface PlanDraft {
  holderId: HolderId;
  answers: ScanAnswers;
  assets: readonly Asset[];
  people: readonly TrustedPerson[];
  waitingDays: number;
}

export interface SealedVersion {
  version: number;
  sealedAt: string;
  hash: string;
  content: PlanDraft;
}

export type ActivationState =
  | { tag: 'solicitada'; requestedBy: PersonId; at: string }
  | { tag: 'verificada'; requestedBy: PersonId; verifiedBy: TenantId; claimRef: string; releaseAt: string }
  | { tag: 'liberada'; requestedBy: PersonId; claimRef: string; at: string }
  | { tag: 'detenida'; by: 'titular' | 'entidad'; reason: string; at: string };

export type ActivationEvent =
  | { type: 'VERIFICAR'; tenant: Tenant; claimRef: string; now: Date }
  | { type: 'TICK'; now: Date }
  | { type: 'DETENER'; by: 'titular' | 'entidad'; reason: string; now: Date };

export interface ReleasedItem {
  asset: Asset;
  steps: readonly string[];
}

export interface Release {
  person: TrustedPerson;
  items: readonly ReleasedItem[];
}

export class DomainError extends Error {
  constructor(
    readonly code:
      | 'no_es_persona_del_plan'
      | 'entidad_sin_capacidad'
      | 'transicion_invalida'
      | 'plan_sin_sellar'
      | 'no_liberado'
      | 'espera_fuera_de_rango',
    message: string,
  ) {
    super(message);
  }
}
