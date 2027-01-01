import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { nameOf, readBy, targetOf } from '../../core/translate/languages';
import { canTranslate, knowsPair, languageOfText, translatedBefore, translatePost, whenReady } from '../../core/translate/translate';
import { NearContext } from '../feed/near';
import { useTranslationRules } from './rules';

type Now = { what: 'offer' | 'busy' | 'failed' } | { what: 'downloading'; percent: number } | { what: 'done'; text: string };

const LINK = 'text-accent hover:underline';

// The words of a post in the language of the reader, and the line that says so or offers it.
// By itself it goes only once Chrome has the language: the first post in each language waits for a click.
export function useTranslated(content: string): { text: string | null; language?: string; line: ReactNode } {
  const rules = useTranslationRules();
  const near = useContext(NearContext);
  const to = targetOf(rules, navigator.languages);
  const read = readBy(rules, navigator.languages).join(' ');
  const wanted = rules.how !== 'off' && near && canTranslate();
  const auto = rules.how === 'auto';
  const [from, setFrom] = useState<string | null>(null);
  const [now, setNow] = useState<Now>({ what: 'offer' });
  const asked = useRef(0);
  const chosen = useRef(false); // the reader pressed something here, so nothing happens by itself any more

  useEffect(() => {
    asked.current++;
    chosen.current = false;
    setFrom(null);
    setNow({ what: 'offer' });
    if (!wanted) return;
    const reads = read.split(' ');
    const before = translatedBefore(content, to);
    if (auto && before && !reads.includes(before.from)) {
      setFrom(before.from);
      setNow({ what: 'done', text: before.text });
      return;
    }
    let gone = false;
    void (async () => {
      const language = await languageOfText(content).catch(() => null);
      if (!language || language === to || reads.includes(language) || !await knowsPair(language, to)) return;
      if (!gone) setFrom(language);
    })();
    return () => { gone = true; };
  }, [content, to, read, wanted, auto]);

  const translate = useCallback((language: string, failed: Now) => {
    const mine = ++asked.current;
    const tell = (next: Now) => { if (asked.current === mine) setNow(next); };
    setNow({ what: 'busy' });
    translatePost(content, language, to, part => tell(part > 0 && part < 1 ? { what: 'downloading', percent: Math.round(part * 100) } : { what: 'busy' }))
      .then(text => tell({ what: 'done', text }), () => tell(failed));
  }, [content, to]);

  useEffect(() => {
    if (!from || !auto) return;
    return whenReady(from, to, () => { if (!chosen.current && !translatedBefore(content, to)) translate(from, { what: 'offer' }); });
  }, [from, auto, to, content, translate]);

  if (!from) return { text: null, line: null };

  const press = () => { chosen.current = true; translate(from, { what: 'failed' }); };
  const original = () => { chosen.current = true; setNow({ what: 'offer' }); };
  const language = nameOf(from);
  return {
    text: now.what === 'done' ? now.text : null,
    language: to,
    line: (
      <p role="status" data-offer onClick={e => e.stopPropagation()} className="cursor-default text-xs text-zinc-400">
        {now.what === 'offer' && <button type="button" onClick={press} className={LINK}>Translate from {language}</button>}
        {now.what === 'busy' && 'Translating...'}
        {now.what === 'downloading' && `Chrome is downloading ${language}, once: ${now.percent}%`}
        {now.what === 'failed' && <>Chrome could not translate this. <button type="button" onClick={press} className={LINK}>Try again</button></>}
        {now.what === 'done' && <>Translated from {language}. <button type="button" onClick={original} className={LINK}>Show the original</button></>}
      </p>
    ),
  };
}
