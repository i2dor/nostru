import { ListNotFoundError, UncertainRelaysError } from './lists';

export interface ListActionOptions {
  publish: (force: boolean) => Promise<void>;
  confirm: (error: ListNotFoundError) => Promise<boolean>;
  revert: () => void;
  onError: (message: string) => void;
}

export async function runListAction(opts: ListActionOptions): Promise<void> {
  const { publish, confirm, revert, onError } = opts;
  try {
    await publish(false);
  } catch (err) {
    if (err instanceof ListNotFoundError) {
      const confirmed = await confirm(err);
      if (!confirmed) {
        revert();
        return;
      }
      try {
        await publish(true);
      } catch (err2) {
        revert();
        onError(err2 instanceof Error ? err2.message : 'Could not publish');
      }
    } else if (err instanceof UncertainRelaysError) {
      revert();
      onError(`Not enough relays answered (${err.responded}/${err.total}). Nothing was published. Settings, Relays and servers shows which ones are not connected.`);
    } else {
      revert();
      onError(err instanceof Error ? err.message : 'Error');
    }
  }
}
