import { useEffect, useRef, useState } from 'react';

/**
 * Saves a text shortly after typing stops, and at once when the editor closes.
 * `write` gets the new text and what was stored before it.
 */
export function useAutosave(stored: string, write: (text: string, before: string) => void, delay = 1200) {
  const [text, setText] = useState(stored);
  const saved = useRef(stored);
  const latest = useRef({ text, write });
  latest.current = { text, write };
  const flush = useRef(() => {
    const next = latest.current.text.trim();
    if (next === saved.current) return;
    const before = saved.current;
    saved.current = next;
    latest.current.write(next, before);
  }).current;
  // A change from elsewhere, such as a restore, shows up unless you have unsaved typing.
  useEffect(() => {
    if (stored === saved.current || latest.current.text.trim() !== saved.current) return;
    saved.current = stored;
    setText(stored);
  }, [stored]);
  useEffect(() => {
    if (text.trim() === saved.current) return;
    const timer = setTimeout(flush, delay);
    return () => clearTimeout(timer);
  }, [text, delay, flush]);
  useEffect(() => {
    // A phone can drop a tab in the background without warning.
    const hidden = () => document.visibilityState === 'hidden' && flush();
    document.addEventListener('visibilitychange', hidden);
    return () => {
      document.removeEventListener('visibilitychange', hidden);
      flush();
    };
  }, [flush]);
  return { text, setText, saved, flush };
}
