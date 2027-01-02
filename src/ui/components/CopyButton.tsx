import { useCallback, useState } from 'react';
import { IconCheck, IconCopy } from '@tabler/icons-react';
import { pasteCheck } from '../../core/pay/ends';
import { useShowMessage } from '../context/ListActionContext';
import { Button } from './parts';

// address: somebody will pay to it, so the user is told how to see that it arrived whole
export function CopyButton({ text, label = 'Copy', address = false }: { text: string; label?: string; address?: boolean }) {
  const say = useShowMessage();
  const [copied, setCopied] = useState(false);
  const copy = useCallback(() => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      if (address && pasteCheck(text)) say(pasteCheck(text), true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [text, address, say]);
  return (
    <Button onClick={copy} className="shrink-0">
      {copied ? <IconCheck size={13} className="text-green-500" /> : <IconCopy size={13} />}
      {copied ? 'Copied' : label}
    </Button>
  );
}
