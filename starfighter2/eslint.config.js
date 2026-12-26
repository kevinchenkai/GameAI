import tseslint from 'typescript-eslint'

export default [
  { ignores: ['dist/**', '.checks/**', 'coverage/**', 'android-app/**'] },
  ...tseslint.configs.recommended,
  {
    files: ['src/sim/**/*.ts'],
    rules: {
      'no-restricted-globals': ['error', 'Date', 'performance', 'window', 'document', 'crypto'],
      'no-restricted-imports': ['error', { patterns: ['three', 'three/*'] }],
      'no-restricted-properties': ['error',
        ...['random', 'sin', 'cos', 'tan', 'atan2', 'pow', 'exp'].map(property => ({
          object: 'Math', property, message: 'Use the seeded RNG or deterministic simulation math.',
        })),
      ],
    },
  },
]
