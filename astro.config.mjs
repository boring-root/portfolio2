import { defineConfig } from 'astro/config';
import { localAdmin } from './scripts/admin-dev-server.mjs';

export default defineConfig({
  site: 'https://joyal2portfolio.netlify.app',
  build: {
    format: 'directory',
  },
  vite: {
    plugins: [localAdmin()],
  },
});
