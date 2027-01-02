// Only the type, because this app is in the library's own repository and hasn't installed it. Other apps use
// `defineConfig`, see the README.
import type { PythonMobileConfig } from 'python-mobile-react-native/config';

// Everything here makes the app smaller. Without this file, nothing is left out.
export default {
  exclude: ['**/tests'],
  sources: false,
  developerTools: false,
} satisfies PythonMobileConfig;
