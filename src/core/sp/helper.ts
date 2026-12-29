// A public index server with the BlindBit v1 API, the one other Silent Payments wallets use too
export const DEFAULT_INDEX_SERVER = 'https://silentpayments.dev/blindbit/mainnet';

export type HelperStatus = 'checking' | 'not-installed' | 'outdated' | 'ready';

// Helper programs before 1.1 ask for an index that no server has, and sign the sweep in a way that the network refuses
export function helperStatus(res: { result?: unknown; error?: string } | undefined): HelperStatus {
  const version = (res?.result as { version?: unknown } | undefined)?.version;
  if (res?.error || typeof version !== 'string') return 'not-installed';
  const [major = 0, minor = 0] = version.split('.').map(Number);
  return major > 1 || (major === 1 && minor >= 1) ? 'ready' : 'outdated';
}
