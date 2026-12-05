# Perdura · Digital Life Scan

Plataforma de continuidad digital distribuida por entidades aseguradoras en marca blanca. «Si mañana no estuvieras, tu familia sabría exactamente qué hay y qué hacer.»

Este repositorio contiene el **prototipo funcional**. La arquitectura, los tipos y el plan por unidades están en [docs/ARQUITECTURA.md](docs/ARQUITECTURA.md).

## Arrancar

```bash
npm install
npm run dev          # API en :8787 y web en http://localhost:5173
```

Los datos de ejemplo se crean la primera vez en `apps/api/.data/store.json`. Borra esa carpeta para volver a empezar.

## Comprobar

```bash
npm run typecheck    # TypeScript estricto en dominio, API y web
npm test             # 27 tests de dominio y API (Vitest)
npm run e2e          # recorrido completo en navegador (Playwright) con API y web arrancadas sobre datos limpios
```

## Estructura

| Carpeta | Qué contiene |
|---|---|
| `packages/domain` | Tipos, catálogo de escaneo y guía post mortem, y reglas puras: escaneo → activos, progreso, sellado versionado, liberación por persona y máquina de estados de la activación |
| `apps/api` | API HTTP (Hono): plan del titular, protocolo, verificación por la entidad, webhook de siniestros firmado con HMAC, panel de entidad y utilidades del prototipo (reloj y avisos) |
| `apps/web` | SPA React: app del asegurado, portal de la persona designada y panel de entidad |
| `e2e` | Recorrido de extremo a extremo en navegador |

## Funcionalidades del prototipo

### Asegurado
- [x] Escaneo de vida digital: 8 preguntas, 56 servicios, contador en vivo por ámbito y relleno de ejemplo
- [x] Resultado del escaneo con el desglose por ámbitos
- [x] Mapa digital editable: instrucción (conservar, cancelar, transferir, entregar, borrar, solicitar acceso, conmemorativa) y responsable por activo
- [x] Activos propios añadidos a mano, con la instrucción por defecto de su categoría
- [x] Barra de progreso del plan
- [x] Personas de confianza con rol y contacto; al designarlas se les avisa de que figuran en el plan, sin mostrarles el contenido
- [x] Avisos antes de sellar: sin personas, o activos sin responsable y sin heredero digital
- [x] Periodo de espera configurable de 0 a 30 días
- [x] Sellado con fecha, versión y huella SHA-256; los cambios posteriores quedan marcados como «sin sellar»
- [x] Aviso al titular cuando alguien abre una solicitud, con botón para detenerla

### Persona designada
- [x] Portal propio con el estado del protocolo en cuatro fases
- [x] Apertura de la solicitud (solo personas que figuran en el plan sellado)
- [x] Tras la liberación, solo ve los activos que le corresponden; lo que no tiene responsable va al heredero digital
- [x] Guía de actuación por activo: voluntad del titular y pasos concretos por servicio (incluye Contacto de legado de Apple, Administrador de cuentas inactivas de Google y conmemoración de Meta)

### Entidad (correduría, mutua, aseguradora)
- [x] Marca blanca: el nombre escrito en el panel cambia la cabecera de todas las vistas de sus asegurados
- [x] Métricas calculadas en vivo: asegurados, planes iniciados, sellados, mediana de activos y protocolos activados
- [x] Expedientes de siniestro con su estado
- [x] Verificación del fallecimiento con número de expediente, **solo para la entidad que tramita el siniestro**; una correduría distribuye pero no puede desbloquear
- [x] Webhook `POST /api/webhooks/claims` firmado con HMAC-SHA256 para la integración con el sistema de siniestros
- [x] Calculadora de coste según cartera y precio
- [x] Tabla de modalidades de integración con la actual marcada

### Plataforma
- [x] Multi-entidad desde el primer dato
- [x] Sin contraseñas ni documentos: solo qué existe, dónde y qué hacer
- [x] Registro de auditoría de sellados, solicitudes, verificaciones y consultas
- [x] Reloj simulado y bandeja de avisos para enseñar el protocolo completo en una reunión

### Fuera del prototipo (siguiente fase)
- [ ] Autenticación: enlace mágico y OIDC desde el área de cliente de la entidad
- [ ] Postgres con cifrado en reposo y alojamiento en la UE
- [ ] Envío real de email y SMS
- [ ] Recordatorio periódico para revisar el plan
- [ ] EIPD, contratos de encargado del tratamiento y revisión legal (derecho sucesorio, incluido el catalán)
- [ ] Integración del webhook con la primera entidad piloto

## Datos de ejemplo

| Quién | Ruta |
|---|---|
| María López, asegurada nueva | `#/titular/h-maria/escaneo` |
| Carmen Ruiz, plan sellado | `#/titular/h-carmen/protocolo` |
| Lucía Ruiz, heredera digital de Carmen | `#/heredero/h-carmen/p-lucia` |
| Javier Ruiz, hijo de Carmen | `#/heredero/h-carmen/p-javier` |
| Correduría Demo | `#/entidad/correduria-demo` |
| Mutua Demo, verifica siniestros | `#/entidad/mutua-demo` |

El secreto del webhook de Mutua Demo es `secreto-demo-no-usar-en-produccion`.
