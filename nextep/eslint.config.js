const js = require('@eslint/js');
const globals = require('globals');

module.exports = [
  { ignores: ['dist/**', 'node_modules/**'] },
  js.configs.recommended,
  {
    files: ['extension/**/*.js'],
    languageOptions: {
      ecmaVersion: 2022,
      sourceType: 'script',
      globals: { ...globals.browser, ...globals.serviceworker, chrome: 'readonly' }
    },
    rules: {
      // Güvenlik kuralları: kod çalıştıran API'ler ve HTML enjeksiyonu yasak.
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'no-script-url': 'error',
      'no-restricted-properties': ['error',
        { property: 'innerHTML', message: 'innerHTML yerine DOM düğümleri ve textContent kullanın.' },
        { property: 'outerHTML', message: 'outerHTML kullanmayın.' },
        { property: 'insertAdjacentHTML', message: 'insertAdjacentHTML kullanmayın.' },
        { object: 'document', property: 'write', message: 'document.write kullanmayın.' }
      ],
      'no-control-regex': 'off',
      'no-unused-vars': ['error', { args: 'none', caughtErrors: 'none' }]
    }
  },
  {
    files: ['tests/**/*.js', 'scripts/**/*.mjs', 'eslint.config.js'],
    languageOptions: { ecmaVersion: 2022, globals: { ...globals.node } },
    rules: { 'no-unused-vars': 'off', 'no-setter-return': 'off' }
  },
  { files: ['tests/**/*.js', 'eslint.config.js'], languageOptions: { sourceType: 'commonjs' } }
];
