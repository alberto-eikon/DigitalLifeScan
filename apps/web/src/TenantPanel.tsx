import { useState } from 'react';
import { annualCost, ROLES } from '@perdura/domain';
import { api, type PanelView } from './api.js';
import { Shell, useRefresh } from './App.js';

const INTEGRATIONS = [
  ['enlace_marca', 'Enlace con tu marca', 'Mandas el enlace a tus clientes. Nada que tocar en tus sistemas.', '1 semana'],
  ['area_cliente', 'Acceso desde tu área de cliente', 'Entran desde tu web, ya identificados.', '3 semanas'],
  ['siniestro_api', 'Conectado al siniestro', 'El protocolo se activa desde tu expediente con un webhook firmado.', '6 semanas'],
] as const;

const STATE_LABEL = { solicitada: 'Pendiente de verificar', verificada: 'En espera', liberada: 'Completado', detenida: 'Detenido' } as const;

export function TenantPanel({ tenantId }: { tenantId: string }) {
  const [v, setV] = useState<PanelView>();
  const [name, setName] = useState('');
  const [policies, setPolicies] = useState(4000);
  const [cents, setCents] = useState(60);
  const [claim, setClaim] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();

  const load = () =>
    api<PanelView>('GET', `/t/${tenantId}/panel`).then((p) => {
      setV(p);
      setName(p.tenant.brand.displayName);
    }, (e) => setError(e.message));
  useRefresh(load);

  const rename = async (displayName: string) => {
    setName(displayName);
    const brand = await api<PanelView['tenant']['brand']>('PATCH', `/t/${tenantId}/brand`, { displayName });
    setV((cur) => (cur ? { ...cur, tenant: { ...cur.tenant, brand } } : cur));
  };

  const verify = async (holderId: string) => {
    try {
      setError(undefined);
      await api('POST', `/t/${tenantId}/cases/${holderId}/verify`, { claimRef: claim[holderId] || `SIN-${Date.now().toString().slice(-6)}` });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (!v) return <Shell>{error && <div className="notice alert">{error}</div>}</Shell>;
  const m = v.metrics;
  const cost = annualCost(policies, cents);

  return (
    <Shell brand={v.tenant.brand}>
      <div className="broker-bar">
        <p>Escribe aquí el nombre de tu entidad y verás cómo quedaría la plataforma con tu marca.</p>
        <input aria-label="Nombre de la entidad" value={name} onChange={(e) => rename(e.target.value)} />
        <button className="btn btn-ghost btn-sm" onClick={() => rename('')}>
          Restaurar
        </button>
      </div>

      <div className="section-head">
        <div>
          <div className="lbl">Panel de {v.tenant.kind}</div>
          <h2 className="head">
            Lo que ves <em>tú</em>, no tus clientes
          </h2>
          <p className="sub">Datos calculados en vivo sobre los asegurados del prototipo.</p>
        </div>
      </div>

      <div className="kpis">
        <div className="kpi">
          <b>{m.policies.toLocaleString('es-ES')}</b>
          <span>Asegurados con acceso</span>
        </div>
        <div className="kpi">
          <b data-testid="kpi-started">{m.started}</b>
          <span>Han iniciado su plan</span>
          <span className="delta">{m.activationRate.toLocaleString('es-ES')}% de activación</span>
        </div>
        <div className="kpi">
          <b>{m.sealed}</b>
          <span>Planes sellados</span>
          <span className="delta">{m.sealRate.toLocaleString('es-ES')}% de los iniciados</span>
        </div>
        <div className="kpi">
          <b>{m.medianAssets}</b>
          <span>Activos por plan (mediana)</span>
        </div>
        <div className="kpi">
          <b>{m.activations}</b>
          <span>Protocolos activados</span>
        </div>
      </div>

      <div className="panel">
        <h3>Qué pasa cuando fallece un asegurado</h3>
        <p>
          {v.tenant.canVerifyDeaths
            ? 'Verifica el fallecimiento con el número de expediente de siniestro. Desde ese momento corre el periodo de espera del titular.'
            : 'Tu entidad distribuye el servicio. La verificación la hace la aseguradora que tramita el siniestro.'}
        </p>
        {error && <div className="notice alert">{error}</div>}
        <table>
          <thead>
            <tr>
              <th>Asegurado</th>
              <th>Persona designada</th>
              <th>Activos</th>
              <th>Estado</th>
            </tr>
          </thead>
          <tbody>
            {v.cases.map((c) => (
              <tr key={c.holderId} data-testid={`case-${c.holderId}`}>
                <td>
                  {c.holderName}
                  <br />
                  <small style={{ color: 'var(--slate)' }}>{c.activation.tag === 'liberada' || c.activation.tag === 'verificada' ? c.activation.claimRef : c.policyRef}</small>
                </td>
                <td>{c.requester ? `${c.requester.name} · ${ROLES[c.requester.role]}` : '—'}</td>
                <td>{c.assets}</td>
                <td>
                  {c.activation.tag === 'solicitada' && c.canVerify ? (
                    <span className="inline-form" style={{ justifyContent: 'flex-end' }}>
                      <input
                        aria-label="Expediente de siniestro"
                        placeholder="SIN-2026-…"
                        value={claim[c.holderId] ?? ''}
                        onChange={(e) => setClaim({ ...claim, [c.holderId]: e.target.value })}
                      />
                      <button className="btn btn-sm" onClick={() => verify(c.holderId)}>
                        Verificar
                      </button>
                    </span>
                  ) : (
                    <span className={`status ${c.activation.tag}`}>{STATE_LABEL[c.activation.tag]}</span>
                  )}
                </td>
              </tr>
            ))}
            {v.cases.length === 0 && (
              <tr>
                <td colSpan={4}>Sin expedientes abiertos.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h3>Qué costaría en tu cartera</h3>
        <p>Mueve los valores para ver el encaje con tu volumen real.</p>
        <div className="calc">
          <label>
            <span className="lbl">Asegurados en cartera · {policies.toLocaleString('es-ES')}</span>
            <input type="range" min={500} max={300000} step={500} value={policies} onChange={(e) => setPolicies(Number(e.target.value))} />
          </label>
          <label>
            <span className="lbl">Precio por asegurado y año · {(cents / 100).toFixed(2).replace('.', ',')} €</span>
            <input type="range" min={30} max={100} step={5} value={cents} onChange={(e) => setCents(Number(e.target.value))} />
          </label>
        </div>
        <div className="calc-out">
          <b>{cost.totalEuros.toLocaleString('es-ES')} €</b>
          <span>coste anual · {cost.perPolicyMonthEuros.toFixed(2).replace('.', ',')} € al mes por asegurado</span>
        </div>
      </div>

      <div className="panel">
        <h3>Cómo se integraría</h3>
        <p>Tres formas, de menos a más trabajo por tu parte.</p>
        <table>
          <thead>
            <tr>
              <th>Modalidad</th>
              <th>Qué implica</th>
              <th>Puesta en marcha</th>
            </tr>
          </thead>
          <tbody>
            {INTEGRATIONS.map(([id, label, what, time]) => (
              <tr key={id}>
                <td>
                  {label} {v.tenant.integration === id && <span className="tag">actual</span>}
                </td>
                <td>{what}</td>
                <td>{time}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="panel">
        <h3>Asegurados</h3>
        <p>Entra en la vista de cualquier asegurado del prototipo.</p>
        <p style={{ marginTop: 12, fontSize: 14 }}>
          {v.holders.slice(0, 12).map((h, i) => (
            <span key={h.id}>
              {i > 0 && ' · '}
              <a href={`#/titular/${h.id}/${h.sealed ? 'protocolo' : 'escaneo'}`}>{h.name}</a>
            </span>
          ))}
        </p>
      </div>
    </Shell>
  );
}
