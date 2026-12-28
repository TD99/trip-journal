import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { toMarkdownText } from '../domain/richText.ts';
import { Markdown } from './Markdown.tsx';

const TOOLS = [
  { label: 'Bold', face: 'B', command: 'bold' },
  { label: 'Italic', face: <i>I</i>, command: 'italic' },
  { label: 'Heading', face: 'H', command: 'formatBlock' },
  { label: 'Bulleted list', face: '•', command: 'insertUnorderedList' },
  { label: 'Numbered list', face: '1.', command: 'insertOrderedList' },
];

const isOn = (command: string) => (command === 'formatBlock' ? document.queryCommandValue(command).toLowerCase() === 'h3' : document.queryCommandState(command));

/**
 * Type and format in place; what comes out is Markdown, as before.
 * `execCommand` is marked old, but every browser still does it and it keeps undo working.
 */
export function RichEditor({ label, initial, max, onChange, onBlur }: { label: string; initial: string; max: number; onChange: (markdown: string) => void; onBlur?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const source = useRef<HTMLDivElement>(null);
  const [first] = useState(initial);
  const [on, setOn] = useState<string[]>([]);
  const [full, setFull] = useState(false);

  useLayoutEffect(() => {
    const el = box.current!;
    el.innerHTML = source.current!.firstElementChild!.innerHTML;
    el.focus();
    getSelection()?.selectAllChildren(el);
    getSelection()?.collapseToEnd();
  }, []);

  const mark = () => setOn(TOOLS.filter((t) => box.current?.contains(getSelection()?.anchorNode ?? null) && isOn(t.command)).map((t) => t.command));
  useEffect(() => {
    document.addEventListener('selectionchange', mark);
    return () => document.removeEventListener('selectionchange', mark);
  }, []);

  const changed = () => {
    const next = toMarkdownText(box.current!);
    setFull(next.length > max);
    // Too long to store: hold on to the last version that fitted.
    if (next.length <= max) onChange(next);
    mark();
  };
  const run = (command: string) => {
    box.current!.focus();
    document.execCommand(command, false, command === 'formatBlock' ? (isOn(command) ? 'p' : 'h3') : undefined);
    changed();
  };

  return (
    <>
      <div className="rich">
        <div className="rich-bar" role="toolbar" aria-label="Formatting">
          {TOOLS.map((t) => (
            // Keeping the press from moving focus keeps the selection it applies to.
            <button key={t.command} type="button" aria-label={t.label} title={t.label} aria-pressed={on.includes(t.command)} onPointerDown={(e) => e.preventDefault()} onClick={() => run(t.command)}>
              {t.face}
            </button>
          ))}
        </div>
        <div
          ref={box}
          className="rich-text md"
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-label={label}
          onInput={changed}
          onBlur={onBlur}
          onPaste={(e) => {
            e.preventDefault();
            document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
          }}
        />
      </div>
      {full && (
        <p className="notice bad" role="alert">
          Too long to save. Shorten it a little.
        </p>
      )}
      <div ref={source} hidden>
        <Markdown text={first} />
      </div>
    </>
  );
}
