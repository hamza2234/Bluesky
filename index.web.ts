import '#/platform/markBundleStartTime'
import '#/platform/polyfills'

import {registerRootComponent} from 'expo'

import App from '#/App'

// Arabic is the default UI language of this build. Applying the direction
// before React mounts avoids a left-to-right flash on first paint.
if (typeof document !== 'undefined') {
  document.documentElement.dir = 'rtl'
  document.documentElement.lang = 'ar'
}

registerRootComponent(App)
