import { IconDeviceMobile, IconLoader2 } from '@tabler/icons-react';
import { BATCH } from '../../core/dm/inbox';
import { Box, Button, Row } from '../components/parts';
import { useInbox } from './hooks';

const linkClass = 'text-accent hover:underline';

// With the key in a signer app, the phone opens the messages. Nostru asks it only after the user presses the button.
export function PhoneBox() {
  const { inbox, state } = useInbox();
  if (!inbox) return null;
  const { on, opening, sealed, messages, error } = state;

  if (!on) {
    return (
      <Box className="m-3 shrink-0" title={<span className="flex items-center gap-1.5"><IconDeviceMobile size={15} className="text-accent" /> Your phone opens your messages</span>}>
        <Row className="space-y-2 text-xs">
          <p className="leading-relaxed text-zinc-500 dark:text-zinc-400">
            Your key is in a signer app, so Nostru asks it to open each message, the {BATCH} newest first. Let the app remember your
            answer, or it asks every time; in Amber, the choice <strong>Approve basic actions</strong> does that. Opened messages stay
            in the memory of the browser until Nostru locks, and are not saved on the disk.
          </p>
          <Button look="main" onClick={() => void inbox.start()}>Open my messages</Button>
        </Row>
      </Box>
    );
  }

  if (!opening && sealed === 0 && !error) {
    return messages.length > 0 ? null : (
      <p className="px-4 py-2 text-xs text-zinc-400 border-b border-zinc-100 dark:border-zinc-800">
        Looking for your messages. If a relay wants you to sign in first, your phone asks you.
      </p>
    );
  }

  return (
    <div className="px-4 py-2 text-xs text-zinc-400 border-b border-zinc-100 dark:border-zinc-800 shrink-0">
      {error && <p role="alert" className="text-red-500 mb-1">{error}</p>}
      {opening ? (
        <p className="flex items-center gap-1.5">
          <IconLoader2 size={12} className="animate-spin shrink-0" /> Your phone is opening messages. Look there if it asks you.
          <button type="button" onClick={() => inbox.stop()} className={linkClass}>Stop</button>
        </p>
      ) : sealed > 0 && (
        <p>
          {sealed === 1 ? '1 message is' : `${sealed} messages are`} not opened yet.{' '}
          <button type="button" onClick={() => void inbox.open()} className={linkClass}>{sealed > BATCH ? `Open ${BATCH} more` : 'Open'}</button>
          {sealed > BATCH && messages.length > 0 && (
            <>{' '}<button type="button" onClick={() => void inbox.open(true)} className={linkClass}>Open all</button></>
          )}
        </p>
      )}
    </div>
  );
}
