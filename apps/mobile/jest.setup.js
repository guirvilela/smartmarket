// Native modules that are not available in the Jest environment.
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

// lucide-react-native resolves to an ESM barrel of ~1,600 icon modules; transpiling it makes component tests
// take minutes. Icons are decorative and not under test, so any icon name becomes a component that renders
// nothing (no createElement here: the NativeWind Babel plugin would rewrite it and break the mock factory).
jest.mock('lucide-react-native', () => {
  const icons = new Map();
  return new Proxy(
    {},
    {
      get(_target, name) {
        if (name === '__esModule') return true;
        if (typeof name !== 'string') return undefined;
        if (!icons.has(name)) {
          const Stub = () => null;
          Stub.displayName = name;
          icons.set(name, Stub);
        }
        return icons.get(name);
      },
    }
  );
});
