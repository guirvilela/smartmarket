const expoPreset = require('jest-expo/jest-preset');

// Start from jest-expo's allow-list of packages that ship untranspiled code and add ours.
const [expoTransformPattern, ...otherPatterns] = expoPreset.transformIgnorePatterns;
const transformPattern = expoTransformPattern.replace(
  '|standard-navigation))',
  '|standard-navigation|nativewind|react-native-css-interop|@rn-primitives|lucide-react-native|react-native-svg|@supabase))'
);

// jest-expo maps .html (and other assets) to a filename stub; fixtures need the real content instead.
const {
  '^.+\\.(bmp|gif|jpg|jpeg|png|psd|svg|webp|xml|m4v|mov|mp4|mpeg|mpg|webm|aac|aiff|caf|m4a|mp3|wav|html|pdf|yaml|yml|otf|ttf|zip|heic|avif|db)$':
    assetTransform,
  '\\.[jt]sx?$': scriptTransform,
  ...otherTransforms
} = expoPreset.transform;

/** @type {import('jest').Config} */
module.exports = {
  preset: 'jest-expo',
  testMatch: ['**/__tests__/**/*.test.ts?(x)'],
  setupFiles: [...(expoPreset.setupFiles ?? []), '<rootDir>/jest.setup.js'],
  moduleNameMapper: {
    '^@/(.*)$': '<rootDir>/src/$1',
  },
  transformIgnorePatterns: [transformPattern, ...otherPatterns],
  transform: {
    ...otherTransforms,
    // Also covers the .mjs builds that the "react-native" export condition selects (lucide-react-native).
    '\\.m?[jt]sx?$': scriptTransform,
    '\\.html$': '<rootDir>/jest.html-transform.js',
    '^.+\\.(bmp|gif|jpg|jpeg|png|psd|svg|webp|xml|m4v|mov|mp4|mpeg|mpg|webm|aac|aiff|caf|m4a|mp3|wav|pdf|yaml|yml|otf|ttf|zip|heic|avif|db)$':
      assetTransform,
  },
  collectCoverageFrom: ['src/**/*.{ts,tsx}', '!src/**/__tests__/**', '!src/app/**'],
};
