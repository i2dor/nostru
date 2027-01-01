import { readTranslation, type Translation } from '../translate/languages';

export const TRANSLATION_KEY = 'nostru:translation';

export async function getTranslation(): Promise<Translation> {
  return readTranslation((await chrome.storage.local.get(TRANSLATION_KEY))[TRANSLATION_KEY]);
}

export async function setTranslation(patch: Partial<Translation>): Promise<void> {
  await chrome.storage.local.set({ [TRANSLATION_KEY]: readTranslation({ ...(await getTranslation()), ...patch }) });
}
