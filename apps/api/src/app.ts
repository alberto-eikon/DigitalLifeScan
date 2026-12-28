import { createHash, createHmac, timingSafeEqual } from 'node:crypto';
import { Hono, type Context } from 'hono';
import {
  addManualAsset,
  addPerson,
  annualCost,
  applyScan,
  DomainError,
  emptyPlan,
  hasUnsealedChanges,
  openActivation,
  planProgress,
  planWarnings,
  releaseIfAllowed,
  removeAsset,
  removePerson,
  sealPlan,
  setWaitingDays,
  tenantMetrics,
  transition,
  updateAsset,
  type ActivationEvent,
  type AssetId,
  type CategoryId,
  type Holder,
  type HolderId,
  type Instruction,
  type PersonId,
  type PersonRole,
  type ScanAnswers,
  type TenantId,
} from '@perdura/domain';
import { tenantOf, type HolderRecord, type Store } from './store.js';

export const SIGNATURE_HEADER = 'x-perdura-signature';

export function sign(secret: string, body: string): string {
  return 'sha256=' + createHmac('sha256', secret).update(body).digest('hex');
}

function validSignature(secret: string, body: string, header: string | undefined): boolean {
  if (!header) return false;
  const a = Buffer.from(sign(secret, body));
  const b = Buffer.from(header);
  return a.length === b.length && timingSafeEqual(a, b);
}

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

class HttpError extends Error {
  constructor(
    readonly status: 400 | 401 | 403 | 404,
    readonly code: string,
  ) {
    super(code);
  }
}

