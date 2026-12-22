import { defineConfig, globalIgnores } from 'eslint/config'
import nextTypeScript from 'eslint-config-next/typescript'
import nextWebVitals from 'eslint-config-next/core-web-vitals'
import reactHooks from 'eslint-plugin-react-hooks'
import unusedImports from 'eslint-plugin-unused-imports'

// The project does not use the React Compiler: of its plugin, keep the two classic hook rules.
const reactCompilerRulesOff = Object.fromEntries(
  Object.keys(reactHooks.rules)
    .filter((rule) => rule !== 'rules-of-hooks' && rule !== 'exhaustive-deps')
    .map((rule) => [`react-hooks/${rule}`, 'off']),
)

export default defineConfig([
  ...nextWebVitals,
  ...nextTypeScript,
  globalIgnores(['.next/**', 'next-env.d.ts', 'extension/**', 'public/**']),
  {
    plugins: { 'react-hooks': reactHooks, 'unused-imports': unusedImports },
    rules: {
      ...reactCompilerRulesOff,
      'no-empty': 'error',
      'unused-imports/no-unused-imports': 'error',
      '@typescript-eslint/no-unused-vars': [
        'error',
        {
          argsIgnorePattern: '^_',
          varsIgnorePattern: '^_',
          caughtErrors: 'none',
          ignoreRestSiblings: true,
        },
      ],
      '@typescript-eslint/no-explicit-any': 'off',
      'react/no-unescaped-entities': 'off',
      // Images come from the user's own uploads, already resized: next/image adds nothing.
      '@next/next/no-img-element': 'off',
    },
  },
])
