import firebaseRulesPlugin from '@firebase/eslint-plugin-security-rules';

export default [
  {
    ignores: ['dist/**/*', 'dev-dist/**/*', 'node_modules/**/*', 'src/**/*', 'server.ts', 'server.js', 'vite.config.ts', 'eslint.config.js'],
  },
  firebaseRulesPlugin.configs['flat/recommended'],
];
