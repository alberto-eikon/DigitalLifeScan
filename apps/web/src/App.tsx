import { useEffect, useState, type ReactNode } from 'react';
import { api, type Brand } from './api.js';
import { HeirPortal } from './HeirPortal.js';
import { HolderApp } from './HolderApp.js';
import { TenantPanel } from './TenantPanel.js';

function useHash(): string[] {
  const read = () => window.location.hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  const [parts, setParts] = useState(read);
  useEffect(() => {
    const on = () => setParts(read());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return parts;
}

export function Shell({ brand, nav, children }: { brand?: Brand; nav?: ReactNode; children: ReactNode }) {
  const custom = brand && brand.displayName !== 'Perdura';
  return (
    <div style={brand ? ({ ['--verd' as string]: brand.accent } as React.CSSProperties) : undefined}>
      <header className="top">
        <div className="top-in">
          <a className="brand" href="#/" style={{ color: 'inherit', textDecoration: 'none' }}>
            <b data-testid="brand-name">{brand?.displayName ?? 'Perdura'}</b>
            <span>{custom ? 'con Perdura' : 'prototipo'}</span>
          </a>
          {nav}
        </div>
      </header>
      <main className="wrap">{children}</main>
      <DevBar />
    </div>
  );
}

function DevBar() {
  const [now, setNow] = useState<string>();
  const refresh = () => api<{ now: string }>('GET', '/dev/now').then((r) => setNow(r.now)).catch(() => undefined);
  useEffect(() => void refresh(), []);
  const advance = async (days: number) => {
    await api('POST', '/dev/clock', { days });
    await refresh();
    window.dispatchEvent(new Event('perdura:refresh'));
  };
  return (
    <div className="devbar" aria-label="Controles del prototipo">
      <span className="lbl">Reloj</span>
      <span data-testid="clock">{now ? new Date(now).toLocaleDateString('es-ES') : '…'}</span>
      <button onClick={() => advance(1)}>+1 día</button>
      <button onClick={() => advance(15)}>+15 días</button>
      <a href="#/avisos">Avisos</a>
    </div>
  );
}

function Outbox() {
  const [items, setItems] = useState<{ at: string; to: string; subject: string; body: string }[]>([]);
  useEffect(() => void api<typeof items>('GET', '/dev/outbox').then(setItems), []);
  return (
    <Shell>
      <div className="section-head">
        <div>
          <div className="lbl">Prototipo · Avisos enviados</div>
          <h2 className="head">Lo que habría salido por email o SMS</h2>
        </div>
      </div>
      {items.length === 0 && <div className="empty">Todavía no se ha enviado ningún aviso.</div>}
      {items.map((m, i) => (
        <div className="guide" key={i}>
          <h4>
            {m.subject} <small>{m.to}</small>
          </h4>
          <p style={{ fontSize: 14, color: 'var(--slate)' }}>{m.body}</p>
        </div>
      ))}
    </Shell>
  );
}

function Home() {
  return (
    <Shell>
      <div style={{ paddingTop: 46 }}>
        <div className="lbl">Prototipo navegable</div>
        <h2 className="head">
          Si mañana no estuvieras, tu familia sabría <em>qué hay y qué hacer</em>.
        </h2>
        <p className="sub">Elige desde qué lado quieres ver la plataforma. Los datos son de ejemplo y viven en el servidor local.</p>
      </div>
      <div className="home">
        <a href="#/titular/h-maria/escaneo">
          <span className="lbl">Asegurado nuevo</span>
          <h3>María López</h3>
          <p>Empieza desde cero: escaneo, mapa, personas, protocolo y sellado.</p>
        </a>
        <a href="#/titular/h-carmen/protocolo">
          <span className="lbl">Asegurado con plan sellado</span>
          <h3>Carmen Ruiz</h3>
          <p>Plan con 15 activos y dos personas designadas.</p>
        </a>
        <a href="#/heredero/h-carmen/p-lucia">
          <span className="lbl">Persona designada</span>
          <h3>Lucía Ruiz, heredera digital</h3>
          <p>Abre la solicitud y, tras la verificación y la espera, ve lo que le corresponde.</p>
        </a>
        <a href="#/heredero/h-carmen/p-javier">
          <span className="lbl">Persona designada</span>
          <h3>Javier Ruiz, hijo</h3>
          <p>Solo verá las fotos que su madre le asignó.</p>
        </a>
        <a href="#/entidad/correduria-demo">
          <span className="lbl">Panel de entidad</span>
          <h3>Correduría Demo</h3>
          <p>Marca blanca, adopción, expedientes y calculadora. No puede verificar fallecimientos.</p>
        </a>
        <a href="#/entidad/mutua-demo">
          <span className="lbl">Panel de entidad</span>
          <h3>Mutua Demo</h3>
          <p>Tramita el siniestro: verifica el fallecimiento con su número de expediente.</p>
        </a>
      </div>
    </Shell>
  );
}

export function App() {
  const [section, a, b] = useHash();
  if (section === 'titular' && a) return <HolderApp key={a} holderId={a} view={b ?? 'escaneo'} />;
  if (section === 'heredero' && a && b) return <HeirPortal key={`${a}/${b}`} holderId={a} personId={b} />;
  if (section === 'entidad' && a) return <TenantPanel key={a} tenantId={a} />;
  if (section === 'avisos') return <Outbox />;
  return <Home />;
}

export function useRefresh(load: () => void) {
  useEffect(() => {
    load();
    window.addEventListener('perdura:refresh', load);
    return () => window.removeEventListener('perdura:refresh', load);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}
