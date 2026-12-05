// Regenerates Expo Router's typed-route declarations (.expo/types/router.d.ts)
// without starting Metro, so `npm run typecheck` works on a fresh clone.
// Uses the same generator `expo start` runs, resolved through the installed expo CLI.
const path = require('node:path');

const root = path.resolve(__dirname, '..');
process.env.EXPO_ROUTER_APP_ROOT = path.join(root, 'src', 'app');

const expoDir = path.dirname(require.resolve('expo/package.json', { paths: [root] }));
const cliDir = path.dirname(require.resolve('@expo/cli/package.json', { paths: [expoDir] }));
const generator = require.resolve('@expo/router-server/build/typed-routes', { paths: [cliDir] });

// The generator debounces by one second; Node stays alive until it has written.
require(generator).regenerateDeclarations(path.join(root, '.expo', 'types'));
