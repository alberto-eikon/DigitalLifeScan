import { useState } from 'react';
import { categoryOf, INSTRUCTIONS, ROLES } from '@perdura/domain';
import { api, type HeirView } from './api.js';
import { Shell, useRefresh } from './App.js';

const STEPS = ['Solicitud abierta', 'Fallecimiento verificado', 'Periodo de espera', 'Plan liberado'];

export function HeirPortal({ holderId, personId }: { holderId: string; personId: string }) {
  const [v, setV] = useState<HeirView>();
  const [error, setError] = useState<string>();
  const load = () => api<HeirView>('GET', `/holders/${holderId}/heir/${personId}`).then(setV, (e) => setError(e.message));
  useRefresh(load);

  const request = async () => {
    try {
      await api('POST', `/holders/${holderId}/activation`, { personId });
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (!v) return <Shell>{error && <div className="notice alert">{error}</div>}</Shell>;
  const a = v.activation;
  const stage = !a || a.tag === 'detenida' ? -1 : a.tag === 'solicitada' ? 0 : a.tag === 'verificada' ? 2 : 3;

  return (
    <Shell brand={v.brand}>
      <div className="section-head">
        <div>
          <div className="lbl">
            Portal de {ROLES[v.person.role].toLowerCase()} · {v.person.name}
          </div>
          <h2 className="head">El plan de {v.holderName}</h2>
          <p className="sub">
            {v.holderName} te designó en su plan de continuidad digital. Solo verás lo que te dejó a ti, y solo cuando la aseguradora haya verificado el
            fallecimiento.
          </p>
        </div>
        {a && (
          <span className={`status ${a.tag}`} data-testid="heir-status">
            {a.tag}
          </span>
        )}
      </div>
      {error && <div className="notice alert">{error}</div>}

      <div className="proto">
        {STEPS.map((s, i) => (
          <div className="step" key={s} style={{ opacity: i <= stage ? 1 : 0.4 }}>
            <span className="lbl">Fase {String(i + 1).padStart(2, '0')}</span>
            <h4>{s}</h4>
            {i === 1 && a?.tag === 'verificada' && <p>Expediente de siniestro {a.claimRef}.</p>}
            {i === 2 && a?.tag === 'verificada' && <p>Se liberará el {new Date(a.releaseAt).toLocaleDateString('es-ES')}.</p>}
          </div>
        ))}
      </div>

      {(!a || a.tag === 'detenida') && (
        <div className="panel">
          <h3>Abrir la solicitud</h3>
          <p>
            Hazlo solo si {v.holderName} ha fallecido. Le avisaremos inmediatamente por si se trata de un error, y la aseguradora tendrá que verificarlo
            con el expediente del siniestro.
          </p>
          {a?.tag === 'detenida' && <div className="notice alert">La solicitud anterior se detuvo: {a.reason}.</div>}
          <div className="btn-row">
            <button className="btn" onClick={request}>
              Abrir solicitud
            </button>
          </div>
        </div>
      )}

      {v.release && (
        <>
          <div className="section-head">
            <div>
              <div className="lbl">Lo que te corresponde</div>
              <h2 className="head" data-testid="release-count">
                {v.release.items.length} {v.release.items.length === 1 ? 'cosa' : 'cosas'} a tu cargo
              </h2>
            </div>
          </div>
          {v.release.items.length === 0 && <div className="empty">El plan no te asigna ningún activo.</div>}
          {v.release.items.map(({ asset, steps }) => (
            <div className="guide" key={asset.id} data-testid="release-item">
              <h4>
                {asset.label}
                <small>{categoryOf(asset.category).name}</small>
                {asset.instruction && <small>· {INSTRUCTIONS[asset.instruction]}</small>}
              </h4>
              <ol>
                {steps.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ol>
            </div>
          ))}
          <p className="notice">Plan sellado el {new Date(v.sealedAt).toLocaleDateString('es-ES')}. Estas instrucciones son la voluntad del titular y no sustituyen al testamento.</p>
        </>
      )}
    </Shell>
  );
}
