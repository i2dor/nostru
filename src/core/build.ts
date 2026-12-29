// The commit this copy was built from, set in wxt.config.ts. Two builds can carry the same version number while
// one is being tested, and this tells them apart.
declare const __BUILD__: string | undefined;

const BUILD = typeof __BUILD__ === 'string' ? __BUILD__ : '';

export function versionLabel(): string {
  const { version } = chrome.runtime.getManifest();
  return BUILD ? `${version} (${BUILD})` : version;
}
