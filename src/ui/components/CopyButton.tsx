import { useCallback, useState } from 'react';
import { IconCheck, IconCopy } from '@tabler/icons-react';
import { Button } from './parts';

export function CopyButton({ text, label = 'Copy' }: { text: string; label?: string }) {
  const [copied, setCopied] = useState(false);
  const copy = useCallback(() => {
    void navigator.clipboard.writeText(text).then(() => {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    });
  }, [text]);
  return (
    <Button onClick={copy} className="shrink-0">
      {copied ? <IconCheck size={13} className="text-green-500" /> : <IconCopy size={13} />}
      {copied ? 'Copied' : label}
    </Button>
  );
}
