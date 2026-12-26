import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { createApp } from './app.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..', '..', '..');
dotenv.config({ path: path.join(root, '.env.local') });

const host = process.env.HOST || '127.0.0.1';
const port = Number(process.env.PORT) || 3001;
const app = createApp();
app.listen(port, host, (err) => {
  if (err) {
    console.error(`EASE-C API failed to listen on http://${host}:${port}:`, err.message);
    process.exit(1);
  }
  console.log(`EASE-C API listening on http://${host}:${port}`);
});
