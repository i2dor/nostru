// Only real names on the internet, which somebody else may lead Nostru to. Never into the user's own computer or network:
// no bare number, no name without a dot, none of the endings that stand for a network at home.
export const isPublicHost = (hostname: string): boolean =>
  /\.[a-z][a-z0-9-]*[a-z0-9]$/i.test(hostname) && !/\.(local|localhost|internal|onion|lan|home|arpa)$/i.test(hostname);

// The list was written by someone else
export function safeRelay(url: string | undefined): string | null {
  try {
    const { protocol, hostname, username, href } = new URL(url ?? '');
    if (protocol !== 'wss:' || username || !isPublicHost(hostname)) return null;
    return href.replace(/\/$/, '');
  } catch {
    return null;
  }
}
