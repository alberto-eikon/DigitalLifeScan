import { useState } from 'react';
import {
  CATEGORIES,
  countAnswers,
  INSTRUCTIONS,
  ROLES,
  servicesIn,
  type Asset,
  type CategoryId,
  type Instruction,
  type PersonRole,
  type ScanAnswers,
} from '@perdura/domain';
import { api, type HolderView } from './api.js';
import { Shell, useRefresh } from './App.js';

const VIEWS = [
  ['escaneo', 'Escaneo'],
  ['resultado', 'Resultado'],
  ['mapa', 'Mi mapa'],
  ['personas', 'Personas'],
  ['protocolo', 'Protocolo'],
] as const;

const SAMPLE: ScanAnswers = {
  archivos: ['google-photos', 'icloud-fotos', 'disco-externo-fotos'],
  identidad: ['facebook', 'instagram', 'linkedin', 'whatsapp'],
  suscripciones: ['netflix', 'spotify', 'amazon-prime', 'microsoft-365', 'gimnasio'],
  correo: ['gmail', 'correo-trabajo'],
  patrimonio: ['dominio', 'web-blog'],
  dinero: ['banco-principal', 'plan-pensiones', 'paypal'],
  documentos: ['escrituras', 'polizas', 'testamento'],
  dispositivos: ['movil', 'portatil', 'disco-externo'],
};

export function HolderApp({ holderId, view }: { holderId: string; view: string }) {
  const [v, setV] = useState<HolderView>();
  const [error, setError] = useState<string>();
  const base = `/holders/${holderId}`;
  const load = () => api<HolderView>('GET', base).then(setV, (e) => setError(String(e.message)));
  useRefresh(load);

  const send = async (method: string, path: string, body?: unknown) => {
    try {
      setError(undefined);
      setV(await api<HolderView>(method, `${base}${path}`, body));
    } catch (e) {
      setError((e as Error).message);
    }
  };

  if (!v) return <Shell>{error ? <div className="notice alert">{error}</div> : null}</Shell>;
  const scanned = v.plan.assets.length > 0;
  const go = (to: string) => (window.location.hash = `#/titular/${holderId}/${to}`);

  const nav = (
    <nav className="nav">
      {VIEWS.map(([id, label]) => (
        <button key={id} aria-current={view === id} disabled={id !== 'escaneo' && !scanned} onClick={() => go(id)}>
          {label}
        </button>
      ))}
    </nav>
  );

  return (
    <Shell brand={v.brand} nav={nav}>
      {error && <div className="notice alert">{error}</div>}
      {view === 'escaneo' && <Scan v={v} send={send} next={() => go('resultado')} />}
      {view === 'resultado' && <Result v={v} next={() => go('mapa')} />}
      {view === 'mapa' && <PlanMap v={v} send={send} next={() => go('personas')} />}
      {view === 'personas' && <People v={v} send={send} next={() => go('protocolo')} />}
      {view === 'protocolo' && <Protocol v={v} send={send} />}
    </Shell>
  );
}

type Send = (method: string, path: string, body?: unknown) => Promise<void>;

