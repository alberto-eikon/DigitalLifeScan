import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
  addManualAsset,
  addPerson,
  annualCost,
  applyScan,
  CATEGORIES,
  emptyPlan,
  guideFor,
  hasUnsealedChanges,
  openActivation,
  planProgress,
  planWarnings,
  releaseFor,
  releaseIfAllowed,
  removePerson,
  scanAssetId,
  sealPlan,
  SERVICES,
  setWaitingDays,
  transition,
  updateAsset,
  type AssetId,
  type HolderId,
  type PersonId,
  type PlanDraft,
  type Tenant,
  type TenantId,
} from './index.js';

const sha = (s: string) => createHash('sha256').update(s).digest('hex');
const T0 = new Date('2026-12-01T10:00:00Z');
const days = (n: number) => new Date(T0.getTime() + n * 86_400_000);

const holder = 'h1' as HolderId;
const ana = 'p-ana' as PersonId;
const luis = 'p-luis' as PersonId;

const tenant = (canVerifyDeaths: boolean): Tenant => ({
  id: (canVerifyDeaths ? 'mutua' : 'correduria') as TenantId,
  kind: canVerifyDeaths ? 'mutua' : 'correduria',
  brand: { displayName: 'X', accent: '#000' },
  integration: 'enlace_marca',
  canVerifyDeaths,
  pricePerPolicyCents: 60,
  policies: 4000,
});

function samplePlan(): PlanDraft {
  let p = applyScan(emptyPlan(holder), {
    archivos: ['google-photos'],
    suscripciones: ['netflix', 'spotify'],
    dinero: ['banco-principal'],
  });
  p = addPerson(p, { id: ana, name: 'Ana', contact: 'ana@x.es', role: 'heredero_digital' });
  p = addPerson(p, { id: luis, name: 'Luis', contact: '', role: 'hijo' });
  p = updateAsset(p, scanAssetId('google-photos'), { instruction: 'entregar', responsibleId: luis });
  p = updateAsset(p, scanAssetId('netflix'), { instruction: 'cancelar' });
  return p;
}

describe('U1 · escaneo a activos', () => {
  it('convierte cada servicio marcado en un activo', () => {
    const p = applyScan(emptyPlan(holder), { redes: undefined, identidad: ['facebook', 'linkedin'] } as never);
    expect(p.assets.map((a) => a.label)).toEqual(['Facebook', 'LinkedIn']);
  });

  it('ignora servicios que no pertenecen a la categoría', () => {
    const p = applyScan(emptyPlan(holder), { dinero: ['netflix'] });
    expect(p.assets).toEqual([]);
  });

  it('reescanear conserva lo editado y los activos manuales', () => {
    let p = samplePlan();
    p = addManualAsset(p, 'manual:1' as AssetId, 'Colección de vinilos en Discogs', 'patrimonio');
    p = applyScan(p, { ...p.answers, dispositivos: ['movil'] });
    expect(p.assets.find((a) => a.id === scanAssetId('netflix'))?.instruction).toBe('cancelar');
    expect(p.assets.some((a) => a.label === 'Colección de vinilos en Discogs')).toBe(true);
    expect(p.assets.some((a) => a.label === 'Móvil')).toBe(true);
  });

  it('un activo manual llega con la instrucción por defecto de su categoría', () => {
    const p = addManualAsset(emptyPlan(holder), 'manual:1' as AssetId, 'Dominio familia.es', 'patrimonio');
    expect(p.assets[0]?.instruction).toBe('transferir');
  });
});

describe('U2 · progreso y sellado', () => {
  it('mide el porcentaje de activos con instrucción', () => {
    expect(planProgress(samplePlan())).toEqual({ total: 4, withInstruction: 2, pct: 50 });
  });

  it('la huella es estable y la versión crece', () => {
    const p = samplePlan();
    const v1 = sealPlan(p, [], T0, sha);
    const v2 = sealPlan(structuredClone(p), [v1], days(1), sha);
    expect(v2.version).toBe(2);
    expect(v2.hash).toBe(v1.hash);
    expect(hasUnsealedChanges(p, [v1])).toBe(false);
    const edited = updateAsset(p, scanAssetId('spotify'), { instruction: 'cancelar' });
    expect(hasUnsealedChanges(edited, [v1])).toBe(true);
    expect(sealPlan(edited, [v1], T0, sha).hash).not.toBe(v1.hash);
  });

  it('el sellado es una copia: editar el borrador no cambia la versión sellada', () => {
    const p = samplePlan();
    const v1 = sealPlan(p, [], T0, sha);
    (p.assets as unknown as { label: string }[])[0]!.label = 'cambiado';
    expect(v1.content.assets[0]?.label).toBe('Google Photos');
  });

  it('el periodo de espera va de 0 a 30 días', () => {
    expect(setWaitingDays(samplePlan(), 0).waitingDays).toBe(0);
    expect(() => setWaitingDays(samplePlan(), 31)).toThrow(/espera/);
  });
});

