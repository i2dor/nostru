import { useSyncExternalStore } from 'react';
import { getTranslation, TRANSLATION_KEY } from '../../core/store/translation';
import { readTranslation, TRANSLATION, type Translation } from '../../core/translate/languages';

// Read once for all the posts on the screen. Until then nothing is offered.
let rules: Translation = { ...TRANSLATION, how: 'off' };
const watchers = new Set<() => void>();

function set(next: Translation) {
  rules = next;
  for (const tell of watchers) tell();
}

function onChange(changes: Record<string, chrome.storage.StorageChange>) {
  if (TRANSLATION_KEY in changes) set(readTranslation(changes[TRANSLATION_KEY].newValue));
}

function watch(tell: () => void): () => void {
  if (watchers.size === 0) {
    chrome.storage.local.onChanged.addListener(onChange);
    void getTranslation().then(set);
  }
  watchers.add(tell);
  return () => {
    watchers.delete(tell);
    if (watchers.size === 0) chrome.storage.local.onChanged.removeListener(onChange);
  };
}

export const useTranslationRules = (): Translation => useSyncExternalStore(watch, () => rules);