function Scan({ v, send, next }: { v: HolderView; send: Send; next: () => void }) {
  const answers = v.plan.answers;
  const n = countAnswers(answers);
  const toggle = (cat: CategoryId, id: string) => {
    const list = answers[cat] ?? [];
    const updated = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
    void send('PUT', '/answers', { answers: { ...answers, [cat]: updated } });
  };
  return (
    <div className="scan-grid">
      <div>
        <div className="lbl">Paso uno · Escaneo de vida digital</div>
        <h2 className="head">¿Qué dejarías sin explicar si mañana no estuvieras?</h2>
        <p className="sub" style={{ marginBottom: 28 }}>
          Marca lo que reconozcas. No hay que escribir contraseñas ni subir documentos: solo señalar qué existe.
        </p>
        {CATEGORIES.map((c, i) => (
          <div className="q" key={c.id}>
            <div className="q-top">
              <span className="q-num">{String(i + 1).padStart(2, '0')}</span>
              <h3>{c.question}</h3>
            </div>
            <p className="q-hint">{c.hint}</p>
            <div className="chips">
              {servicesIn(c.id).map((s) => (
                <button key={s.id} className="chip" aria-pressed={(answers[c.id] ?? []).includes(s.id)} onClick={() => toggle(c.id, s.id)}>
                  {s.label}
                </button>
              ))}
            </div>
          </div>
        ))}
        <div className="btn-row">
          <button className="btn" disabled={n < 3} onClick={next}>
            Ver mi resultado
          </button>
          <button className="btn btn-ghost" onClick={() => send('PUT', '/answers', { answers: SAMPLE })}>
            Rellenar con un ejemplo
          </button>
        </div>
      </div>
      <aside className="counter">
        <div className="counter-card">
          <span className="count-n" data-testid="live-count">
            {n}
          </span>
          <span className="count-lbl">activos identificados</span>
          <div className="cat-list">
            {CATEGORIES.map((c) => {
              const k = (answers[c.id] ?? []).length;
              return (
                <div key={c.id} className={`cat-row ${k ? '' : 'zero'}`}>
                  <span>{c.name}</span>
                  <b>{k}</b>
                </div>
              );
            })}
          </div>
        </div>
        <p className="counter-note">Casi nadie recuerda más de diez sin ayuda.</p>
      </aside>
    </div>
  );
}

function Result({ v, next }: { v: HolderView; next: () => void }) {
  const byCat = new Map<CategoryId, number>();
  v.plan.assets.forEach((a) => byCat.set(a.category, (byCat.get(a.category) ?? 0) + 1));
  return (
    <div className="result-hero">
      <div className="lbl">Resultado del escaneo</div>
      <div className="big-n" data-testid="result-n">
        {v.plan.assets.length}
      </div>
      <p className="sub" style={{ marginTop: 10 }}>
        activos digitales que tu familia no sabría encontrar, repartidos en {byCat.size} ámbitos. Ahora decide qué debe pasar con cada uno.
      </p>
      <div className="result-grid">
        {CATEGORIES.filter((c) => byCat.has(c.id)).map((c) => (
          <div className="result-cell" key={c.id}>
            <b>{byCat.get(c.id)}</b>
            <span>{c.name}</span>
          </div>
        ))}
      </div>
      <div className="btn-row">
        <button className="btn" onClick={next}>
          Construir mi mapa
        </button>
      </div>
    </div>
  );
}

