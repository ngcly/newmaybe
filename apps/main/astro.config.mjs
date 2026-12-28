import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import { URL } from 'node:url';

// 纯静态站点 (SSG)，构建产物部署到 Cloudflare Workers with Static Assets。
export default defineConfig({
  site: 'https://newmaybe.com',
  trailingSlash: 'always',
  integrations: [
    sitemap({
      filter: (page) =>
        !['/404/', '/contact/', '/memory/', '/notes/'].includes(new URL(page).pathname),
    }),
  ],
});
