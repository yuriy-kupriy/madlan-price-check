import perfectionist from 'eslint-plugin-perfectionist';
import { defineConfig } from 'eslint/config';
import tseslint from 'typescript-eslint';

const natural = perfectionist.configs['recommended-natural'];

export default defineConfig(
  {
    ignores: ['dist/**', 'test-results/**', 'playwright-report/**'],
  },
  {
    extends: [tseslint.configs.base, natural],
    files: ['**/*.{js,mjs,cjs,jsx,ts,tsx}'],
    rules: {
      'perfectionist/sort-imports': [
        'error',
        {
          customGroups: [
            {
              elementNamePattern: ['^react$', '^react-.+', '^react-dom$', '^react-dom/.+'],
              groupName: 'react',
            },
            {
              elementNamePattern: ['^@madlan/.+'],
              groupName: 'madlan',
            },
          ],
          fallbackSort: { order: 'asc', type: 'subgroup-order' },
          groups: [
            'type-builtin',
            'value-builtin',
            'type-import',
            'madlan',
            'react',
            'value-external',
            ['type-internal', 'value-internal'],
            ['type-parent', 'type-sibling', 'type-index', 'value-parent', 'value-sibling', 'value-index'],
            'side-effect',
            'style',
            'unknown',
          ],
          ignoreCase: true,
          internalPattern: ['^@/.+'],
          newlinesBetween: 1,
          newlinesInside: 0,
          order: 'asc',
          type: 'natural',
        },
      ],
      'perfectionist/sort-jsx-props': [
        'error',
        {
          customGroups: [
            {
              elementNamePattern: ['^key$', '^ref$'],
              groupName: 'reserved',
            },
            {
              elementNamePattern: ['^id$', '^name$', '^htmlFor$', '^type$', '^value$', '^defaultValue$'],
              groupName: 'identifiers',
            },
            {
              elementNamePattern: ['^className$', '^style$', '^variant$', '^size$', '^color$'],
              groupName: 'styling',
            },
            {
              elementNamePattern: ['^role$', '^tabIndex$', '^aria-.+', '^data-.+'],
              groupName: 'accessibility',
            },
            {
              elementNamePattern: ['^on[A-Z].+'],
              groupName: 'callback',
            },
          ],
          groups: [
            'reserved',
            'identifiers',
            'styling',
            'accessibility',
            'unknown',
            'shorthand-prop',
            'callback',
            'multiline-prop',
          ],
          ignoreCase: true,
          newlinesBetween: 0,
          newlinesInside: 0,
          order: 'asc',
          type: 'natural',
        },
      ],
    },
  },
);
