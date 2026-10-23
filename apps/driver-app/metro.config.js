// Metro config for a package inside an npm-workspaces monorepo.
// Without this, Metro only watches apps/driver-app and cannot see the
// dependencies npm hoisted up to the repo root's node_modules.
const { getDefaultConfig } = require('expo/metro-config')
const path = require('path')

const projectRoot = __dirname
const workspaceRoot = path.resolve(projectRoot, '../..')

const config = getDefaultConfig(projectRoot)

// Watch the whole workspace so hoisted packages are resolvable.
config.watchFolders = [workspaceRoot]

// Look in the local node_modules first, then the hoisted root. Order matters:
// driver-app pins @types/react and react 19 locally while the Vite portals
// keep react 18 at the root.
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
]

// NOTE: deliberately NOT setting resolver.disableHierarchicalLookup. That flag
// suits pnpm/yarn-pnp style layouts; npm still nests conflicting transitive deps
// (e.g. simple-swizzle/node_modules/is-arrayish), and disabling the upward walk
// makes those unresolvable.

module.exports = config
