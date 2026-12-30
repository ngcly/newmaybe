import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { sharedFonts } from '@newmaybe/shared-styles/fonts';

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    sharedFonts(),
    {
      name: 'studio-offline',
      apply: 'build',
      enforce: 'post',
      generateBundle(_, bundle) {
        const files = Object.keys(bundle)
          .filter((p) => /\.(js|css)$/.test(p))
          .map((p) => '/' + p);
        const source = readFileSync(new URL('./offline.js', import.meta.url), 'utf8').replace(
          'STUDIO_BUILD_FILES',
          JSON.stringify(files),
        );
        this.emitFile({ type: 'asset', fileName: 'offline.js', source });
      },
    },
  ],
  build: {
    outDir: './dist',
    modulePreload: { polyfill: false },
    // Note: see .agents/notes/implemented/2026-12-30-studio-books.md
    rolldownOptions: {
      output: {
        codeSplitting: {
          includeDependenciesRecursively: false,
          groups: [
            {
              name: 'editing',
              test: /features\/(creative|book|materials)|InspirationEngine|AssetGallery|fflate|ai-client|ReviseLink|canvas-fonts/,
            },
            { name: 'workspace', test: /./ },
          ],
        },
      },
    },
  },
});
