const expoPreset = require('jest-expo/jest-preset');

// Start from jest-expo's allow-list of packages that ship untranspiled code and add ours.
const [expoTransformPattern, ...otherPatterns] = expoPreset.transformIgnorePatterns;
const transformPattern = expoTransformPattern.replace(
  '|standard-navigation))',
  '|standard-navigation|nativewind|react-native-css-interop|@rn-primitives|lucide-react-native|react-native-svg))'
);

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/__tests__/**/*.test.ts?(x)'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transformIgnorePatterns: [transformPattern, ...otherPatterns],
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/__tests__/**', '!src/app/**'],
};
