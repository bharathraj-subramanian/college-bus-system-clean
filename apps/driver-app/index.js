// Entry point for the driver app.
//
// This replaces `"main": "../../node_modules/expo/AppEntry.js"`. That hoisted
// AppEntry does `import App from '../../App'`, which resolves relative to
// node_modules/ — i.e. the REPO ROOT — not to apps/driver-app/. It only works
// in a single-package layout, so under npm workspaces Metro failed with
// "Unable to resolve module ./index" and the app never bundled.
import { registerRootComponent } from 'expo'

import App from './App'

registerRootComponent(App)
