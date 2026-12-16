// eslint-disable-next-line @typescript-eslint/no-require-imports -- config plugins are CommonJS
const { addWindowsCmake } = require('../../plugins/withWindowsCmake');

const base = 'apply plugin: "expo-root-project"\n';

describe('NFR-008 Windows CMake config plugin', () => {
  it('NFR-008 inserts before expo-root-project, which evaluates the app module', () => {
    const out = addWindowsCmake(base);
    expect(out.indexOf('finalizeDsl')).toBeGreaterThan(-1);
    expect(out.indexOf('finalizeDsl')).toBeLessThan(out.indexOf(base));
    expect(out.endsWith(base)).toBe(true);
  });

  it('NFR-008 fails loudly if the Expo template no longer has the anchor line', () => {
    expect(() => addWindowsCmake('something else')).toThrow(/expo-root-project/);
  });

  it('NFR-008 selects CMake 3.31.6 for app and library modules', () => {
    const out = addWindowsCmake(base);
    expect(out).toContain("'com.android.application', 'com.android.library'");
    expect(out).toContain("externalNativeBuild.cmake.version = '3.31.6'");
  });

  it('NFR-008 applies only on Windows', () => {
    expect(addWindowsCmake(base)).toContain(
      "if (System.getProperty('os.name').toLowerCase().startsWith('windows'))",
    );
  });

  it('NFR-008 is idempotent across repeated prebuilds', () => {
    const once = addWindowsCmake(base);
    expect(addWindowsCmake(once)).toBe(once);
  });
});
