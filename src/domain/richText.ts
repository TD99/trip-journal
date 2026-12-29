/** The part of a DOM node this needs, so it can be tested without a browser. */
export interface RichNode {
  nodeType: number;
  nodeName: string;
  textContent: string | null;
  childNodes: ArrayLike<RichNode>;
  getAttribute?: (name: string) => string | null;
}

const BLOCK = /^(P|DIV|H[1-6]|UL|OL|LI|BLOCKQUOTE|PRE|TABLE|HR)$/;
const kids = (n: RichNode) => Array.from(n.childNodes);
/** Typed characters must stay characters, not turn into formatting. */
const escape = (s: string) => s.replace(/\u00a0/g, ' ').replace(/[\\`*_[\]<]/g, '\\$&');
const guard = (line: string) => line.replace(/^(\s*)(#{1,6}\s|[-+>]\s|>|---)/, '$1\\$2').replace(/^(\s*\d+)([.)]\s)/, '$1\\$2');
const wrap = (mark: string, s: string) => s.replace(/^(\s*)([\s\S]*?)(\s*)$/, (_, a, body, b) => (body ? `${a}${mark}${body}${mark}${b}` : a + b));

function inline(n: RichNode): string {
  if (n.nodeType === 3) return escape((n.textContent ?? '').replace(/\n/g, ' '));
  if (n.nodeType !== 1) return '';
  const inner = kids(n).map(inline).join('');
  switch (n.nodeName) {
    case 'BR':
      return '\n';
    case 'B':
    case 'STRONG':
      return wrap('**', inner);
    case 'I':
    case 'EM':
      return wrap('*', inner);
    case 'DEL':
    case 'S':
    case 'STRIKE':
      return wrap('~~', inner);
    case 'CODE':
      return `\`${n.textContent ?? ''}\``;
    case 'A': {
      const href = n.getAttribute?.('href');
      return href ? `[${inner}](${href})` : inner;
    }
    default:
      return inner;
  }
}

function list(n: RichNode, indent: string): string {
  let number = 0,
    out = '';
  for (const li of kids(n)) {
    if (/^(UL|OL)$/.test(li.nodeName)) {
      out += list(li, indent + '  ');
      continue;
    }
    if (li.nodeName !== 'LI') continue;
    const mark = n.nodeName === 'OL' ? `${++number}. ` : '- ';
    const nested = kids(li).filter((c) => /^(UL|OL)$/.test(c.nodeName));
    const text = blocks(kids(li).filter((c) => !nested.includes(c)))
      .replace(/\n+/g, '\n')
      .trim();
    out += `${indent}${mark}${text.replace(/\n/g, `\n${indent}  `)}\n` + nested.map((c) => list(c, indent + ' '.repeat(mark.length))).join('');
  }
  return out;
}

function blocks(nodes: RichNode[]): string {
  const out: string[] = [];
  let run = '';
  const flush = () => {
    const t = run.replace(/\n+$/, '');
    if (t.trim()) out.push(t.split('\n').map(guard).join('\n'));
    run = '';
  };
  for (const n of nodes) {
    if (n.nodeType !== 1 || !BLOCK.test(n.nodeName)) {
      run += inline(n);
      continue;
    }
    flush();
    const name = n.nodeName;
    if (name === 'UL' || name === 'OL') out.push(list(n, '').replace(/\n$/, ''));
    else if (/^H\d$/.test(name)) out.push(`${'#'.repeat(+name[1])} ${kids(n).map(inline).join('').trim()}`);
    else if (name === 'BLOCKQUOTE')
      out.push(
        blocks(kids(n))
          .split('\n')
          .map((l) => `> ${l}`)
          .join('\n'),
      );
    else if (name === 'PRE') out.push(`\`\`\`\n${(n.textContent ?? '').replace(/\n$/, '')}\n\`\`\``);
    else if (name === 'HR') out.push('---');
    else if (name === 'TABLE') out.push(table(n));
    else {
      const t = blocks(kids(n));
      if (t) out.push(t);
    }
  }
  flush();
  return out.join('\n\n');
}

function table(n: RichNode): string {
  const rows: string[][] = [];
  const walk = (x: RichNode) => {
    if (x.nodeName === 'TR')
      rows.push(
        kids(x)
          .filter((c) => /^T[HD]$/.test(c.nodeName))
          .map((c) =>
            kids(c)
              .map(inline)
              .join('')
              .trim()
              // A pipe ends the cell unless an odd number of backslashes stands before it.
              .replace(/(\\*)\|/g, (_, slashes: string) => `${slashes}${slashes.length % 2 ? '' : '\\'}|`),
          ),
      );
    else kids(x).forEach(walk);
  };
  walk(n);
  const line = (cells: string[]) => `| ${cells.join(' | ')} |`;
  return rows.length ? [line(rows[0]), line(rows[0].map(() => '---')), ...rows.slice(1).map(line)].join('\n') : '';
}

/** What is in the editor, as the Markdown the notes are stored in. */
export const toMarkdownText = (root: RichNode) => blocks(kids(root)).trim();