export function createApp(store: Store, opts: { dev: boolean }) {
  const { data } = store;
  const now = () => new Date(Date.now() + data.clockOffsetMs);
  const id = (prefix: string) => `${prefix}-${(++data.seq).toString(36)}`;

  const audit = (holderId: HolderId, actor: string, action: string) =>
    data.audit.push({ at: now().toISOString(), holderId, actor, action });
  const notify = (to: string, subject: string, body: string) => {
    data.outbox.push({ at: now().toISOString(), to, subject, body });
    console.log(`[aviso] ${to}: ${subject}`);
  };

  function tick(rec: HolderRecord) {
    const sealed = rec.versions.at(-1);
    if (!rec.activation || !sealed) return;
    const next = transition(rec.activation, { type: 'TICK', now: now() }, sealed);
    if (next !== rec.activation && next.tag === 'liberada') {
      rec.activation = next;
      audit(rec.holder.id, 'sistema', 'plan liberado tras el periodo de espera');
      for (const p of sealed.content.people) notify(p.contact || p.name, 'El plan está disponible', `Ya puedes ver lo que ${rec.holder.name} dejó para ti.`);
    }
  }

  function record(holderId: string): HolderRecord {
    const rec = data.holders[holderId];
    if (!rec) throw new HttpError(404, 'titular_no_encontrado');
    tick(rec);
    return rec;
  }

  function tenant(tenantId: string) {
    const t = tenantOf(data, tenantId);
    if (!t) throw new HttpError(404, 'entidad_no_encontrada');
    return t;
  }

  function view(rec: HolderRecord) {
    const { holder, plan, versions, activation } = rec;
    return {
      holder,
      brand: tenant(holder.tenantId).brand,
      plan,
      versions: versions.map(({ version, sealedAt, hash }) => ({ version, sealedAt, hash })),
      activation: activation ?? null,
      progress: planProgress(plan),
      warnings: planWarnings(plan),
      unsealedChanges: hasUnsealedChanges(plan, versions),
    };
  }

  function edit(c: Context, change: (rec: HolderRecord) => void) {
    const rec = record(c.req.param('holderId')!);
    change(rec);
    store.save();
    return c.json(view(rec));
  }

  function verify(rec: HolderRecord, tenantId: TenantId, claimRef: string) {
    const t = tenant(tenantId);
    if (rec.holder.insurerId !== t.id) throw new HttpError(403, 'no_es_la_aseguradora_del_titular');
    const sealed = rec.versions.at(-1);
    if (!rec.activation || !sealed) throw new DomainError('transicion_invalida', 'No hay solicitud abierta');
    rec.activation = transition(rec.activation, { type: 'VERIFICAR', tenant: t, claimRef, now: now() }, sealed);
    audit(rec.holder.id, `entidad:${t.id}`, `fallecimiento verificado con el siniestro ${claimRef}`);
    tick(rec);
  }

  const app = new Hono().basePath('/api');

  app.onError((err, c) => {
    if (err instanceof HttpError) return c.json({ error: err.code }, err.status);
    if (err instanceof DomainError) {
      const status = err.code === 'entidad_sin_capacidad' || err.code === 'no_liberado' || err.code === 'no_es_persona_del_plan' ? 403 : 409;
      return c.json({ error: err.code, message: err.message }, status);
    }
    console.error(err);
    return c.json({ error: 'error_interno' }, 500);
  });

  // Entidades y marca blanca
  app.get('/tenants', (c) =>
    c.json(Object.values(data.tenants).map(({ id, kind, brand, canVerifyDeaths }) => ({ id, kind, brand, canVerifyDeaths }))),
  );
  app.get('/t/:tenantId/brand', (c) => c.json(tenant(c.req.param('tenantId')).brand));
  app.patch('/t/:tenantId/brand', async (c) => {
    const t = tenant(c.req.param('tenantId'));
    const body = await c.req.json<{ displayName?: string; accent?: string }>();
    if (typeof body.displayName === 'string') t.brand.displayName = body.displayName.trim() || 'Perdura';
    if (typeof body.accent === 'string' && /^#[0-9a-f]{6}$/i.test(body.accent)) t.brand.accent = body.accent;
    store.save();
    return c.json(t.brand);
  });

  app.post('/t/:tenantId/holders', async (c) => {
    const t = tenant(c.req.param('tenantId'));
    const body = await c.req.json<{ name?: string; email?: string; policyRef?: string }>();
    if (!body.name?.trim()) throw new HttpError(400, 'falta_nombre');
    const holder: Holder = {
      id: id('h') as HolderId,
      tenantId: t.id,
      insurerId: t.canVerifyDeaths ? t.id : (t.insurerId ?? t.id),
      name: body.name.trim(),
      email: body.email?.trim() ?? '',
      policyRef: body.policyRef?.trim() || id('POL'),
    };
    data.holders[holder.id] = { holder, plan: emptyPlan(holder.id), versions: [] };
    store.save();
    return c.json(view(data.holders[holder.id]!), 201);
  });

  // Plan del titular
  app.get('/holders/:holderId', (c) => c.json(view(record(c.req.param('holderId')))));

  app.put('/holders/:holderId/answers', async (c) => {
    const { answers } = await c.req.json<{ answers: ScanAnswers }>();
    return edit(c, (rec) => (rec.plan = applyScan(rec.plan, answers ?? {})));
  });
  app.post('/holders/:holderId/assets', async (c) => {
    const { label, category } = await c.req.json<{ label: string; category: CategoryId }>();
    if (!label?.trim()) throw new HttpError(400, 'falta_nombre');
    return edit(c, (rec) => (rec.plan = addManualAsset(rec.plan, id('manual') as AssetId, label, category)));
  });
  app.patch('/holders/:holderId/assets/:assetId', async (c) => {
    const patch = await c.req.json<{ instruction?: Instruction | null; responsibleId?: PersonId | null }>();
    return edit(c, (rec) => (rec.plan = updateAsset(rec.plan, c.req.param('assetId') as AssetId, patch)));
  });
  app.delete('/holders/:holderId/assets/:assetId', (c) =>
    edit(c, (rec) => (rec.plan = removeAsset(rec.plan, c.req.param('assetId') as AssetId))),
  );
  app.post('/holders/:holderId/people', async (c) => {
    const body = await c.req.json<{ name: string; contact?: string; role: PersonRole }>();
    if (!body.name?.trim()) throw new HttpError(400, 'falta_nombre');
    return edit(c, (rec) => {
      rec.plan = addPerson(rec.plan, { id: id('p') as PersonId, name: body.name, contact: body.contact ?? '', role: body.role });
      const person = rec.plan.people.at(-1)!;
      if (person.contact) notify(person.contact, `${rec.holder.name} te ha designado en su plan de Perdura`, 'Te informamos de que figuras como persona de confianza. No verás nada mientras viva.');
    });
  });
  app.delete('/holders/:holderId/people/:personId', (c) =>
    edit(c, (rec) => (rec.plan = removePerson(rec.plan, c.req.param('personId') as PersonId))),
  );
  app.put('/holders/:holderId/waiting', async (c) => {
    const { days } = await c.req.json<{ days: number }>();
    return edit(c, (rec) => (rec.plan = setWaitingDays(rec.plan, days)));
  });
  app.post('/holders/:holderId/seal', (c) =>
    edit(c, (rec) => {
      const v = sealPlan(rec.plan, rec.versions, now(), sha256);
      rec.versions.push(v);
      audit(rec.holder.id, 'titular', `plan sellado v${v.version} (${v.hash.slice(0, 12)})`);
    }),
  );

  // Protocolo de activación
  app.post('/holders/:holderId/activation', async (c) => {
    const { personId } = await c.req.json<{ personId: PersonId }>();
    return edit(c, (rec) => {
      if (rec.activation && rec.activation.tag !== 'detenida') throw new DomainError('transicion_invalida', 'Ya hay una solicitud en curso');
      rec.activation = openActivation(rec.versions.at(-1), personId, now());
      audit(rec.holder.id, `persona:${personId}`, 'solicitud de activación abierta');
      notify(rec.holder.email || rec.holder.name, 'Alguien ha pedido abrir tu plan', 'Si estás bien, entra y detén la solicitud.');
    });
  });
  app.post('/holders/:holderId/activation/stop', async (c) => {
    const { reason, by } = await c.req.json<{ reason?: string; by?: 'titular' | 'entidad' }>();
    return edit(c, (rec) => {
      if (!rec.activation) throw new DomainError('transicion_invalida', 'No hay solicitud');
      const event: ActivationEvent = { type: 'DETENER', by: by ?? 'titular', reason: reason ?? 'Detenida por el titular', now: now() };
      rec.activation = transition(rec.activation, event, rec.versions.at(-1)!);
      audit(rec.holder.id, event.by, 'solicitud detenida');
    });
  });

  // Portal de la persona designada
  app.get('/holders/:holderId/heir/:personId', (c) => {
    const rec = record(c.req.param('holderId'));
    const personId = c.req.param('personId') as PersonId;
    const sealed = rec.versions.at(-1);
    const person = sealed?.content.people.find((p) => p.id === personId);
    if (!sealed || !person) throw new HttpError(404, 'persona_no_encontrada');
    const released = rec.activation?.tag === 'liberada';
    if (released) audit(rec.holder.id, `persona:${personId}`, 'consulta de lo liberado');
    store.save();
    return c.json({
      holderName: rec.holder.name,
      brand: tenant(rec.holder.tenantId).brand,
      person,
      sealedAt: sealed.sealedAt,
      activation: rec.activation ?? null,
      release: released ? releaseIfAllowed(rec.activation, sealed, personId) : null,
    });
  });

  // Siniestros: verificación por la entidad
  app.post('/t/:tenantId/cases/:holderId/verify', async (c) => {
    const { claimRef } = await c.req.json<{ claimRef: string }>();
    if (!claimRef?.trim()) throw new HttpError(400, 'falta_referencia_siniestro');
    const rec = record(c.req.param('holderId'));
    verify(rec, c.req.param('tenantId') as TenantId, claimRef.trim());
    store.save();
    return c.json(view(rec));
  });

  app.post('/webhooks/claims', async (c) => {
    const raw = await c.req.text();
    const body = JSON.parse(raw) as { tenantId: string; policyRef: string; claimRef: string };
    const t = tenant(body.tenantId);
    if (!t.webhookSecret || !validSignature(t.webhookSecret, raw, c.req.header(SIGNATURE_HEADER))) {
      throw new HttpError(401, 'firma_invalida');
    }
    const rec = Object.values(data.holders).find((r) => r.holder.policyRef === body.policyRef && r.holder.insurerId === t.id);
    if (!rec) throw new HttpError(404, 'poliza_no_encontrada');
    tick(rec);
    verify(rec, t.id, body.claimRef);
    store.save();
    return c.json({ holderId: rec.holder.id, activation: rec.activation });
  });

  // Panel de la entidad
  app.get('/t/:tenantId/panel', (c) => {
    const t = tenant(c.req.param('tenantId'));
    const mine = Object.values(data.holders).filter((r) => r.holder.tenantId === t.id || r.holder.insurerId === t.id);
    mine.forEach(tick);
    const holders = mine.map((r) => ({ plan: r.plan, versions: r.versions, ...(r.activation ? { activation: r.activation } : {}) }));
    const cases = mine
      .filter((r) => r.activation)
      .map((r) => {
        const sealed = r.versions.at(-1)!;
        const requester = sealed.content.people.find((p) => p.id === (r.activation as { requestedBy?: PersonId }).requestedBy);
        return {
          holderId: r.holder.id,
          holderName: r.holder.name,
          policyRef: r.holder.policyRef,
          requester: requester ? { name: requester.name, role: requester.role } : null,
          assets: sealed.content.assets.length,
          activation: r.activation!,
          canVerify: t.canVerifyDeaths && r.holder.insurerId === t.id,
        };
      });
    return c.json({
      tenant: { id: t.id, kind: t.kind, brand: t.brand, integration: t.integration, canVerifyDeaths: t.canVerifyDeaths },
      metrics: tenantMetrics(t, holders),
      cost: annualCost(t.policies, t.pricePerPolicyCents),
      cases,
      holders: mine.map((r) => ({ id: r.holder.id, name: r.holder.name, sealed: r.versions.length > 0 })),
    });
  });

  // Solo prototipo
  if (opts.dev) {
    app.get('/dev/now', (c) => c.json({ now: now().toISOString() }));
    app.post('/dev/clock', async (c) => {
      const { days } = await c.req.json<{ days: number }>();
      data.clockOffsetMs += days * 86_400_000;
      Object.values(data.holders).forEach(tick);
      store.save();
      return c.json({ now: now().toISOString() });
    });
    app.get('/dev/outbox', (c) => c.json(data.outbox.slice(-30).reverse()));
    app.get('/dev/audit/:holderId', (c) => c.json(data.audit.filter((a) => a.holderId === c.req.param('holderId'))));
  }

  return app;
}
