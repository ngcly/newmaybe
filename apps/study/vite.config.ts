import { readFileSync } from 'node:fs';
import { BOOKS } from './src/data/catalog';
import path from 'path';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';
import { sharedFonts } from '@newmaybe/shared-styles/fonts';

function library() {
  return JSON.stringify(
    BOOKS.map(({ id, title, author, practice, how }) => ({
      id,
      title,
      author,
      practice,
      how,
      chapters: JSON.parse(
        readFileSync(path.join(__dirname, 'public/texts', id, 'index.json'), 'utf8'),
      ),
    })),
  );
}
export default defineConfig({
  base: '/',
  plugins: [
    {
      name: 'reading-index',
      configureServer(server) {
        server.middlewares.use('/library.json', (_req, res) => {
          res.setHeader('Content-Type', 'application/json');
          res.setHeader('Access-Control-Allow-Origin', '*');
          res.end(library());
        });
      },
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'library.json', source: library() });
      },
    },
    react(),
    tailwindcss(),
    sharedFonts({ includeStudyFonts: true }),
  ],
  build: {
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /node_modules[\\/](?:react|react-dom|react-router|scheduler)(?:[\\/]|$)/,
            },
          ],
        },
      },
    },
  },
  server: {
    port: 4327,
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, './src'),
    },
  },
});