describe('U3 · personas y liberación', () => {
  it('cada persona ve solo lo suyo; lo que no tiene responsable va al heredero digital', () => {
    const v = sealPlan(samplePlan(), [], T0, sha);
    expect(releaseFor(v, luis).items.map((i) => i.asset.label)).toEqual(['Google Photos']);
    expect(releaseFor(v, ana).items.map((i) => i.asset.label)).toEqual(['Netflix', 'Spotify', 'Banco principal']);
  });

  it('no se asigna un responsable que no está en el plan', () => {
    expect(() => updateAsset(samplePlan(), scanAssetId('netflix'), { responsibleId: 'p-x' as PersonId })).toThrow();
  });

  it('quitar una persona deja sus activos sin responsable', () => {
    const p = removePerson(samplePlan(), luis);
    expect(p.assets.find((a) => a.id === scanAssetId('google-photos'))?.responsibleId).toBeUndefined();
  });

  it('avisa si hay activos sin responsable y nadie es heredero digital', () => {
    const p = removePerson(samplePlan(), ana);
    expect(planWarnings(p)).toContain('sin_heredero_digital');
    expect(planWarnings(samplePlan())).toEqual([]);
  });

  it('no libera nada antes de que el protocolo termine', () => {
    const v = sealPlan(samplePlan(), [], T0, sha);
    const s = openActivation(v, ana, T0);
    expect(() => releaseIfAllowed(s, v, ana)).toThrow(/liberado/);
  });
});

describe('U4 · protocolo de activación', () => {
  const v = sealPlan(setWaitingDays(samplePlan(), 15), [], T0, sha);

  it('solo una persona designada puede abrir la solicitud, y solo sobre un plan sellado', () => {
    expect(() => openActivation(v, 'p-x' as PersonId, T0)).toThrow(/persona designada/);
    expect(() => openActivation(undefined, ana, T0)).toThrow(/sellado/);
  });

  it('una correduría sin siniestros no puede verificar', () => {
    const s = openActivation(v, ana, T0);
    expect(() => transition(s, { type: 'VERIFICAR', tenant: tenant(false), claimRef: 'SIN-1', now: T0 }, v)).toThrow(/siniestros/);
  });

  it('verificar, esperar el periodo y liberar', () => {
    let s = openActivation(v, ana, T0);
    s = transition(s, { type: 'VERIFICAR', tenant: tenant(true), claimRef: 'SIN-1', now: T0 }, v);
    expect(s.tag).toBe('verificada');
    s = transition(s, { type: 'TICK', now: days(14) }, v);
    expect(s.tag).toBe('verificada');
    s = transition(s, { type: 'TICK', now: days(15) }, v);
    expect(s).toMatchObject({ tag: 'liberada', claimRef: 'SIN-1' });
    expect(releaseIfAllowed(s, v, luis).items).toHaveLength(1);
  });

  it('el titular puede detenerla mientras no se haya liberado', () => {
    let s = openActivation(v, ana, T0);
    s = transition(s, { type: 'DETENER', by: 'titular', reason: 'Estoy vivo', now: T0 }, v);
    expect(s.tag).toBe('detenida');
    expect(() => transition(s, { type: 'VERIFICAR', tenant: tenant(true), claimRef: 'SIN-1', now: T0 }, v)).toThrow();
  });
});

describe('U9 · entidad', () => {
  it('calcula el coste anual de la cartera', () => {
    expect(annualCost(4000, 60)).toEqual({ totalEuros: 2400, perPolicyMonthEuros: 0.05 });
  });
});

describe('U10 · guía post mortem', () => {
  it('cada servicio del escaneo y cada categoría tienen pasos', () => {
    for (const s of SERVICES) {
      const steps = guideFor({ id: 'x' as AssetId, category: s.category, label: s.label, serviceId: s.id, source: 'escaneo' });
      expect(steps.length, s.id).toBeGreaterThan(1);
    }
    expect(CATEGORIES.every((c) => c.guide.length > 0)).toBe(true);
  });

  it('la guía empieza por la voluntad del titular', () => {
    const v = sealPlan(samplePlan(), [], T0, sha);
    expect(releaseFor(v, ana).items[0]?.steps[0]).toBe('Voluntad del titular: cancelar.');
  });
});
