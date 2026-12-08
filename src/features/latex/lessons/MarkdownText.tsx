import type { ReactNode } from 'react';
import { KatexFormula } from '../components/KatexFormula';

interface MarkdownTextProps {
  markdown: string;
}

/**
 * Parses inline markdown tokens (**bold**, `code`, and $inline math$) into safe React nodes.
 */
function renderInlineTokens(text: string): ReactNode[] {
  const nodes: ReactNode[] = [];
  const pattern = /(\*\*[^*]+\*\*|`[^`]+`|\$[^$]+\$)/g;
  let lastIndex = 0;
  let match: RegExpExecArray | null;
  let key = 0;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index));
    }

    const token = match[0];
    if (token.startsWith('**') && token.endsWith('**')) {
      nodes.push(
        <strong key={key++} className="font-bold text-[#000181]">
          {token.slice(2, -2)}
        </strong>,
      );
    } else if (token.startsWith('`') && token.endsWith('`')) {
      nodes.push(
        <code
          key={key++}
          className="border border-[#000181] bg-[#83E7FF]/45 px-1.5 py-0.5 font-mono text-[0.88em] text-[#000181]"
        >
          {token.slice(1, -1)}
        </code>,
      );
    } else if (token.startsWith('$') && token.endsWith('$')) {
      nodes.push(
        <KatexFormula key={key++} latex={token.slice(1, -1)} display={false} />,
      );
    }

    lastIndex = pattern.lastIndex;
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex));
  }

  return nodes;
}

/**
 * Lightweight, safe Markdown renderer for lesson text blocks (paragraphs and bullet lists).
 */
export function MarkdownText({ markdown }: MarkdownTextProps) {
  const paragraphs = markdown.trim().split(/\n\n+/);

  return (
    <div className="space-y-3 text-base leading-relaxed text-[#000181]">
      {paragraphs.map((chunk, chunkIndex) => {
        const lines = chunk.split('\n');
        const listLines = lines.filter((line) => line.trim().startsWith('- '));

        // Mixed intro line followed by bullet list items inside one block.
        if (listLines.length > 0 && listLines.length < lines.length) {
          const introLines: string[] = [];
          const items: string[] = [];
          for (const line of lines) {
            if (line.trim().startsWith('- ')) {
              items.push(line.trim().slice(2));
            } else {
              introLines.push(line);
            }
          }
          return (
            <div key={chunkIndex} className="space-y-2">
              {introLines.length > 0 && (
                <p>{renderInlineTokens(introLines.join(' '))}</p>
              )}
              <ul className="list-disc space-y-1.5 pl-5 text-slate-700">
                {items.map((item, idx) => (
                  <li key={idx}>{renderInlineTokens(item)}</li>
                ))}
              </ul>
            </div>
          );
        }

        if (listLines.length === lines.length && listLines.length > 0) {
          return (
            <ul
              key={chunkIndex}
              className="list-disc space-y-1.5 pl-5 text-slate-700"
            >
              {lines.map((line, idx) => (
                <li key={idx}>{renderInlineTokens(line.trim().slice(2))}</li>
              ))}
            </ul>
          );
        }

        return <p key={chunkIndex}>{renderInlineTokens(lines.join(' '))}</p>;
      })}
    </div>
  );
}
