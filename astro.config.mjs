import { defineConfig } from 'astro/config';
import { localAdmin } from './scripts/admin-dev-server.mjs';

export default defineConfig({
  site: 'https://example.com',
  build: {
    format: 'directory',
  },
  vite: {
    plugins: [localAdmin()],
  },
});
