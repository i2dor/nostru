import { useRef, useState } from 'react';
import { IconDownload, IconUpload } from '@tabler/icons-react';
import { countNew, exportSettings, importSettings, parseSettingsFile, type SettingsFile } from '../../core/store/transfer';
import { Box, Button, Row } from './parts';

function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = name;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function describe(file: SettingsFile, added: number | null): string {
  const relays = file.relays.length > 0 ? `Your relays are replaced by the ${file.relays.length} in the file, and these see what you read and write: ${file.relays.map(r => r.url).join(', ')}. ` : '';
  const lists = added === null
    ? 'The lists in the file belong to another account and are left out.'
    : added === 0
      ? 'Your lists stay as they are.'
      : `Your blocked, muted, saved and pinned lists gain ${added} ${added === 1 ? 'entry' : 'entries'}. Nothing is removed from them.`;
  return `${relays}Theme, switches and filters are set as in the file; its hidden words are added to yours. ${lists}`;
}

export function SettingsTransfer({ pubkey, onImported }: { pubkey: string | null; onImported: (file: SettingsFile) => Promise<void> }) {
  const input = useRef<HTMLInputElement>(null);
  const [found, setFound] = useState<{ file: SettingsFile; text: string } | null>(null);
  const [message, setMessage] = useState<{ text: string; bad?: boolean } | null>(null);

  const doExport = async () => {
    setFound(null);
    save(`nostru-settings-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(await exportSettings(pubkey), null, 2));
    setMessage({ text: 'Saved in your downloads.' });
  };

  const choose = async (chosen: File | undefined) => {
    if (!chosen) return;
    setMessage(null);
    setFound(null);
    try {
      if (chosen.size > 5_000_000) throw new Error('This file is too large to be a settings file.');
      const file = parseSettingsFile(await chosen.text());
      setFound({ file, text: describe(file, await countNew(file, pubkey)) });
    } catch (e) {
      setMessage({ text: e instanceof Error ? e.message : 'This file cannot be read.', bad: true });
    }
  };

  const doImport = async () => {
    if (!found) return;
    try {
      await importSettings(found.file, pubkey);
      await onImported(found.file);
      setMessage({ text: 'Settings imported.' });
    } catch {
      setMessage({ text: 'The settings could not be saved.', bad: true });
    }
    setFound(null);
  };

  return (
    <Box title="Move your settings">
      <Row>
      <p className="text-xs text-zinc-400 leading-relaxed mb-3">
        The file holds your switches, feed filters, relays, and blocked, muted, saved and pinned lists. It never holds your keys,
        passwords or wallet link: save those separately.
      </p>
      <div className="flex gap-2">
        <Button onClick={() => void doExport()} className="flex-1"><IconDownload size={14} /> Export settings</Button>
        <Button onClick={() => input.current?.click()} className="flex-1"><IconUpload size={14} /> Import settings</Button>
        <input
          ref={input}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={e => { void choose(e.target.files?.[0]); e.target.value = ''; }}
        />
      </div>
      {found && (
        <div className="mt-3 space-y-2 rounded-lg border border-zinc-200 dark:border-zinc-700 p-3">
          <p className="text-xs leading-relaxed break-words max-h-60 overflow-y-auto text-zinc-600 dark:text-zinc-400">{found.text}</p>
          <div className="flex gap-3">
            <Button look="main" onClick={() => void doImport()}>Import</Button>
            <Button onClick={() => setFound(null)}>Cancel</Button>
          </div>
        </div>
      )}
      {message && <p className={`mt-2 text-xs ${message.bad ? 'text-red-500' : 'text-green-600 dark:text-green-400'}`}>{message.text}</p>}
      </Row>
    </Box>
  );
}
