# Perdura · Arquitectura y plan de desarrollo

Documento vivo. Describe la forma del sistema antes del código: dominio, tipos, módulos, flujos y el orden en que se construye. Base: el documento de viabilidad (noviembre 2026) y la demo navegable. Se asume que el negocio es viable; los riesgos que señaló el consejo se tratan aquí solo cuando cambian la arquitectura.

## 1. Qué construimos

Una plataforma de continuidad digital distribuida por entidades aseguradoras, en marca blanca. Cuatro superficies:

| Superficie | Usuario | Qué hace |
|---|---|---|
| App del asegurado | Titular de la póliza | Escaneo de vida digital, mapa de activos con instrucción y responsable, personas de confianza, sellado del plan |
| Portal de la persona designada | Heredero, pareja, abogado… | Abre la solicitud, sigue el estado, recibe solo lo autorizado y la guía de actuación |
| Panel de la entidad | Correduría, mutua, aseguradora | Marca blanca, métricas de adopción, expedientes, calculadora, modalidad de integración |
| API de siniestros | Sistema de la aseguradora | Verifica el fallecimiento con el certificado del siniestro y desbloquea el plan |

La promesa que guía cada decisión: «Si mañana no estuvieras, tu familia sabría exactamente qué hay y qué hacer».

## 2. Decisiones de arquitectura

1. **El dominio es código puro.** Todas las reglas (escaneo → activos, progreso, sellado, quién ve qué, máquina de estados de la activación) viven en `packages/domain`, sin E/S. Se prueban sin servidor ni base de datos.
2. **La verificación del fallecimiento la hace quien tiene el certificado.** Una entidad solo puede verificar si tiene la capacidad `verifica_defunciones` (aseguradora, mutua o proveedor de asistencia con siniestro). Una correduría distribuye, pero no desbloquea. Así el protocolo no depende de que la correduría se entere a tiempo.
3. **Nada de contraseñas ni documentos.** Se registra qué existe, dónde y qué hacer. Reduce la superficie del RGPD y el valor del dato para un atacante.
4. **Liberación mínima por persona.** Cada persona designada recibe solo los activos donde es responsable. Los activos sin responsable van al heredero digital. Es una función pura (`releaseFor`) y es la única puerta de salida de datos tras el fallecimiento.
5. **El plan sellado es inmutable y versionado.** Sellar crea una versión con fecha y huella SHA-256 del contenido. Lo que se libera es siempre la última versión sellada, nunca el borrador.
6. **La activación es una máquina de estados explícita** con un reloj inyectado, para probar el periodo de espera sin esperar días.
7. **Multi-entidad desde el primer día.** Todo dato cuelga de un `TenantId`. La marca (nombre, color) se resuelve por entidad.
8. **Puertos y adaptadores** para lo que cambia entre prototipo y producción: repositorio, notificador, reloj y firma de webhooks.
9. **La guía post mortem es un catálogo de datos**, no lógica: por servicio, los pasos y a quién escribir (incluye configurar Contacto de legado de Apple, Administrador de cuentas inactivas de Google y conmemoración de Meta). Es el activo que se acumula.

## 3. Modelo de dominio (tipos)

