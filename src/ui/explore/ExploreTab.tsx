import { useMemo, useState } from 'react';
import { IconChevronRight, IconDice5, IconFlame, IconRobot, IconUsersGroup } from '@tabler/icons-react';
import {
  FEED_JOB, PACK_KIND, SERVICE_KIND, newestVersions, readFeedService, readPack, sortPacks, type Pack,
} from '../../core/feed/explore';
import { getWotEnabled } from '../../core/store/settings';
import { useNav } from '../context/NavContext';
import { EmptyState, Spinner } from '../feed/EventCard';
import { useBlocks, useCollect, useConfiguredRelays, useFollows, useMutes, useProfile, useStoredFlag, useWot } from '../feed/hooks';
import { encodePubkey, truncateNpub } from '../../core/keys';

const Picture = 'img';
const PACKS_FROM = 500; // people of the network whose packs are asked for by name
const HEADING = 'px-4 pt-3 pb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400';

function Row({ picture, icon, title, about, below, onClick }: {
  picture?: string; icon: React.ReactNode; title: string; about: string; below?: string; onClick: () => void;
}) {
  const [noPicture, setNoPicture] = useState(false);
  return (
    <button
      type="button"
      onClick={onClick}
      className="flex w-full items-center gap-3 border-b border-zinc-100 dark:border-zinc-800 px-4 py-3 text-left transition-colors hover:bg-zinc-50 dark:hover:bg-zinc-900"
    >
      <span className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-lg bg-accent/10 text-accent">
        {picture && !noPicture
          ? <Picture src={picture} alt="" loading="lazy" className="h-full w-full object-cover" onError={() => setNoPicture(true)} />
          : icon}
      </span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">{title}</span>
        {about && <span className="line-clamp-2 break-words text-xs text-zinc-500">{about}</span>}
        {below && <span className="block truncate text-xs text-zinc-400">{below}</span>}
      </span>
      <IconChevronRight size={15} className="shrink-0 text-zinc-300 dark:text-zinc-600" />
    </button>
  );
}

function PackRow({ pack }: { pack: Pack }) {
  const { push } = useNav();
  const maker = useProfile(pack.maker);
  const name = maker?.displayName ?? maker?.name ?? truncateNpub(encodePubkey(pack.maker));
  return (
    <Row
      picture={pack.picture}
      icon={<IconUsersGroup size={18} />}
      title={pack.title}
      about={pack.about}
      below={`${pack.people.length} people, by ${name}`}
      onClick={() => push({ view: 'pack', pack })}
    />
  );
}

