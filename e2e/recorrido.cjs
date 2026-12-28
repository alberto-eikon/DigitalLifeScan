// Recorrido de extremo a extremo en navegador (U7–U9).
// Uso: con API y web arrancadas sobre datos limpios, `node e2e/recorrido.cjs [url] [carpeta-capturas]`.
const { chromium } = require('playwright');
const assert = require('node:assert/strict');

const BASE = process.argv[2] ?? 'http://localhost:5173';
const SHOTS = process.argv[3];

(async () => {
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1280, height: 900 } });
  const shot = async (name) => SHOTS && page.screenshot({ path: `${SHOTS}/${name}.png`, fullPage: false });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));

  // U7 · Asegurado: escaneo → resultado → mapa → personas → protocolo → sellar
  await page.goto(`${BASE}/#/titular/h-maria/escaneo`);
  await page.getByRole('button', { name: 'Rellenar con un ejemplo' }).click();
  await page.getByTestId('live-count').filter({ hasText: '25' }).waitFor();
  await page.getByRole('button', { name: 'Netflix' }).click();
  await page.getByTestId('live-count').filter({ hasText: '24' }).waitFor();
  await shot('1-escaneo');
  await page.getByRole('button', { name: 'Ver mi resultado' }).click();
  assert.equal(await page.getByTestId('result-n').textContent(), '24');
  await shot('2-resultado');
  await page.getByRole('button', { name: 'Construir mi mapa' }).click();

  await page.getByRole('button', { name: 'Continuar a personas' }).click();
  await page.getByLabel('Nombre', { exact: true }).fill('Pablo López');
  await page.getByLabel('Contacto', { exact: true }).fill('pablo@ejemplo.es');
  await page.getByRole('button', { name: 'Designar' }).click();
  await page.getByText('Pablo López').waitFor();
  await page.getByLabel('Nombre', { exact: true }).fill('Elena López');
  await page.getByLabel('Rol', { exact: true }).selectOption('hijo');
  await page.getByRole('button', { name: 'Designar' }).click();
  await page.getByText('Elena López').waitFor();
  await shot('4-personas');

  await page.getByRole('button', { name: 'Mi mapa' }).click();
  await page.getByLabel('Instrucción para Google Photos').selectOption('entregar');
  await page.getByLabel('Responsable de Google Photos').selectOption({ label: 'Elena López' });
  await page.getByLabel('Instrucción para Spotify').selectOption('cancelar');
  await page.getByTestId('progress').filter({ hasText: '8%' }).waitFor();
  await shot('3-mapa');

  await page.getByRole('button', { name: 'Protocolo' }).click();
  await page.getByRole('button', { name: 'Sellar plan' }).click();
  await page.getByTestId('seal-title').filter({ hasText: 'Plan sellado · versión 1' }).waitFor();
  await shot('5-protocolo-sellado');

  // U8 · Persona designada abre la solicitud; el titular ve el aviso
  const personLinks = page.getByRole('link', { name: 'Ver su portal' });
  await page.getByRole('button', { name: 'Personas' }).click();
  const elenaHref = await personLinks.nth(1).getAttribute('href');
  const pabloHref = await personLinks.nth(0).getAttribute('href');
  await page.goto(`${BASE}/${pabloHref}`);
  await page.getByRole('button', { name: 'Abrir solicitud' }).click();
  await page.getByTestId('heir-status').filter({ hasText: 'solicitada' }).waitFor();
  await page.goto(`${BASE}/#/titular/h-maria/protocolo`);
  await page.getByTestId('alive-alert').waitFor();

  // U6 en la interfaz · la correduría no verifica; la mutua sí
  await page.goto(`${BASE}/#/entidad/correduria-demo`);
  await page.getByTestId('case-h-maria').getByText('Pendiente de verificar').waitFor();
  await page.goto(`${BASE}/#/entidad/mutua-demo`);
  await page.getByTestId('case-h-maria').getByLabel('Expediente de siniestro').fill('SIN-2026-0500');
  await page.getByTestId('case-h-maria').getByRole('button', { name: 'Verificar' }).click();
  await page.getByTestId('case-h-maria').getByText('En espera').waitFor();
  await shot('6-panel-mutua');

  // Periodo de espera (15 días) con el reloj del prototipo → liberación por persona
  await page.goto(`${BASE}/${elenaHref}`);
  await page.getByTestId('heir-status').filter({ hasText: 'verificada' }).waitFor();
  await page.getByRole('button', { name: '+15 días' }).click();
  await page.getByTestId('heir-status').filter({ hasText: 'liberada' }).waitFor();
  assert.equal(await page.getByTestId('release-item').count(), 1);
  await shot('7-portal-hija');
  await page.goto(`${BASE}/${pabloHref}`);
  await page.getByTestId('release-count').waitFor();
  assert.equal(await page.getByTestId('release-item').count(), 23);

  // U9 · Marca blanca: el nombre de la entidad cambia la cabecera en todas las vistas
  await page.goto(`${BASE}/#/entidad/correduria-demo`);
  await page.getByLabel('Nombre de la entidad').fill('Seguros Pérez');
  await page.getByTestId('brand-name').filter({ hasText: 'Seguros Pérez' }).waitFor();
  await shot('8-panel-marca-blanca');
  await page.goto(`${BASE}/#/titular/h-carmen/protocolo`);
  await page.getByTestId('brand-name').filter({ hasText: 'Seguros Pérez' }).waitFor();

  assert.deepEqual(errors, []);
  await browser.close();
  console.log('Recorrido completo: OK');
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
