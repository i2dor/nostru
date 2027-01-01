import { ScreenHead } from '../components/ScreenHead';
import { PageBar } from './PageBar';
import { TalkedPages } from './TalkedPages';
import { TurnOn } from './TurnOn';
import { usePageCommentsOn } from './hooks';

// The web pages that people talk about, in the menu
export function PagesScreen({ pubkey, narrow }: { pubkey: string; narrow: boolean }) {
  const on = usePageCommentsOn();
  if (on === null) return null;
  return (
    <div className="h-full overflow-y-auto">
      <ScreenHead title="Web talk">Read and add comments on any web page.</ScreenHead>
      {on ? <>{narrow && <PageBar pubkey={pubkey} />}<TalkedPages pubkey={pubkey} alone /></> : <TurnOn />}
    </div>
  );
}
