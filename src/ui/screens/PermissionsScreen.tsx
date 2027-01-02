import { useCallback, useEffect, useState } from 'react';
import { IconShieldX, IconWorldWww, IconX } from '@tabler/icons-react';
import { forgetDecision, forgetSite, getAllPermissions, readersOf, type Decision, type PermissionsMap } from '../../core/store/permissions';
import { READERS_KEY } from '../../core/keys/session';
import { clockTime } from '../../core/time';
import { actionLabel, type SignerAction } from '../../core/nip07/policy';
import { getSitesOn, setSitesOn } from '../../core/store/settings';
import { askForSignIn, giveBack } from '../../core/access';
import { useAccount } from '../context/AccountContext';
import { Box, Count, Row } from '../components/parts';
import { Switch } from '../components/Switch';

export function PermissionsScreen() {
  const { session } = useAccount();
  const pubkey = session.status === 'unlocked' ? session.account.pubkey : null;
  const [perms, setPerms] = useState<PermissionsMap>({});
  const [readers, setReaders] = useState<Record<string, number>>({});
  const [sitesOn, setSitesOnState] = useState(false);
  const [refused, setRefused] = useState(false);

  useEffect(() => { void getSitesOn().then(setSitesOnState); }, []);

  const toggleSites = async () => {
    const on = !sitesOn;
    setRefused(false);
    if (on && !await askForSignIn()) { setRefused(true); return; }
    await setSitesOn(on);
    setSitesOnState(on);
    if (!on) await giveBack();
  };

  const load = useCallback(async () => {
    setPerms(pubkey ? await getAllPermissions(pubkey) : {});
    setReaders(pubkey ? await readersOf(pubkey) : {});
  }, [pubkey]);

  useEffect(() => {
    void load();
    // an approval window may add an answer while this screen is open
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (`nip07Permissions:${pubkey}` in changes || READERS_KEY in changes) void load();
    };
    chrome.storage.local.onChanged.addListener(listener);
    chrome.storage.session.onChanged.addListener(listener);
    return () => { chrome.storage.local.onChanged.removeListener(listener); chrome.storage.session.onChanged.removeListener(listener); };
  }, [load, pubkey]);

  if (!pubkey) return null;
  const sites = [...new Set([...Object.keys(perms), ...Object.keys(readers)])]
    .map(origin => [origin, { ...perms[origin], ...(readers[origin] ? { decrypt: 'allow' as const } : {}) }] as const);

  return (
    <div className="h-full space-y-3 overflow-y-auto p-3">
      <Box>
        <Row>
          <Switch on={sitesOn} label="Sign in to websites with Nostru" onChange={() => void toggleSites()}>
            {sitesOn ? 'Sites can ask, and you answer each time. Reload pages that are already open.' : 'Off: websites cannot see Nostru or ask it for anything. Chrome asks you for access to websites when you turn this on.'}
          </Switch>
          {refused && <p role="alert" className="text-xs text-amber-600 dark:text-amber-400">Without access to websites this stays off.</p>}
        </Row>
      </Box>
      <Box title={<>Remembered answers {sites.length > 0 && <Count n={sites.length} />}</>}>
        <Row><p className="text-xs text-zinc-400">For this account. Anything not listed here is asked again.</p></Row>
      {sites.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 py-10 text-zinc-400">
          <IconWorldWww size={28} />
          <p className="text-sm">No remembered sites yet</p>
        </div>
      ) : (
        <ul className="divide-y divide-zinc-200 dark:divide-zinc-800">
          {sites.map(([origin, actions]) => (
            <li key={origin} className="px-3 py-2.5 space-y-1.5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-sm break-all">{origin}</p>
                <button
                  type="button"
                  onClick={() => void forgetSite(pubkey, origin)}
                  title="Forget this site"
                  aria-label="Forget this site"
                  className="shrink-0 p-1.5 rounded-lg text-zinc-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950 transition-colors"
                >
                  <IconShieldX size={15} />
                </button>
              </div>
              {(Object.entries(actions) as [SignerAction, Decision][]).map(([action, decision]) => (
                <div key={action} className="flex items-center justify-between gap-3 text-xs">
                  <span className="text-zinc-500 dark:text-zinc-400">{actionLabel(action)}</span>
                  <span className="flex items-center gap-1 shrink-0">
                    <span className={decision === 'allow' ? 'text-green-500' : 'text-red-500'}>
                      {decision !== 'allow' ? 'Denied' : action === 'decrypt' ? `Allowed until ${clockTime(readers[origin])}` : 'Allowed'}
                    </span>
                    <button
                      type="button"
                      onClick={() => void forgetDecision(pubkey, origin, action)}
                      title="Forget this answer"
                      aria-label="Forget this answer"
                      className="p-1 text-zinc-400 hover:text-red-500 transition-colors"
                    >
                      <IconX size={12} />
                    </button>
                  </span>
                </div>
              ))}
            </li>
          ))}
        </ul>
      )}
      </Box>
    </div>
  );
}
