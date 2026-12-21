// ESLint flat config.
//
// eslint-config-airbnb has no flat config of its own, so the airbnb preset and
// the rules below go through FlatCompat, which turns eslintrc-style config into
// flat config. fixupConfigRules patches older plugins that still call context
// methods newer ESLint versions removed.
const { FlatCompat } = require('@eslint/eslintrc');
const { fixupConfigRules } = require('@eslint/compat');
const js = require('@eslint/js');

const compat = new FlatCompat({
  baseDirectory: __dirname,
  recommendedConfig: js.configs.recommended,
  allConfig: js.configs.all,
});

const devDependenciesAllowed = {
  'import/no-extraneous-dependencies': ['error', { devDependencies: true }],
};

module.exports = [
  {
    ignores: ['**/src/serviceWorker.ts', '**/db_data/**', '**/dist/**'],
  },
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    // ESLint 9+ warns about unused eslint-disable comments by default, which
    // fails `--max-warnings 0`. Keep ESLint 8's behaviour for now.
    linterOptions: { reportUnusedDisableDirectives: 'off' },
  },
  ...fixupConfigRules(
    compat.config({
      extends: ['airbnb', 'plugin:jsx-a11y/recommended', 'prettier'],
      parser: '@typescript-eslint/parser',
      plugins: [
        'jsx-a11y',
        'fp',
        '@typescript-eslint',
        'prettier',
        'import',
        'react-hooks',
      ],
      rules: {
        // Disable default rule for TS rule
        'no-use-before-define': 'off',
        'no-unused-vars': 'off',
        'no-shadow': 'off',
        'no-redeclare': 'off',
        '@typescript-eslint/no-use-before-define': 'warn',
        '@typescript-eslint/no-unused-vars': [
          'error',
          {
            argsIgnorePattern: '^props$',
            ignoreRestSiblings: true,
          },
        ],
        '@typescript-eslint/no-shadow': 'error',
        '@typescript-eslint/no-redeclare': 'error',
        // Allow JSX within .js files
        'react/jsx-filename-extension': [
          1,
          { extensions: ['.js', '.jsx', '.ts', '.tsx'] },
        ],
        // Allow props spreading in React
        'react/jsx-props-no-spreading': 0,
        'react/prop-types': 0,
        'react/require-default-props': 0,
        // Allow named exports only files
        'import/prefer-default-export': 0,
        'object-curly-spacing': [
          'error',
          'always',
          { arraysInObjects: true, objectsInObjects: true },
        ],
        // More verbose prettier suggestions
        'prettier/prettier': ['warn'],
        'import/extensions': [
          'error',
          'ignorePackages',
          { js: 'never', jsx: 'never', ts: 'never', tsx: 'never' },
        ],
        // Warnings to enforce functional programming styles - e.g. no unintended mutations
        'fp/no-delete': 'warn',
        'fp/no-mutating-assign': 'warn',
        'fp/no-mutating-methods': ['warn', { allowedObjects: ['_'] }],
        'fp/no-mutation': [
          'warn',
          {
            commonjs: true,
            allowThis: true,
            exceptions: [
              { property: 'propTypes' },
              { property: 'components' },
              { property: 'current' },
            ],
          },
        ],
        'no-console': ['warn', { allow: ['warn', 'error'] }],
        'lines-between-class-members': 'off',
        'max-classes-per-file': 'off',
        'import/no-extraneous-dependencies': [
          'error',
          { devDependencies: ['**/*.test.{ts,tsx}', '**/*.spec.{ts,tsx}'] },
        ],
        'react-hooks/rules-of-hooks': 'error',
        'react-hooks/exhaustive-deps': 'warn',
      },
      settings: {
        'import/resolver': {
          node: {
            moduleDirectory: ['node_modules', './src'],
            extensions: ['.js', '.jsx', '.ts', '.tsx'],
          },
        },
        'import/parsers': {
          '@typescript-eslint/parser': ['.ts', '.tsx'],
        },
        typescript: {
          // always try to resolve types under `<roo/>@types` directory even it doesn't contain any source code, like `@types/unist`
          alwaysTryTypes: true,
        },
      },
      overrides: [
        // Don't warn about reassignment in spec files so that we can use before blocks to assign to scoped variables.
        {
          files: '**/*.{spec,test}.{ts,tsx}',
          rules: { 'fp/no-mutation': 'off' },
        },
        // no-undef rule is useless in ts: https://github.com/typescript-eslint/typescript-eslint/blob/master/docs/getting-started/linting/FAQ.md
        {
          files: ['**/*.{ts,tsx}'],
          rules: { 'no-undef': 'off' },
        },
        // API (was packages/api/.eslintrc)
        {
          files: ['packages/api/**'],
          rules: {
            'no-useless-constructor': 'off',
            'no-empty-function': ['error', { allow: ['constructors'] }],
            'class-methods-use-this': 'off',
          },
        },
        {
          files: ['packages/api/test/*'],
          rules: { 'fp/no-mutation': 'off', ...devDependenciesAllowed },
        },
        {
          files: ['packages/api/scripts/**'],
          rules: { 'no-console': 'off', ...devDependenciesAllowed },
        },
        {
          files: ['packages/api/cloud-functions/*'],
          rules: { 'no-console': 'off', ...devDependenciesAllowed },
        },
        {
          files: ['packages/api/src/seeds/*'],
          rules: {
            'no-param-reassign': 'off',
            'fp/no-mutation': 'off',
            ...devDependenciesAllowed,
          },
        },
        {
          files: ['packages/api/src/**/*.entity.{ts,js}'],
          rules: { 'import/no-cycle': 'off' },
        },
      ],
    }),
  ),
];
