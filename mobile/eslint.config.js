const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    ignores: ['dist/*', '.expo/*', '.expo-release-check/*', 'coverage/*'],
  },
  {
    // Targeted exemption for lazy require() strictly inside a __DEV__ guard so Metro
    // tree-shakes dev-only screens and sample fixtures out of release bundles cleanly.
    files: ['src/navigation/RootNavigator.tsx', 'src/features/**/use*.ts'],
    rules: {
      '@typescript-eslint/no-require-imports': 'off',
      'no-restricted-syntax': [
        'error',
        {
          selector:
            'CallExpression[callee.name="require"]:not(:matches(IfStatement[test.name="__DEV__"] CallExpression[callee.name="require"], IfStatement[test.left.name="__DEV__"] CallExpression[callee.name="require"], ConditionalExpression[test.name="__DEV__"] CallExpression[callee.name="require"]))',
          message: 'Lazy require() in this file must be guarded directly inside a __DEV__ branch.',
        },
      ],
    },
  },
]);
