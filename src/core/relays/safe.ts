// Only real addresses on the internet: the list was written by someone else
export function safeRelay(url: string | undefined): string | null {
  try {
    const { protocol, hostname, username, href } = new URL(url ?? '');
    if (protocol !== 'wss:' || username || !/\.[a-z][a-z0-9-]*[a-z0-9]$/.test(hostname) || /\.(local|localhost|internal|onion)$/.test(hostname)) return null;
    return href.replace(/\/$/, '');
  } catch {
    return null;
  }
}
