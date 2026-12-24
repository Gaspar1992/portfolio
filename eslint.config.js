const tsParser = require('@typescript-eslint/parser');
const tsPlugin = require('@typescript-eslint/eslint-plugin');
const angularPlugin = require('@angular-eslint/eslint-plugin');
const angularTemplateParser = require('@angular-eslint/template-parser');
const angularTemplatePlugin = require('@angular-eslint/eslint-plugin-template');
const htmlParser = require('@html-eslint/parser');
const htmlPlugin = require('@html-eslint/eslint-plugin');

const dualHtmlTemplateProcessor = {
  meta: {
    name: 'dual-html-template-processor',
    version: '1.0.0',
  },
  preprocess(text) {
    return [
      { text, filename: 'syntax.html-syntax' },
      { text, filename: 'template.ng-template' },
    ];
  },
  postprocess(messages) {
    return messages.flat();
  },
  supportsAutofix: true,
};

const htmlSyntaxRules = {
  '@html-eslint/require-lang': 'off',
  '@html-eslint/require-meta-charset': 'off',
  '@html-eslint/no-inline-styles': 'warn',
  '@html-eslint/indent': 'off',
  '@html-eslint/no-duplicate-attrs': 'error',
  '@html-eslint/require-button-type': 'warn',
  '@html-eslint/require-closing-tags': [
    'error',
    {
      selfClosing: 'never',
    },
  ],
};

module.exports = [
  {
    ignores: ['node_modules', 'dist', '.angular', 'coverage', '.git'],
  },
  {
    files: ['src/**/*.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        project: 'tsconfig.app.json',
        createDefaultProgram: true,
        sourceType: 'module',
        ecmaVersion: 2020,
      },
      globals: {
        document: 'readonly',
        window: 'readonly',
        console: 'readonly',
        setTimeout: 'readonly',
        setInterval: 'readonly',
      },
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
      '@angular-eslint': angularPlugin,
    },
    rules: {
      '@angular-eslint/directive-selector': [
        'error',
        {
          type: 'attribute',
          prefix: 'app',
          style: 'camelCase',
        },
      ],
      '@angular-eslint/component-selector': [
        'error',
        {
          type: 'element',
          prefix: 'app',
          style: 'kebab-case',
        },
      ],
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    files: ['src/**/*.spec.ts'],
    languageOptions: {
      parser: tsParser,
      parserOptions: {
        project: 'tsconfig.spec.json',
        createDefaultProgram: true,
        sourceType: 'module',
        ecmaVersion: 2020,
      },
    },
    plugins: {
      '@typescript-eslint': tsPlugin,
    },
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
        },
      ],
    },
  },
  {
    files: ['src/index.html'],
    languageOptions: {
      parser: htmlParser,
    },
    plugins: {
      '@html-eslint': htmlPlugin,
    },
    rules: htmlSyntaxRules,
  },
  {
    files: ['src/app/**/*.html'],
    processor: dualHtmlTemplateProcessor,
  },
  {
    files: ['src/app/**/*.html/*.html-syntax'],
    languageOptions: {
      parser: htmlParser,
    },
    plugins: {
      '@html-eslint': htmlPlugin,
    },
    rules: htmlSyntaxRules,
  },
  {
    files: ['src/app/**/*.html/*.ng-template'],
    languageOptions: {
      parser: angularTemplateParser,
    },
    plugins: {
      '@angular-eslint/template': angularTemplatePlugin,
    },
    rules: {
      '@angular-eslint/template/alt-text': 'error',
      '@angular-eslint/template/click-events-have-key-events': 'error',
      '@angular-eslint/template/elements-content': 'error',
      '@angular-eslint/template/interactive-supports-focus': 'error',
      '@angular-eslint/template/label-has-associated-control': 'error',
      '@angular-eslint/template/no-autofocus': 'error',
      '@angular-eslint/template/no-positive-tabindex': 'error',
      '@angular-eslint/template/role-has-required-aria': 'error',
      '@angular-eslint/template/table-scope': 'error',
      '@angular-eslint/template/valid-aria': 'error',
    },
  },
];
