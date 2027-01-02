// Only real names on the internet, which somebody else may lead Nostru to. Never into the user's own computer or network:
// no bare number, no name without a dot, none of the endings that stand for a network at home.
export const isPublicHost = (hostname: string): boolean =>
  /\.[a-z][a-z0-9-]*[a-z0-9]$/i.test(hostname) && !/\.(local|localhost|internal|intranet|corp|private|localdomain|onion|lan|home|arpa)$/i.test(hostname);

// An address of something to load, which somebody else wrote: on the internet, over a safe connection, without a name and password in it
export function publicAddress(written: unknown): string | null {
  try {
    const url = new URL(typeof written === 'string' ? written.trim() : '');
    return url.protocol === 'https:' && !url.username && !url.password && isPublicHost(url.hostname) ? url.href : null;
  } catch {
    return null;
  }
}

// An answer that came from somewhere else than where Nostru asked. Many addresses lead on to another server, which is
// fine, but what came out of the home network is not used.
export function checkPlace(answer: Response): Response {
  if (answer.redirected && !publicAddress(answer.url)) throw new Error('This address leads to a place that is not on the internet.');
  return answer;
}

// The list was written by someone else
export function safeRelay(url: string | undefined): string | null {
  try {
    const { protocol, hostname, username, password, href } = new URL(url ?? '');
    if (protocol !== 'wss:' || username || password || !isPublicHost(hostname)) return null;
    return href.replace(/\/$/, '');
  } catch {
    return null;
  }
}
