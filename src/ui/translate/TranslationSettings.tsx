import { IconX } from '@tabler/icons-react';
import { setTranslation } from '../../core/store/translation';
import { LANGUAGES, languageOf, nameOf, readBy, targetOf, type Translation } from '../../core/translate/languages';
import { canTranslate } from '../../core/translate/translate';
import { Box, FIELD, Row, Segmented } from '../components/parts';
import { useTranslationRules } from './rules';

const BY_NAME = [...LANGUAGES].sort((a, b) => nameOf(a).localeCompare(nameOf(b)));
const options = (languages: string[]) => languages.map(l => <option key={l} value={l}>{nameOf(l)}</option>);

const ABOUT: Record<Translation['how'], string> = {
  auto: 'Chrome does it on your computer, so the text goes nowhere. It wants one click for each new language: press Translate from under the first post or message, and the others follow by themselves.',
  ask: 'Under such a post or message stands Translate from. Chrome does it on your computer, so the text goes nowhere. It downloads each language once.',
  off: 'Posts stay as they were written.',
};

export function TranslationSettings() {
  const rules = useTranslationRules();
  const chromes = navigator.languages;
  const to = targetOf(rules, chromes);
  const reads = readBy(rules, chromes);

  return (
    <Box title="Translation">
      {!canTranslate() ? (
        <Row><p className="text-xs text-zinc-400">This Chrome cannot translate on your computer. It needs Chrome 138 or newer.</p></Row>
      ) : (
        <>
          <Row className="space-y-1.5">
            <span className="text-sm">Translate posts and articles in other languages, and private messages</span>
            <p className="text-xs text-zinc-400">{ABOUT[rules.how]}</p>
            <div className="flex"><Segmented label="Translate posts in other languages" options={[['auto', 'By itself'], ['ask', 'When I ask'], ['off', 'Never']] as const} value={rules.how} onChange={how => void setTranslation({ how })} /></div>
          </Row>
          {rules.how !== 'off' && (
            <>
              <Row>
                <label className="block space-y-1.5">
                  <span className="text-sm">Translate into</span>
                  <select value={rules.to ?? ''} onChange={e => void setTranslation({ to: e.target.value || null, reads: [...reads, to] })} className={FIELD}>
                    <option value="">The language of Chrome ({nameOf(targetOf({ ...rules, to: null }, chromes))})</option>
                    {options(BY_NAME)}
                  </select>
                </label>
              </Row>
              <Row className="space-y-1.5">
                <span className="text-sm">Languages that you read</span>
                <p className="text-xs text-zinc-400">What is written in them stays as it is, untranslated.</p>
                <div className="flex flex-wrap gap-1.5">
                  {[to, ...reads].map(l => (
                    <span key={l} className="flex items-center gap-1 rounded-full bg-zinc-100 px-3 py-1 text-xs text-zinc-600 dark:bg-zinc-800 dark:text-zinc-300">
                      {nameOf(l)}
                      {l !== to && (
                        <button type="button" onClick={() => void setTranslation({ reads: reads.filter(r => r !== l) })} aria-label={`Offer to translate ${nameOf(l)}`} className="-mr-1.5 text-zinc-400 hover:text-red-500">
                          <IconX size={12} />
                        </button>
                      )}
                    </span>
                  ))}
                </div>
                <select value="" aria-label="Add a language that you read" onChange={e => { if (languageOf(e.target.value)) void setTranslation({ reads: [...reads, e.target.value] }); }} className={FIELD}>
                  <option value="">Add a language</option>
                  {options(BY_NAME.filter(l => l !== to && !reads.includes(l)))}
                </select>
              </Row>
            </>
          )}
        </>
      )}
    </Box>
  );
}
