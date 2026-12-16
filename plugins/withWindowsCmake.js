// NFR-008: the SDK's default CMake 3.22.1 ships ninja 1.10, which fails on Windows paths over
// 260 characters. CMake 3.31.6 ships ninja 1.12, which supports them (needs LongPathsEnabled=1).
const { withProjectBuildGradle } = require('expo/config-plugins');

const MARKER = '// @generated withWindowsCmake';

const GRADLE = `
${MARKER}
if (System.getProperty('os.name').toLowerCase().startsWith('windows')) {
  allprojects { p ->
    ['com.android.application', 'com.android.library'].each { id ->
      p.pluginManager.withPlugin(id) {
        p.extensions.getByName('androidComponents').finalizeDsl { ext ->
          ext.externalNativeBuild.cmake.version = '3.31.6'
        }
      }
    }
  }
}
`;

// Must run before this line: it evaluates :app, after which finalizeDsl is too late.
const ANCHOR = 'apply plugin: "expo-root-project"';

function addWindowsCmake(contents) {
  if (contents.includes(MARKER)) return contents;
  if (!contents.includes(ANCHOR)) {
    throw new Error(`withWindowsCmake: could not find '${ANCHOR}' in android/build.gradle`);
  }
  return contents.replace(ANCHOR, () => `${GRADLE.trimStart()}\n${ANCHOR}`);
}

function withWindowsCmake(config) {
  return withProjectBuildGradle(config, (cfg) => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('withWindowsCmake expects a Groovy android/build.gradle');
    }
    cfg.modResults.contents = addWindowsCmake(cfg.modResults.contents);
    return cfg;
  });
}

module.exports = withWindowsCmake;
module.exports.addWindowsCmake = addWindowsCmake;
