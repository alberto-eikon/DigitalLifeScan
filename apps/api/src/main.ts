import { serve } from '@hono/node-server';
import { createApp } from './app.js';
import { seed } from './seed.js';
import { fileStore } from './store.js';

const path = process.env.PERDURA_DATA ?? '.data/store.json';
const port = Number(process.env.PORT ?? 8787);
const app = createApp(fileStore(path, () => seed()), { dev: process.env.PERDURA_DEV !== '0' });

serve({ fetch: app.fetch, port }, () => console.log(`API de Perdura en http://localhost:${port}/api (datos en ${path})`));
