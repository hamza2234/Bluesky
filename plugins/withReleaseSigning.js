const {withAppBuildGradle} = require('expo/config-plugins')

const PROPERTIES_ANCHOR = /^android\s*\{$/m
const SIGNING_ANCHOR = /(\n\s*signingConfigs\s*\{\n)/

const PROPERTIES_BLOCK = `
    def keyPropsFile = rootProject.file('key.properties')
    def keyProps = new Properties()
    if (keyPropsFile.exists()) {
        keyProps.load(new FileInputStream(keyPropsFile))
    }
    def hasReleaseKey = keyPropsFile.exists() && keyProps['storeFile']
    def releaseKeystore = { name ->
        def f = file(name)
        return f.exists() ? f : rootProject.file(name)
    }
`

const RELEASE_CONFIG = `$1        release {
            if (hasReleaseKey) {
                storeFile releaseKeystore(keyProps['storeFile'])
                storePassword keyProps['storePassword']
                keyAlias keyProps['keyAlias']
                keyPassword keyProps['keyPassword']
            }
        }
`

// Google Play only accepts updates signed with the app's existing upload key,
// so a missing key.properties must fall back to debug rather than fail.
const RELEASE_SIGNING = `            signingConfig hasReleaseKey ? signingConfigs.release : signingConfigs.debug`

module.exports = function withReleaseSigning(config) {
  return withAppBuildGradle(config, cfg => {
    if (cfg.modResults.language !== 'groovy') {
      throw new Error('withReleaseSigning expects a Groovy build.gradle')
    }
    let contents = cfg.modResults.contents
    if (contents.includes('hasReleaseKey')) {
      return cfg
    }

    if (!PROPERTIES_ANCHOR.test(contents)) {
      throw new Error('withReleaseSigning: android {} block not found')
    }
    contents = contents.replace(PROPERTIES_ANCHOR, `android {${PROPERTIES_BLOCK}`)

    if (!SIGNING_ANCHOR.test(contents)) {
      throw new Error('withReleaseSigning: signingConfigs {} block not found')
    }
    contents = contents.replace(SIGNING_ANCHOR, RELEASE_CONFIG)

    const releaseSigningPattern =
      /(signingConfig signingConfigs\.debug)(\s*\n\s*def enableShrinkResources)/
    if (!releaseSigningPattern.test(contents)) {
      throw new Error('withReleaseSigning: release signingConfig not found')
    }
    contents = contents.replace(releaseSigningPattern, `${RELEASE_SIGNING}$2`)

    cfg.modResults.contents = contents
    return cfg
  })
}
