import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import importX from 'eslint-plugin-import-x'
import { neostandard } from 'neostandard'

export default defineConfig([
  globalIgnores(['**/*.test.js', '**/node_modules/**/*.js', 'bin/**/*.js', 'dist/**/*.js']),
  {
    files: ['**/*.{js,mjs,cjs}'],
    extends: [neostandard()]
  },
  {
    plugins: { 'import-x': importX },
    rules: {
      'import-x/export': 'error',
      'import-x/first': 'error',
      'import-x/no-absolute-path': ['error', { esmodule: true, commonjs: true, amd: false }],
      'import-x/no-duplicates': 'error',
      'import-x/no-named-default': 'error',
      'import-x/no-webpack-loader-syntax': 'error'
    },
    languageOptions: {
      globals: {
        ...globals.browser,
        ...globals.node
      },
      ecmaVersion: 'latest',
      sourceType: 'module'
    }
  },
  {
    files: ['plugins/agent/lib/tools/testUtils.js'],
    languageOptions: { globals: globals.jest }
  },
  {
    files: ['plugins/timecode/lib/ltc/DataWorkletProcessor.js'],
    languageOptions: { globals: globals.audioWorklet }
  }
])