```ts
// Identidad y entidades
type TenantId = Brand<string, 'TenantId'>;
type HolderId = Brand<string, 'HolderId'>;
type PersonId = Brand<string, 'PersonId'>;
type AssetId  = Brand<string, 'AssetId'>;
type CaseId   = Brand<string, 'CaseId'>;

type TenantKind = 'correduria' | 'mutua' | 'aseguradora' | 'asistencia';
type IntegrationMode = 'enlace_marca' | 'area_cliente' | 'siniestro_api';

interface Tenant {
  id: TenantId;
  kind: TenantKind;
  brand: { displayName: string; accent: string };
  integration: IntegrationMode;
  canVerifyDeaths: boolean;          // decisión 2
}
// En el almacén, la entidad guarda además webhookSecret (si verifica) e insurerId (si es correduría).

interface Holder {
  id: HolderId; tenantId: TenantId;   // quien distribuye y pone la marca
  insurerId: TenantId;                // quien tramita el siniestro y puede verificar
  name: string; email: string; policyRef: string;
}

// Escaneo
type CategoryId = 'archivos' | 'identidad' | 'suscripciones' | 'correo'
                | 'patrimonio' | 'dinero' | 'documentos' | 'dispositivos';
type ScanAnswers = Partial<Record<CategoryId, readonly string[]>>; // ids de servicio del catálogo

// Plan
type Instruction = 'conservar' | 'cancelar' | 'transferir' | 'entregar'
                 | 'borrar' | 'solicitar_acceso' | 'conmemorativa';
type PersonRole  = 'heredero_digital' | 'pareja' | 'hijo' | 'hermano'
                 | 'abogado' | 'gestor' | 'amigo';

interface Asset {
  id: AssetId; category: CategoryId; label: string;
  serviceId?: string;                // enlaza con la guía
  instruction?: Instruction; responsibleId?: PersonId;
  source: 'escaneo' | 'manual';
}
interface TrustedPerson { id: PersonId; name: string; contact: string; role: PersonRole }

interface PlanDraft {
  holderId: HolderId; answers: ScanAnswers;
  assets: readonly Asset[]; people: readonly TrustedPerson[];
  waitingDays: number;               // 0..30
}
interface SealedVersion { version: number; sealedAt: string; hash: string; content: PlanDraft }

// Activación (máquina de estados)
type ActivationState =
  | { tag: 'solicitada';  requestedBy: PersonId; at: string }
  | { tag: 'verificada';  verifiedBy: TenantId; claimRef: string; releaseAt: string }
  | { tag: 'liberada';    at: string }
  | { tag: 'detenida';    by: 'titular' | 'entidad'; reason: string; at: string };

type ActivationEvent =
  | { type: 'VERIFICAR'; tenant: Tenant; claimRef: string; now: Date }
  | { type: 'TICK'; now: Date }
  | { type: 'DETENER'; by: 'titular' | 'entidad'; reason: string; now: Date };

// Salida
interface ReleasedItem { asset: Asset; steps: readonly string[] }
interface Release { person: TrustedPerson; items: readonly ReleasedItem[] }
```

## 4. Funciones del dominio (firmas)

```ts
scanToAssets(answers, previous: Asset[]): Asset[]        // conserva lo ya editado y lo manual
planProgress(plan): { total; withInstruction; pct }
sealPlan(plan, previous: SealedVersion[], now): SealedVersion
openActivation(sealed, requestedBy: PersonId, now): ActivationState   // solo personas del plan
transition(state, event, sealed): ActivationState                     // máquina de estados
releaseFor(sealed, personId): Release                                 // decisión 4
guideFor(asset): string[]                                             // catálogo
tenantMetrics(holders, plans, cases): Metrics                         // panel
annualCost(policies, pricePerPolicy): { total; perMonth }
```

### Máquina de estados de la activación

```
             VERIFICAR (entidad con canVerifyDeaths)
 solicitada ─────────────────────────────────────▶ verificada
     │                                                 │ TICK (now ≥ releaseAt)
     │ DETENER (titular vivo / entidad)                ▼
     └──────────────▶ detenida ◀── DETENER ──────── liberada
```

- `releaseAt = verificación + waitingDays`. Con 0 días, la liberación es inmediata en el siguiente TICK.
- Una entidad sin `canVerifyDeaths` recibe un error de dominio, no un estado nuevo.
- Al abrir la solicitud se avisa al titular (si está vivo, la detiene).

## 5. Módulos

```
perdura/
├─ packages/domain      Tipos, catálogo de escaneo y guía, reglas puras. Sin dependencias.
├─ apps/api             HTTP (Hono). Casos de uso + puertos. Adaptadores: repositorio en
│                       memoria con volcado a JSON, notificador por consola, firma HMAC.
└─ apps/web             SPA React + Vite. Asegurado, persona designada y panel de entidad.
```

Dependencias en una sola dirección: `web → api (HTTP) → domain`. La web también importa los tipos y el catálogo del dominio para no duplicarlos.

