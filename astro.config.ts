import react from '@astrojs/react';
import { defineConfig } from 'astro/config';

export default defineConfig({
  site: 'https://prufable.github.io',
  base: '/ferrust',
  trailingSlash: 'always',
  integrations: [react()],
  devToolbar: { enabled: false },
  vite: { build: { chunkSizeWarningLimit: 700 } },
});
