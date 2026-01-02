/** @type {import('eslint').Linter.Config} */
module.exports = {
  root: true,
  env: {
    browser: true,
    es2022: true
  },
  extends: ['airbnb-base'],
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module'
  },
  ignorePatterns: ['node_modules/'],
  settings: {
    'import/extensions': ['.js', '.mjs']
  },
  rules: {
    'import/extensions': ['error', 'always']
  },
  overrides: [
    {
      files: ['test/**/*.{js,mjs}'],
      env: {
        node: true
      }
    }
  ]
};
