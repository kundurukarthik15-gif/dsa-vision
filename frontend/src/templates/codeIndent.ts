import type { CodeLine } from '../lib/types/visualizer';

export const INDENT_PX_PER_LEVEL = 12;
export const MAX_INDENT_LEVEL = 5;

function stripLeadingHtmlWhitespace(html: string): string {
  const withoutOuterLeading = html.replace(/^[ \t\r\n\u00A0]+/, '');
  return withoutOuterLeading.replace(/^(<span\b[^>]*>)[ \t\r\n\u00A0]+/i, '$1');
}

function isVisuallyEmptyHtml(html: string): boolean {
  const plain = html
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .trim();
  return plain.length === 0;
}

export function normalizeDisplayIndents(code: CodeLine[]): Array<{
  line: number;
  level: number;
  html: string;
  isEmpty: boolean;
}> {
  const cleaned = code.map((item) => {
    const html = stripLeadingHtmlWhitespace(item.html ?? '');
    const isEmpty = isVisuallyEmptyHtml(html);
    const rawIndent = Number.isFinite(item.indent) ? Math.max(0, Math.trunc(item.indent)) : 0;
    return {
      line: item.line,
      rawIndent: isEmpty ? 0 : rawIndent,
      html: isEmpty ? '' : html,
      isEmpty,
    };
  });

  const nonEmptyIndents = cleaned.filter((c) => !c.isEmpty).map((c) => c.rawIndent);
  const minIndent = nonEmptyIndents.length > 0 ? Math.min(...nonEmptyIndents) : 0;

  return cleaned.map((item) => ({
    line: item.line,
    level: item.isEmpty
      ? 0
      : Math.max(0, Math.min(MAX_INDENT_LEVEL, item.rawIndent - minIndent)),
    html: item.html,
    isEmpty: item.isEmpty,
  }));
}