function PlanMap({ v, send, next }: { v: HolderView; send: Send; next: () => void }) {
  const [label, setLabel] = useState('');
  const [cat, setCat] = useState<CategoryId>('patrimonio');
  const patch = (a: Asset, body: object) => send('PATCH', `/assets/${encodeURIComponent(a.id)}`, body);
  return (
    <>
      <div className="section-head">
        <div>
          <div className="lbl">Paso dos · Mi mapa digital</div>
          <h2 className="head">Qué debe pasar con cada cosa</h2>
          <p className="sub">Elige una instrucción y una persona responsable. Eso es lo que tu familia leerá.</p>
        </div>
        <div className="progress-pill">
          <span className="lbl">Plan completado</span>
          <div className="bar">
            <i style={{ width: `${v.progress.pct}%` }} />
          </div>
          <b data-testid="progress">{v.progress.pct}%</b>
        </div>
      </div>
      {CATEGORIES.filter((c) => v.plan.assets.some((a) => a.category === c.id)).map((c) => {
        const assets = v.plan.assets.filter((a) => a.category === c.id);
        return (
          <div className="cat-block" key={c.id}>
            <div className="cat-head">
              <h3>{c.name}</h3>
              <span className="n">{assets.length}</span>
            </div>
            {assets.map((a) => (
              <div className="asset" key={a.id} data-testid={`asset-${a.id}`}>
                <div className="a-name">
                  {a.label}
                  {a.source === 'manual' && <small>añadido por ti</small>}
                </div>
                <select
                  aria-label={`Instrucción para ${a.label}`}
                  className={a.instruction ? '' : 'unset'}
                  value={a.instruction ?? ''}
                  onChange={(e) => patch(a, { instruction: (e.target.value || null) as Instruction | null })}
                >
                  <option value="">Sin instrucción</option>
                  {Object.entries(INSTRUCTIONS).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
                <select
                  aria-label={`Responsable de ${a.label}`}
                  className={a.responsibleId ? '' : 'unset'}
                  value={a.responsibleId ?? ''}
                  onChange={(e) => patch(a, { responsibleId: e.target.value || null })}
                >
                  <option value="">Heredero digital</option>
                  {v.plan.people.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
                <button className="a-del" aria-label={`Quitar ${a.label}`} onClick={() => send('DELETE', `/assets/${encodeURIComponent(a.id)}`)}>
                  ×
                </button>
              </div>
            ))}
          </div>
        );
      })}
      <div className="panel">
        <h3>Añadir algo que falte</h3>
        <p>El escaneo cubre lo habitual. Si tienes algo propio, añádelo aquí.</p>
        <div className="add-row">
          <input value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Por ejemplo: colección de vinilos en Discogs" />
          <select value={cat} onChange={(e) => setCat(e.target.value as CategoryId)}>
            {CATEGORIES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
          <button
            className="btn btn-sm"
            disabled={!label.trim()}
            onClick={() => send('POST', '/assets', { label, category: cat }).then(() => setLabel(''))}
          >
            Añadir
          </button>
        </div>
      </div>
      <div className="btn-row">
        <button className="btn" onClick={next}>
          Continuar a personas
        </button>
      </div>
    </>
  );
}

function People({ v, send, next }: { v: HolderView; send: Send; next: () => void }) {
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [role, setRole] = useState<PersonRole>('heredero_digital');
  return (
    <>
      <div className="section-head">
        <div>
          <div className="lbl">Paso tres · Personas de confianza</div>
          <h2 className="head">Quién recibe qué</h2>
          <p className="sub">Nadie ve nada mientras vivas. Les avisaremos de que figuran en tu plan, sin mostrarles su contenido.</p>
        </div>
      </div>
      {v.plan.people.length === 0 && <div className="empty">Todavía no has designado a nadie. Empieza por quien te llamaría primero.</div>}
      <div className="people-grid">
        {v.plan.people.map((p) => (
          <div className="person" key={p.id}>
            <button className="a-del" aria-label={`Quitar ${p.name}`} onClick={() => send('DELETE', `/people/${p.id}`)}>
              ×
            </button>
            <div className="role">{ROLES[p.role]}</div>
            <h4>{p.name}</h4>
            <p>{p.contact || 'Sin contacto registrado'}</p>
            <p>
              <a href={`#/heredero/${v.holder.id}/${p.id}`}>Ver su portal</a>
            </p>
          </div>
        ))}
      </div>
      <div className="panel">
        <h3>Designar persona</h3>
        <div className="add-row">
          <input aria-label="Nombre" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nombre y apellidos" />
          <input aria-label="Contacto" value={contact} onChange={(e) => setContact(e.target.value)} placeholder="Email o teléfono" />
          <select aria-label="Rol" value={role} onChange={(e) => setRole(e.target.value as PersonRole)}>
            {Object.entries(ROLES).map(([k, l]) => (
              <option key={k} value={k}>
                {l}
              </option>
            ))}
          </select>
          <button
            className="btn btn-sm"
            disabled={!name.trim()}
            onClick={() =>
              send('POST', '/people', { name, contact, role }).then(() => {
                setName('');
                setContact('');
              })
            }
          >
            Designar
          </button>
        </div>
      </div>
      <div className="btn-row">
        <button className="btn" onClick={next}>
          Continuar al protocolo
        </button>
      </div>
    </>
  );
}

const WARNINGS = {
  sin_activos: 'Tu mapa está vacío.',
  sin_personas: 'No has designado a ninguna persona: nadie podría abrir el plan.',
  sin_heredero_digital: 'Hay activos sin responsable y nadie es heredero digital: esos activos no llegarían a nadie.',
};

function Protocol({ v, send }: { v: HolderView; send: Send }) {
  const last = v.versions.at(-1);
  const pending = v.progress.total - v.progress.withInstruction;
  const act = v.activation;
  return (
    <>
      <div className="section-head">
        <div>
          <div className="lbl">Paso cuatro · Protocolo de activación</div>
          <h2 className="head">Nadie abre esto por su cuenta</h2>
          <p className="sub">El plan permanece cerrado hasta que la aseguradora verifica el fallecimiento.</p>
        </div>
      </div>

      {act && (act.tag === 'solicitada' || act.tag === 'verificada') && (
        <div className="notice alert" data-testid="alive-alert">
          <b>Alguien ha pedido abrir tu plan.</b> Si estás bien, detén la solicitud ahora.{' '}
          <button className="btn btn-sm" style={{ marginLeft: 8 }} onClick={() => send('POST', '/activation/stop', { reason: 'El titular está vivo' })}>
            Detener solicitud
          </button>
        </div>
      )}

      <div className="proto">
        <div className="step">
          <span className="lbl">Fase 01</span>
          <h4>Una persona designada abre la solicitud</h4>
          <p>Solo quien figura en tu plan puede iniciarla. Te avisamos al momento por si es un error.</p>
        </div>
        <div className="step">
          <span className="lbl">Fase 02</span>
          <h4>La aseguradora verifica el fallecimiento</h4>
          <p>Quien tramita el siniestro ya tiene el certificado de defunción. Ese mismo expediente es lo que desbloquea el plan.</p>
        </div>
        <div className="step">
          <span className="lbl">Fase 03</span>
          <h4>Periodo de espera</h4>
          <p>Un margen de seguridad antes de liberar nada.</p>
          <div className="wait-ctrl">
            <input
              type="range"
              min={0}
              max={30}
              defaultValue={v.plan.waitingDays}
              aria-label="Días de espera"
              onChange={(e) => send('PUT', '/waiting', { days: Number(e.target.value) })}
            />
            <span className="wait-val">{v.plan.waitingDays === 0 ? 'Sin espera' : `${v.plan.waitingDays} días`}</span>
          </div>
        </div>
        <div className="step">
          <span className="lbl">Fase 04</span>
          <h4>Se libera solo lo autorizado</h4>
          <p>Cada persona ve únicamente los activos donde figura como responsable. Lo que no tiene responsable va al heredero digital.</p>
        </div>
        <div className="step">
          <span className="lbl">Fase 05</span>
          <h4>Guía de actuación</h4>
          <p>No es una lista de contraseñas: dice, servicio por servicio, qué hacer y a quién escribir.</p>
        </div>
      </div>

      {v.warnings.map((w) => (
        <div className="notice" key={w}>
          {WARNINGS[w]}
        </div>
      ))}
      <p className="notice">
        Tus instrucciones expresan tu voluntad y sirven de guía práctica. No sustituyen al testamento ni cambian el reparto de la herencia.
      </p>

      <div className="seal">
        <div className="stamp">
          <b>{v.plan.assets.length}</b>
          <span>ACTIVOS</span>
        </div>
        <div className="seal-txt">
          <h3 data-testid="seal-title">
            {last && !v.unsealedChanges ? `Plan sellado · versión ${last.version}` : pending ? `Te faltan ${pending} instrucciones` : 'Tu plan está listo para sellar'}
          </h3>
          <p>
            {last && !v.unsealedChanges
              ? `Sellado el ${new Date(last.sealedAt).toLocaleString('es-ES')} con ${v.plan.assets.length} activos y ${v.plan.people.length} personas.`
              : last
                ? 'Tienes cambios sin sellar. Lo que se liberaría hoy es la última versión sellada.'
                : 'Al sellarlo queda registrado con fecha, hora y huella. Cada cambio posterior genera una versión nueva.'}
          </p>
          {last && <div className="versions">huella {last.hash.slice(0, 16)}…</div>}
        </div>
        <button className="btn" onClick={() => send('POST', '/seal')} disabled={!!last && !v.unsealedChanges}>
          {last ? 'Sellar nueva versión' : 'Sellar plan'}
        </button>
      </div>
    </>
  );
}
