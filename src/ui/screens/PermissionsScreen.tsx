import { useCallback, useEffect, useState } from 'react';
import { IconShieldX, IconWorldWww, IconX } from '@tabler/icons-react';
import { forgetDecision, forgetSite, getAllPermissions, type Decision, type PermissionsMap } from '../../core/store/permissions';
import { actionLabel, type SignerAction } from '../../core/nip07/policy';
import { getSitesOn, setSitesOn } from '../../core/store/settings';
import { useAccount } from '../context/AccountContext';

export function PermissionsScreen() {
  const { session } = useAccount();
  const pubkey = session.status === 'unlocked' ? session.account.pubkey : null;
  const [perms, setPerms] = useState<PermissionsMap>({});
  const [sitesOn, setSitesOnState] = useState(false);

  useEffect(() => { void getSitesOn().then(setSitesOnState); }, []);

  const toggleSites = async () => {
    const on = !sitesOn;
    // Chrome asks about http:// pages. They are left out if the user says no.
    if (on) await chrome.permissions.request({ origins: ['http://*/*'] }).catch(() => false);
    await setSitesOn(on);
    setSitesOnState(on);
  };

  const load = useCallback(async () => {
    setPerms(pubkey ? await getAllPermissions(pubkey) : {});
  }, [pubkey]);

  useEffect(() => {
    void load();
    // an approval window may add an answer while this screen is open
    const listener = (changes: Record<string, chrome.storage.StorageChange>) => {
      if (`nip07Permissions:${pubkey}` in changes) void load();
    };
    chrome.storage.local.onChanged.addListener(listener);
    return () => chrome.storage.local.onChanged.removeListener(listener);
  }, [load, pubkey]);

  if (!pubkey) return null;
  const sites = Object.entries(perms);

  return (
    <div className="flex flex-col h-full">
      <button
        type="button"
        role="switch"
        aria-checked={sitesOn}
        onClick={() => void toggleSites()}
        className="flex items-center justify-between w-full px-4 py-3 text-left border-b border-zinc-100 dark:border-zinc-800"
      >
        <span>
          <span className="block text-sm">Sign in to websites with Nostru</span>
          <span className="block text-xs text-zinc-400 mt-0.5">
            {sitesOn ? 'Sites can ask, and you answer each time. Reload pages that are already open.' : 'Off: websites cannot see Nostru or ask it for anything.'}
          </span>
        </span>
        <span className={`w-8 h-4 rounded-full transition-colors relative shrink-0 ml-4 ${sitesOn ? 'bg-accent' : 'bg-zinc-300 dark:bg-zinc-600'}`}>
          <span className={`absolute top-0.5 w-3 h-3 rounded-full bg-white shadow transition-transform ${sitesOn ? 'translate-x-4' : 'translate-x-0.5'}`} />
        </span>
      </button>
      <div className="px-4 py-3 border-b border-zinc-100 dark:border-zinc-800">
        <p className="text-xs text-zinc-500 dark:text-zinc-400">
          Answers remembered for this account. Anything not listed here is asked again.
        </p>
      </div>

      {sites.length === 0 ? (
        <div className="flex flex-col items-center justify-center flex-1 gap-2 text-zinc-400">
          <IconWorldWww size={28} />
          <p className="text-sm">No remembered sites yet</p>
        </div>
      ) : (
        <ul className="flex-1 overflow-y-auto divide-y divide-zinc-100 dark:divide-zinc-800">
          {sites.map(([origin, actions]) => (
            <li key={origin} className="px-4 py-3 space-y-1.5">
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
                      {decision === 'allow' ? 'Allowed' : 'Denied'}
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
    </div>
  );
}
