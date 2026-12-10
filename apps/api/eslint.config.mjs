import perfectionist from 'eslint-plugin-perfectionist';
import tseslint from 'typescript-eslint';

const natural = perfectionist.configs['recommended-natural'];

export default tseslint.config(
  {
    ignores: ['dist/**', 'node_modules/**', 'coverage/**'],
  },
  {
    extends: [tseslint.configs.base, natural],
    files: ['**/*.{js,mjs,cjs,ts}'],
    rules: {
      'perfectionist/sort-imports': [
        'error',
        {
          customGroups: [
            {
              elementNamePattern: ['^@madlan/.+'],
              groupName: 'madlan',
            },
            {
              elementNamePattern: ['^@nestjs/.+'],
              groupName: 'nestjs',
            },
          ],
          fallbackSort: { order: 'asc', type: 'subgroup-order' },
          // Nest needs `import 'reflect-metadata'` before decorated modules load.
          groups: [
            'side-effect',
            'type-builtin',
            'value-builtin',
            'type-import',
            'madlan',
            'nestjs',
            'value-external',
            ['type-parent', 'type-sibling', 'type-index', 'value-parent', 'value-sibling', 'value-index'],
            'unknown',
          ],
          ignoreCase: true,
          newlinesBetween: 1,
          newlinesInside: 0,
          order: 'asc',
          tsconfig: {
            filename: 'tsconfig.json',
            rootDir: '.',
          },
          type: 'natural',
        },
      ],
    },
  },
);
