import ReactMarkdown from 'react-markdown';
import remarkBreaks from 'remark-breaks';
import remarkGfm from 'remark-gfm';

/** Notes as Markdown. Raw HTML stays text, and pictures are dropped so a note cannot load anything from elsewhere. */
export const Markdown = ({ text }: { text: string }) => (
  <div className="md">
    <ReactMarkdown remarkPlugins={[remarkGfm, remarkBreaks]} disallowedElements={['img']}
      components={{ a: ({ node: _, ...props }) => <a {...props} target="_blank" rel="noreferrer noopener" /> }}>
      {text}
    </ReactMarkdown>
  </div>
);
