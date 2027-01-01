import { useCallback, useState } from 'react';
import { getNotifyNumber, getNotifyPopups, setNotifyNumber, setNotifyPopups } from '../../core/store/settings';
import { useStoredFlag } from '../feed/hooks';
import { Box, Button, Row } from './parts';
import { Switch } from './Switch';

export function NotificationSettings() {
  const number = useStoredFlag('settings', getNotifyNumber);
  const popups = useStoredFlag('settings', getNotifyPopups);
  const [tried, setTried] = useState(false);

  const tryOne = useCallback(() => {
    chrome.notifications.create(`try-${Date.now()}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL('icon/48.png'),
      title: 'Nostru',
      message: 'Pop-ups work.',
    });
    setTried(true);
  }, []);

  return (
    <Box>
      <Row><Switch on={number} label="Number on the Nostru icon" onChange={on => void setNotifyNumber(on)}>
        How many answers, mentions, reactions, zaps and private messages are new. They come at once while Chrome is open, and the number goes away when you open them. Its color says what kind they are: a message, a zap, an answer, a reaction or a repost, and red for several kinds. Comments on the web page you are on have no number: a green edge around the N shows them
      </Switch></Row>
      <Row><Switch on={popups} label="Pop-ups on the screen" onChange={on => void setNotifyPopups(on)}>
        The same news in a corner of the screen. More than three at once come as one. With both turned off, Nostru keeps no connection to your relays while it is closed
      </Switch></Row>
      {popups && <Row><Button onClick={tryOne}>Show one now</Button>
      {tried && (
        <p className="text-xs text-zinc-400 mt-2">
          Nothing came? Your computer holds them back. On a Mac, open System Settings, Notifications, Google Chrome, turn on
          Allow notifications, and check that no Focus is on.
        </p>
      )}</Row>}
    </Box>
  );
}
