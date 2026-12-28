import { describe, expect, it } from 'vitest';
import { createApp, sign, SIGNATURE_HEADER } from './app.js';
import { DEMO, seed } from './seed.js';
import { memoryStore } from './store.js';

function setup() {
  const app = createApp(memoryStore(seed(new Date('2026-12-01T10:00:00Z'))), { dev: true });
  const call = async (method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(`/api${path}`, {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      ...(body === undefined ? {} : { body: typeof body === 'string' ? body : JSON.stringify(body) }),
    });
    return { status: res.status, body: (await res.json()) as any };
  };
  return { call };
}

async function holderWithSealedPlan(call: ReturnType<typeof setup>['call']) {
  const { body: created } = await call('POST', `/t/${DEMO.broker}/holders`, { name: 'Pepe', email: 'pepe@x.es', policyRef: 'POL-T1' });
  const h = created.holder.id as string;
  expect(created.holder.insurerId).toBe(DEMO.mutual);
  await call('PUT', `/holders/${h}/answers`, { answers: { suscripciones: ['netflix'], archivos: ['icloud-fotos'] } });
  const { body: withAna } = await call('POST', `/holders/${h}/people`, { name: 'Ana', contact: 'ana@x.es', role: 'heredero_digital' });
  const ana = withAna.plan.people[0].id as string;
  const { body: withLeo } = await call('POST', `/holders/${h}/people`, { name: 'Leo', contact: '', role: 'hijo' });
  const leo = withLeo.plan.people[1].id as string;
  await call('PATCH', `/holders/${h}/assets/scan:icloud-fotos`, { instruction: 'entregar', responsibleId: leo });
  await call('PATCH', `/holders/${h}/assets/scan:netflix`, { instruction: 'cancelar' });
  await call('PUT', `/holders/${h}/waiting`, { days: 10 });
  const { body: sealed } = await call('POST', `/holders/${h}/seal`);
  expect(sealed.versions).toHaveLength(1);
  expect(sealed.unsealedChanges).toBe(false);
  return { h, ana, leo };
}

describe('U5 · recorrido completo por HTTP', () => {
  it('alta → plan → sellar → solicitud → verificación → espera → liberación por persona', async () => {
    const { call } = setup();
    const { h, ana, leo } = await holderWithSealedPlan(call);

    const opened = await call('POST', `/holders/${h}/activation`, { personId: ana });
    expect(opened.body.activation.tag).toBe('solicitada');
    const outbox = await call('GET', '/dev/outbox');
    expect(outbox.body[0].subject).toMatch(/abrir tu plan/);

    const early = await call('GET', `/holders/${h}/heir/${leo}`);
    expect(early.body.release).toBeNull();

    const verified = await call('POST', `/t/${DEMO.mutual}/cases/${h}/verify`, { claimRef: 'SIN-9' });
    expect(verified.body.activation.tag).toBe('verificada');

    await call('POST', '/dev/clock', { days: 10 });
    const leoView = await call('GET', `/holders/${h}/heir/${leo}`);
    expect(leoView.body.activation.tag).toBe('liberada');
    expect(leoView.body.release.items.map((i: any) => i.asset.label)).toEqual(['iCloud']);
    const anaView = await call('GET', `/holders/${h}/heir/${ana}`);
    expect(anaView.body.release.items.map((i: any) => i.asset.label)).toEqual(['Netflix']);

    const audit = await call('GET', `/dev/audit/${h}`);
    expect(audit.body.map((a: any) => a.action)).toContain('fallecimiento verificado con el siniestro SIN-9');
  });

  it('el titular detiene una solicitud por error', async () => {
    const { call } = setup();
    const { h, ana } = await holderWithSealedPlan(call);
    await call('POST', `/holders/${h}/activation`, { personId: ana });
    const stopped = await call('POST', `/holders/${h}/activation/stop`, { reason: 'Estoy bien' });
    expect(stopped.body.activation.tag).toBe('detenida');
  });

  it('el panel de la entidad cuenta los planes y expedientes', async () => {
    const { call } = setup();
    const { body } = await call('GET', `/t/${DEMO.broker}/panel`);
    expect(body.metrics.enrolled).toBe(48);
    expect(body.metrics.sealed).toBeGreaterThan(0);
    expect(body.cases.length).toBeGreaterThan(0);
    expect(body.cost).toEqual({ totalEuros: 72, perPolicyMonthEuros: 0.05 });
  });

  it('cambiar la marca de la entidad cambia la cabecera de sus asegurados', async () => {
    const { call } = setup();
    await call('PATCH', `/t/${DEMO.broker}/brand`, { displayName: 'Seguros Pérez' });
    const { body } = await call('GET', `/holders/${DEMO.newHolder}`);
    expect(body.brand.displayName).toBe('Seguros Pérez');
  });
});

describe('U6 · verificación desde siniestros', () => {
  it('la correduría no puede verificar un fallecimiento', async () => {
    const { call } = setup();
    const { h, ana } = await holderWithSealedPlan(call);
    await call('POST', `/holders/${h}/activation`, { personId: ana });
    const res = await call('POST', `/t/${DEMO.broker}/cases/${h}/verify`, { claimRef: 'SIN-1' });
    expect(res.status).toBe(403);
  });

  it('el webhook firmado de la mutua verifica por número de póliza', async () => {
    const { call } = setup();
    const { h, ana } = await holderWithSealedPlan(call);
    await call('POST', `/holders/${h}/activation`, { personId: ana });
    const raw = JSON.stringify({ tenantId: DEMO.mutual, policyRef: 'POL-T1', claimRef: 'SIN-7' });

    const bad = await call('POST', '/webhooks/claims', raw, { [SIGNATURE_HEADER]: sign('otro', raw) });
    expect(bad.status).toBe(401);

    const ok = await call('POST', '/webhooks/claims', raw, { [SIGNATURE_HEADER]: sign(DEMO.mutualSecret, raw) });
    expect(ok.status).toBe(200);
    expect(ok.body.activation).toMatchObject({ tag: 'verificada', claimRef: 'SIN-7' });
  });

  it('sin solicitud abierta no hay nada que verificar', async () => {
    const { call } = setup();
    const { h } = await holderWithSealedPlan(call);
    const res = await call('POST', `/t/${DEMO.mutual}/cases/${h}/verify`, { claimRef: 'SIN-1' });
    expect(res.status).toBe(409);
  });
});