function Packs({ pubkey, follows }: { pubkey: string; follows: string[] | null }) {
  const configured = useConfiguredRelays();
  const wotEnabled = useStoredFlag('settings', getWotEnabled);
  const { entries, building } = useWot(pubkey, follows, wotEnabled);
  const network = wotEnabled ? entries : follows ?? [];
  const ready = follows !== null && (!wotEnabled || follows.length === 0 || !building);
  const close = network.slice(0, PACKS_FROM);
  const filters = ready
    ? [{ kinds: [PACK_KIND as number], limit: 100 }, ...(close.length ? [{ kinds: [PACK_KIND as number], authors: close, limit: 200 }] : [])]
    : null;
  const update = useCollect(filters, configured, 8000);
  const blocks = useBlocks();
  const mutes = useMutes();
  const [showOthers, setShowOthers] = useState(false);
  const packs = useMemo(() => {
    const all = newestVersions(update?.events ?? []).flatMap(ev => readPack(ev) ?? []);
    return sortPacks(all.filter(p => !blocks.has(p.maker) && !mutes.has(p.maker)), network);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [update, blocks, mutes, network.length]);

  if (packs.close.length + packs.others.length === 0) return update?.done ? <EmptyState text="No follow packs found." /> : <Spinner />;
  return (
    <div>
      {packs.close.length > 0 && <p className={HEADING}>From your network</p>}
      {packs.close.map(p => <PackRow key={p.address} pack={p} />)}
      {packs.others.length > 0 && <p className={HEADING}>From other people</p>}
      {(packs.close.length === 0 || showOthers) && packs.others.map(p => <PackRow key={p.address} pack={p} />)}
      {packs.close.length > 0 && !showOthers && packs.others.length > 0 && (
        <button type="button" onClick={() => setShowOthers(true)} className="px-4 py-2 text-xs text-accent hover:underline">
          Show {packs.others.length} more
        </button>
      )}
    </div>
  );
}

// The services wait behind a button, unless the user wants everything in sight
function Services() {
  const { push } = useNav();
  const configured = useConfiguredRelays();
  const update = useCollect([{ kinds: [SERVICE_KIND as number], '#k': [String(FEED_JOB)], limit: 200 }], configured, 8000);
  const services = useMemo(
    () => newestVersions(update?.events ?? [])
      .sort((a, b) => (b.created_at ?? 0) - (a.created_at ?? 0))
      .flatMap(ev => readFeedService(ev) ?? []),
    [update],
  );
  return (
    <div>
      <p className={HEADING}>Made by services</p>
      <p className="px-4 pb-1 text-xs leading-relaxed text-zinc-400">
        Other people run these. A service does not learn who you are, unless its feed is made for you alone; then Nostru asks first.
      </p>
      {services.map(s => (
        <Row
          key={s.address}
          picture={s.picture}
          icon={<IconRobot size={18} />}
          title={s.name}
          about={s.about}
          onClick={() => push({ view: 'service-feed', service: s })}
        />
      ))}
      {services.length === 0 && (update?.done ? <EmptyState text="No feed services found on your relays." /> : <Spinner />)}
    </div>
  );
}

function Feeds({ all }: { all: boolean }) {
  const { push } = useNav();
  const [services, setServices] = useState(all);
  return (
    <div>
      <p className={HEADING}>Made here, on your device</p>
      <Row
        icon={<IconFlame size={18} />}
        title="Popular in your network"
        about="What the people close to you liked and reposted most in the last day"
        onClick={() => push({ view: 'popular' })}
      />
      {services ? <Services /> : (
        <button type="button" onClick={() => setServices(true)} className="px-4 py-3 text-xs text-accent hover:underline">Show feeds made by services too</button>
      )}
    </div>
  );
}

type Part = 'packs' | 'feeds';
const NOBODY: string[] = []; // there is something to show without the follow list too

// What Search shows before anything is typed. all: with the feeds of services
export function ExploreTab({ pubkey, all }: { pubkey: string; all: boolean }) {
  const { push } = useNav();
  const { list, uncertain } = useFollows(pubkey);
  const follows = uncertain ? NOBODY : list;
  const [part, setPart] = useState<Part>('packs');
  const choice = (value: Part, label: string) => (
    <button
      type="button"
      onClick={() => setPart(value)}
      aria-pressed={part === value}
      className={`rounded-full px-3 py-1 text-xs transition-colors ${
        part === value ? 'bg-accent text-white' : 'bg-zinc-100 dark:bg-zinc-800 text-zinc-500 hover:text-zinc-700 dark:hover:text-zinc-300'
      }`}
    >
      {label}
    </button>
  );
  return (
    <div>
      <Row
        icon={<IconDice5 size={18} />}
        title="I am lucky"
        about="A post, an article or a person you do not follow, picked at random from your wider network"
        onClick={() => push({ view: 'lucky' })}
      />
      <div className="flex gap-2 px-4 pt-3 pb-1">
        {choice('packs', 'Follow packs')}
        {choice('feeds', 'Feeds')}
      </div>
      {part === 'packs' ? <Packs pubkey={pubkey} follows={follows} /> : <Feeds key={String(all)} all={all} />}
    </div>
  );
}
