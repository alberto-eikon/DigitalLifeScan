import { createHash } from 'node:crypto';
import {
  addPerson,
  applyScan,
  CATEGORIES,
  emptyPlan,
  openActivation,
  sealPlan,
  servicesIn,
  transition,
  updateAsset,
  type Holder,
  type HolderId,
  type PersonId,
  type PlanDraft,
  type ScanAnswers,
  type TenantId,
} from '@perdura/domain';
import type { Data, HolderRecord, TenantRecord } from './store.js';

export const DEMO = {
  broker: 'correduria-demo' as TenantId,
  mutual: 'mutua-demo' as TenantId,
  mutualSecret: 'secreto-demo-no-usar-en-produccion',
  newHolder: 'h-maria' as HolderId,
  sealedHolder: 'h-carmen' as HolderId,
  heir: 'p-lucia' as PersonId,
  son: 'p-javier' as PersonId,
};

const sha = (s: string) => createHash('sha256').update(s).digest('hex');

function rng(seed: number) {
  let x = seed;
  return () => {
    x = (x * 1103515245 + 12345) % 2 ** 31;
    return x / 2 ** 31;
  };
}

function randomAnswers(r: () => number): ScanAnswers {
  const answers: ScanAnswers = {};
  for (const c of CATEGORIES) answers[c.id] = servicesIn(c.id).filter(() => r() < 0.45).map((s) => s.id);
  return answers;
}

function carmenPlan(): PlanDraft {
  let p = applyScan(emptyPlan(DEMO.sealedHolder), {
    archivos: ['google-photos', 'disco-externo-fotos'],
    identidad: ['facebook', 'instagram', 'whatsapp'],
    suscripciones: ['netflix', 'spotify', 'gimnasio'],
    correo: ['gmail'],
    dinero: ['banco-principal', 'plan-pensiones'],
    documentos: ['escrituras', 'testamento'],
    dispositivos: ['movil', 'portatil'],
  });
  p = addPerson(p, { id: DEMO.heir, name: 'Lucía Ruiz', contact: 'lucia@ejemplo.es', role: 'heredero_digital' });
  p = addPerson(p, { id: DEMO.son, name: 'Javier Ruiz', contact: '600 000 000', role: 'hijo' });
  const set = (id: string, instruction: Parameters<typeof updateAsset>[2]['instruction'], who?: PersonId) =>
    (p = updateAsset(p, `scan:${id}` as never, { instruction, ...(who ? { responsibleId: who } : {}) }));
  set('google-photos', 'entregar', DEMO.son);
  set('disco-externo-fotos', 'entregar', DEMO.son);
  set('facebook', 'conmemorativa');
  set('instagram', 'conmemorativa');
  set('netflix', 'cancelar');
  set('spotify', 'cancelar');
  set('gimnasio', 'cancelar');
  set('gmail', 'solicitar_acceso');
  set('banco-principal', 'solicitar_acceso');
  set('escrituras', 'entregar');
  return p;
}

export function seed(now = new Date()): Data {
  const tenants: Record<string, TenantRecord> = {
    [DEMO.broker]: {
      id: DEMO.broker,
      kind: 'correduria',
      brand: { displayName: 'Correduría Demo', accent: '#1f5f5b' },
      integration: 'enlace_marca',
      canVerifyDeaths: false,
      insurerId: DEMO.mutual,
      pricePerPolicyCents: 60,
      policies: 120,
    },
    [DEMO.mutual]: {
      id: DEMO.mutual,
      kind: 'mutua',
      brand: { displayName: 'Mutua Demo', accent: '#7a3e2b' },
      integration: 'siniestro_api',
      canVerifyDeaths: true,
      webhookSecret: DEMO.mutualSecret,
      pricePerPolicyCents: 45,
      policies: 50_000,
    },
  };

  const holders: Record<string, HolderRecord> = {};
  const holder = (id: HolderId, name: string, n: number): Holder => ({
    id,
    tenantId: DEMO.broker,
    insurerId: DEMO.mutual,
    name,
    email: `${id}@ejemplo.es`,
    policyRef: `POL-${String(n).padStart(5, '0')}`,
  });

  holders[DEMO.newHolder] = { holder: holder(DEMO.newHolder, 'María López', 1), plan: emptyPlan(DEMO.newHolder), versions: [] };

  const carmen = carmenPlan();
  const carmenV1 = sealPlan(carmen, [], new Date(now.getTime() - 40 * 86_400_000), sha);
  holders[DEMO.sealedHolder] = { holder: holder(DEMO.sealedHolder, 'Carmen Ruiz', 2), plan: carmen, versions: [carmenV1] };

  const r = rng(42);
  for (let i = 0; i < 46; i++) {
    const id = `h-s${i}` as HolderId;
    let plan = emptyPlan(id);
    const started = r() < 0.8;
    if (started) plan = applyScan(plan, randomAnswers(r));
    const h: HolderRecord = { holder: holder(id, `Asegurado ${i + 3}`, i + 3), plan, versions: [] };
    if (started && r() < 0.6) {
      plan = addPerson(plan, { id: `p-s${i}` as PersonId, name: 'Familiar', contact: '', role: 'heredero_digital' });
      h.plan = plan;
      h.versions = [sealPlan(plan, [], now, sha)];
      if (i % 15 === 0) {
        const v = h.versions[0]!;
        h.activation = openActivation(v, `p-s${i}` as PersonId, now);
        h.activation = transition(h.activation, { type: 'VERIFICAR', tenant: tenants[DEMO.mutual]!, claimRef: `SIN-2026-04${i + 10}`, now: new Date(now.getTime() - 20 * 86_400_000) }, v);
        h.activation = transition(h.activation, { type: 'TICK', now }, v);
      }
    }
    holders[id] = h;
  }

  return { tenants, holders, audit: [], outbox: [], clockOffsetMs: 0, seq: 0 };
}
