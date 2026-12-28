/* global process */
import eslint from '@eslint/js';
import tseslint from 'typescript-eslint';
import astroPlugin from 'eslint-plugin-astro';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import prettierConfig from 'eslint-config-prettier/flat';

export default [
  // Global ignores
  {
    ignores: [
      '**/dist/**',
      '**/.astro/**',
      '**/node_modules/**',
      '**/.git/**',
      '**/.claude/**',
      '**/.wrangler/**',
      '**/.astro/types.d.ts',
      '**/env.d.ts',
      '**/test-results/**',
      '**/playwright-report/**',
    ],
  },

  // Base recommended rules for all JS/TS files
  eslint.configs.recommended,
  ...tseslint.configs.recommended,

  // Astro files
  ...astroPlugin.configs.recommended,

  // React app frontend files — hooks & refresh rules only (exclude Astro apps and Cloudflare Workers)
  {
    files: ['apps/{ai,club,studio,study}/src/**/*.{ts,tsx}'],
    ignores: [
      'apps/*/src/worker.ts',
      'apps/*/src/security.ts',
      'apps/*/src/server/**',
      'apps/*/src/test/**',
    ],
    plugins: {
      'react-hooks': reactHooks,
      'react-refresh': reactRefresh,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'react-refresh/only-export-components': ['warn', { allowConstantExport: true }],
    },
  },

  // Architectural import boundaries
  {
    files: ['apps/*/src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-imports': 'off',
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@fontsource/*'],
              message:
                'Do not import @fontsource/* in apps; use shared fonts from @newmaybe/shared-styles.',
            },
          ],
        },
      ],
    },
  },
  {
    files: [
      'apps/club/src/{components,hooks,lib}/**/*.{ts,tsx}',
      'apps/club/src/{App,AppRouter,main}.tsx',
    ],
    rules: {
      'no-restricted-imports': 'off',
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@fontsource/*'],
              message:
                'Do not import @fontsource/* in apps; use shared fonts from @newmaybe/shared-styles.',
            },
            {
              group: ['./server/*', '../server/*', '**/server/*'],
              allowTypeImports: true,
              message:
                'Club browser code must not runtime-import Worker server modules (use `import type` if only types are needed).',
            },
          ],
        },
      ],
    },
  },

  // TypeScript files — strict no-any and no-unused-vars
  {
    files: ['**/*.{ts,tsx,mts,cts}'],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      '@typescript-eslint/no-empty-object-type': 'off',
    },
  },

  // JS/JSX files
  {
    files: ['**/*.{js,jsx,mjs,cjs}'],
    rules: {
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },

  // Scripts directory — allow console
  {
    files: ['scripts/**/*.{ts,mjs}'],
    languageOptions: {
      globals: {
        AbortSignal: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        setTimeout: 'readonly',
      },
    },
    rules: {
      'no-console': 'off',
    },
  },

  // Astro files — inline scripts have idiomatic empty blocks & ts-ignore
  {
    files: ['**/*.astro', '**/*.astro/**/*.js', '**/*.astro/**/*.ts'],
    rules: {
      'no-empty': 'off',
      '@typescript-eslint/ban-ts-comment': 'off',
      '@typescript-eslint/triple-slash-reference': 'off',
    },
  },

  // Set the root directory for parsing tsconfig
  {
    languageOptions: {
      parserOptions: {
        tsconfigRootDir: process.cwd(),
      },
    },
  },

  // Prettier — must be last to override all stylistic rules
  prettierConfig,
];
