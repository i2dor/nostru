import { useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { nameOf, readBy, targetOf } from '../../core/translate/languages';
import { canTranslate, hear, knowsPair, languageOfText, onUsual, translatedBefore, translatePost, whenReady } from '../../core/translate/translate';
import { NearContext } from '../feed/near';
import { useTranslationRules } from './rules';

type Now = { what: 'offer' | 'busy' } | { what: 'failed'; why: string } | { what: 'downloading'; percent: number } | { what: 'done'; text: string };

const LINK = 'text-accent hover:underline';

// The words of a post in the language of the reader, and the line that says so or offers it.
// By itself it goes only once Chrome has the language: the first post in each language waits for a click.
// author: their other posts tell the language of a short one. In a private message the line is short, and stands beside the hour.
export function useTranslated(content: string, author?: string, message?: { near: boolean }): { text: string | null; language?: string; line: ReactNode } {
  const rules = useTranslationRules();
  const nearCard = useContext(NearContext);
  const near = message ? message.near : nearCard;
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
    let over = false;
    const look = async () => {
      const language = await languageOfText(content, author).catch(() => null);
      if (over || !language || language === to || reads.includes(language) || !await knowsPair(language, to) || over) return;
      over = true;
      setFrom(language);
    };
    const stop = author ? onUsual(author, () => void look()) : undefined; // the first look may come too early for a short one
    if (author) void hear(author, content);
    void look();
    return () => { over = true; stop?.(); };
  }, [content, to, read, wanted, auto, author]);

  const translate = useCallback((language: string, byItself: boolean) => {
    const mine = ++asked.current;
    const tell = (next: Now) => { if (asked.current === mine) setNow(next); };
    setNow({ what: 'busy' });
    translatePost(content, language, to, part => tell(part > 0 && part < 1 ? { what: 'downloading', percent: Math.round(part * 100) } : { what: 'busy' }))
      .then(text => tell({ what: 'done', text }), (e: unknown) => tell(byItself ? { what: 'offer' } : { what: 'failed', why: e instanceof Error ? e.message || e.name : '' }));
  }, [content, to]);

  useEffect(() => {
    if (!from || !auto) return;
    return whenReady(from, to, () => { if (!chosen.current && !translatedBefore(content, to)) translate(from, true); });
  }, [from, auto, to, content, translate]);

  if (!from) return { text: null, line: null };

  const press = () => { chosen.current = true; translate(from, false); };
  const original = () => { chosen.current = true; setNow({ what: 'offer' }); };
  const language = nameOf(from);
  if (now.what === 'done' && now.text === content) return { text: null, line: null }; // a name or an OK is the same in both
  if (message) {
    return {
      text: now.what === 'done' ? now.text : null,
      language: to,
      line: (
        <span role="status">
          {now.what === 'offer' && <button type="button" onClick={press} className={LINK}>Translate from {language}</button>}
          {now.what === 'busy' && 'Translating...'}
          {now.what === 'downloading' && `Chrome is downloading ${language}, once: ${now.percent}%`}
          {now.what === 'failed' && <span title={now.why}>Not translated. <button type="button" onClick={press} className={LINK}>Try again</button></span>}
          {now.what === 'done' && <button type="button" onClick={original} title={`Translated from ${language}`} className={LINK}>Show the original</button>}
        </span>
      ),
    };
  }
  return {
    text: now.what === 'done' ? now.text : null,
    language: to,
    line: (
      <p role="status" data-offer onClick={e => e.stopPropagation()} className="cursor-default text-xs text-zinc-400">
        {now.what === 'offer' && <button type="button" onClick={press} className={LINK}>Translate from {language}</button>}
        {now.what === 'busy' && 'Translating...'}
        {now.what === 'downloading' && `Chrome is downloading ${language}, once: ${now.percent}%`}
        {now.what === 'failed' && <>Chrome could not translate this. <button type="button" onClick={press} className={LINK}>Try again</button>, or start Chrome again.{now.why && ` It says: ${now.why}`}</>}
        {now.what === 'done' && <>Translated from {language}. <button type="button" onClick={original} className={LINK}>Show the original</button></>}
      </p>
    ),
  };
}