### API (prototipo)

| Método y ruta | Caso de uso |
|---|---|
| `GET /t/:tenant/brand` | Marca blanca de la entidad |
| `POST /t/:tenant/holders` | Alta del asegurado (en producción: SSO o enlace firmado) |
| `GET/PUT /holders/:id/plan` | Leer y guardar el borrador (respuestas, activos, personas, espera) |
| `POST /holders/:id/plan/seal` | Sellar versión |
| `POST /holders/:id/activation` | Una persona designada abre la solicitud |
| `POST /holders/:id/activation/stop` | El titular la detiene |
| `POST /webhooks/claims` | La entidad verifica el fallecimiento (firma HMAC, `claimRef`) |
| `GET /holders/:id/release/:person` | Vista liberada para una persona (solo en `liberada`) |
| `GET/PATCH /t/:tenant/panel` | Métricas, expedientes, marca |
| `POST /dev/clock` | Avanzar el reloj (solo prototipo) |

## 6. Riesgos que dan forma al diseño

| Riesgo | Respuesta en arquitectura |
|---|---|
| La correduría no tiene el certificado | Capacidad `canVerifyDeaths` por entidad y webhook firmado desde siniestros |
| RGPD y terceros vivos | Sin contraseñas; liberación mínima; registro de auditoría de cada acceso; aviso a personas designadas (art. 14) en producción |
| Activación errónea | Aviso al titular al abrir la solicitud, periodo de espera configurable, `DETENER` en cualquier estado previo |
| Choque con el derecho sucesorio | Las instrucciones se presentan como voluntades y guía práctica, no como disposición patrimonial; aviso en la interfaz |
| Plataformas con herramientas propias | La guía enseña a configurar Apple, Google y Meta en lugar de competir con ellas |
| Plan desactualizado | Versionado y fecha de sellado visibles; recordatorio periódico en producción |

## 7. Plan de desarrollo en unidades verificables

Cada unidad termina con algo que se puede ejecutar y comprobar. No se empieza la siguiente sin la prueba de la anterior en verde.

| # | Unidad | Prueba de que funciona |
|---|---|---|
| U0 | Monorepo, TypeScript estricto, Vitest, CI | `npm test` y `npm run typecheck` en verde en GitHub Actions |
| U1 | Tipos, catálogo de escaneo, `scanToAssets` | Tests: respuestas → activos; reescanear conserva instrucciones y activos manuales |
| U2 | Edición del plan, progreso, `sealPlan` | Tests: huella estable, versión incremental, borrador ≠ sellado |
| U3 | Personas y `releaseFor` | Tests: cada persona ve solo lo suyo; lo sin responsable va al heredero digital |
| U4 | Máquina de estados de activación con reloj | Tests: correduría no verifica, espera de N días, detener, liberación |
| U5 | API con repositorio en memoria | Test de extremo a extremo por HTTP: alta → plan → sellar → solicitud → webhook → reloj → liberación |
| U6 | Webhook de siniestros con HMAC | Tests: firma mala rechazada, entidad sin capacidad rechazada |
| U7 | Web del asegurado (escaneo, mapa, personas, protocolo) | Prueba en navegador: recorrido completo y sellado |
| U8 | Portal de la persona designada | Prueba en navegador: ve solo sus activos y su guía |
| U9 | Panel de entidad, marca blanca, calculadora | Prueba en navegador: cambiar el nombre cambia la cabecera en todas las vistas |
| U10 | Catálogo de guía post mortem por servicio | Test: todo servicio del escaneo tiene guía |

**Prototipo = U0 a U10**, terminado: 27 tests de dominio y API y un recorrido en navegador (`e2e/recorrido.cjs`) en verde. Persistencia en memoria con volcado a JSON. **Producción** añade, en este orden: Postgres con cifrado en reposo, autenticación (enlace mágico y OIDC desde el área de cliente), registro de auditoría, notificaciones reales (email y SMS), alojamiento en la UE, EIPD y revisión legal, y la integración del webhook con la primera entidad piloto.
