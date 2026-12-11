import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { FlatCompat } from '@eslint/eslintrc'
import { fixupConfigRules } from '@eslint/compat'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const compat = new FlatCompat({
  baseDirectory: __dirname
})

export default defineConfig([
  globalIgnores(['**/*.test.js', '**/node_modules/**/*.js', 'bin/**/*.js', 'dist/**/*.js']),
  {
    extends: fixupConfigRules(compat.extends('standard')),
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
