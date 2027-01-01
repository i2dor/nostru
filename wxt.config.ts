import { execFileSync } from 'node:child_process';
import { defineConfig } from 'wxt';

// Shown next to the version in Settings; a + means that the files differ from the commit. Empty outside a git clone.
function buildCode(): string {
  try {
    return execFileSync('git', ['describe', '--always', '--abbrev=7', '--exclude=*', '--dirty=+'], { stdio: ['ignore', 'pipe', 'ignore'] })
      .toString().trim();
  } catch {
    return '';
  }
}

export default defineConfig({
  extensionApi: 'chrome',
  modules: ['@wxt-dev/module-react'],
  outDir: 'dist',
  manifest: {
    name: 'Nostru',
    description: 'Nostr identity. Bitcoin Silent Payments. Separate keys.',
    permissions: ['storage', 'sidePanel', 'notifications', 'alarms', 'nativeMessaging', 'scripting', 'idle', 'contextMenus', 'activeTab', 'offscreen'],
    // None from the start: see src/core/access.ts
    optional_host_permissions: ['https://*/*', 'http://*/*'],
    content_security_policy: {
      extension_pages: "script-src 'self'; object-src 'none'; frame-src 'none'; base-uri 'none'; form-action 'none'",
    },
    action: {},
    icons: {
      '16': 'icon/16.png',
      '32': 'icon/32.png',
      '48': 'icon/48.png',
      '128': 'icon/128.png',
    },
  },
  vite: () => ({
    define: { __BUILD__: JSON.stringify(buildCode()) },
    resolve: {
      alias: {
        tseep: 'eventemitter3',
      },
    },
  }),
});
