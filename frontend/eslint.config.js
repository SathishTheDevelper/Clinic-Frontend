import js from '@eslint/js';
import hooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
const jsxUsed = { rules: { used: { create: (c) => ({ JSXOpeningElement(n) { let x = n.name; while (x.type === 'JSXMemberExpression') x = x.object; if (x.type === 'JSXIdentifier') c.sourceCode.markVariableAsUsed(x.name, n); } }) } } };
export default [js.configs.recommended, { files: ['**/*.{js,jsx}'], languageOptions: { globals: globals.browser, parserOptions: { ecmaFeatures: { jsx: true } } }, plugins: { 'react-hooks': hooks, jsx: jsxUsed }, rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn', 'jsx/used': 'error', 'no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }] } }];
